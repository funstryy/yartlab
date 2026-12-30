import { BUILTIN_FX_PLUGINS, createModuleInstance, type FxModuleInstance } from "./plugins-and-presets";
import type { DawTrack } from "./projects-store";

type Fields = Record<string, unknown>;

function fields(value: unknown): Fields {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Fields : {};
}

function token(value: unknown) {
  return typeof value === "string" ? value.toLowerCase().replace(/[^a-z0-9]/g, "") : "";
}

// Restrict incoming identifiers to known DSP modules, never user-supplied executable plugins.
const plugins = new Map(BUILTIN_FX_PLUGINS.map(p => [token(p.id), p]));
for (const p of BUILTIN_FX_PLUGINS) {
  for (const label of [p.name, ...p.aliases]) {
    const key = token(label);
    if (key && !plugins.has(key)) plugins.set(key, p);
  }
}
const slugs = new Map([
  ["expgate", "noisegate"], ["threebandeq", "eq3m"], ["bossge7", "graphiceq"],
  ["simplestudioreverb", "studioreverb"], ["reverbhybrid", "studioreverb"],
  ["dimensionb", "chorusensemble"],
]);
const patches = new Map([
  ["piano", "piano"], ["studiopiano", "piano"], ["grandpiano", "piano"],
  ["synth", "synth"], ["analogsynth", "synth"], ["synthlead", "synth"],
  ["bass", "bass"], ["bass808", "bass"], ["808subbass", "bass"], ["subbass", "bass"],
  ["guitar", "guitar"], ["electricguitar", "guitar"], ["cleanelectricguitar", "guitar"],
  ["pad", "pad"], ["warmpad", "pad"],
]);
const colors = new Map([
  ["red", "#ef4444"], ["blue", "#3b82f6"], ["violet", "#a855f7"], ["purple", "#a855f7"],
  ["pink", "#ec4899"], ["green", "#22c55e"], ["yellow", "#eab308"], ["orange", "#f97316"], ["cyan", "#06b6d4"],
]);

function bounded(input: unknown, min: number, max: number, fallback: number) {
  const value = typeof input === "string" && input.trim() ? Number(input) : input;
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value)) : fallback;
}

function effect(value: unknown): FxModuleInstance[] {
  const fx = typeof value === "string" ? { slug: value } as Fields : fields(value);
  const def = [fx.slug, fx.pluginId, fx.id, fx.type, fx.name].map(token)
    .map(key => plugins.get(slugs.get(key) ?? key)).find(Boolean);
  if (!def) return [];

  const source = fx.params ?? fx.parameters ?? fx.settings;
  const parameters = new Map<string, unknown>();
  if (Array.isArray(source)) {
    for (const entry of source) {
      const item = fields(entry);
      parameters.set(token(item.key ?? item.name ?? item.id), item.value);
    }
  } else {
    for (const [key, raw] of Object.entries(fields(source))) {
      parameters.set(token(key), fields(raw).value ?? raw);
    }
  }
  const instance = createModuleInstance(def, crypto.randomUUID());
  instance.enabled = fx.enabled !== false && fx.isEnabled !== false && fx.bypass !== true && fx.isBypassed !== true;
  for (const p of def.params) {
    const raw = parameters.get(token(p.key)) ?? parameters.get(token(p.label));
    instance.params[p.key] = bounded(raw, p.min, p.max, p.defaultValue);
  }
  return [instance];
}

export function bandlabMix(lane: unknown): Partial<DawTrack> {
  const track = fields(lane);
  const instrument = fields(track.instrument);
  const patch = [track.instrumentPatchId, instrument.slug, instrument.name, instrument.id,
    track.instrument, track.instrumentName, track.instrumentId, track.type].map(v => patches.get(token(v))).find(Boolean);
  const color = typeof track.color === "string" && /^#[0-9a-f]{6}$/i.test(track.color)
    ? track.color : colors.get(token(track.colorName));
  const mix: Partial<DawTrack> = {
    volume: bounded(track.volume, 0, 1.5, 1),
    pan: bounded(track.pan, -1, 1, 0),
    muted: (track.isMuted ?? track.muted) === true,
    solo: (track.isSolo ?? track.solo) === true,
  };
  if (patch) mix.instrumentPatchId = patch;
  if (color) mix.color = color;

  const preset = fields(track.effectPreset ?? track.fxPreset ?? track.preset);
  const chain = fields(track.effectChain);
  const modules = [track.effects, track.effectChain, track.fxChain, chain.effects, chain.modules,
    preset.effects, preset.modules, preset.chain].find((v): v is unknown[] => Array.isArray(v) && v.length > 0);
  if (modules) {
    mix.fxChain = modules.slice(0, 64).flatMap(effect);
    if (chain.bypass === true || chain.enabled === false || track.effectsEnabled === false) {
      for (const mod of mix.fxChain) mod.enabled = false;
    }
    const name = preset.name ?? chain.name ?? track.presetName ?? track.effectPresetName;
    if (mix.fxChain.length && typeof name === "string" && name.trim()) mix.activePresetName = name.trim();
  }
  return mix;
}
