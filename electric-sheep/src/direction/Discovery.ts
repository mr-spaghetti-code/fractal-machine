import { clamp, type Scene } from '../scenes.ts'

// See Discovery.h. One 16-float rule holds three local maps plus their
// connection pattern. A separate eight-float descriptor stays off the GPU.
export const operations = [
  'Kick',
  'Pole',
  'Möbius',
  'Funnel',
  'Square',
  'Vortex',
  'Fold',
  'Joukowski',
  'Twist',
  'Rings',
  'Shear',
  'Sine',
]
export const routes = ['Cascade', 'Fork', 'Recursion', 'Feedback', 'Reflection', 'Splice']

type Search = {
  memory: WebAssembly.Memory
  workspace(): number
  evolve(seed: number, amount: number): void
}
let engine: Search | undefined

export function installSearch(bytes: Uint8Array<ArrayBuffer>) {
  const instance = new WebAssembly.Instance(new WebAssembly.Module(bytes), {
    env: { sinf: Math.sin, cosf: Math.cos, atan2f: Math.atan2, expf: Math.exp },
  })
  engine = instance.exports as unknown as Search
}

const rad = Math.PI / 180
export class Discovery {
  private archive = new Float32Array(24)
  private older: number[] | null = null

  choose(parent: Scene, scene: Scene, seed: number, amount: number) {
    if (!engine || amount === 0) return
    // The synchronous search only touches this private scratch buffer while
    // the other deck is silent. No readback or shader compilation is needed.
    const w = new Float32Array(engine.memory.buffer, engine.workspace(), 96)
    w.fill(0)
    w.set([
      scene.phase,
      scene.warp,
      0.88 * scene.zoom,
      scene.angle * rad,
      scene.lift / 100,
      scene.yaw * rad,
      scene.pitch * rad,
      scene.splat,
      scene.x,
      scene.y,
      scene.seed,
      scene.lineage,
      scene.family,
      scene.symmetry,
      scene.fold,
      0,
    ])
    if (parent.formula) w.set(parent.formula, 16)
    const donor = scene.formula ?? this.older
    if (donor) w.set(donor, 32)
    w.set(this.archive, 48)
    engine.evolve(seed, amount)
    this.older = parent.formula
    this.archive.copyWithin(8, 0, 16)
    this.archive.set(w.subarray(88, 96))
    // Keep tiny descendants legible during a wide pullback. This is a
    // once-per-branch adjustment, never a per-frame automatic crop.
    const framing = 1 + amount * clamp((0.78 - w[92] - w[93]) * 0.65, -0.085, 0.245)
    return { formula: Array.from(w.subarray(72, 88)), framing }
  }
}
