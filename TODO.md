# DAW Studio Clone — TODO

## 1. Branding & Cleanup
- [x] Centralize the studio and library branding in `src/config/brand.ts` and use the supplied YartLab logo (`public/images/yartlabs.webp`)
- [x] Studio and Library omit the reference app’s social links (Discord, Instagram, Ko-fi) and bottom ad banner
- [x] Replace legacy BandLab login proxy with local song ZIP and stem import
- [ ] Verify direct transfer from a signed-in BandLab browser session
- [x] Remove all authentication (login, sign-up, account/profile modals, auth-gated routes, Supabase calls)
- [x] Remove all multiplayer/collab features (collab link generation, live session syncing, collaborator UI panels, presence, live-rec broadcast)
- [x] Boot directly into the active studio workspace at `/` (with local Library accessible from the top menu)

## 2. Workspace & UI Parity
- [ ] Top menu bar: `[DAW_NAME]` logo/title, `File / Edit / Track / Tools / Help / Library / Settings`, editable project title, `Last saved`, `Save`, `Export`
- [ ] Transport bar: Undo/Redo, Delete, Metronome + count-in, BPM, Time Signature, Key selector, Play / Return to start / Record / Loop toggle, `Bar.Beat.Tick` & timecode readout, Tuner, Mastering toggle, Master volume slider + dB readout
- [ ] Arrangement timeline: 128-bar grid, draggable loop region start/end handles, magnet snap (`Auto` / grid divisions), zoom slider + `Fit`, click-to-seek, drag & right-edge-resize audio/MIDI clips with waveform peaks, drag-and-drop audio import
- [ ] Track headers: track number/icon/name, `M` (Mute), `S` (Solo), track menu `...`, `+ Fx` / `Fx N` badge, Record Arm button, Instrument/Pad icon, Volume slider + dB, Pan rotary knob (`L`/`R`)
- [ ] Add Track menu (all 10 options functional): Voice, Instrument, Drum machine, Drum kits, Sampler, Guitar or bass, Real instrument, Import audio or MIDI, Sounds, Master track
- [ ] Bottom dock tabs & status bar: context-sensitive first tab (`Instrument` / `Drum machine` / `Sampler` / `In Tune`), `Effects`, `Note editor` / `Clip editor`, `Mixer`, `Mastering`, plus sample rate / latency / CPU readout, `Notes`, and `Shortcuts`

## 3. Interactive Bottom Panels
- [ ] **Instrument**: 5-octave keyboard (`C1`–`C6`), voice selector, Octave `-`/`+`, Sustain, Smart keys, Chords, Arpeggio, Detune, Velocity slider, FL-style & typing-keyboard play
- [ ] **Drum Machine**: 8 drum lanes (`Cymbal`, `Open hat`, `Closed hat`, `Cowbell`, `Clap`, `Snare`, `Mid tom`, `Kick`), 16-step sequencer, Patterns `A`–`H`, kit selector, Starters, Length (`1`/`2`/`4`), Swing, Velocity, Clear, `Add to the song`
- [ ] **Sampler**: 4×4 colored pad grid (16 pads) with waveforms & key triggers, pad waveform editor (`Record`, `Import`, `Normalize`, `Reverse`, `Crop`, `Auto`, `Slice`), Volume/Pan/Pitch/Fine/Attack/Release/Tone knobs, Play mode (`Hold` / `One-shot` / `Loop`), choke Group
- [ ] **In Tune (Pitch Correction)**: Input meter, `Hear me` monitor, `Count in`, Track gain, style selector, note visualizer, circular intensity dial, Scale selector + 12-note piano toggles, Amount/Flex/Natural/Formant/Transpose knobs, Volume/Pan/Reverb/Delay
- [ ] **Effects Rack**: Preset selector + Save/Save as, Chain blend, Track gain, Reverb/Delay sends, horizontal FX module cards with bypass/remove/knobs/blend, `+ Add effect` catalog (EQ, Reverb, Delay, Compressor, Pitch Correction, etc.), Sidechain
- [ ] **Note Editor (Piano Roll) & Clip Editor**: Pointer/Pencil tools, velocity, quantize (`1/16`, etc.), transpose (`-12`/`-1`/`+1`/`+12`), Fold, draw/drag/resize/delete MIDI notes, audio clip trim/gain/fade
- [ ] **Mixer Console**: Per-track channel strips with FX inserts, Reverb/Delay sends, Pan knob, M/S, vertical fader + peak meter, plus pinned `Reverb`, `Delay`, and `Master` buses
- [ ] **Mastering**: Mastering on/off toggle, 8 preset cards (`Even`, `Blaze`, `Glass`, `Reel`, `Natural`, `Screen`, `Orbit`, `Knuckle`), Intensity dial, Lows/Mids/Highs/Width/Loudness knobs, live LUFS & spectrum analyzer

## 4. Audio Engine & Local Project Handling
- [ ] Sample-accurate Web Audio playback scheduler with live Mute/Solo/Volume/Pan updates
- [ ] Real-time Web Audio FX chains (EQ, Reverb, Delay, Compression, Pitch Correction) wired into track playback
- [ ] Microphone recording (`MediaRecorder` + IndexedDB blob storage) onto armed tracks with waveform peak rendering
- [ ] MIDI note & drum step playback synchronized to transport BPM, time signature, and loop region
- [x] Local project Save / Load / Delete (`localStorage` + IndexedDB)
- [x] Project JSON export & import
- [x] Offline WAV mixdown export (`OfflineAudioContext`)

## 5. Verification
- [ ] `npm run lint`, `npm run typecheck`, and `npm run build` pass with 0 errors
- [ ] Zero broken network requests (no calls to removed auth/collab/Supabase endpoints)
- [ ] Zero console errors when creating tracks, opening piano roll, switching panels, applying effects, and playing/exporting
- [ ] Every visible button wired and functional (no dead UI controls)
- [ ] Side-by-side visual verification at desktop (`1440×900`) and mobile (`390×844`)
