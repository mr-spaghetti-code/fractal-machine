import type { Section, SectionLabel, SongMap } from '../music/types.ts'
import { clamp, palettes, type Scene } from '../scenes.ts'

export const treatments = ['Orbit', 'Prism', 'Echo'] as const

export type Cue = {
  /** Section and scenePool index, both zero-based. */
  section: number
  index: number
  sceneId: string
  /** Begin this many seconds into the file. Fade duration is in beats. */
  at: number
  beats: number
  assigned: boolean
}

const activity: Record<SectionLabel, number> = {
  Intro: 0.18,
  Flow: 0.53,
  Build: 0.65,
  Drop: 1,
  Break: 0.12,
  Peak: 0.94,
  Outro: 0.18,
}

// The same loud section has a different character if the energy comes
// from a sub-bass drone than if it's full of high percussion.
function timbre(map: SongMap, part: Section) {
  let bass = 0
  let treble = 0
  const first = Math.floor(part.start * map.fps)
  const end = Math.min(Math.ceil(part.end * map.fps), map.bass.length)
  for (let i = first; i < end; i++) {
    bass += map.bass[i]
    treble += map.treble[i]
  }
  return treble / (bass + treble || 1)
}

export class Casting {
  readonly pool: readonly Scene[]
  private roles
  private recent: number[] = []
  private refrain = -1
  private plays: Uint16Array

  constructor(pool: readonly Scene[]) {
    this.pool = pool
    this.plays = new Uint16Array(pool.length)
    this.roles = pool.map((s) => {
      const center = palettes[s.palette]?.[3] || '#888888'
      const red = parseInt(center.slice(1, 3), 16)
      const blue = parseInt(center.slice(5, 7), 16)
      const order = Math.max(s.fold, s.symmetry)
      return {
        depth: s.lift * 0.01,
        warmth: (red - blue) / 510 + 0.5,
        facets: clamp((order - 1) / 4),
        activity: clamp(
          0.14 * Math.abs(s.speed) +
            0.016 * Math.abs(s.spin) +
            0.24 * Math.abs(s.warp) +
            0.09 * (order - 1) +
            0.005 * s.glow,
        ),
      }
    })
  }

  // Let the shape vary but return to the same color family on a refrain.
  choose(
    section: number,
    label: SectionLabel,
    energy: number,
    brightness: number,
    treatment: number,
    assigned?: string,
    upcoming?: string,
  ) {
    const isRefrain = label === 'Drop' || label === 'Peak'
    const force = 0.6 * activity[label] + 0.4 * energy
    // Alternate wide and close views at phrase scale, even on a steady
    // groove with very little dynamic range.
    const distance = Math.sin((section + 0.2) * 2.4)
    const space = treatment === 0 ? 0.62 + 0.38 * distance : treatment === 1 ? 0.32 : 0.4 - 0.36 * distance
    const symmetry = treatment === 1 ? 0.44 + 0.56 * force : 0.32 * brightness
    const warmth = clamp(0.8 * force + 0.35 * brightness - 0.12)
    const index = assigned ? this.pool.findIndex((s) => s.id === assigned) : -1
    let choice = index
    if (index < 0) {
      let best = -Infinity
      const last = this.pool[this.recent[0]]
      for (let i = 0; i < this.pool.length; i++) {
        const s = this.pool[i],
          role = this.roles[i]
        // A small deterministic rotation breaks ties across similar verses.
        const phase = i * 2.39996 + (section + 1) * 4.79992 + energy * 7.1 + brightness * 4.3
        let rank =
          0.19 * Math.sin(phase) -
          Math.abs(force - role.activity) -
          0.43 * Math.abs(role.warmth - warmth) -
          0.55 * Math.abs(role.depth - space) -
          0.6 * Math.abs(role.facets - symmetry)
        rank -= 0.36 * this.plays[i]
        if (s.family === last?.family) rank -= 0.42
        if (s.palette === last?.palette) rank -= 0.32
        if (s.palette === this.refrain && isRefrain) rank += 0.53
        if (s.id === upcoming) rank -= 3
        const age = this.recent.indexOf(i)
        if (age >= 0) rank -= age === 0 ? 8 : 0.81 / age
        if (rank > best) {
          best = rank
          choice = i
        }
      }
    }
    if (choice >= 0) {
      if (isRefrain && this.refrain < 0) this.refrain = this.pool[choice].palette
      this.plays[choice]++
      this.recent.unshift(choice)
      if (this.recent.length > 6) this.recent.pop()
    }
    return choice
  }
}

export function compileScore(
  map: SongMap,
  cast: Casting,
  assignments: Readonly<Record<number, string>>,
  treatment: number,
): Cue[] {
  if (!cast.pool.length) return []
  const secondsPerBeat = 60 / (map.bpm || 120)
  let gridIndex = 0
  return map.sections.map((part, section) => {
    const index = cast.choose(
      section,
      part.label,
      part.energy,
      timbre(map, part),
      treatment,
      // An ordered playlist can supply the opening shot. Don't take it
      // if the next section is already pinned to that scene.
      assignments[section] ??
        (section === 0 && assignments[1] !== cast.pool[0].id ? cast.pool[0].id : undefined),
      assignments[section + 1],
    )
    const sceneId = cast.pool[index].id

    // Start before the boundary so the new image resolves *on* the downbeat.
    // Keep a clear stretch of the previous shot even in a dense edit.
    const accent = part.label === 'Drop' || part.label === 'Peak'
    let beats = accent ? 2 : treatment === 1 ? 2 : treatment === 2 ? 8 : 4
    let at = part.start
    if (section > 0) {
      const room = ((part.start - map.sections[section - 1].start) * 0.65) / secondsPerBeat
      while (beats > 1 && beats > room) beats /= 2
      beats = Math.max(0, Math.min(beats, room))
      at = part.start - beats * secondsPerBeat
      // Follow small local tempo changes when the boundary lies on a
      // detected beat. Keep the duration fallback for unmetered audio.
      const grid = map.beats
      if (grid?.length && Number.isInteger(beats)) {
        while (gridIndex + 1 < grid.length && grid[gridIndex] < part.start - 0.001) gridIndex++
        if (gridIndex >= beats && Math.abs(grid[gridIndex] - part.start) < 0.001) {
          at = Math.max(map.sections[section - 1].start, grid[gridIndex - beats])
        }
      }
    } else {
      // Leave time before the second transition when joining a short intro.
      beats = Math.min(beats, ((part.end - part.start) * 0.32) / secondsPerBeat)
    }
    return { section, index, sceneId, at, beats, assigned: assignments[section] === sceneId }
  })
}
