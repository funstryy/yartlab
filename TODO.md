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
