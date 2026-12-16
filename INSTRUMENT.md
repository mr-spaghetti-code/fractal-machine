# Playing a probability distribution

The instrument keeps the chaos game from Fractal Machine. A pixel gets brighter when many trajectories visit it. The direction a trajectory arrived from, the turns it took and its address in the random sequence can all become playable dimensions.

## Turning a flat crossing into depth

Consider two paths that arrive at the same screen position after opposite turns. A simple extrusion of the image would give both the same height. Instead, take the signed area of each step about the origin and retain a short memory.

```text
delta = clamp(x_old * y_new - y_old * x_new, -1, 1)
z_new = 0.70 * z_old + 0.30 * delta
```

The bound keeps an inversion near a pole from launching a particle arbitrarily far. Turn up **Depth** on Helix Bloom, then shift-drag. The crossings separate under pitch and yaw. For a different experiment, choose Vortices or Twisted pair under **3D**. They rotate coordinates through z and feed them into the next contraction. In these families depth participates in the recurrence itself.

## A flame made of linked circles

Cryosphere and Sun Disk lift the fractal address to a Hopf fiber. Take a complex sample p, draw a phase φ and form a pair of complex numbers on the unit 3-sphere.

```text
(u, v) = exp(i φ) * (p, 1) / sqrt(1 + |p|²)
```

For any fixed p the ratio u/v stays fixed as φ travels around a circle. Distinct base points produce linked circles in the 3-sphere. Rotate in two coordinate planes in four dimensions, then project xyz/(1.34 − w) into three dimensions. The offset softens the projection pole. The resulting image can overlap itself. An ordinary 3D camera gives a second, independent way to turn the weave.

## Drawing particles as light

With **Splat size** at zero, each GPU vertex contributes a point to a two-channel floating-point histogram. One channel accumulates weight and the other accumulates weight times palette position. The ratio gives local color. A logarithmic density curve, neighborhood samples at several scales and controlled history produce fine filaments and bloom.

Raising **Splat size** draws an anisotropic Gaussian footprint in the point sprite. For the Hopf family the major axis follows a finite difference along the fiber. Filaments use an azimuthal axis for the larger splats. Most other families use a secant from the last iteration, transported approximately through swirl and camera projection. Projected depth adjusts size and energy. Normalization compensates for the change in footprint area.

This is an additive model of glowing matter. There is no learned scene, depth sorting or opaque surface reconstruction. The camera sees contributions from both sides of a cloud. That choice makes paths crossing each other part of the picture.

## Morphing without losing the filaments

The same particle ID selects a paired trajectory on both decks. The classical 16-step orbits and the sampled filaments both start from this address. For pairs of filaments the departure time follows the transverse coordinate. Each of the 64 strips bends together, keeping dark space visible during the change. For other pairs a separate hash sets the departure time for each group of 32 particles. Given crossfader position t, use

```text
width = 0.46 for related maps, 0.205 for different families
order = ((strip * 23) mod 64 + 0.5) / 64 for filament pairs, hash(floor(id / 32)) otherwise
s = (1 - width) * order
u = smoothstep(s, s + width, t)
P = (1 - u) * A + u * B
```

Only a fraction of the particles travel at once. The rest preserve the filaments at each end. The projected position receives a small radial correction proportional to u(1 − u) and the squared distance between its two endpoints divided by that squared distance plus 0.55. This limits contraction near the middle. When both endpoints coincide the correction is zero. There is no common rotation. The decks retain their own angular motion.

The floating-point histogram carries its history through the start and finish of a morph. If the two sides have different kaleidoscope orders, each angular pattern develops separately and the two results blend continuously. Screen, Add, Difference and Dissolve work in image space. Morph falls back to a dissolve when either source contains local media.

## A continuously changing instrument

Each run chooses a random seed. For each independent parameter, a hash of that seed and a knot number defines bounded control values. A uniform cubic B-spline combines four neighboring knots. The position, velocity and acceleration agree at the joins. Two layers with different wavelengths prevent all parameters arriving at an extreme together. An integrated musical clock keeps the path continuous through changes in tempo. A local song can loop without rewinding the paths.

The next family is drawn with a penalty for recently seen forms. The new branch inherits a little of the previous warp and takes its camera and exposure reference from the new parent. Parameters are bounded relative to the parent so hours of mutation cannot compound into an invisible point or a completely blown-out field.

## Evolving the equation

Each generated scene stores a small program of three maps. A map has an operation, a local axis, a strength and an eccentricity. For example, a kick applies two successive sinusoidal shears. A Joukowski map combines a complex coordinate with a softened reciprocal. A fold brings the two sides of a curved crease together. The local coordinate axes move continuously.

The connection rule matters as much as the choice of maps.

| Rule | How a sample moves |
| --- | --- |
| Cascade | Apply A, then B, then C. |
| Fork | Apply A and send each address through either B or C. |
| Recursion | Start with A. An address selects up to three contracting returns through B or C. |
| Feedback | Alternate B, A, B with a contribution from the initial result of A at each step. Finish with C. |
| Reflection | Reflect some addresses between B and C after applying A. |
| Splice | Insert A at steps 11 and 14 of the chaos game or into the sheet that generates the secondary filaments. Then apply B and C. |

The search keeps one inherited operation when a parent is available. It replaces a different operation and can borrow a map from a saved scene or an earlier generation. The operators can also trade places. A trial compares seven programs using the same 80 addresses at two phases per program. A 12 by 8 grid measures occupied cells and concentrations. The search penalizes clipping and near-collapse. Quadrant masses, spread, covariance and coverage form a signature for comparison with the last three winners. This is a sample of the attractor, so distant phases can still surprise you.

The search runs on the CPU once per new branch. Its small WebAssembly module and the native C++ code use the same trajectory functions as the two GPU programs. The renderer reads the winning coefficients as uniforms. No pixels need to come back from the GPU and no new shader is compiled on a transition. Imported sets validate the 16 numbers of a formula. Older scenes keep their original maps.

The camera uses two cosines with angular frequencies of 0.177 and 0.093 radians per second. It adds their offsets in log magnification, so a pullback has the same proportion at different manual zoom settings. Audio passes through two smoothing stages before reaching the camera. The web version can use the upcoming build from an analyzed file. The TV version measures the room as it plays. Both keep the beat effects separate from this long movement.

## Six more ways to inhabit space

Opaline iterates three conformal disk maps. Gold Thread carries an iterated triangular cross-section around a 2–3 torus knot and twists it seven times along the way. Light Leak rolls a contracted sinusoidal graph into a strip of shifting caustics. Monolith chooses one of twenty addresses in a cube, using eight corners and twelve edge centers. Fiddlehead chooses between a growing stem and two side branches. Redshift mixes contracting orbits and inversions, then moves the result through a complex fractional linear map. Each shares the same particle and camera pipeline, so even Monolith can turn continuously into a translucent ribbon.

## From a thread to a sheet of light

The Filaments collection samples a two-dimensional distribution. The first coordinate runs along a curve. The second selects a strand and a place across it. Cubing a signed random offset concentrates the light on the center of each strand and leaves a softer halo at the edges. A few strands pass through additional rotations, shears or inversions. When a sheet folds over itself, more samples land on the same pixels and a bright seam appears.

Try following the color through a crossing in **Filigree**. Pigment travels with the strand. In **Orrery**, nested orbits pass through an off-center vortex. In **Occultation**, a family of spirals passes through a fractional linear map and then a radial map. For radius r away from the numerical guard at zero, the new radius is 0.84r + a/r. Its minimum is 2√(0.84a), leaving a circular opening. **Arc Fault** alternates horizontal and vertical kicks. A tiny change in the kick strength changes where the next fold lands.

Each branch inherits a number called `lineage`. It controls discrete choices such as strand count, how many kicks to apply and which lens to use. Evolve chooses it on the silent deck and keeps it still while the continuous parameters move. A saved scene preserves this value. Older sets load with zero, which leaves their original geometry intact.

The renderer spreads 65,536 consecutive addresses over a jittered 1,024 by 64 grid. It varies the return path across successive grids and filters the density and pigment together. Sparse samples receive more smoothing. Dense crossings retain a sharper center.

After editing `points.vert`, the scene catalog or `Discovery.h`, run `npm run sync` from `electric-sheep` with LLVM Clang and wasm-ld on your PATH. Set CXX to the LLVM clang++ binary if necessary. Commit the generated catalog, orbit header and `discovery.wasm`. A normal web build uses the checked-in module. Apple TV builds directly from those files. The native frame layout, camera, filtering and presentation passes remain separate.

## Looking ahead in musical time

During file playback a worker estimates an onset envelope from changes in a 512-point spectrum sampled every 10 milliseconds. It compares energy, bass, onsets and relative spectral content in neighborhoods on either side of candidate phrase boundaries. A sudden rise can send a buildup backwards as far as sixteen beats into the preceding phrase. The audible track and the map share a playhead. A seek resamples the envelopes instead of replaying missed events. The editor can regenerate the buildup and impact curves while preserving the measured energy.

For each phrase the director ranks scenes against the music, the chosen treatment and the last few shots. It then schedules a fade before the boundary, shortening it to leave the previous shot room to breathe. Live input has no future samples. A running onset tracker estimates the pulse on the audio clock, and the director uses changes in energy and timbre plus a phrase timeout. Rhythmic ambiguity is real. The performer can take control at any time.

The four procedural instruments generate samples inside an AudioWorklet. Drum envelopes, chord changes, pitched strikes, swing, feedback delays and section changes all derive from the sample counter. The visuals follow this clock directly. The display can miss a frame without dropping a note.

## Light after the mix

A separate accent detector measures short-term increases in bass and overall energy, note attacks, changes of phrase and musical downbeats. It spaces bursts apart. Mirror and spectral dispersion share a separate four-bar envelope. They ease in and out over two beats at either end and hold their settings for twelve beats in between. The score reserves these windows for drops, peaks and high-energy passages in that order. File playback follows the fractional beat grid even after seeking. Live input waits for a surge or strong downbeat, locks the axis and carries the tempo through short gaps. Orbit, Prism and Echo leave eight, four and twelve clear bars respectively between windows. Exposure builds only where the image contains light. Bright filaments respond strongly while dark space stays dark.

The master shader pipeline sits after both decks. Bright areas descend a five-level pyramid and spread back up for glow. Three horizontal passes make streaks. A pair of reduced-resolution textures carries the preceding image through a rotating, decaying transform. A final pass combines the light, bends the sampling coordinates with the beat and separates overlapping spectral bands. Moving the gesture field changes the mirror plane and the origin of the radial wave. Unused passes are skipped. Blackout bypasses the entire chain.

One WebGL canvas owns the show, including when the controller lives in another tab. A reduced preview travels back to the controller, and a visible window drives animation. The renderer changes trajectory count and internal buffer resolution with hysteresis while keeping the projector and capture dimensions stable.

## How to push the idea further

- **Choose correspondences by shape.** Build a small bank of representative trajectory clusters per scene. Match clusters once when cueing using position, tangent, density and color. Compare midpoint edge contrast, travel distance and the worst frame time against the current shared-address morph.
- **Propagate covariance through the recurrence.** Carry a bounded low-rank approximation of the local covariance through each Jacobian. Test whether it keeps a thin filament coherent at extreme zoom without increasing sample count. The current shader follows a single direction.
- **Play time in reverse with a physical gesture.** Store phase and modulation as beat-indexed curves. Let a two-finger twist scrub a phrase, then release to rejoin the transport on the next downbeat. The existing eight-beat gesture buffer is a starting point.
