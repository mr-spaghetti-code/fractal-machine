# Fractal Machine

[Open Fractal Machine](https://www.fractalmachine.xyz/) · [Watch the two-minute demo](https://www.fractalmachine.xyz/demo/) · [Read the field guide](https://www.fractalmachine.xyz/guide/) · [Build for Apple TV](apple-tv/)

I built Fractal Machine to bring back something I loved about Scott Draves’ *Electric Sheep* screensaver. You could look away for a minute and come back to an entirely different shape, then watch it slowly turn into something else.

Fractal Machine starts that way, in silence. Leave it running and the controls fade away. Drop in a song and the flames follow the music. Open Studio and you can mix two visual decks, cue a change for the next drop and send the picture to a projector.

[![Helix Bloom in performance mode. Open the two-minute demo.](docs/performance.webp)](https://www.fractalmachine.xyz/demo/)

## Choose a way to play

| Field guide | First steps |
| --- | --- |
| [Watch the flames](https://www.fractalmachine.xyz/guide/) | Open the browser app and let **Evolve** run. Move the pointer or touch the screen to bring the controls back. With reduced motion enabled, press Play to begin. |
| [Electric Sheep alternative](https://www.fractalmachine.xyz/guide/electric-sheep-alternative/) | Pick one of four starting flames and set up a slow, full-screen sequence in your browser. |
| [Visualize a song](https://www.fractalmachine.xyz/guide/music-visualizer/) | Drop in a local track and open **Score** to see the beat, energy and sections. Your files stay on your device. |
| [Perform a live set](https://www.fractalmachine.xyz/guide/live-vj/) | Press **M** for Studio, **O** for a separate controller tab and **?** for shortcuts. |
| [Run it on Apple TV](apple-tv/) | Build the native tvOS app in Xcode. Use the Siri Remote to travel between flames, change the pace or pause. |

## Play a first set in the browser

1. Click the waveform to hear *Helix*, a 16-bar score at 120 BPM. Draw through the image. Horizontal movement picks pitches, height changes the strike and pressure changes the bend on supported pens.
2. Press **L**. The next stroke starts an eight-beat recording. When it repeats, drag over it to take control. Press **L** again to clear the loop.
3. Use the glyphs or the arrow keys to move between scenes. The center glyph opens the palette. The vertical scales change flow and depth. Shift-drag to turn the cloud, Alt-drag to pan and scroll to zoom. On touchscreens, pinch and twist with two fingers.
4. Tap **Evolve** or press **E** to stop or restart continuous evolution. Open the chevron beside Evolve to see the incoming formula and control its motion. Press **D** for the original ordered Drift.
5. Press **M**. Select a deck to edit it. Load scenes by clicking a thumbnail or dragging one to a deck. Selecting a deck leaves the live feed alone. Use the crossfader, **C** for a cut, or **Enter** for a timed fade. **T** taps tempo.
6. Press **O** to move Studio into a controller tab. The original becomes a clean output. Keep it open. Move either tab to another display and double-click the output for full screen. Close the controller or press **O** to reunite them. To keep Studio in front and send a separate feed, use **Output → Open projector window**. **K** blacks out the master. **P** exports a PNG. **H** hides the performance interface. **F** opens the clean canvas full screen.

![Two-deck studio with live output and the scene library](docs/studio.webp)

## Let a flame evolve

**Evolve** works with or without a song. It varies the recurrence, camera, color and speed on smooth paths, grows a new branch on the other deck and morphs continuously. Each run starts from a fresh random path. Two or more favorites within the selected collection restrict the parent pool. **GEN** counts the generations of this run. Save the selected deck in Studio to capture its current variation.

[Open Filaments](https://www.fractalmachine.xyz/?filaments) to start with Filigree. Follow one colored strand through the fold, then watch for the smaller echoes that split off. The chevron beside Evolve opens **Collection**. Choose **Filaments** for the 12 new scenes, **Classic** for the original 30, or **All forms** for both. The choice takes effect on the next generation.

![Filigree, Orrery, Occultation and Arc Fault rendered in Fractal Machine](docs/filaments.webp)

The formula above the Evolve controls names the operations in the incoming flame. A new generation inherits a map from the current one and tries seven possible combinations. Your device samples them at two moments and favors a distinct silhouette that keeps detail in view. Save a scene to preserve its exact formula in the set.

- **Variation** sets the overall amount of change. **Map mutation** scales how strongly the new formula reshapes the next generation. Set Map mutation to zero to keep the selected parents’ equations.
- **Auto zoom** lets the camera pull back in silence. Sustained bass and rising energy bring it closer. Both decks share the motion during a transition. Set Auto zoom to zero to keep manual framing.
- **Beat accents** controls flashes on hits and reflections that last four bars.

In Studio the infinity symbol opens the same controls. Try 8 beats for quick mutations, 16 for live mixing and 64 for a slow installation. Generation lengths vary around that setting in four-beat increments. Evolve runs in Morph mode while active and takes over automatic scene selection. Cue a scene, take the crossfader or turn **Auto scenes** back on to return to the score. Local images and videos stay loaded until you eject them.

For a repeatable sequence, choose **Drift in library order** or use the song map with Variation at zero. Drift interval in Settings adjusts the hold between ordered fades. For a looser performance, give your pinned scenes a little variation. Their names and timing stay fixed while the details change.

## On a phone

Tap the wave to start sound. The chevron next to it opens the synths, mic and file picker. Swipe across the scene glyphs, drag either side scale, pinch to zoom, twist to rotate and double-tap the art to hide or reveal the interface. Tap **Studio** for the **Decks**, **Scenes**, **Score** and **Master FX** panels. The **8 BEATS** control arms a gesture loop. Tap it again to clear the recording. In landscape, the preview and panels sit side by side on wider phones.

A single visible tab works best on phones. Desktop browsers are better for projecting, multiple windows, long recordings and MIDI. Try 540p under Output if a demanding show stutters.

## Score a song

![Score panel with waveform, arrangement, scene assignments and energy](docs/song.webp)

Drop a song or choose **Audio → Local audio file**. It plays immediately while a worker analyzes the full arrangement locally. **Score** displays the waveform, beat ticks, energy and estimated sections. Microphone, line and shared-tab inputs use live analysis. They do not feed the speakers. Live analysis also handles tracks over 20 minutes or 250 MiB and playable files that the offline decoder cannot read.

- **Sync** follows the detected tempo when confidence is high. For ambiguous beats, type a BPM or tap **T** to set the visual clock manually. Neither control changes the playback speed of the song.
- **Auto scenes** chooses the next flame and schedules the transition to land on a musical boundary. Manual cueing, crossfading or Drift hands scene choice back to you. The intensity slider still controls the reaction to sound. Eject both local visual sources to enable automatic cues.
- **Orbit** favors smooth movement, **Prism** brings in reflections on strong phrases and **Echo** holds light through quieter passages. Try a different treatment or favorite two or more scenes to narrow the pool. A pinned scene can appear outside the pool.
- Drag across a file waveform to seek. Tap a section name to select it, assign a scene and use the loop icon to rehearse. Choose **Now** to follow the playhead. Under **Edit map**, jump to a time, split at the playhead, merge into the preceding section or relabel a section. Splits snap to a confident beat grid. A **Build** increases tension and a **Drop** prepares a release in the preceding section. **Restore** returns to the measured boundaries.
- *Helix* starts with a hand-directed, editable four-part arrangement. The four procedural scores run continuously on the audio thread. Try *Slow Glass* at 72 BPM, *Arc Furnace* at 124, *Sidewalk* at 136 or *Deep Station* at 92. Adjust tone and density, then use the shuffle icon to recompose without restarting the clock.

## Play the optics

**Accents** in Master FX controls flashes on hits and the mirror and prism that come in together for four bars. The reflection eases in over two beats, holds one axis and color split for three bars, then fades over two beats. Play *Helix* to see it from 0:16 to 0:24. Performance settings expose the same slider under **Beat accents**. Zero removes these extra flashes and reflections. Lower the Score intensity to reduce the rest of the musical modulation. **Bypass** disables master optics.

Hold **Z** for bloom, **X** for waves, **V** for a folding mirror, **N** for feedback, **J** for spectral dispersion and **G** for lens streaks. Touch the image while holding X or V. The waves originate at your finger and the mirror tilts with the stroke. An eight-beat gesture loop plays the same path back. The six pads under **Master FX** have the same action. Set a sustained floor with their sliders. The segmented meters show combined manual and musical amounts. Bypass removes the optical pass, and Reset FX clears the manual levels.

## Local files and recording

Drop a local image or video on a deck, or open **Media**. A video loops silently. The **Media mix** slider reveals the underlying flame. Zoom, pan, spin, warp, hue, kaleidoscope, RGB split and the touch field act on the local source. Eject media to keep the flame. Cueing another scene also replaces that deck's media.

Use the **Effects** tab to adjust each deck’s audio response. The volume slider changes speaker monitoring. Connected audio is recorded before that slider.

Use **Output** to choose the resolution and optionally include connected audio. Connect it before starting a take. **Rec** starts recording, then stops and downloads the clip. Keep takes within available memory. The browser buffers encoded data until stop and chooses a supported format, normally WebM. Test on the performance device before a long set.

**Settings → MIDI mapping** connects to MIDI control change messages. Choose **Learn controls**, touch a highlighted parameter and move the hardware control. Click **Done** to perform. The channel and CC number map to a particular deck, the crossfader or a master effect. Multiple devices sending the same channel and CC share the assignment.

## What survives a reload

Unattended evolution leaves your last manual deck mix intact on disk. The browser stores one versioned set with the two flame configurations, mixer settings, tempo, saved scenes, thumbnails, favorites, MIDI assignments, song-map edits, cue assignments and master effect levels. Reopen the same local file to recover its map. Matching uses a hash of the name, size and last modified time. Export it from the folder menu before opening another set or moving computers. The local audio, images, videos, live inputs and gesture loop are session-only. Keep original media with your set. The portable HTML contains the built-in performance, fonts, score and scene library.

The old online gallery, database routes, GIF export and camera tracking have been retired. The instrument runs without accounts, a backend or environment variables. Existing hosted data is untouched. Historical public scene URLs do not restore gallery records in this version.

## Google Search

The production build includes the public Search Console verification tag on the homepage when `GOOGLE_SITE_VERIFICATION` is set in Vercel. Keep this setting for ownership checks. The portable file omits the tag. The [sitemap](https://www.fractalmachine.xyz/sitemap.xml) lists the app, demo and four guides.

## Web analytics

The production website uses Google Analytics property `494626249`, web stream `11403057516` and measurement ID `G-2KFWCXS1RE`. The Google tag on the app, demo and guide pages supplies the page view. Each custom event targets the same stream. The site skips the tag when the browser signals Global Privacy Control or Do Not Track. Development, previews, the offline HTML and Apple TV run without the tag.

| Feature | Events | What is measured |
| --- | --- | --- |
| Evolve | `evolve_start`, `evolve_stop`, `evolve_collection`, `evolve_settings` | Automatic or manual start, collection and changes to generation length, variation, map mutation and camera |
| Audio | `audio_source`, `audio_analysis`, `audio_stop` | Successful connections by `source_type` (helix, local_file, procedural, microphone, tab), synth index and mapped or live analysis |
| Capture | `recording_start`, `recording_stop`, `recording_error`, `export_image` | Output height, audio inclusion, duration in seconds and whether the recorder produced data |
| Display | `fullscreen_enter`, `fullscreen_exit`, `clean_view`, `studio_open`, `studio_close`, `controller_open`, `controller_close`, `projector_open`, `projector_close` | Fullscreen surface, clean view and window changes |
| VJ tools | `vj_mix`, `vj_effect`, `vj_media`, `vj_score`, `vj_gesture`, `vj_blackout`, `vj_drift`, `vj_midi_connect`, `vj_midi_map` | Manual transitions and effects, local media type, score edits, loops and MIDI use |
| Library | `scene_save`, `randomize`, `set_import`, `set_export` | Saves, variations and set transfers |

The app groups rapid slider changes and skips automatic scene changes and individual beats. Custom events exclude filenames, scene and set names, device names, recorded content and audio samples.

## Apple TV

The [native Metal app](apple-tv/) runs full screen on tvOS 16 or later. It opens on Helix Bloom the first time, then takes a fresh path through 30 flame families on each new launch. It runs offline and leaves the system screen saver settings alone.

On tvOS 17 or later, hold the center button to let sound in the room shape the flames. Choose a compatible iPhone or iPad through Continuity, or use a connected Bluetooth microphone. The Siri Remote’s own microphone is unavailable to apps. Audio is processed live and never saved.

[![The Apple TV app running in Simulator with the Siri Remote guide visible](docs/apple-tv.webp)](apple-tv/#run-on-your-apple-tv)

## Run the web app locally

Use Node 22.18 or later and a current browser with hardware-accelerated WebGL 2. Floating-point render targets give the best detail. The low-precision fallback reduces highlight range and disables accumulation between frames. The renderer has no WebGPU dependency.

```sh
cd electric-sheep
npm ci
npm run dev
```

| Command inside electric-sheep | Result |
| --- | --- |
| npm test | Flames, saved sets, gesture loops, DSP, scheduling, cue editing and synthesis |
| npm run lint | React and TypeScript lint |
| npm run build | Type check and build static files in dist |
| npm run preview | Serve the production build locally |
| npm run portable | Build a second, self-contained dist/Fractal-Machine.html |

The existing app directory is the Vite project root for Vercel. Build with `npm run build` and publish `dist`. Use HTTPS or localhost for permission-dependent features. A browser can restrict MIDI, capture, local storage and projector windows when opening a local file directly. Performance depends on the GPU, browser, output dimensions and scene.

[See how the flame, splat renderer and morph work](INSTRUMENT.md).

Inspired by Scott Draves' fractal flames and Electric Sheep. *Helix* is an original instrumental generated with ElevenLabs Music for this project. Musical gestures are synthesized live with Web Audio. Type uses Inter, Unbounded and JetBrains Mono. Interface symbols include Lucide icons and procedural polar drawings.
