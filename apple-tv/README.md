# Fractal Machine for Apple TV

A continuously changing light sculpture for tvOS 16 and later. Open it and let it run in silence or let a microphone shape the light. Helix Bloom is the first image on a new installation. Every subsequent cold start takes a different path through the flames.

The app runs full screen, offline, and keeps the display awake while the flames are moving in the foreground. Pausing or leaving the app restores the normal idle timer. It runs as a standalone app. Your Apple TV’s system screen saver settings stay as they are.

## Siri Remote

| Input | What happens |
| --- | --- |
| Click the center | Show or hide the guide. It fades away on its own. |
| Left / right | Travel back or forward through the current sequence. |
| Up / down | Choose Drift, Flow or Surge. The app remembers the pace. |
| Play/Pause | Hold the image or resume from that point. While paused, left and right step between stills. |
| Hold the center for a second | Choose a microphone or stop listening on tvOS 17 or later. |
| Back | Dismiss the guide if visible, then use the regular tvOS navigation. |

With Reduce Motion enabled, the app opens on a still. Press Play to start. Moving between flames with the remote is immediate in that mode.

## Let the room shape the flames

Hold the center button and choose **iPhone or iPad** to use a nearby device as a room mic. Apple’s [Continuity setup](https://developer.apple.com/documentation/avkit/supporting-continuity-camera-in-your-tvos-app) requires a compatible Apple TV 4K (second generation or later) with tvOS 17 or later and a compatible phone or tablet with iOS or iPadOS 17 or later. Accept the prompts on the TV and the nearby device. Try placing it close to the speakers.

Alternatively, pair a compatible Bluetooth headset in Apple TV Settings, then choose **Connected microphone**. [Apple’s tvOS microphone APIs](https://developer.apple.com/videos/play/wwdc2023/10256/) support Continuity and compatible Bluetooth audio devices. The Siri Remote can control capture, but its internal microphone is unavailable to third-party apps.

The camera slowly pulls back to reveal the structure of a flame. Sustained bass and room energy draw it closer. Individual hits change curvature and light, and higher frequencies shift the palette. Sustained energy raises the glow and speeds up evolution. When the room goes quiet the ordinary animation continues. The analyzer measures ten-millisecond windows and passes only four values to the renderer. It never saves audio, records video, sends samples over the internet or plays the microphone back through your speakers.

Hold the center button again to stop. Pausing, leaving the app, or disconnecting the input also stops capture. Each new launch starts with the microphone off. Connecting a microphone from a paused image starts motion.

## Run on your Apple TV

Use a Mac with Xcode and tvOS platform support for your Apple TV’s software version.

1. Open **FractalMachineTV.xcodeproj**. In Xcode Settings, sign in under **Apple Accounts**.
2. Select the **FractalMachineTV** target. In **Signing & Capabilities**, leave automatic signing on and select your team. If the bundle identifier is unavailable, replace it with a unique one for your team.
3. Put the Mac and Apple TV on the same network. On the TV open **Settings → Remotes and Devices → Remote App and Devices**. On the Mac open **Xcode → Window → Devices and Simulators**, select the TV, and follow the pairing prompt.
4. Choose the Apple TV as the run destination and press **⌘R**. Once installed, launch Fractal Machine from the Home Screen. A development install depends on the validity of its signing profile.

See [Apple’s device setup guide](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device) and [running on a device](https://developer.apple.com/documentation/xcode/running-your-app-in-simulator-or-on-a-device).

For a Mac-only preview, select an Apple TV simulator instead. The simulator build is separate from the device build. An unsigned device binary cannot be installed directly on a TV.

## How the artwork works

Each new flame carries three operations and a rule for connecting them. It can pass on a transformation, combine it with an older one or insert it into the orbit itself. Seven candidates compete on the device. The app samples each one at two phases to find distinctive forms with detail inside the frame. Formula generation happens once for each new branch. Each group of 32 generations starts with fresh equations, so the app can reconstruct earlier branches without retaining an entire night in memory.

The camera runs on its own clock. Changing pace or stepping back leaves the slow motion continuous. Pause holds the framing as well as the flame.

A run shuffles 42 starting points across 30 families, including eight families of filaments. Each anchor gets a unique combination of camera, curvature, palette, phase, symmetry and a branch structure that stays fixed while the flame moves. The same random addresses feed both sides of a transition. Groups of 32 particles migrate at different times so detail survives the middle of the morph. Each flame has its own local time, which passes continuously through the handoff. The signed position makes it possible to retrace a sequence with the remote.

Metal draws depth-weighted particles and elongated Gaussian splats into a two-channel floating-point texture. The two channels hold mass and accumulated tint. A pyramid of softened densities supplies the bloom. The renderer adapts its sample budget to GPU timing and limits work in flight. On a simulator without Metal, a lower-resolution CPU renderer uses the same orbit and color functions.

The visual engine needs no network, account, media permissions or audio session. Only the optional room audio mode requests microphone access. The only saved preferences are the chosen pace and whether the first-run guide was shown.

## Verify

On a Mac with the tvOS SDK and an installed Apple TV simulator, run `bash verify.sh`. It checks frame layout, timeline invariants, silence, frequency response and kick detection, builds for Apple TV and Simulator, launches the app, and captures the UI and unobstructed artwork in `build/artifacts`. An XCUIRemote test checks the guide, stepping, pace, transport, and the microphone menu. Simulator cannot provide a physical Continuity microphone. Route selection, latency and actual sound capture must be checked on hardware.
