export interface SoundSample {
  id: string;
  title: string;
  pack: string;
  genre: string;
  bpm: number;
  musicalKey: string;
  duration: string;
  instrument: string;
  cover: string;
  seed: number;
}

export interface SoundPack {
  id: string;
  title: string;
  creator: string;
  genre: string;
  sampleCount: number;
  bpmRange: string;
  cover: string;
  description: string;
}

export interface ExploreTrack {
  id: string;
  title: string;
  artist: string;
  handle: string;
  genre: string;
  bpm: number;
  key: string;
  likes: number;
  plays: number;
  reposts: number;
  comments: number;
  forks: number;
  duration: string;
  cover: string;
  seed: number;
  verified?: boolean;
}

export const SOUND_PACKS: SoundPack[] = [
  {
    id: "cobalt-vinyl",
    title: "Cobalt Vinyl Breaks",
    creator: "Yart Originals",
    genre: "Hip-Hop",
    sampleCount: 164,
    bpmRange: "86–98 BPM",
    cover: "/images/pack-vinyl.jpg",
    description: "Dusty crate-dug drums, chopped soul chords, and analog tape basslines.",
  },
  {
    id: "tactile-drums",
    title: "Analog Drum Hardware",
    creator: "Mako Studio",
    genre: "House",
    sampleCount: 218,
    bpmRange: "120–128 BPM",
    cover: "/images/pack-drums.jpg",
    description: "Punched-up hardware drum machines recorded through warm preamps.",
  },
  {
    id: "prism-808",
    title: "Prism 808 & Sub Kit",
    creator: "Yart Originals",
    genre: "Trap",
    sampleCount: 184,
    bpmRange: "136–152 BPM",
    cover: "/images/pack-prism.jpg",
    description: "Harmonic sub-basses, crisp hi-hat rolls, and glass synth leads.",
  },
  {
    id: "amber-modular",
    title: "Amber Modular Tape",
    creator: "Kora Analog",
    genre: "Lo-Fi",
    sampleCount: 142,
    bpmRange: "76–94 BPM",
    cover: "/images/pack-amber.jpg",
    description: "Warm Eurorack chords, dusty rimshots, and saturated electric keys.",
  },
  {
    id: "emerald-pulse",
    title: "Emerald Kinetic Club",
    creator: "Nox Collective",
    genre: "Electronic",
    sampleCount: 210,
    bpmRange: "124–132 BPM",
    cover: "/images/pack-emerald.jpg",
    description: "Rolling basslines, four-on-the-floor drums, and shimmering arps.",
  },
];

const BASE_SAMPLES: SoundSample[] = [
  { id: "smp-1", title: "Cobalt Crate Break 92", pack: "Cobalt Vinyl Breaks", genre: "Hip-Hop", bpm: 92, musicalKey: "Am", duration: "0:08", instrument: "Drums", cover: "/images/pack-vinyl.jpg", seed: 1 },
  { id: "smp-2", title: "Tape Rhodes Haze", pack: "Amber Modular Tape", genre: "Lo-Fi", bpm: 84, musicalKey: "Cmaj7", duration: "0:12", instrument: "Keys", cover: "/images/pack-amber.jpg", seed: 2 },
  { id: "smp-3", title: "Hardware 909 Top Loop", pack: "Analog Drum Hardware", genre: "House", bpm: 126, musicalKey: "Am", duration: "0:08", instrument: "Drums", cover: "/images/pack-drums.jpg", seed: 3 },
  { id: "smp-4", title: "Midnight Glass Arp", pack: "Prism 808 & Sub Kit", genre: "Synthwave", bpm: 118, musicalKey: "Dm", duration: "0:16", instrument: "Synth", cover: "/images/pack-prism.jpg", seed: 4 },
  { id: "smp-5", title: "Kinetic Sub Bounce", pack: "Emerald Kinetic Club", genre: "Electronic", bpm: 128, musicalKey: "Gm", duration: "0:08", instrument: "Bass", cover: "/images/pack-emerald.jpg", seed: 5 },
  { id: "smp-6", title: "Patch Cable Pad Swell", pack: "Amber Modular Tape", genre: "Ambient", bpm: 92, musicalKey: "Eb", duration: "0:16", instrument: "Pad", cover: "/images/pack-amber.jpg", seed: 6 },
  { id: "smp-7", title: "Cyan Sub Glide 808", pack: "Prism 808 & Sub Kit", genre: "Trap", bpm: 142, musicalKey: "F#m", duration: "0:08", instrument: "Bass", cover: "/images/pack-prism.jpg", seed: 7 },
  { id: "smp-8", title: "Velvet Vinyl Kick & Rim", pack: "Cobalt Vinyl Breaks", genre: "Lo-Fi", bpm: 88, musicalKey: "C", duration: "0:10", instrument: "Drums", cover: "/images/pack-vinyl.jpg", seed: 8 },
  { id: "smp-9", title: "Analog Clap Sequence", pack: "Analog Drum Hardware", genre: "House", bpm: 124, musicalKey: "Em", duration: "0:08", instrument: "Perc", cover: "/images/pack-drums.jpg", seed: 9 },
  { id: "smp-10", title: "Neon Skyline Saw Lead", pack: "Emerald Kinetic Club", genre: "Synthwave", bpm: 120, musicalKey: "Am", duration: "0:12", instrument: "Synth", cover: "/images/pack-emerald.jpg", seed: 10 },
  { id: "smp-11", title: "Dark Cello Tension Loop", pack: "Cobalt Vinyl Breaks", genre: "Drill", bpm: 142, musicalKey: "Cm", duration: "0:08", instrument: "Strings", cover: "/images/pack-vinyl.jpg", seed: 11 },
  { id: "smp-12", title: "Sub-Zero Hat Pattern", pack: "Prism 808 & Sub Kit", genre: "Trap", bpm: 148, musicalKey: "F", duration: "0:06", instrument: "Drums", cover: "/images/pack-prism.jpg", seed: 12 },
];

const GENRES = ["Hip-Hop", "Trap", "Lo-Fi", "House", "Synthwave", "Drill", "Electronic", "Ambient"];
const KEYS = ["Am", "Cm", "Dm", "Em", "F#m", "Gm", "Bm", "Cmaj7", "Eb"];
const INSTRUMENTS = ["Drums", "Bass", "Synth", "Keys", "Pad", "Perc", "Vocal", "Strings"];
const COVERS = [
  "/images/pack-vinyl.jpg",
  "/images/pack-drums.jpg",
  "/images/pack-prism.jpg",
  "/images/pack-amber.jpg",
  "/images/pack-emerald.jpg",
];

export function generateSamples(totalCount: number): SoundSample[] {
  if (totalCount <= BASE_SAMPLES.length) {
    return BASE_SAMPLES.slice(0, totalCount);
  }
  const result: SoundSample[] = [...BASE_SAMPLES];
  const prefixes = ["Cobalt", "Vinyl", "Analog", "Velvet", "Solar", "Quartz", "Drift", "Flux", "Street", "Tape"];
  const nouns = ["808", "Groove", "Pluck", "Chord", "Texture", "Stab", "Hat Roll", "Bassline", "Bell", "Break"];

  for (let i = BASE_SAMPLES.length; i < totalCount; i++) {
    const genre = GENRES[i % GENRES.length];
    const pack = SOUND_PACKS[i % SOUND_PACKS.length].title;
    result.push({
      id: `smp-${i + 1}`,
      title: `${prefixes[i % prefixes.length]} ${nouns[(i * 3) % nouns.length]} #${i + 1}`,
      pack,
      genre,
      bpm: 82 + ((i * 7) % 72),
      musicalKey: KEYS[i % KEYS.length],
      duration: i % 2 === 0 ? "0:08" : "0:12",
      instrument: INSTRUMENTS[i % INSTRUMENTS.length],
      cover: COVERS[i % COVERS.length],
      seed: i + 1,
    });
  }
  return result;
}

export const BASE_EXPLORE_TRACKS: ExploreTrack[] = [
  {
    id: "trk-1",
    title: "Cobalt Meridian (Open Stems)",
    artist: "Mila Vance",
    handle: "@milavance",
    genre: "Hip-Hop",
    bpm: 94,
    key: "Am",
    likes: 1842,
    plays: 29400,
    reposts: 318,
    comments: 74,
    forks: 142,
    duration: "2:48",
    cover: "/images/pack-vinyl.jpg",
    seed: 11,
    verified: true,
  },
  {
    id: "trk-2",
    title: "Warm Tape & Rain",
    artist: "Kora Analog",
    handle: "@koraanalog",
    genre: "Lo-Fi",
    bpm: 84,
    key: "Cmaj7",
    likes: 1295,
    plays: 18900,
    reposts: 204,
    comments: 51,
    forks: 88,
    duration: "3:14",
    cover: "/images/pack-amber.jpg",
    seed: 14,
    verified: true,
  },
  {
    id: "trk-3",
    title: "Hardware Floor 04",
    artist: "Nox Collective",
    handle: "@noxcollective",
    genre: "House",
    bpm: 126,
    key: "Bm",
    likes: 2410,
    plays: 41200,
    reposts: 492,
    comments: 112,
    forks: 215,
    duration: "3:52",
    cover: "/images/pack-drums.jpg",
    seed: 19,
    verified: true,
  },
  {
    id: "trk-4",
    title: "Late Shift 808",
    artist: "Dario K",
    handle: "@dariok_beats",
    genre: "Trap",
    bpm: 142,
    key: "F#m",
    likes: 964,
    plays: 14650,
    reposts: 145,
    comments: 39,
    forks: 67,
    duration: "2:21",
    cover: "/images/pack-prism.jpg",
    seed: 23,
  },
  {
    id: "trk-5",
    title: "Kinetic Echo (Mastered)",
    artist: "Sora Lind",
    handle: "@soralind",
    genre: "Electronic",
    bpm: 124,
    key: "Eb",
    likes: 1510,
    plays: 22100,
    reposts: 280,
    comments: 63,
    forks: 109,
    duration: "4:05",
    cover: "/images/pack-emerald.jpg",
    seed: 27,
    verified: true,
  },
  {
    id: "trk-6",
    title: "Late Night Studio Jam",
    artist: "Vex Lab",
    handle: "@vexlab",
    genre: "Drill",
    bpm: 144,
    key: "Gm",
    likes: 882,
    plays: 12800,
    reposts: 119,
    comments: 28,
    forks: 54,
    duration: "2:36",
    cover: "/images/creator-session.jpg",
    seed: 31,
  },
];

export function generateExploreTracks(totalCount: number): ExploreTrack[] {
  if (totalCount <= BASE_EXPLORE_TRACKS.length) {
    return BASE_EXPLORE_TRACKS.slice(0, totalCount);
  }
  const result: ExploreTrack[] = [...BASE_EXPLORE_TRACKS];
  const titles = ["Midnight Signal", "Subharmonic", "Analog Drift", "Zero Latency", "Cobalt Echo", "Velocity", "Afterglow", "Vinyl Cut"];
  const artists = ["Avery Sol", "Juno Beats", "Tarek M", "Lina Wave", "Studio K9", "Echoform", "Riven Audio", "Mako Synth"];

  for (let i = BASE_EXPLORE_TRACKS.length; i < totalCount; i++) {
    const artist = artists[i % artists.length];
    result.push({
      id: `trk-${i + 1}`,
      title: `${titles[i % titles.length]} Vol. ${Math.floor(i / 8) + 1}`,
      artist,
      handle: `@${artist.toLowerCase().replace(/\s+/g, "_")}`,
      genre: GENRES[i % GENRES.length],
      bpm: 84 + ((i * 11) % 68),
      key: KEYS[i % KEYS.length],
      likes: 120 + ((i * 37) % 1900),
      plays: 1500 + ((i * 421) % 35000),
      reposts: 18 + ((i * 13) % 320),
      comments: 4 + ((i * 7) % 90),
      forks: 6 + ((i * 9) % 180),
      duration: `${2 + (i % 3)}:${String((i * 17) % 60).padStart(2, "0")}`,
      cover: COVERS[i % COVERS.length],
      seed: i + 10,
      verified: i % 4 === 0,
    });
  }
  return result;
}

export const CREATOR_REVIEWS = [
  {
    quote: "Finally a browser DAW that doesn’t lock EQ, mastering, or stems behind a $15/month paywall. I sketched an entire EP in one weekend.",
    author: "Devon Brooks",
    source: "Independent Producer",
  },
  {
    quote: "Forking a drum loop straight from the Explore feed into the multitrack timeline and laying down bass took 30 seconds.",
    author: "Nadia Chen",
    source: "Vocalist & Songwriter",
  },
  {
    quote: "Exporting clean WAV bounces right out of the browser with zero setup is huge when I’m traveling without my studio rig.",
    author: "Tomasz K.",
    source: "Beatmaker",
  },
  {
    quote: "We ran 64 tracks through the Studio stress bench and the timeline stayed responsive on a standard laptop.",
    author: "Sora Lind",
    source: "Audio Engineer",
  },
];
