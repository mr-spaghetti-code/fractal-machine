import type { SongMap, Signal } from './types.ts'
import { clamp01 } from './tempo.ts'

// Use the same fractional grid for the analyzer, section markers and optics.
export function beatAt(map: SongMap, seconds: number) {
  const beats = map.beats
  if (!beats || beats.length < 2) return (seconds * (map.bpm || 120)) / 60
  let low = 0,
    high = beats.length - 1
  while (high - low > 1) {
    const mid = (low + high) >> 1
    if (beats[mid] > seconds) high = mid
    else low = mid
  }
  return low + (seconds - beats[low]) / Math.max(0.001, beats[high] - beats[low])
}

export function sampleSong(map: SongMap, time: number, result: Signal) {
  const seconds = Number.isFinite(time) ? Math.max(0, Math.min(map.duration, time)) : 0
  const position = Math.min(map.energy.length - 1, seconds * map.fps)
  const i = Math.floor(position),
    next = Math.min(map.energy.length - 1, i + 1)
  const sample = (v: Float32Array) => v[i] + (v[next] - v[i]) * (position - i)
  result.energy = sample(map.energy)
  result.brightness = sample(map.brightness)
  result.bass = sample(map.bass)
  result.mid = sample(map.mid)
  result.treble = sample(map.treble)
  result.build = sample(map.build)
  result.drop = sample(map.drop)
  result.onset = sample(map.onset)
  // Hold transients long enough to survive a frame-budget change or seek.
  for (let j = 1; j <= Math.min(i, 12); j++)
    result.onset = Math.max(result.onset, map.onset[i - j] * Math.exp(-j * 0.16))
  const { beats, sections, bpm } = map
  result.bpm = bpm
  result.confidence = map.confidence
  if (beats.length >= 2) {
    result.beat = beatAt(map, seconds)
    result.pulse = clamp01(result.energy * 3) * Math.exp(-7.5 * (result.beat - Math.floor(result.beat)))
  } else {
    result.beat = 0
    result.pulse = result.onset
  }
  let first = 0,
    last = sections.length
  while (last - first > 1) {
    const mid = (first + last) >> 1
    if (sections[mid].start > seconds + 0.00001) last = mid
    else first = mid
  }
  result.section = first
  return result
}
