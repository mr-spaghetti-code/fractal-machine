import { beatAt } from '../music/playback.ts'
import type { Signal, SongMap } from '../music/types.ts'
import { clamp } from '../scenes.ts'

const length = 16 // four bars in the director's 4/4 grid
const spacing = (treatment: number) => (treatment === 1 ? 32 : treatment === 2 ? 64 : 48)

function envelope(phase: number) {
  // Half a bar to enter, three bars held, half a bar to return.
  const t = clamp(Math.min(phase, length - phase) / 2)
  return t * t * (3 - 2 * t)
}

// Reserve the biggest moments first. A busy verse just before a drop
// shouldn't spend the reflection that belongs to the chorus.
export function planReflections(map: SongMap, treatment: number) {
  const end = beatAt(map, map.duration)
  const candidates = map.sections.flatMap((part) => {
    const priority = part.label === 'Drop' ? 3 : part.label === 'Peak' ? 2 : part.label === 'Flow' ? 1 : 0
    if (!priority || part.energy < (priority === 1 ? 0.38 : 0.12)) return []
    const start = beatAt(map, part.start)
    if (start + length > end + 0.25) return []
    return [{ start, rank: priority + part.energy }]
  })
  const slots: number[] = []
  for (const { start } of candidates.sort((a, b) => b.rank - a.rank)) {
    if (slots.every((at) => Math.abs(start - at) >= spacing(treatment) - 0.25)) slots.push(start)
  }
  return slots.sort((a, b) => a - b)
}

export class Reflections {
  horizontal = 0
  private elapsed = 0
  private lastBeat = -Infinity
  private lastDrop = 0
  private tempo = 120
  private next = 0
  private start = -Infinity
  private quiet = 0
  private stalled = 0

  // Absolute position makes scrubbing, looping and restarting a file
  // land on exactly the same axis and mix, even with a drifting tempo.
  mapped(slots: number[], beat: number) {
    let lo = 0,
      hi = slots.length
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      if (slots[mid] <= beat) lo = mid + 1
      else hi = mid
    }
    if (!lo) return 0
    this.horizontal = (lo - 1) % 2
    return envelope(beat - slots[lo - 1])
  }

  live(s: Signal, dt: number, treatment: number, energy: number) {
    const locked = s.confidence > 0.35 && s.bpm > 0
    const delta = s.beat - this.lastBeat
    const bar = locked && Math.floor(s.beat / 4) > Math.floor(this.lastBeat / 4)
    const drop = s.drop > 0.36 && this.lastDrop <= 0.36
    this.stalled = delta === 0 ? this.stalled + dt : 0
    this.lastBeat = s.beat
    this.lastDrop = s.drop
    if (locked) this.tempo = s.bpm
    // Coast through lost tempo locks and phase corrections. A new kick
    // can neither reset a current hold nor shorten the rest after it.
    const step = (dt * this.tempo) / 60
    this.elapsed += locked && delta > 0 && delta < step * 2 ? delta : step
    this.quiet = s.energy < 0.045 ? this.quiet + dt : 0
    const ready = this.elapsed >= Math.max(this.next, treatment === 1 ? 4 : 8) - 0.01
    const strong = energy > (treatment === 1 ? 0.32 : 0.46)
    const free = !locked || this.stalled > 1
    const cue = drop || (strong && (bar || (free && energy > 0.66)))
    if (ready && cue && s.energy > 0.14) {
      this.start = this.elapsed
      this.next = this.start + spacing(treatment)
      this.horizontal = s.treble > s.bass ? 1 : 0
    }
    // A sustained stop releases the lens once. Brief rests between
    // kicks leave the whole phrase intact.
    const phase = this.elapsed - this.start
    if (this.quiet > 0.7 && phase >= 2 && phase < length - 2) this.start = this.elapsed - (length - 2)
    return envelope(this.elapsed - this.start)
  }
}
