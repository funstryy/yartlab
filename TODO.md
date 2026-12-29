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
- ~~Optionally shift remaining cobalt accents to the logo purple.~~ (Done in `globals.css` and Studio components.)

## Next up: BandLab migration
- **Project import:** a guided "Bring your projects to YartLab" flow. Accepts BandLab project exports (stems, multitrack ZIP, MIDI) with drag-and-drop. Rebuilds tracks, tempo, key and clip positions, then opens the result in the Studio. Shows a per-project report of what imported and what didn't.
- **Account linking:** let users paste or link their BandLab profile URL so YartLab can list their public projects and import them in one click. BandLab has no public API, so this must be built on public pages and user-provided exports. Check BandLab's terms first and degrade to manual export import if linking isn't allowed.
- **Preset carry-over:** import presets together with projects so each track keeps its FX chain.

## Next up: Studio fidelity redesign (high priority)
- **Layout:** rebuild the Studio to match BandLab's layout. That means the top transport bar, a clean track list on the left, a timeline in the center, and the mixer and editor in a single bottom panel. No extra side panels.
- **Remove clutter:** delete the side sound-browser panel that isn't in BandLab. Reduce visible controls to what BandLab shows and move the rest into menus.
- **FX:** replace slider rows with a BandLab-style effects panel. It has a preset list per effect type, and each effect has its own panel with rotary knobs. The plugin list and names must be accurate to BandLab's.
- **Review:** compare against BandLab screenshots section by section before shipping.

## BandLab fidelity reference (from BandLab's public help/blog)
- **Studio layout:** the Mix Editor has the track list on the left with volume, pan, M and S, the timeline in the center, a MIDI editor (piano roll) as a bottom panel, and an effects panel for the selected track.
- **FX presets by track type:** BandLab ships 50+ vocal, 40+ guitar and 20+ bass presets. Each preset is a chain, e.g. Noise Gate, EQ, Compressor, DeEsser, Reverb, Delay.
- **Named effects to match:** ~~Visual EQ, One Knob effects (8), Vocal Verb, Shimmer, Bit Bandit, Clean Limiter, Gater, Shaper, Multi-Band Comp, Voice Cleaner.~~ (Done in `src/lib/plugins-and-presets.ts`.)
- **AutoPitch:** ~~24 effects in 4 categories (Essentials, Hip Hop, Hyperpop, Sci-Fi). The free ones are Classic, Modern Rap, Big Harmony, Duet, Robot and Simulacrum.~~ (Done in `src/components/yart/studio/autopitch-panel.tsx`.)
- **Automation:** ~~an automation lane toggled with the A key, volume/pan/FX breakpoints~~ (interactive SVG breakpoint lane + `A` key + `Auto` button done in `studio-daw.tsx`). MIDI mapping still to do.
- **Removed from our Studio:** the Sounds drawer (not in BandLab). The remaining side drawers (Collab, Plugins) need review.
- **Needed:** real BandLab screenshots, to match spacing, colors and iconography exactly.

## Research notes (BandLab Studio, from their public docs and blog)
- **Layout:** track list on the left (name, volume, pan, M/S). Timeline in the center. Per-track Effects/Instrument panel on the right. MIDI piano roll in the bottom panel, opened by double-clicking a region. There are Mix View and Track View modes, plus an Automation toggle on the timeline (volume, pan, FX params).
- **FX UI:** you click an effect slot, pick from a browser by category, and each effect has its own preset list and knob controls. Presets are per effect type, and effects have a bypass toggle.
- **AutoPitch:** ~~the default view in the instrument panel for vocal tracks. It has 24 vocal effects in 4 categories (Essentials, Hip Hop, Hyperpop, Sci-Fi). Examples: Classic, Modern Rap, Big Harmony, Duet, Robot, Simulacrum.~~ (Done in `autopitch-panel.tsx`. Correction rate dial is 1–100%.)
- **Top transport bar:** undo/redo, rewind/play/stop/record (purple ombre circle instead of red)/loop, bars:beats + mm:ss clock, clickable BPM, time signature (4/4), metronome toggle, Save/Publish.
- **Automation toggle:** button located directly above the track headers and toggled with the `A` key; draws breakpoints for volume, pan, and FX parameters.
- **Bottom-left Fx Effects tab:** opens the FX chain panel with `+ Create New Preset`, `My Presets`, `+ Add Effect`, bypass toggle, reorder, and rotary knobs.
- **9 flagship BandLab effects:** Visual EQ, One Knobs (8: Brighter, Echo, Punchy, Room, Toasty, Bassy, Leveller, Dirty), Vocal Verb, Shimmer, Bit Bandit, Clean Limiter, Gater, Shaper, Multi-Band Comp.
- **Import:** drag-and-drop or an Import Audio/MIDI button. Supported types are WAV/MP3/MIDI/video. Cakewalk can download BandLab projects as track regions, track mixdowns or a project mixdown.
- **Import plan:** accept those stems and MIDI downloads as the YartLab import path. That is the legal and reliable route.

## Next up: Collab redesign (invite by username)
- **Invite flow:** ~~BandLab-style Invite Collaborators dialog~~ (created `src/components/yart/invite-collaborators-modal.tsx` searching `profiles` by handle, choosing `editor`/`viewer`, sending `invites` + `notifications`). Still to do: mount it in Studio/Projects and remove the old room-code drawer.
- **Notifications:** add a notifications bell in the top bar. Invitees get an in-app notification ("X invited you to <project>") with Accept and Decline. Accepting adds the project to their Projects page and opens it in the Studio. Optional email notice later.
- **Backend (Supabase):** *(schema added in `supabase/schema.sql` — run it in Supabase SQL Editor)*
  - ~~Tables: `project_members` (project_id, user_id, role) and `invites` (project_id, from_user, to_user, status).~~
  - ~~A `notifications` table with a Realtime subscription so the bell updates live.~~
  - ~~RLS so only members can read or write a project.~~
  - ~~Usernames must be unique and searchable (extend `profiles`).~~
  - Projects must move off localStorage into Supabase first. This is a prerequisite.
- **In-Studio collab UI:** keep it minimal. It has collaborator avatars in the top bar, a live cursor and a track-colour marker per collaborator, a revision history, and the existing silent live-recording and auto-save sync.
- **Look and feel:** match BandLab's collaborator and invite dialogs and wording where it isn't proprietary. Remove the current drawer's clutter (rooms, join codes).
- **Remove:** room-code and share-link-only joining as the main path.
