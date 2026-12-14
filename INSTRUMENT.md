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

Raising **Splat size** draws an anisotropic Gaussian footprint in the point sprite. For the Hopf family the major axis follows a finite difference along the fiber. Other families use a secant from the last iteration, transported approximately through swirl and camera projection. Projected depth adjusts size and energy. Normalization compensates for the change in footprint area.

This is an additive model of glowing matter. There is no learned scene, depth sorting or opaque surface reconstruction. The camera sees contributions from both sides of a cloud. That choice makes paths crossing each other part of the picture.

## Morphing without losing the filaments

The same particle ID selects a paired trajectory on both decks. Each side consumes the same sequence of branch samples inside the 16-step orbit. A separate hash sets the time at which each particle starts its move. Given crossfader position t, use

```text
s = 0.64 * hash(id)
u = smoothstep(s, s + 0.36, t)
P = (1 - u) * A + u * B
```

A radius-dependent rotation bends the flight path. Its amplitude is proportional to sin(πt), so it disappears at both ends. A second radial displacement depends on sin(πu). Some particles hold the first structure as others arrive at the second. This preserves recognizable detail through the midpoint better than moving the entire population in unison in the tested scenes.

The correspondence couples random addresses. It does not solve for the shortest transport. Screen, Add, Difference and Dissolve work in image space. Morph falls back to a dissolve when either source contains local media.

## How to push the idea further

- **Choose correspondences by shape.** Build a small bank of representative trajectory clusters per scene. Match clusters once when cueing using position, tangent, density and color. Compare midpoint edge contrast, travel distance and the worst frame time against the current shared-address morph.
- **Propagate covariance through the recurrence.** Carry a bounded low-rank approximation of the local covariance through each Jacobian. Test whether it keeps a thin filament coherent at extreme zoom without increasing sample count. The current shader follows a single direction.
- **Play time in reverse with a physical gesture.** Store phase and modulation as beat-indexed curves. Let a two-finger twist scrub a phrase, then release to rejoin the transport on the next downbeat. The existing eight-beat gesture buffer is a starting point.
