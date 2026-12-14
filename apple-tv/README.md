# Fractal Machine for Apple TV

A silent, continuously changing light sculpture for tvOS 16 and later. Open it and let it run. Helix Bloom is the first image on a new installation. Every subsequent cold start takes a different path through the flames.

The app runs full screen, offline, and keeps the display awake while the flames are moving in the foreground. Pausing or leaving the app restores the normal idle timer. It runs as a standalone app. Your Apple TV’s system screen saver settings stay as they are.

## Siri Remote

| Input | What happens |
| --- | --- |
| Click the center | Show or hide the guide. It fades away on its own. |
| Left / right | Travel back or forward through the current sequence. |
| Up / down | Choose Drift, Flow or Surge. The app remembers the pace. |
| Play/Pause | Hold the image or resume from that point. While paused, left and right step between stills. |
| Back | Dismiss the guide if visible, then use the regular tvOS navigation. |

With Reduce Motion enabled, the app opens on a still. Press Play to start. Moving between flames with the remote is immediate in that mode.

## Run on your Apple TV

Use a Mac with Xcode and tvOS platform support for your Apple TV’s software version.

1. Open **FractalMachineTV.xcodeproj**. In Xcode Settings, sign in under **Apple Accounts**.
2. Select the **FractalMachineTV** target. In **Signing & Capabilities**, leave automatic signing on and select your team. If the bundle identifier is unavailable, replace it with a unique one for your team.
3. Put the Mac and Apple TV on the same network. On the TV open **Settings → Remotes and Devices → Remote App and Devices**. On the Mac open **Xcode → Window → Devices and Simulators**, select the TV, and follow the pairing prompt.
4. Choose the Apple TV as the run destination and press **⌘R**. Once installed, launch Fractal Machine from the Home Screen. A development install depends on the validity of its signing profile.

See [Apple’s device setup guide](https://developer.apple.com/documentation/xcode/enabling-developer-mode-on-a-device) and [running on a device](https://developer.apple.com/documentation/xcode/running-your-app-in-simulator-or-on-a-device).

For a Mac-only preview, select an Apple TV simulator instead. The simulator build is separate from the device build. An unsigned device binary cannot be installed directly on a TV.

## How the artwork works

A run shuffles 30 starting points across 22 orbit families. Each anchor gets a unique combination of camera, curvature, palette, phase and symmetry. The same random addresses feed both sides of a transition. Groups of 32 particles migrate at different times so detail survives the middle of the morph. Each flame has its own local time, which passes continuously through the handoff. The signed position makes it possible to retrace a sequence with the remote.

Metal draws depth-weighted particles and elongated Gaussian splats into a two-channel floating-point texture. The two channels hold mass and accumulated tint. A pyramid of softened densities supplies the bloom. The renderer adapts its sample budget to GPU timing and limits work in flight. On a simulator without Metal, a lower-resolution CPU renderer uses the same orbit and color functions.

No network, account, media permissions or audio session are needed. The only saved preferences are the chosen pace and whether the first-run guide was shown.

## Verify

On a Mac with the tvOS SDK and an installed Apple TV simulator, run `bash verify.sh`. It checks frame layout and timeline invariants, builds for Apple TV and Simulator, launches the app, and captures the UI and unobstructed artwork in `build/artifacts`. The workflow on the Apple TV branch runs the same checks.
