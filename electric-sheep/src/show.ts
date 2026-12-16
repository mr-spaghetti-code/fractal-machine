import { validMarkers, markersOf, type Marker } from './music/edit.ts'
import { clamp } from './scenes.ts'
export const fxNames = {
  bloom: 'Bloom',
  ripple: 'Ripple',
  mirror: 'Mirror',
  echo: 'Feedback',
  prism: 'Prism',
  flare: 'Flare',
}
export type MasterEffect = keyof typeof fxNames
export const effects = Object.keys(fxNames) as MasterEffect[]
export const keyFx: Record<string, MasterEffect> = {
  z: 'bloom',
  x: 'ripple',
  v: 'mirror',
  n: 'echo',
  j: 'prism',
  g: 'flare',
}
export type Automation = {
  treatment: number
  depth: number
  collection: 'all' | 'classic' | 'filaments'
  mutation: number
  camera: number
  variation: number
  period: number
  accents: number
  sync: boolean
  auto: boolean
  master: Record<MasterEffect, number>
  marks: Record<string, Marker[]>
  cues: Record<string, Record<number, string>>
}
export function defaultShow(): Automation {
  return {
    treatment: 0,
    depth: 0.76,
    collection: 'all',
    mutation: 0.92,
    camera: 0.8,
    variation: 0.8,
    period: 16,
    accents:
      typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.84,
    sync: true,
    auto: true,
    master: { bloom: 0, ripple: 0, mirror: 0, echo: 0, prism: 0, flare: 0 },
    // The opening performance is an editable 16-bar arrangement. Local
    // imports and live inputs always get their own independent score.
    cues: { [songKey('score')]: { 1: 'gold-thread', 2: 'opaline', 3: 'light-leak' } },
    marks: {
      [songKey('score')]: [
        { start: 0, label: 'Intro' },
        { start: 8, label: 'Build' },
        { start: 16, label: 'Drop' },
        { start: 24, label: 'Peak' },
      ],
    },
  }
}
export function readShow(raw?: Automation): Automation {
  const result = defaultShow()
  if (!raw) return result
  result.cues = {}
  result.marks = {}
  const normalized = (v: number, fallback: number) => (Number.isFinite(v) ? clamp(v) : fallback)
  if ([0, 1, 2].includes(raw.treatment)) result.treatment = raw.treatment
  if (raw.collection === 'classic' || raw.collection === 'filaments') result.collection = raw.collection
  result.mutation = normalized(raw.mutation, result.mutation)
  result.camera = normalized(raw.camera, result.camera)
  result.variation = normalized(raw.variation, result.variation)
  result.accents = normalized(raw.accents, result.accents)
  if ([8, 16, 32, 64].includes(raw.period)) result.period = raw.period
  result.depth = normalized(raw.depth, result.depth)
  result.auto = raw.auto !== false
  result.sync = raw.sync !== false
  for (const key of effects) result.master[key] = normalized(raw.master?.[key], 0)
  for (const [id, cues] of Object.entries(raw.cues ?? {})) {
    if (!/^[a-z0-9-]{1,30}$/.test(id) || !cues) continue
    const value: Record<number, string> = {}
    for (const [i, sceneId] of Object.entries(cues))
      if (/^\d{1,5}$/.test(i) && typeof sceneId === 'string' && /^[a-z0-9-]{1,64}$/.test(sceneId))
        value[+i] = sceneId
    result.cues[id] = value
  }
  for (const [id, marks] of Object.entries(raw.marks ?? {})) {
    if (/^track-[a-z0-9]{1,12}$/.test(id) && validMarkers(marks)) result.marks[id] = markersOf(marks)
  }
  return result
}
// Keep local filenames out of exported sets. A new file with the same
// name, size and modified date picks up the same cue sheet.
export function songKey(value: string) {
  let hash = 2166136261
  for (let i = 0; i < value.length; i++) hash = Math.imul(hash ^ value.charCodeAt(i), 16777619)
  return 'track-' + (hash >>> 0).toString(36)
}
