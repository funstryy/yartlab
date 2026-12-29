# YartLab: remaining work

## Launch blockers (requires your Supabase & Netlify accounts)
- Create a Supabase project, run `supabase/schema.sql` (includes `profiles`, `projects`, `project_members`, `invites`, `notifications`, RLS, Realtime, and `accept_project_invite` RPC), and enable the Google OAuth provider.
- Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Netlify. Add `<site>/auth/callback` to Supabase redirect URLs.
- Connect this repo to Netlify (`netlify.toml` is ready) and deploy.
- Without Supabase env vars the app runs on a local-only auth and localStorage fallback.

## Completed in this pass (matched to BandLab reference screenshots)
- ~~**Notifications bell (`NotificationsBell`)**:~~ BandLab-style dark `Activities` dropdown with unread badge, live Supabase Realtime subscription, and `Accept` / `Decline` invite actions wired in both `SiteHeader` and `StudioDaw`.
- ~~**Invite Collaborators by username**:~~ `InviteCollaboratorsModal` mounted in `StudioDaw` transport bar alongside collaborator avatars; removed old room-code collab drawer and side Plugins drawer.
- ~~**Supabase cloud project sync**:~~ Added `fetchCloudProjects`, `syncProjectToCloud`, and `deleteProjectFromCloud` in `src/lib/projects-store.ts` and wired cloud sync into Studio save (`handleSaveProject`) + `accept_project_invite` RPC in `supabase/schema.sql`.
- ~~**Studio fidelity redesign**:~~ Matched BandLab's exact layout (`s04`, `fx1`–`fx3`, `s06`, `s07`): clean transport bar (Master Volume + Collaborator avatars + Invite + Notifications bell), BandLab-style white-circle rotary knobs with purple progress arc (`knob.tsx`), pill toggle switches on FX pedal cards (`fx-pedalboard.tsx`), bottom dock tabs (`AutoPitch` | `FX Effects` | `Editor` on left; `Lyrics/Notes` | `Import BandLab` | `Plugins & VST` on right), and clean right-side `Lyrics/Notes` panel.
- ~~**Guided BandLab project import**:~~ Added `BandLabImportModal` supporting drag-and-drop WAV/M4A/MP3/OGG/FLAC stems + MIDI files from BandLab's Download Stems flow, automatic track naming & BPM detection, optional BandLab FX preset carry-over, and a per-file import report.
- ~~**BandLab FX & 24 AutoPitch effects + Automation lane**:~~ Previously completed and kept intact.

## Remaining product & audio gaps (post-launch / deeper DSP)
- **Live cross-device collab QA**: Cross-device sync via Supabase Realtime is wired in code but needs end-to-end testing once Supabase env vars are live.
- **VST3/AU native binaries**: Browsers cannot execute native `.vst3`/`.component` binaries; uploads map to Web Audio DSP wrappers. True plugin hosting requires WASM/CLAP builds.
- **BandLab account auto-linking**: BandLab has no public API, so direct OAuth/auto-sync from BandLab accounts is not possible; the guided stem/MIDI + preset import flow is the reliable path.
- **Timeline clip drag & resize**: Allow dragging/trimming audio & MIDI clips directly on the timeline grid.
- **True AutoPitch & stem splitter DSP**: Pitch-correction and 4-stem separation are currently Web Audio approximations; true real-time vocal pitch shifting / Demucs stem splitting need WASM or server inference.
- **WAV export**: Include track FX chains and recorded audio clips in offline WAV bounce.
- **Feed & explore data**: Currently demo content; wire user-published tracks from Supabase and add moderation.
- **Polish**: Replace remaining `<img>` tags with `next/image` (lint warnings), mobile/responsive Studio layout, automated tests, and legal/privacy pages.
