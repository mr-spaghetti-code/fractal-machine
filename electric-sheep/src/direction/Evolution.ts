import { adjust, clamp, firstFiber, palettes, type Side, type Scene } from '../scenes.ts'
import { Discovery } from './Discovery.ts'
import type { Signal } from '../music/types.ts'
import type { Automation } from '../show.ts'

export function evolutionPool(library: Scene[], favorites: string[], collection: Automation['collection']) {
  const pool =
    collection === 'all'
      ? library
      : library.filter((scene) =>
          collection === 'filaments' ? scene.family >= firstFiber : scene.family < firstFiber,
        )
  const liked = pool.filter((scene) => favorites.includes(scene.id))
  return liked.length >= 2 ? liked : pool
}

// Cubic B-splines are convex combinations. Both velocity and acceleration
// agree at a knot, and even a very long performance stays in bounds.
function noise(t: number, seed: number) {
  const i = Math.floor(t),
    x = t - i,
    y = 1 - x
  const a = knot(i - 1, seed),
    b = knot(i, seed),
    c = knot(i + 1, seed),
    d = knot(i + 2, seed)
  return (
    (a * y * y * y +
      b * (4 - 6 * x * x + 3 * x * x * x) +
      c * (4 - 6 * y * y + 3 * y * y * y) +
      d * x * x * x) /
    6
  )
}
function knot(i: number, seed: number) {
  let x = Math.imul(i, 0x9e3779b1) ^ seed
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d)
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b)
  return ((x ^ (x >>> 16)) | 0) / 2147483648
}

// Randomness lives in the path, never in the per-frame increments.
export class Evolution {
  private seed: number
  private serial = 0
  private recently: number[] = []
  private discovery = new Discovery()
  private cameraTime = 0
  private camera = 0
  private framing = 0
  private pressure = 0
  private level = 0
  private strength = 0
  private time = 0
  private lanes: [Scene?, Scene?] = []
  private base: [Scene?, Scene?] = []
  private waves = new Float64Array(18)
  constructor(seed = Math.random() * 4294967296) {
    this.seed = seed | 0
  }
  private roll() {
    return 0.5 + 0.5 * knot(++this.serial, this.seed ^ 0x146deff1)
  }
  // Build a new branch entirely on the silent deck. Only inherit parameters
  // that won't accumulate into runaway zoom, spin or clipping.
  breed(live: Scene, pool: readonly Scene[], amount: number, mutation = 1) {
    const roll = () => this.roll()
    // Alternate between ways of filling the frame, not just scene IDs.
    // Operate strictly inside the caller's pool (including favorites).
    const wantsFibers = this.recently.length === 0 ? live.family < firstFiber : roll() < 0.46
    let best = -Infinity
    let target = pool[0] ?? live
    for (const candidate of pool) {
      if (candidate.id === live.id && pool.length > 1) continue
      const age = this.recently.indexOf(candidate.family)
      const match = candidate.family >= firstFiber === wantsFibers
      const rank =
        roll() +
        (match ? 1.15 * amount : 0) -
        (age < 0 ? 0 : 1 - age * 0.14) -
        (candidate.family === live.family ? 1.2 : 0)
      if (rank > best) {
        best = rank
        target = candidate
      }
    }
    this.recently.unshift(live.family)
    this.recently.length = Math.min(this.recently.length, 6)
    const delta = () => amount * (roll() * 2 - 1)
    const shape = target.family
    const fiber = shape >= firstFiber
    const order =
      roll() < amount * (fiber ? 0.06 : 0.19)
        ? roll() < 0.45
          ? 1
          : 2 + Math.floor(roll() * 5)
        : target.symmetry
    const palette =
      roll() < amount * (fiber ? 0.38 : 0.62) ? Math.floor(roll() * palettes.length) : target.palette
    const child: Scene = {
      ...target,
      // These choices stay fixed while the flame is visible. Slow, continuous
      // noise below can then move its folds without changing branch count.
      lineage: roll() < amount ? roll() : target.lineage,
      x: clamp(target.x + 0.29 * delta(), -5, 5),
      y: clamp(target.y + 0.18 * delta(), -5, 5),
      phase: target.phase + 11 * delta(),
      seed: target.seed + 7 * delta(),
      yaw: adjust('yaw', target.yaw + 32 * delta()),
      pitch: adjust('pitch', target.pitch + 27 * delta()),
      lift: adjust('lift', target.lift + delta() * 20 + amount * (shape > 12 ? 5 : 19)),
      warp: adjust('warp', target.warp + 0.41 * delta() + 0.09 * amount * (live.warp - target.warp)),
      speed: adjust('speed', target.speed * (1 + 0.33 * delta())),
      spin: adjust('spin', target.spin * (1 - 0.92 * amount)),
      angle: adjust('angle', target.angle + 18 * delta()),
      zoom: adjust('zoom', target.zoom * Math.exp(delta() * 0.115 - amount * 0.015)),
      glow: adjust('glow', target.glow + 7 * delta()),
      hue: adjust('hue', target.hue + 52 * delta()),
      symmetry: order,
      palette,
    }
    const discovery = this.discovery.choose(live, child, Math.floor(roll() * 4294967296), amount * mutation)
    if (discovery) {
      child.formula = discovery.formula
      child.zoom = adjust('zoom', child.zoom * discovery.framing)
    }
    return child
  }
  duration(period: number) {
    return Math.max(4, Math.round((period * (0.68 + 0.64 * this.roll())) / 4) * 4)
  }
  advance(
    dt: number,
    tempo: number,
    amount: number,
    period: number,
    camera = amount,
    audio?: Signal,
    gain = 1,
  ) {
    // Both decks share one slow lens. Integrate wall time, not beat phase, so
    // tempo edits, section jumps and new maps never reset the framing.
    this.cameraTime += dt
    const t = this.cameraTime
    const power = audio ? gain * clamp(0.64 * audio.energy + 0.23 * audio.bass + 0.32 * audio.build) : 0
    this.level += (power - this.level) * -Math.expm1(-dt / (power > this.level ? 0.86 : 1.85))
    const pull = 0.142 * (Math.cos(0.177 * t) - 1) + 0.086 * (Math.cos(0.093 * t) - 1)
    this.pressure += (this.level - this.pressure) * -Math.expm1(-dt / 1.36)
    this.framing += (camera - this.framing) * -Math.expm1(-dt * 1.8)
    if (!camera && this.framing < 0.0001) this.framing = 0
    this.camera = this.framing * (pull + 0.158 * this.pressure)
    this.strength += (amount - this.strength) * -Math.expm1(-dt * (amount > this.strength ? 1.2 : 1.8))
    if (amount === 0 && this.strength < 0.0001) this.strength = 0
    if (!this.strength) {
      this.waves.fill(0)
      return
    }
    // Integrate time so a tempo edit changes velocity without teleporting.
    this.time += ((dt * clamp(tempo, 45, 190)) / 60) * Math.sqrt(16 / period)
    for (let j = 0; j < this.waves.length; j++) {
      const key = this.seed ^ Math.imul(j + 1, 0x6d2b79f5)
      const t = this.time / (5.3 + ((j * 3.783) % 7))
      this.waves[j] = this.strength * (0.76 * noise(t, key) + 0.24 * noise(2.47 * t, key ^ 0x25a749eb))
    }
  }
  pose(source: Scene, i: Side): Scene {
    if (!this.strength && !this.camera) return source
    if (this.base[i] !== source) {
      this.lanes[i] = { ...source }
      this.base[i] = source
    }
    const result = this.lanes[i]!,
      w = this.waves,
      j = i * 9
    // Seed changes the actual maps in the recurrence, not just the camera.
    const fiber = source.family >= firstFiber
    result.x = clamp(source.x + w[j + 8] * 0.15, -5, 5)
    result.y = clamp(source.y + w[j + 6] * 0.09, -5, 5)
    result.seed = source.seed + w[j] * (fiber ? 0.64 : 1.42)
    result.warp = clamp(source.warp + w[j + 1] * 0.57, -1.5, 2)
    result.zoom = clamp(source.zoom * Math.exp(this.camera + 0.055 * this.framing * w[j + 2]), 0.25, 3)
    result.yaw = clamp(source.yaw + 32 * w[j + 3], -180, 180)
    result.pitch = clamp(source.pitch + 26 * w[j + 4], -90, 90)
    result.lift = clamp(source.lift + this.strength * (source.lift < 40 ? 18 : 0) + w[j + 5] * 25, 0, 100)
    result.hue = clamp(source.hue + 78 * w[j + 6], -180, 180)
    result.speed = clamp(source.speed * (1 + 0.41 * w[j + 7]), -2, 3)
    result.glow = clamp(source.glow + 15 * w[j + 8], 0, 100)
    return result
  }
}
