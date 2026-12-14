import type { Section, SongMap } from './types.ts'
import { clamp01, quantile } from './tempo.ts'

function integrate(values: Float32Array, fps: number) {
  const sums = new Float64Array(values.length + 1)
  for (let i = 0; i < values.length; i++) sums[i + 1] = sums[i] + values[i]
  return (start: number, end: number) => {
    const l = Math.max(0, Math.round(start * fps)),
      r = Math.min(values.length, Math.round(end * fps))
    return r > l ? (sums[r] - sums[l]) / (r - l) : 0
  }
}

// Compare a pair of short phrases on each side of every possible cut.
// Relative band levels survive a pure volume change and detect new textures.
export function sections(song: SongMap, color: Float32Array[]): Section[] {
  const { duration, fps, beats } = song
  const beat = song.bpm > 0 ? 60 / song.bpm : 0.5
  const width = beat * 4
  const minLength = beat * (duration < beat * 32 ? 4 : 8)
  const energy = integrate(song.energy, fps),
    bass = integrate(song.bass, fps),
    onset = integrate(song.onset, fps)
  const bands = color.map((v) => integrate(v, fps))
  function novelty(time: number, window: number) {
    function delta(avg: ReturnType<typeof integrate>) {
      return Math.abs(avg(time - window, time) - avg(time, time + window))
    }
    const distance = bands.reduce((sum, avg) => sum + delta(avg), 0)
    return delta(energy) * 0.8 + delta(bass) * 0.45 + delta(onset) * 0.25 + distance * 0.35
  }
  const candidates: { time: number; score: number }[] = []
  function probe(time: number) {
    if (time < minLength * 0.82 || duration - time < minLength * 0.82) return
    const score = 0.68 * novelty(time, width) + 0.32 * novelty(time, width * 2)
    candidates.push({ time, score })
  }
  if (beats.length) for (const b of beats) probe(b)
  else for (let t = 0.25; t < duration; t += 0.25) probe(t)

  const boundaries = [0, duration]
  const scores = Float32Array.from(candidates, (c) => c.score)
  const median = quantile(scores, 0.5)
  const threshold = Math.max(0.115, median * 1.55)
  for (const c of candidates.sort((a, b) => b.score - a.score)) {
    if (c.score < threshold) break
    if (boundaries.every((t) => Math.abs(c.time - t) >= minLength * 0.82)) boundaries.push(c.time)
  }
  boundaries.sort((a, b) => a - b)
  const result: Section[] = []
  const avg = energy(0, duration)
  // A steady groove can have no strong novelty peaks at all. Mark regular
  // phrase boundaries so it can still carry a visual arrangement. These
  // inferred boundaries never generate a drop without a measured impact.
  if (beats.length >= 24 && song.confidence > 0.52 && avg > 0.1) {
    const phrase = beats.length < 96 ? 16 : 32
    const natural = boundaries.slice()
    let b = 0
    for (let i = 0; i < natural.length - 1; i++) {
      const start = natural[i],
        end = natural[i + 1]
      while (b < beats.length && beats[b] < start - 0.2 * beat) b++
      for (let j = b + phrase; j < beats.length && beats[j] < end - 0.44 * phrase * beat; j += phrase) {
        boundaries.push(beats[j])
      }
    }
    boundaries.sort((a, b) => a - b)
  }
  const high = quantile(song.energy, 0.8)
  for (let i = 0; i < boundaries.length - 1; i++) {
    const start = boundaries[i],
      end = boundaries[i + 1]
    const value = energy(start, end),
      length = end - start,
      w = Math.min(length * 0.4, width)
    const rise = energy(end - w, end) - energy(start, start + w)
    const jump = energy(start, start + width) - energy(start - width, start)
    const kick = bass(start, start + width) - bass(start - width, start)
    const section: Section = { start, end, energy: value, label: 'Flow' }
    const prior = result.at(-1)
    const impact = jump + 0.44 * kick
    if (
      prior &&
      impact > 0.19 &&
      value > Math.max(0.4, avg * 0.88) &&
      energy(start, start + width) > high * 0.75
    ) {
      section.label = 'Drop'
      const strength = clamp01(0.32 + 1.7 * impact)
      const lead = Math.max(prior.start, start - 16 * beat)
      // Drop anticipation comes from the future phrase. Even a very quiet
      // breakdown can lead to a deliberate ramp before the first kick.
      for (let j = Math.floor(lead * fps); j < start * fps; j++) {
        const u = clamp01((j / fps - lead) / (start - lead))
        song.build[j] = Math.max(song.build[j], u ** 1.65 * strength)
      }
      for (let j = Math.round(start * fps); j < Math.min(start + 6 * beat, end) * fps; j++) {
        song.drop[j] = strength * Math.exp(-Math.max(0, j / fps - start) / (beat * 0.95))
      }
      if (prior.label === 'Flow' || prior.label === 'Peak') prior.label = 'Build'
    } else if (i === 0 && boundaries.length > 2) section.label = 'Intro'
    else if (end === duration && (rise < -0.1 || value < avg * 0.75)) section.label = 'Outro'
    else if (value < avg * 0.73 || (prior && jump < -0.22)) section.label = 'Break'
    else if (rise > 0.135) section.label = 'Build'
    else if (value >= high * 0.965 && value > avg + 0.021) section.label = 'Peak'
    if (section.label === 'Build') {
      for (let j = Math.floor(start * fps); j < end * fps; j++) {
        song.build[j] = clamp01((j / fps - start) / length) * 0.85
      }
    }
    result.push(section)
  }
  return result
}
