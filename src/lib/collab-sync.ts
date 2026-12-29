import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import type {
  CollabComment,
  Collaborator,
  DawTrack,
  ProjectRevision,
} from "@/lib/projects-store";

export type CollabSyncEvent =
  | {
      type: "track-upsert";
      senderId: string;
      collabCode: string;
      track: DawTrack;
      sentAt: number;
    }
  | {
      type: "track-delete";
      senderId: string;
      collabCode: string;
      trackId: string;
      sentAt: number;
    }
  | {
      type: "live-rec-start";
      senderId: string;
      collabCode: string;
      track: DawTrack;
      authorHandle: string;
      startBar: number;
      sentAt: number;
    }
  | {
      type: "live-rec-chunk";
      senderId: string;
      collabCode: string;
      trackId: string;
      peaks: number[];
      progressBars: number;
      authorHandle: string;
      sentAt: number;
    }
  | {
      type: "live-rec-finish";
      senderId: string;
      collabCode: string;
      trackId: string;
      finalPeaks: number[];
      lengthBars: number;
      audioDataUrl?: string;
      authorHandle: string;
      sentAt: number;
    }
  | {
      type: "meta-sync";
      senderId: string;
      collabCode: string;
      projectName: string;
      bpm: number;
      musicalKey: string;
      collaborators: Collaborator[];
      comments: CollabComment[];
      revisions: ProjectRevision[];
      sentAt: number;
    }
  | {
      type: "presence";
      senderId: string;
      collabCode: string;
      handle: string;
      name: string;
      color: string;
      editingTrackId: string | null;
      isRecording: boolean;
      sentAt: number;
    }
  | {
      type: "full-restore";
      senderId: string;
      collabCode: string;
      tracks: DawTrack[];
      bpm: number;
      musicalKey: string;
      sentAt: number;
    };

export interface RemotePeerPresence {
  senderId: string;
  handle: string;
  name: string;
  color: string;
  editingTrackId: string | null;
  isRecording: boolean;
  lastSeen: number;
}

export interface CollabTransportHandle {
  mode: "supabase-realtime" | "local-mesh";
  send: (event: CollabSyncEvent) => void;
  close: () => void;
}

/**
 * Opens a dual-layer real-time collab transport:
 * 1) Instant cross-tab BroadcastChannel (zero-latency same-browser multi-tab sync)
 * 2) Supabase Realtime Broadcast channel (true cross-device live sync when Supabase is configured)
 */
export function openCollabTransport(
  collabCode: string,
  senderId: string,
  onEvent: (event: CollabSyncEvent) => void,
): CollabTransportHandle {
  const cleanCode = collabCode.toUpperCase();
  const bcName = `yartstudio-collab-v2-${cleanCode}`;
  let bc: BroadcastChannel | null = null;
  if (typeof window !== "undefined" && typeof BroadcastChannel !== "undefined") {
    bc = new BroadcastChannel(bcName);
    bc.onmessage = (msg: MessageEvent<CollabSyncEvent>) => {
      const ev = msg.data;
      if (!ev || ev.senderId === senderId || ev.collabCode.toUpperCase() !== cleanCode) return;
      onEvent(ev);
    };
  }

  let supaChannel: ReturnType<NonNullable<ReturnType<typeof getSupabaseClient>>["channel"]> | null = null;
  const supabase = getSupabaseClient();
  if (supabase && isSupabaseConfigured) {
    supaChannel = supabase
      .channel(`yart-room-${cleanCode}`, {
        config: { broadcast: { self: false, ack: false } },
      })
      .on("broadcast", { event: "collab-sync" }, ({ payload }) => {
        const ev = payload as CollabSyncEvent | undefined;
        if (!ev || ev.senderId === senderId || ev.collabCode.toUpperCase() !== cleanCode) return;
        onEvent(ev);
      })
      .subscribe();
  }

  return {
    mode: supaChannel ? "supabase-realtime" : "local-mesh",
    send: (event: CollabSyncEvent) => {
      try {
        bc?.postMessage(event);
      } catch {
        // ignore closed channel
      }
      if (supaChannel) {
        void supaChannel.send({
          type: "broadcast",
          event: "collab-sync",
          payload: event,
        });
      }
    },
    close: () => {
      try {
        bc?.close();
      } catch {
        // ignore
      }
      if (supaChannel && supabase) {
        void supabase.removeChannel(supaChannel);
      }
    },
  };
}

/**
 * Conflict-free per-track merge:
 * Updates or inserts only the specific remote track without touching any other track
 * or disrupting the local user's own active recording track.
 */
export function mergeTrackDelta(
  localTracks: DawTrack[],
  incoming: DawTrack,
  localActiveRecordingTrackId: string | null,
): DawTrack[] {
  if (localActiveRecordingTrackId && incoming.id === localActiveRecordingTrackId) {
    // Never overwrite a track we are actively recording into locally
    return localTracks;
  }
  const idx = localTracks.findIndex((t) => t.id === incoming.id);
  if (idx === -1) {
    return [...localTracks, incoming];
  }
  const existing = localTracks[idx];
  const localTs = existing.updatedAtMs ?? 0;
  const remoteTs = incoming.updatedAtMs ?? 0;
  if (localTs > remoteTs && !incoming.isLiveRecording) {
    return localTracks;
  }
  const copy = [...localTracks];
  copy[idx] = { ...existing, ...incoming };
  return copy;
}

/**
 * Converts a Blob (e.g. finished vocal take) to a compact Base64 Data URL for instant collab transfer.
 */
export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("Failed to encode audio blob"));
    reader.readAsDataURL(blob);
  });
}

/**
 * Generates realistic human vocal envelope peak amplitude for simulated live collab recording demos.
 */
export function sampleVocalPhrasePeak(stepIndex: number): number {
  const phrasePos = stepIndex % 16;
  // Natural vocal breaths/pauses at steps 0, 7, 15
  if (phrasePos === 0 || phrasePos === 7 || phrasePos === 15) {
    return 0.08 + ((stepIndex * 13) % 10) * 0.008;
  }
  const syllabic = Math.abs(Math.sin(stepIndex * 0.72) * 0.55 + Math.cos(stepIndex * 1.45) * 0.35);
  return Math.min(0.96, Math.max(0.14, 0.22 + syllabic * 0.74));
}

export function nowMs(): number {
  return Date.now();
}
