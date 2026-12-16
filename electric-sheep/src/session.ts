import { operations, routes } from './direction/Discovery.ts'
import { defaultShow, readShow, type Automation } from './show.ts'
import {
  adjust,
  clamp,
  factory,
  forms,
  modes,
  palettes,
  paramKeys,
  type Scene,
  type Side,
} from './scenes.ts'

export const durations = [1, 2, 4, 8, 16, 32]
export const heights = [540, 720, 1080, 1440, 2160]
export const storageKey = 'fractal-machine:1'
export type Session = {
  version: 1
  name: string
  bpm: number
  beats: number
  deck: [Scene, Scene]
  side: Side
  mix: number
  mode: number
  saved: Scene[]
  favorites: string[]
  height: number
  mappings: Record<string, string>
  cycle: number
  show: Automation
}
export const initial = (): Session => ({
  version: 1,
  name: 'Untitled set',
  bpm: 120,
  beats: 8,
  deck: [factory[0], factory[1]],
  side: 0,
  mix: 0,
  mode: 0,
  saved: [],
  favorites: [],
  height: 720,
  mappings: {},
  cycle: 32,
  show: defaultShow(),
})
function valid(value: unknown): asserts value {
  if (!value) throw Error('Invalid set')
}
function number(v: unknown, lo = -10000, hi = 10000) {
  valid(typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi)
  return v
}
function title(s: string) {
  valid(typeof s === 'string' && s.trim().length && s.length <= 48)
  return s.trim()
}
function parseFormula(value: unknown) {
  if (value === null || value === undefined) return null
  valid(Array.isArray(value) && value.length === 16)
  for (let i = 0; i < 12; i += 4) {
    valid(Number.isInteger(number(value[i], 1, operations.length)))
    number(value[i + 1], -3.15, 3.15)
    number(value[i + 2], 0, 1)
    number(value[i + 3], -1, 1)
  }
  number(value[12], 0, 1)
  valid(Number.isInteger(number(value[13], 0, routes.length - 1)))
  number(value[14], -1, 1)
  number(value[15], -3.15, 3.15)
  return value as number[]
}
function parseScene(s: Scene) {
  valid(s && typeof s.id === 'string' && /^[a-z0-9-]{1,64}$/.test(s.id))
  valid(Number.isInteger(s.palette) && palettes[s.palette] && Number.isInteger(s.family) && forms[s.family])
  const scene: Scene = {
    ...factory[0],
    id: s.id,
    name: title(s.name),
    family: s.family,
    palette: s.palette,
    phase: number(s.phase, -1e9, 1e9),
    seed: number(s.seed),
    formula: parseFormula(s.formula),
    lineage: s.lineage === undefined ? 0 : number(s.lineage, 0, 1),
    x: number(s.x, -5, 5),
    y: number(s.y, -5, 5),
  }
  for (const key of paramKeys) scene[key] = adjust(key, number(s[key]))
  if (s.thumb) {
    valid(
      typeof s.thumb === 'string' &&
        s.thumb.length < 130000 &&
        /^data:image\/(webp|png);base64,[a-z0-9+/=]+$/i.test(s.thumb),
    )
    scene.thumb = s.thumb
  }
  return scene
}
export function parseSession(raw: string): Session {
  valid(raw.length < 12000000)
  const s: Session = JSON.parse(raw)
  valid(s?.version === 1 && Array.isArray(s.deck) && s.deck.length === 2)
  valid(Array.isArray(s.saved) && s.saved.length <= 200 && Array.isArray(s.favorites))
  valid(heights.includes(s.height) && durations.includes(s.beats) && [8, 16, 32, 64, 128].includes(s.cycle))
  valid(Number.isInteger(s.mode) && modes[s.mode] && (s.side === 0 || s.side === 1))
  const saved = s.saved.map(parseScene)
  const ids = new Set([...factory, ...saved].map((s) => s.id))
  valid(ids.size === factory.length + saved.length)
  const mappings: Session['mappings'] = {}
  for (const [key, v] of Object.entries(s.mappings)) {
    valid(
      /^\d+:\d+$/.test(key) &&
        (v === 'mix' ||
          ['bloom', 'ripple', 'mirror', 'echo', 'prism', 'flare'].some((k) => v === 'fx.' + k) ||
          paramKeys.some((k) => v === '0.' + k || v === '1.' + k)),
    )
    mappings[key] = v
  }
  return {
    version: 1,
    name: title(s.name),
    side: s.side,
    mode: s.mode,
    height: s.height,
    beats: s.beats,
    cycle: s.cycle,
    show: readShow(s.show),
    bpm: clamp(number(s.bpm), 40, 240),
    mix: number(s.mix, 0, 1),
    saved,
    mappings,
    deck: [parseScene(s.deck[0]), parseScene(s.deck[1])],
    favorites: s.favorites.filter((id) => ids.has(id)),
  }
}
export function restore() {
  try {
    const raw = localStorage.getItem(storageKey)
    if (raw) return parseSession(raw)
  } catch {
    /* Private mode or an incompatible set. */
  }
  return initial()
}
export function download(blob: Blob, name: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}
export function clockText(seconds: number) {
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, Math.floor(seconds) % 60]
    .map((n) => String(n).padStart(2, '0'))
    .join(':')
}
