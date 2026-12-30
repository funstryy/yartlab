# YartLab studio — next actions

Work from top to bottom. A checked box means the stated result was verified. The feature checklist below describes the target, including features already partly implemented.

## P0 — Complete the BandLab project workflow

- [ ] **Start here.** Record the reference flow from Library → Import from BandLab and File → Import from BandLab. Document the helper setup, song picker, transfer, cancellation and retry states. Use an authorized test account and an original test song.
- [ ] Finish the browser helper handoff. Open BandLab, select one song and transfer it directly into YartLab. Verify that unrelated windows and origins cannot send projects. Keep sign-in on BandLab and preserve local ZIP import as a fallback.
- [ ] Test a real multi-song archive. Choose one song and compare track names, tempo, meter, region starts, sample offsets, loops, fades, MIDI timing and mix levels with the original. Fix each mismatch and add a synthetic regression fixture to `scripts/test-bandlab.mjs`.
- [ ] Compare imported instrument patches, effects, preset parameters and bypass states. List missing media and unsupported settings before import. Allow cancellation without changing the open project.
- [ ] Save, reload, export JSON, reimport in a fresh browser profile and render WAV. Confirm that all audio, MIDI and sampler pads survive and that the original session is unchanged.

Direct transfer needs an authorized signed-in BandLab session for verification. Continue with fixtures and the independent tasks below when that session is unavailable.

## P1 — Match the workspace and audio behavior

- [ ] Compare screenshots at 1440×900, 1092×820, 1092×630 and 390×844. Check Library, New project, arrangement, In Tune and each dock tab. Verify the compact transition by resizing in Safari and Chrome. Fix clipping, alignment and unreachable controls.
- [ ] Exercise every File, Edit, Track, Tools, Help and Settings action. Finish the missing Add track choices listed below. Verify that each creates the correct track or opens a working picker.
- [ ] Check transport, tuner, snap, loop handles, Fit, track menus and dock status readouts against the reference. Verify actual sample rate and latency, keyboard shortcuts and touch gestures.
- [ ] Schedule notes and drums against the audio clock. Test seek, pause, loop boundaries, tempo changes and 3/4, 4/4 and 6/8 playback. Compare event positions with the rendered WAV and check for doubled or skipped notes.
- [ ] Test recording on an armed track with a real microphone. Verify input selection, denied permission, count-in, monitoring, waveform placement and reload. Finish live pitch correction and compare long vocal takes with playback and export.
- [ ] Complete effect preset saving, chain blend, sidechain routing and mixer return buses. Verify that bypass, solo, mute, pan, faders and sends affect both live audio and the exported mix.
- [ ] Verify mastering presets, intensity, EQ, width and loudness against a fixed test signal. Connect meters and spectrum to the audio output and confirm bypass restores the original signal.

## P2 — Finish instrument and editor workflows

- [ ] Check instrument sustain, Smart keys, chords, velocity, detune and arpeggio timing at two tempos. Test typing shortcuts while editing text and after switching tracks.
- [ ] Finish drum kit selection, lane sounds, pattern lengths and velocity. Add two different patterns to the arrangement and verify their order, swing and sound after reload.
- [ ] Test sampler recording, slicing, choke groups and Hold, One-shot and Loop modes. Resolve the built-in pad editing limitations and verify saved edits after reload.
- [ ] Edit MIDI beyond bar one, including drag, resize, quantize, transpose and undo. Split, trim, duplicate and fade audio clips. Compare the edit positions after save and export.

## Release checks for every major update

- [ ] `npm run lint`, `npm run typecheck`, and `npm run build` pass with 0 errors
- [ ] Zero broken network requests (no calls to removed auth/collab/Supabase endpoints)
- [ ] Zero console errors when creating tracks, opening piano roll, switching panels, applying effects, and playing/exporting
- [ ] Every visible button wired and functional (no dead UI controls)
- [ ] Side-by-side visual verification at desktop (`1440×900`) and mobile (`390×844`)
- [ ] Run `node --experimental-strip-types scripts/test-bandlab.mjs` and repeat the ZIP-to-WAV browser test. Confirm a test impulse placed at 1.000 s renders at 1.000 s.
- [ ] Push the tested commit, confirm Vercel serves it at [yartlab.online](https://yartlab.online) and repeat the changed workflows on production. Record the commit, browser, viewport and results.

## Verified baseline at `fb6c4a7`

- [x] Production Chrome imported a synthetic song ZIP, played it and exported a WAV with the test impulse at 1.000 s.
- [x] Browser checks opened the instrument and piano roll, applied EQ and exercised Normalize and Reverse on an imported sampler pad.
- [x] `npm run check` passed with eight lint warnings and zero errors.
- [x] Centralize the studio and library branding in `src/config/brand.ts` and use the supplied YartLab logo (`public/images/yartlabs.webp`)
- [x] Studio and Library omit the reference app’s social links (Discord, Instagram, Ko-fi) and bottom ad banner
- [x] Replace legacy BandLab login proxy with local song ZIP and stem import
- [x] Remove all authentication (login, sign-up, account/profile modals, auth-gated routes, Supabase calls)
- [x] Remove all multiplayer/collab features (collab link generation, live session syncing, collaborator UI panels, presence, live-rec broadcast)
- [x] Boot directly into the active studio workspace at `/` (with local Library accessible from the top menu)

## Feature checklist for comparison

### Workspace and controls

- Top menu bar: `[DAW_NAME]` logo/title, `File / Edit / Track / Tools / Help / Library / Settings`, editable project title, `Last saved`, `Save`, `Export`
- Transport bar: Undo/Redo, Delete, Metronome + count-in, BPM, Time Signature, Key selector, Play / Return to start / Record / Loop toggle, `Bar.Beat.Tick` & timecode readout, Tuner, Mastering toggle, Master volume slider + dB readout
- Arrangement timeline: 128-bar grid, draggable loop region start/end handles, magnet snap (`Auto` / grid divisions), zoom slider + `Fit`, click-to-seek, drag & right-edge-resize audio/MIDI clips with waveform peaks, drag-and-drop audio import
- Track headers: track number/icon/name, `M` (Mute), `S` (Solo), track menu `...`, `+ Fx` / `Fx N` badge, Record Arm button, Instrument/Pad icon, Volume slider + dB, Pan rotary knob (`L`/`R`)
- Add Track menu (all 10 options functional): Voice, Instrument, Drum machine, Drum kits, Sampler, Guitar or bass, Real instrument, Import audio or MIDI, Sounds, Master track
- Bottom dock tabs & status bar: context-sensitive first tab (`Instrument` / `Drum machine` / `Sampler` / `In Tune`), `Effects`, `Note editor` / `Clip editor`, `Mixer`, `Mastering`, plus sample rate / latency / CPU readout, `Notes`, and `Shortcuts`

### Interactive panels
- **Instrument**: 5-octave keyboard (`C1`–`C6`), voice selector, Octave `-`/`+`, Sustain, Smart keys, Chords, Arpeggio, Detune, Velocity slider, FL-style & typing-keyboard play
- **Drum Machine**: 8 drum lanes (`Cymbal`, `Open hat`, `Closed hat`, `Cowbell`, `Clap`, `Snare`, `Mid tom`, `Kick`), 16-step sequencer, Patterns `A`–`H`, kit selector, Starters, Length (`1`/`2`/`4`), Swing, Velocity, Clear, `Add to the song`
- **Sampler**: 4×4 colored pad grid (16 pads) with waveforms & key triggers, pad waveform editor (`Record`, `Import`, `Normalize`, `Reverse`, `Crop`, `Auto`, `Slice`), Volume/Pan/Pitch/Fine/Attack/Release/Tone knobs, Play mode (`Hold` / `One-shot` / `Loop`), choke Group
- **In Tune (Pitch Correction)**: Input meter, `Hear me` monitor, `Count in`, Track gain, style selector, note visualizer, circular intensity dial, Scale selector + 12-note piano toggles, Amount/Flex/Natural/Formant/Transpose knobs, Volume/Pan/Reverb/Delay
- **Effects Rack**: Preset selector + Save/Save as, Chain blend, Track gain, Reverb/Delay sends, horizontal FX module cards with bypass/remove/knobs/blend, `+ Add effect` catalog (EQ, Reverb, Delay, Compressor, Pitch Correction, etc.), Sidechain
- **Note Editor (Piano Roll) & Clip Editor**: Pointer/Pencil tools, velocity, quantize (`1/16`, etc.), transpose (`-12`/`-1`/`+1`/`+12`), Fold, draw/drag/resize/delete MIDI notes, audio clip trim/gain/fade
- **Mixer Console**: Per-track channel strips with FX inserts, Reverb/Delay sends, Pan knob, M/S, vertical fader + peak meter, plus pinned `Reverb`, `Delay`, and `Master` buses
- **Mastering**: Mastering on/off toggle, 8 preset cards (`Even`, `Blaze`, `Glass`, `Reel`, `Natural`, `Screen`, `Orbit`, `Knuckle`), Intensity dial, Lows/Mids/Highs/Width/Loudness knobs, live LUFS & spectrum analyzer

### Audio engine and local projects
- Sample-accurate Web Audio playback scheduler with live Mute/Solo/Volume/Pan updates
- Real-time Web Audio FX chains (EQ, Reverb, Delay, Compression, Pitch Correction) wired into track playback
- Microphone recording (`MediaRecorder` + IndexedDB blob storage) onto armed tracks with waveform peak rendering
- MIDI note & drum step playback synchronized to transport BPM, time signature, and loop region
- [x] Local project Save / Load / Delete (`localStorage` + IndexedDB)
- [x] Project JSON export & import
- [x] Offline WAV mixdown export (`OfflineAudioContext`)
