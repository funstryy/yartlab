# YartLab: remaining work

## Launch blockers
- Create a Supabase project, run `supabase/schema.sql`, enable the Google OAuth provider.
- Set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` in Netlify. Add `<site>/auth/callback` to Supabase redirect URLs.
- Connect this repo to Netlify (`netlify.toml` is ready) and deploy.
- Without Supabase env vars the app runs on a local-only auth fallback.

## Product gaps
- Projects and revisions live in localStorage (`src/lib/projects-store.ts`). Move them to Supabase `projects`.
- Live collab works across tabs (BroadcastChannel). Cross-device sync via Supabase Realtime is untested.
- VST3/AU binaries can't run in a browser. Uploads map to Web Audio emulation wrappers. True support needs WASM/CLAP.
- BandLab preset transfer is heuristic (link slug / chain text / JSON). BandLab has no public API.
- Timeline clip drag and resize.
- Real AutoPitch DSP. It is currently simulated.
- WAV export ignores FX chains and audio clips.
- The stem splitter is simulated.
- Mobile/responsive polish for the Studio.
- Feed and explore content is demo data. Moderation is needed for user posts.

## Polish
- Replace `<img>` with `next/image` (15 lint warnings).
- Add tests and legal/privacy pages.
- Optionally shift remaining cobalt accents to the logo purple.

## Next up: BandLab migration
- **Project import:** a guided "Bring your projects to YartLab" flow. Accepts BandLab project exports (stems, multitrack ZIP, MIDI) with drag-and-drop. Rebuilds tracks, tempo, key and clip positions, then opens the result in the Studio. Shows a per-project report of what imported and what didn't.
- **Account linking:** let users paste or link their BandLab profile URL so YartLab can list their public projects and import them in one click. BandLab has no public API, so this must be built on public pages and user-provided exports. Check BandLab's terms first and degrade to manual export import if linking isn't allowed.
- **Preset carry-over:** import presets together with projects so each track keeps its FX chain.

## Next up: Studio fidelity redesign (high priority)
- **Layout:** rebuild the Studio to match BandLab's layout. That means the top transport bar, a clean track list on the left, a timeline in the center, and the mixer and editor in a single bottom panel. No extra side panels.
- **Remove clutter:** delete the side sound-browser panel that isn't in BandLab. Reduce visible controls to what BandLab shows and move the rest into menus.
- **FX:** replace slider rows with a BandLab-style effects panel. It has a preset list per effect type, and each effect has its own panel with rotary knobs. The plugin list and names must be accurate to BandLab's.
- **Review:** compare against BandLab screenshots section by section before shipping.
