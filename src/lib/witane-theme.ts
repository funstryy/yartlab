"use client";

export type WitaneThemeId =
  | "ocean"
  | "dark"
  | "light"
  | "pink"
  | "blossom"
  | "grape"
  | "forest"
  | "ember";

export interface WitaneThemePalette {
  id: WitaneThemeId;
  name: string;
  swatch: [string, string, string];
  vars: {
    "--wl-bg": string;
    "--wl-bar": string;
    "--wl-panel": string;
    "--wl-panel-alt": string;
    "--wl-surface": string;
    "--wl-border": string;
    "--wl-accent": string;
    "--wl-accent-strong": string;
    "--wl-accent-ink": string;
    "--wl-text": string;
    "--wl-text-muted": string;
    "--wl-text-dim": string;
    "--wl-grid-line": string;
    "--wl-grid-bar": string;
  };
}

export const WITANE_THEMES: WitaneThemePalette[] = [
  {
    id: "ocean",
    name: "Ocean",
    swatch: ["#060E23", "#122759", "#71D3E4"],
    vars: {
      "--wl-bg": "#060E23",
      "--wl-bar": "#0C1D54",
      "--wl-panel": "#122759",
      "--wl-panel-alt": "#243F82",
      "--wl-surface": "#07112A",
      "--wl-border": "#425F9D",
      "--wl-accent": "#71D3E4",
      "--wl-accent-strong": "#397B9E",
      "--wl-accent-ink": "#02122B",
      "--wl-text": "#F0F5FF",
      "--wl-text-muted": "#A9BDEB",
      "--wl-text-dim": "#7F98CC",
      "--wl-grid-line": "rgba(65, 87, 127, 0.20)",
      "--wl-grid-bar": "rgba(65, 87, 127, 0.48)",
    },
  },
  {
    id: "dark",
    name: "Dark",
    swatch: ["#0B0C10", "#1A1D26", "#22D3EE"],
    vars: {
      "--wl-bg": "#0A0B0F",
      "--wl-bar": "#13161E",
      "--wl-panel": "#1A1E29",
      "--wl-panel-alt": "#232837",
      "--wl-surface": "#10131A",
      "--wl-border": "#333B52",
      "--wl-accent": "#22D3EE",
      "--wl-accent-strong": "#06B6D4",
      "--wl-accent-ink": "#051116",
      "--wl-text": "#F4F6FA",
      "--wl-text-muted": "#AEB6C8",
      "--wl-text-dim": "#788299",
      "--wl-grid-line": "rgba(255, 255, 255, 0.06)",
      "--wl-grid-bar": "rgba(255, 255, 255, 0.16)",
    },
  },
  {
    id: "grape",
    name: "Grape",
    swatch: ["#0E061F", "#23114D", "#C084FC"],
    vars: {
      "--wl-bg": "#0B051A",
      "--wl-bar": "#170B36",
      "--wl-panel": "#22114C",
      "--wl-panel-alt": "#2E1866",
      "--wl-surface": "#120929",
      "--wl-border": "#6D3FD1",
      "--wl-accent": "#C084FC",
      "--wl-accent-strong": "#A855F7",
      "--wl-accent-ink": "#120624",
      "--wl-text": "#F7F2FF",
      "--wl-text-muted": "#CBB9EE",
      "--wl-text-dim": "#967EC8",
      "--wl-grid-line": "rgba(168, 85, 247, 0.16)",
      "--wl-grid-bar": "rgba(168, 85, 247, 0.40)",
    },
  },
  {
    id: "pink",
    name: "Pink",
    swatch: ["#1B0616", "#3E1133", "#FF6EC7"],
    vars: {
      "--wl-bg": "#180513",
      "--wl-bar": "#2C0A24",
      "--wl-panel": "#3D1132",
      "--wl-panel-alt": "#521743",
      "--wl-surface": "#22081B",
      "--wl-border": "#A83B8E",
      "--wl-accent": "#FF6EC7",
      "--wl-accent-strong": "#EC4899",
      "--wl-accent-ink": "#210519",
      "--wl-text": "#FFF1FA",
      "--wl-text-muted": "#EAB5D8",
      "--wl-text-dim": "#B97BA5",
      "--wl-grid-line": "rgba(236, 72, 153, 0.16)",
      "--wl-grid-bar": "rgba(236, 72, 153, 0.38)",
    },
  },
  {
    id: "blossom",
    name: "Blossom",
    swatch: ["#1A0D18", "#3B1E38", "#F9A8D4"],
    vars: {
      "--wl-bg": "#160B15",
      "--wl-bar": "#291427",
      "--wl-panel": "#391D36",
      "--wl-panel-alt": "#4C2748",
      "--wl-surface": "#20101F",
      "--wl-border": "#9D5594",
      "--wl-accent": "#F9A8D4",
      "--wl-accent-strong": "#F472B6",
      "--wl-accent-ink": "#260B1E",
      "--wl-text": "#FFF5FA",
      "--wl-text-muted": "#E5BDD6",
      "--wl-text-dim": "#B185A1",
      "--wl-grid-line": "rgba(249, 168, 212, 0.14)",
      "--wl-grid-bar": "rgba(249, 168, 212, 0.34)",
    },
  },
  {
    id: "forest",
    name: "Forest",
    swatch: ["#04160D", "#0C3822", "#34D399"],
    vars: {
      "--wl-bg": "#04140C",
      "--wl-bar": "#092818",
      "--wl-panel": "#0E3B24",
      "--wl-panel-alt": "#155032",
      "--wl-surface": "#061E12",
      "--wl-border": "#268554",
      "--wl-accent": "#34D399",
      "--wl-accent-strong": "#10B981",
      "--wl-accent-ink": "#031C10",
      "--wl-text": "#EEFFF6",
      "--wl-text-muted": "#A9DEC3",
      "--wl-text-dim": "#73AE90",
      "--wl-grid-line": "rgba(52, 211, 153, 0.14)",
      "--wl-grid-bar": "rgba(52, 211, 153, 0.34)",
    },
  },
  {
    id: "ember",
    name: "Ember",
    swatch: ["#1A0804", "#45170A", "#FB923C"],
    vars: {
      "--wl-bg": "#160703",
      "--wl-bar": "#2B0E06",
      "--wl-panel": "#42160A",
      "--wl-panel-alt": "#591F0F",
      "--wl-surface": "#200A04",
      "--wl-border": "#B84722",
      "--wl-accent": "#FB923C",
      "--wl-accent-strong": "#F97316",
      "--wl-accent-ink": "#210A03",
      "--wl-text": "#FFF4ED",
      "--wl-text-muted": "#EABFA7",
      "--wl-text-dim": "#B8886E",
      "--wl-grid-line": "rgba(251, 146, 60, 0.15)",
      "--wl-grid-bar": "rgba(251, 146, 60, 0.35)",
    },
  },
  {
    id: "light",
    name: "Light",
    swatch: ["#EAF0FA", "#FFFFFF", "#0284C7"],
    vars: {
      "--wl-bg": "#E6EEF9",
      "--wl-bar": "#D5E2F5",
      "--wl-panel": "#FFFFFF",
      "--wl-panel-alt": "#F1F5FC",
      "--wl-surface": "#DCE7F7",
      "--wl-border": "#88A8D8",
      "--wl-accent": "#0284C7",
      "--wl-accent-strong": "#0369A1",
      "--wl-accent-ink": "#FFFFFF",
      "--wl-text": "#0C1933",
      "--wl-text-muted": "#3B527A",
      "--wl-text-dim": "#637BA3",
      "--wl-grid-line": "rgba(12, 25, 51, 0.08)",
      "--wl-grid-bar": "rgba(12, 25, 51, 0.22)",
    },
  },
];

export interface WitanePrefs {
  theme: WitaneThemeId;
  scanlines: boolean;
  flStyleKeys: boolean;
  openingScreen: boolean;
  uiScale: number;
  responseMode: "fast" | "normal" | "safe";
  recordingNudgeMs: number;
}

export const DEFAULT_WITANE_PREFS: WitanePrefs = {
  theme: "ocean",
  scanlines: true,
  flStyleKeys: false,
  openingScreen: false,
  uiScale: 1,
  responseMode: "normal",
  recordingNudgeMs: 0,
};

const PREFS_KEY = "yartlab_witane_prefs_v1";

export function loadWitanePrefs(): WitanePrefs {
  if (typeof window === "undefined") return DEFAULT_WITANE_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_WITANE_PREFS;
    const parsed = JSON.parse(raw) as Partial<WitanePrefs>;
    return {
      ...DEFAULT_WITANE_PREFS,
      ...parsed,
    };
  } catch {
    return DEFAULT_WITANE_PREFS;
  }
}

export function saveWitanePrefs(prefs: WitanePrefs): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore
  }
}

export function getThemePalette(id: WitaneThemeId): WitaneThemePalette {
  return WITANE_THEMES.find((t) => t.id === id) ?? WITANE_THEMES[0];
}
