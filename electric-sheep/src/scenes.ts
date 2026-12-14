import { asset } from './assets.ts'
export const palettes = [
  ['Supernova', '#27bdff', '#492aff', '#bb0ed6', '#ff4513', '#ffd784'],
  ['Glacier', '#1500a8', '#095afa', '#00e3ff', '#97ffe7', '#effffe'],
  ['Magma', '#67038f', '#e60a36', '#ff5310', '#ffb412', '#fff4a2'],
  ['Iris', '#270493', '#6325ff', '#ca3aff', '#ff78d0', '#ffe3e3'],
  ['Verdigris', '#022178', '#136281', '#01e58f', '#b8fa41', '#feffcf'],
  ['Tungsten', '#622345', '#a46520', '#ff9e28', '#ffe199', '#fffffc'],
  ['Lagoon', '#3c02cb', '#1c5cf2', '#10deec', '#febf38', '#fff3db'],
  ['Ultraviolet', '#170289', '#3c20fc', '#514afd', '#9d86ff', '#f8ebff'],
  ['Candy', '#ff3870', '#fe3927', '#ff8888', '#4ed2ff', '#27ffed'],
  ['Infrared', '#180646', '#73032b', '#ff1212', '#ff3928', '#ffeeb2'],
  ['Lunar', '#1f2236', '#6f768c', '#c5cfee', '#f1f7ff', '#ffffff'],
  ['Acid', '#034352', '#1c8d41', '#93e32a', '#fdee30', '#fffde4'],
]
export const gradients = palettes.map(([, ...colors]) => 'linear-gradient(90deg,' + colors.join(',') + ')')
const power = [0.66, 1.08, 1.04, 1.5, 2.2]
export const ramps = palettes.map(
  ([, ...colors], i) =>
    new Float32Array(
      i === 0
        ? [0.14, 1.12, 2, 0.16, 0.135, 1.79, 0.63, 0.026, 0.84, 2.1, 0.157, 0.063, 2.7, 1.48, 0.54]
        : colors.flatMap((hex, j) =>
            [1, 3, 5].map((o) => Math.pow(parseInt(hex.slice(o, o + 2), 16) / 255, 1.5) * power[j]),
          ),
    ),
)

export const parameters = {
  speed: ['Speed', -2, 3, 0.01, '×'],
  zoom: ['Zoom', 0.25, 3, 0.01, '×'],
  warp: ['Warp', -1.5, 2, 0.01, ''],
  spin: ['Spin', -90, 90, 1, '°/s'],
  symmetry: ['Symmetry', 1, 12, 1, ''],
  angle: ['Rotation', -180, 180, 1, '°'],
  hue: ['Hue', -180, 180, 1, '°'],
  glow: ['Bloom', 0, 100, 1, '%'],
  exposure: ['Intensity', 0, 200, 1, '%'],
  lift: ['Depth', 0, 100, 1, '%'],
  yaw: ['Orbit', -180, 180, 1, '°'],
  pitch: ['Tilt', -90, 90, 1, '°'],
  splat: ['Splat size', 0, 10, 0.1, ''],
  trails: ['Trails', 0, 100, 1, '%'],
  fold: ['Kaleidoscope', 1, 12, 1, ''],
  shift: ['RGB split', 0, 100, 1, '%'],
  pulse: ['Beat pulse', 0, 100, 1, '%'],
  response: ['Audio gain', 0, 200, 1, '%'],
} as const
export type Param = keyof typeof parameters
export const paramKeys = Object.keys(parameters) as Param[]
export const modes = ['Morph', 'Dissolve', 'Screen', 'Difference', 'Add'] as const
export const forms = [
  'Cyclone',
  'Spiral galaxy',
  'Julia nebula',
  'Double helix',
  'Inversion',
  'Sine veil',
  'Lattice',
  'Binary star',
  'Arc field',
  'Plume',
  'Plasma',
  'Iris',
  'Stardust',
  'Hopf weave',
  'Vortices',
  'Twisted pair',
  'Conformal lace',
  'Torus knot',
  'Caustic veil',
  'Cube sponge',
  'Dendrite',
  'Möbius spiral',
]
export type Scene = Record<Param, number> & {
  id: string
  name: string
  family: number
  palette: number
  seed: number
  phase: number
  x: number
  y: number
  thumb?: string
}
export type Side = 0 | 1
export const sides = [0, 1] as const
function make(name: string, family: number, palette: number, attrs: Partial<Scene> = {}): Scene {
  return {
    id: name.toLowerCase().replaceAll(' ', '-'),
    name,
    family,
    palette,
    seed: 0,
    phase: 0,
    x: 0,
    y: 0,
    zoom: 1,
    speed: 1,
    warp: 0,
    spin: 0,
    symmetry: 1,
    angle: 0,
    hue: 0,
    glow: 22,
    exposure: 100,
    lift: 0,
    yaw: 0,
    pitch: 0,
    splat: 0,
    trails: 14,
    fold: 1,
    shift: 0,
    pulse: 0,
    response: 85,
    ...attrs,
  }
}
export const factory = [
  make('Helix Bloom', 3, 0, { phase: 2, zoom: 1.14, warp: 0.42, angle: -24, speed: 0.8, glow: 28 }),
  make('Cryosphere', 13, 1, {
    lift: 88,
    yaw: -27,
    pitch: 22,
    warp: 0.32,
    phase: 4,
    zoom: 1.08,
    splat: 2.8,
    spin: 6,
  }),
  make('Solar Flare', 8, 2, { zoom: 1.08, warp: 0.66, angle: -16, glow: 36 }),
  make('Amethyst', 6, 3, { warp: 0.27, symmetry: 5, angle: 28, zoom: 0.86, spin: 4 }),
  make('Tidal Silk', 5, 4, { warp: 0.55, zoom: 1.08, angle: -21 }),
  make('Star Forge', 10, 5, { angle: 13, phase: 6, warp: -0.12, symmetry: 4, exposure: 76 }),
  make('Interstellar', 1, 6, { zoom: 1.52, spin: 4, lift: 68, pitch: -32 }),
  make('Night Orchid', 9, 7, { angle: 28, warp: 0.69, y: -0.14, phase: 8 }),
  make('Aftershock', 14, 8, { lift: 100, pitch: 21, yaw: -18, zoom: 1.3, splat: 2.6 }),
  make('Red Giant', 12, 9, { warp: 0.24, zoom: 1.13 }),
  make('Specter', 2, 10, { warp: 0.87, zoom: 1.11, lift: 31, pitch: 30 }),
  make('Spore', 4, 11, { y: -0.25, phase: 2, zoom: 1.19 }),
  make('Wormhole', 11, 0, { warp: 0.23, spin: -8, zoom: 0.87, exposure: 162 }),
  make('Binary', 7, 1, { warp: 0.91, lift: 36, splat: 1.7, zoom: 1.34 }),
  make('Ember', 0, 2, { angle: -40, y: -0.2, zoom: 1.03 }),
  make('Dusk', 15, 3, { lift: 100, phase: 7, splat: 4.3, spin: 6, zoom: 0.96, x: -0.26 }),
  make('Eden', 9, 4, { phase: 3, fold: 7, angle: 15, zoom: 1.11 }),
  make('Sun Disk', 13, 5, { lift: 94, pitch: 73, phase: 9, warp: 1.23, zoom: 1.27, splat: 1.9 }),
  make('Neon Drift', 3, 6, { warp: -0.7, angle: 20, lift: 78, yaw: 26, pitch: 55, phase: 4, shift: 7 }),
  make('Satellite', 12, 7, { symmetry: 3, warp: -0.58, zoom: 0.86, spin: 12 }),
  make('Delirium', 10, 8, { zoom: 1.25, angle: 27, warp: 1.05, lift: 90, pitch: 19, yaw: 28 }),
  make('Lava Lamp', 4, 9, { lift: 100, splat: 2, yaw: 32, warp: 1.04, phase: 4, symmetry: 3 }),
  make('Chrysalis', 8, 10, { warp: -0.38, symmetry: 2, phase: 3 }),
  make('Photon', 14, 11, { lift: 87, yaw: -43, splat: 3.7, zoom: 1.4, fold: 5, shift: 11 }),
  make('Opaline', 16, 3, {
    angle: -24,
    phase: 9,
    warp: 1.17,
    zoom: 1.27,
    symmetry: 4,
    spin: 4,
    exposure: 72,
  }),
  make('Gold Thread', 17, 6, {
    angle: -18,
    phase: 6,
    warp: -0.55,
    lift: 85,
    pitch: 19,
    yaw: 21,
    zoom: 0.93,
    splat: 2.4,
  }),
  make('Light Leak', 18, 0, {
    phase: 2,
    warp: -0.59,
    lift: 72,
    zoom: 1.03,
    pitch: -22,
    yaw: -9,
    angle: 11,
  }),
  make('Monolith', 19, 8, {
    phase: -1,
    angle: 17,
    warp: -0.4,
    zoom: 0.92,
    lift: 97,
    pitch: 14,
    yaw: 16,
    spin: 6,
  }),
  make('Fiddlehead', 20, 4, {
    phase: 1,
    angle: -5,
    warp: 0.97,
    lift: 40,
    pitch: 17,
    yaw: 22,
    zoom: 1.14,
    splat: 1.5,
  }),
  make('Redshift', 21, 2, {
    warp: 0.12,
    zoom: 1.54,
    lift: 71,
    pitch: 31,
    yaw: -17,
    angle: 18,
    phase: 1,
    y: -0.14,
    x: -0.23,
  }),
]
export const thumbOf = (scene: Scene) => scene.thumb || asset('/scenes/' + scene.id + '.webp')
export const clamp = (v: number, min = 0, max = 1) => Math.min(max, Math.max(min, v))
export const adjust = (key: Param, value: number) => {
  const [, min, max, step] = parameters[key]
  return Number((Math.round(clamp(value, min, max) / step) * step).toFixed(2))
}
export function shuffleScene(scene: Scene): Scene {
  const roll = (n: number) => Math.floor(Math.random() * n)
  const family = roll(forms.length)
  return {
    ...scene,
    name: forms[family] + ' ' + String(roll(100)).padStart(2, '0'),
    seed: Math.random() * 30,
    family,
    palette: roll(palettes.length),
    x: 0,
    y: 0,
    zoom: (85 + roll(50)) / 100,
    warp: (roll(240) - 75) / 100,
    angle: roll(360) - 180,
    symmetry: Math.random() < 0.72 ? 1 : 2 + roll(5),
    lift: family > 12 ? 100 : roll(70),
    yaw: roll(90) - 45,
    pitch: roll(90) - 45,
    splat: family > 12 ? 2 + roll(4) : 0,
    hue: 0,
  }
}
