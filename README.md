# Fractal Machine

An instrument for live projections, audiovisual improvisation and unattended playback. The opening image is already live. Press **M** for the two-deck studio and **?** for the controls.

![Fractal Machine in performance mode](docs/performance.webp)

## Play a first set

1. Click the waveform to hear *Helix*, a 16-bar score at 120 BPM. Draw through the image. Horizontal movement picks pitches, height changes the strike and pressure changes the bend on supported pens.
2. Press **L**. The next stroke starts an eight-beat recording. When it repeats, drag over it to take control. Press **L** again to clear the loop.
3. Use the glyphs or the arrow keys to move between scenes. The center glyph opens the palette. The vertical scales change flow and depth. Shift-drag to turn the cloud, Alt-drag to pan and scroll to zoom. On touchscreens, pinch and twist with two fingers.
4. Turn on **Drift** for continuous playback. Mark two or more favorites in Studio to build a smaller rotation. Drift interval sets how long a scene holds between fades.
5. Press **M**. Select a deck to edit it. Load scenes by clicking a thumbnail or dragging one to a deck. Selecting a deck leaves the live feed alone. Use the crossfader, **C** for a cut, or **Enter** for a timed fade. **T** taps tempo.
6. For a show, use **Output → Open projector window**, move it to the second screen and double-click the image. Leave the control tab visible. **K** blacks out the master. **P** exports a PNG. **H** hides the performance interface. **F** opens the clean canvas full screen.

![Two-deck studio with live output and the scene library](docs/studio.webp)

## Local files and recording

Drop a local image or video on a deck, or open **Media**. A video loops silently. The **Media mix** slider reveals the underlying flame. Zoom, pan, spin, warp, hue, kaleidoscope, RGB split and the touch field act on the local source. Eject media to keep the flame. Cueing another scene also replaces that deck's media.

Drop an audio file to loop it, or choose **Audio** for the score, a microphone, line input or shared tab audio. The audio is analyzed in the browser. Microphone and shared audio do not feed the speakers. Use the **Effects** tab to vary the response per deck. The BPM clock is independent of imported audio. Tap **T** to match a track.

Use **Output** to choose the resolution and optionally include connected audio. Connect it before starting a take. **Rec** starts recording, then stops and downloads the clip. Keep takes within available memory. The browser buffers encoded data until stop and chooses a supported format, normally WebM. Test on the performance device before a long set.

**Settings → MIDI mapping** connects to MIDI control change messages. Choose **Learn controls**, touch a highlighted parameter and move the hardware control. Click **Done** to perform. The channel and CC number map to a particular deck or the crossfader. Multiple devices sending the same channel and CC share the assignment.

## What survives a reload

The browser stores one versioned set with the two flame configurations, mixer settings, tempo, saved scenes, thumbnails, favorites and MIDI assignments. Export it from the folder menu before opening another set or moving computers. The local audio, images, videos, live inputs and gesture loop are session-only. Keep original media with your set. The portable HTML contains the built-in performance, fonts, score and scene library.

The old online gallery, database routes, GIF export and camera tracking have been retired. This build uses no accounts, backend or environment variables. Existing hosted data is untouched. Historical public scene URLs do not restore gallery records in this version.

## Running the source

Use Node 22.18 or later and a current browser with hardware-accelerated WebGL 2 and floating point render targets.

```sh
cd electric-sheep
npm ci
npm run dev
```

| Command inside electric-sheep | Result |
| --- | --- |
| npm test | Preset, persistence, gesture and range checks |
| npm run lint | React and TypeScript lint |
| npm run build | Type check and build static files in dist |
| npm run preview | Serve the production build locally |
| npm run portable | Build a second, self-contained dist/Fractal-Machine.html |

The existing app directory is the Vite project root for Vercel. Build with `npm run build` and publish `dist`. Use HTTPS or localhost for permission-dependent features. A browser can restrict MIDI, capture, local storage and projector windows when opening a local file directly. Performance depends on the GPU, browser, output dimensions and scene.

[See how the flame, splat renderer and morph work](INSTRUMENT.md).

Inspired by Scott Draves' fractal flames and Electric Sheep. *Helix* is an original instrumental generated with ElevenLabs Music for this project. Musical gestures are synthesized live with Web Audio. Type uses Inter, Unbounded and JetBrains Mono. Interface symbols include Lucide icons and procedural polar drawings.
