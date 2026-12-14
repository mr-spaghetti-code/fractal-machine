import type { Section, SectionLabel, SongMap } from './types.ts'
export const labels: SectionLabel[] = ['Intro', 'Flow', 'Build', 'Drop', 'Break', 'Peak', 'Outro']
export type Marker = Pick<Section, 'start' | 'label'>
export function validMarkers(markers: Marker[]) {
  return (
    Array.isArray(markers) &&
    markers.length > 0 &&
    markers.length <= 1024 &&
    markers[0]?.start === 0 &&
    markers.every(
      (p, i) =>
        labels.includes(p?.label) && Number.isFinite(p.start) && (!i || p.start > markers[i - 1].start),
    )
  )
}
export const markersOf = (sections: Marker[]) => sections.map(({ start, label }) => ({ start, label }))

// Keep the measured energy and transients. Reconstruct only the editable
// section envelopes so a moved drop no longer fires at its original time.
export function rescore(song: SongMap, markers?: Marker[]): SongMap {
  if (!markers || !validMarkers(markers) || markers.at(-1)!.start >= song.duration) return song
  const { fps, energy } = song
  const beat = 60 / (song.bpm || 120)
  const build = new Float32Array(energy.length),
    drop = new Float32Array(energy.length)
  const sections = markers.map(({ start, label }, i) => {
    const end = markers[i + 1]?.start ?? song.duration
    let sum = 0
    const a = Math.floor(start * fps),
      b = Math.min(Math.ceil(end * fps), energy.length)
    for (let j = a; j < b; j++) {
      sum += energy[j]
      const time = Math.max(0, j / fps - start)
      if (label === 'Build') build[j] = (0.94 * time) / (end - start)
      if (label === 'Drop') drop[j] = Math.exp(-time / beat)
    }
    if (label === 'Drop' && i) {
      const lead = Math.max(markers[i - 1].start, start - beat * 16)
      for (let j = Math.ceil(lead * fps); j < a; j++)
        build[j] = Math.max(build[j], ((j / fps - lead) / (start - lead)) ** 1.7)
    }
    return { start, label, end, energy: sum / Math.max(1, b - a) }
  })
  return { ...song, build, drop, sections }
}
export function moveCues(before: Marker[], after: Marker[], cues: Record<number, string>) {
  const kept: Record<number, string> = {}
  const positions = new Map(before.map((m, i) => [m.start, i]))
  after.forEach((m, i) => {
    const index = positions.get(m.start)
    if (index !== undefined && cues[index]) kept[i] = cues[index]
  })
  return kept
}
