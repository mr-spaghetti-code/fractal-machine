// Starting points and linear-light gradients from Fractal Machine.
struct Preset {
    let name: String
    let family, palette: Int
    let phase, x, y, zoom, speed, warp, symmetry, angle: Float
    let glow, exposure, lift, yaw, pitch, splat, fold: Float
}

let originals: [Preset] = [
    Preset(name: "Helix Bloom", family: 3, palette: 0, phase: 2, x: 0, y: 0, zoom: 1.14, speed: 0.8, warp: 0.42, symmetry: 1, angle: -24, glow: 28, exposure: 100, lift: 0, yaw: 0, pitch: 0, splat: 0, fold: 1),
    Preset(name: "Cryosphere", family: 13, palette: 1, phase: 4, x: 0, y: 0, zoom: 1.08, speed: 1, warp: 0.32, symmetry: 1, angle: 0, glow: 22, exposure: 100, lift: 88, yaw: -27, pitch: 22, splat: 2.8, fold: 1),
    Preset(name: "Solar Flare", family: 8, palette: 2, phase: 0, x: 0, y: 0, zoom: 1.08, speed: 1, warp: 0.66, symmetry: 1, angle: -16, glow: 36, exposure: 100, lift: 0, yaw: 0, pitch: 0, splat: 0, fold: 1),
    Preset(name: "Amethyst", family: 6, palette: 3, phase: 0, x: 0, y: 0, zoom: 0.86, speed: 1, warp: 0.27, symmetry: 5, angle: 28, glow: 22, exposure: 100, lift: 0, yaw: 0, pitch: 0, splat: 0, fold: 1),
    Preset(name: "Tidal Silk", family: 5, palette: 4, phase: 0, x: 0, y: 0, zoom: 1.08, speed: 1, warp: 0.55, symmetry: 1, angle: -21, glow: 22, exposure: 100, lift: 0, yaw: 0, pitch: 0, splat: 0, fold: 1),
    Preset(name: "Star Forge", family: 10, palette: 5, phase: 6, x: 0, y: 0, zoom: 1, speed: 1, warp: -0.12, symmetry: 4, angle: 13, glow: 22, exposure: 76, lift: 0, yaw: 0, pitch: 0, splat: 0, fold: 1),
    Preset(name: "Interstellar", family: 1, palette: 6, phase: 0, x: 0, y: 0, zoom: 1.52, speed: 1, warp: 0, symmetry: 1, angle: 0, glow: 22, exposure: 100, lift: 68, yaw: 0, pitch: -32, splat: 0, fold: 1),
    Preset(name: "Night Orchid", family: 9, palette: 7, phase: 8, x: 0, y: -0.14, zoom: 1, speed: 1, warp: 0.69, symmetry: 1, angle: 28, glow: 22, exposure: 100, lift: 0, yaw: 0, pitch: 0, splat: 0, fold: 1),
    Preset(name: "Aftershock", family: 14, palette: 8, phase: 0, x: 0, y: 0, zoom: 1.3, speed: 1, warp: 0, symmetry: 1, angle: 0, glow: 22, exposure: 100, lift: 100, yaw: -18, pitch: 21, splat: 2.6, fold: 1),
    Preset(name: "Red Giant", family: 12, palette: 9, phase: 0, x: 0, y: 0, zoom: 1.13, speed: 1, warp: 0.24, symmetry: 1, angle: 0, glow: 22, exposure: 100, lift: 0, yaw: 0, pitch: 0, splat: 0, fold: 1),
    Preset(name: "Specter", family: 2, palette: 10, phase: 0, x: 0, y: 0, zoom: 1.11, speed: 1, warp: 0.87, symmetry: 1, angle: 0, glow: 22, exposure: 100, lift: 31, yaw: 0, pitch: 30, splat: 0, fold: 1),
    Preset(name: "Spore", family: 4, palette: 11, phase: 2, x: 0, y: -0.25, zoom: 1.19, speed: 1, warp: 0, symmetry: 1, angle: 0, glow: 22, exposure: 100, lift: 0, yaw: 0, pitch: 0, splat: 0, fold: 1),
    Preset(name: "Wormhole", family: 11, palette: 0, phase: 0, x: 0, y: 0, zoom: 0.87, speed: 1, warp: 0.23, symmetry: 1, angle: 0, glow: 22, exposure: 162, lift: 0, yaw: 0, pitch: 0, splat: 0, fold: 1),
    Preset(name: "Binary", family: 7, palette: 1, phase: 0, x: 0, y: 0, zoom: 1.34, speed: 1, warp: 0.91, symmetry: 1, angle: 0, glow: 22, exposure: 100, lift: 36, yaw: 0, pitch: 0, splat: 1.7, fold: 1),
    Preset(name: "Ember", family: 0, palette: 2, phase: 0, x: 0, y: -0.2, zoom: 1.03, speed: 1, warp: 0, symmetry: 1, angle: -40, glow: 22, exposure: 100, lift: 0, yaw: 0, pitch: 0, splat: 0, fold: 1),
    Preset(name: "Dusk", family: 15, palette: 3, phase: 7, x: -0.26, y: 0, zoom: 0.96, speed: 1, warp: 0, symmetry: 1, angle: 0, glow: 22, exposure: 100, lift: 100, yaw: 0, pitch: 0, splat: 4.3, fold: 1),
    Preset(name: "Eden", family: 9, palette: 4, phase: 3, x: 0, y: 0, zoom: 1.11, speed: 1, warp: 0, symmetry: 1, angle: 15, glow: 22, exposure: 100, lift: 0, yaw: 0, pitch: 0, splat: 0, fold: 7),
    Preset(name: "Sun Disk", family: 13, palette: 5, phase: 9, x: 0, y: 0, zoom: 1.27, speed: 1, warp: 1.23, symmetry: 1, angle: 0, glow: 22, exposure: 100, lift: 94, yaw: 0, pitch: 73, splat: 1.9, fold: 1),
    Preset(name: "Neon Drift", family: 3, palette: 6, phase: 4, x: 0, y: 0, zoom: 1, speed: 1, warp: -0.7, symmetry: 1, angle: 20, glow: 22, exposure: 100, lift: 78, yaw: 26, pitch: 55, splat: 0, fold: 1),
    Preset(name: "Satellite", family: 12, palette: 7, phase: 0, x: 0, y: 0, zoom: 0.86, speed: 1, warp: -0.58, symmetry: 3, angle: 0, glow: 22, exposure: 100, lift: 0, yaw: 0, pitch: 0, splat: 0, fold: 1),
    Preset(name: "Delirium", family: 10, palette: 8, phase: 0, x: 0, y: 0, zoom: 1.25, speed: 1, warp: 1.05, symmetry: 1, angle: 27, glow: 22, exposure: 100, lift: 90, yaw: 28, pitch: 19, splat: 0, fold: 1),
    Preset(name: "Lava Lamp", family: 4, palette: 9, phase: 4, x: 0, y: 0, zoom: 1, speed: 1, warp: 1.04, symmetry: 3, angle: 0, glow: 22, exposure: 100, lift: 100, yaw: 32, pitch: 0, splat: 2, fold: 1),
    Preset(name: "Chrysalis", family: 8, palette: 10, phase: 3, x: 0, y: 0, zoom: 1, speed: 1, warp: -0.38, symmetry: 2, angle: 0, glow: 22, exposure: 100, lift: 0, yaw: 0, pitch: 0, splat: 0, fold: 1),
    Preset(name: "Photon", family: 14, palette: 11, phase: 0, x: 0, y: 0, zoom: 1.4, speed: 1, warp: 0, symmetry: 1, angle: 0, glow: 22, exposure: 100, lift: 87, yaw: -43, pitch: 0, splat: 3.7, fold: 5),
    Preset(name: "Opaline", family: 16, palette: 3, phase: 9, x: 0, y: 0, zoom: 1.27, speed: 1, warp: 1.17, symmetry: 4, angle: -24, glow: 22, exposure: 72, lift: 0, yaw: 0, pitch: 0, splat: 0, fold: 1),
    Preset(name: "Gold Thread", family: 17, palette: 6, phase: 6, x: 0, y: 0, zoom: 0.93, speed: 1, warp: -0.55, symmetry: 1, angle: -18, glow: 22, exposure: 100, lift: 85, yaw: 21, pitch: 19, splat: 2.4, fold: 1),
    Preset(name: "Light Leak", family: 18, palette: 0, phase: 2, x: 0, y: 0, zoom: 1.03, speed: 1, warp: -0.59, symmetry: 1, angle: 11, glow: 22, exposure: 100, lift: 72, yaw: -9, pitch: -22, splat: 0, fold: 1),
    Preset(name: "Monolith", family: 19, palette: 8, phase: -1, x: 0, y: 0, zoom: 0.92, speed: 1, warp: -0.4, symmetry: 1, angle: 17, glow: 22, exposure: 100, lift: 97, yaw: 16, pitch: 14, splat: 0, fold: 1),
    Preset(name: "Fiddlehead", family: 20, palette: 4, phase: 1, x: 0, y: 0, zoom: 1.14, speed: 1, warp: 0.97, symmetry: 1, angle: -5, glow: 22, exposure: 100, lift: 40, yaw: 22, pitch: 17, splat: 1.5, fold: 1),
    Preset(name: "Redshift", family: 21, palette: 2, phase: 1, x: -0.23, y: -0.14, zoom: 1.54, speed: 1, warp: 0.12, symmetry: 1, angle: 18, glow: 22, exposure: 100, lift: 71, yaw: -17, pitch: 31, splat: 0, fold: 1),
]

let gradients: [[SIMD4<Float>]] = [
    [SIMD4(0.14, 1.12, 2, 0), SIMD4(0.16, 0.135, 1.79, 0), SIMD4(0.63, 0.026, 0.84, 0), SIMD4(2.1, 0.157, 0.063, 0), SIMD4(2.7, 1.48, 0.54, 0)],
    [SIMD4(0.0156, 0, 0.35294, 0), SIMD4(0.00716, 0.22645, 1.04839, 0), SIMD4(0, 0.8735, 1.04, 0), SIMD4(0.68351, 1.5, 1.2933, 0), SIMD4(1.99622, 2.2, 2.18707, 0)],
    [SIMD4(0.16943, 0.00084, 0.27716, 0), SIMD4(0.92514, 0.00839, 0.10525, 0), SIMD4(1.04, 0.19313, 0.01635, 0), SIMD4(1.5, 0.88959, 0.02813, 0), SIMD4(2.2, 2.05919, 1.114, 0)],
    [SIMD4(0.03948, 0.0013, 0.28887, 0), SIMD4(0.26126, 0.05969, 1.08, 0), SIMD4(0.73325, 0.11281, 1.04, 0), SIMD4(1.5, 0.48423, 1.10503, 0), SIMD4(2.2, 1.84778, 1.84778, 0)],
    [SIMD4(0.00046, 0.03073, 0.21306, 0), SIMD4(0.02197, 0.25731, 0.3886, 0), SIMD4(0.00026, 0.88507, 0.43674, 0), SIMD4(0.91941, 1.4561, 0.19304, 0), SIMD4(2.18707, 2.2, 1.60904, 0)],
    [SIMD4(0.15724, 0.03356, 0.0929, 0), SIMD4(0.55703, 0.26921, 0.04801, 0), SIMD4(1.04, 0.50723, 0.06461, 0), SIMD4(1.5, 1.24324, 0.69714, 0), SIMD4(2.2, 2.2, 2.16129, 0)],
    [SIMD4(0.07533, 0.00046, 0.46879, 0), SIMD4(0.0393, 0.23404, 0.99847, 0), SIMD4(0.01635, 0.8448, 0.92596, 0), SIMD4(1.49119, 0.97237, 0.15437, 0), SIMD4(2.2, 2.04655, 1.75097, 0)],
    [SIMD4(0.01788, 0.00046, 0.2599, 0), SIMD4(0.12327, 0.04801, 1.061, 0), SIMD4(0.18619, 0.16258, 1.02779, 0), SIMD4(0.72465, 0.5714, 1.5, 0), SIMD4(2.11004, 1.94632, 2.2, 0)],
    [SIMD4(0.66, 0.06792, 0.19211, 0), SIMD4(1.07365, 0.11414, 0.0646, 0), SIMD4(1.04, 0.40507, 0.40507, 0), SIMD4(0.25376, 1.12101, 1.5, 0), SIMD4(0.13159, 2.2, 1.97122, 0)],
    [SIMD4(0.01906, 0.00238, 0.09493, 0), SIMD4(0.32708, 0.00138, 0.07479, 0), SIMD4(1.04, 0.0195, 0.0195, 0), SIMD4(1.5, 0.15852, 0.09319, 0), SIMD4(2.2, 1.98371, 1.28305, 0)],
    [SIMD4(0.02798, 0.03213, 0.06432, 0), SIMD4(0.31017, 0.33997, 0.43934, 0), SIMD4(0.70619, 0.76064, 0.93775, 0), SIMD4(1.37818, 1.42997, 1.5, 0), SIMD4(2.2, 2.2, 2.2, 0)],
    [SIMD4(0.00084, 0.08889, 0.12035, 0), SIMD4(0.0393, 0.44406, 0.13899, 0), SIMD4(0.4552, 0.8735, 0.06952, 0), SIMD4(1.48239, 1.35253, 0.1225, 0), SIMD4(2.2, 2.17417, 1.86001, 0)],
]
