import { settled, track } from './analytics'
import { markersOf, moveCues, rescore, type Marker } from './music/edit'
import { sampleSong } from './music/playback'
import { Director, type Cue, type Direction } from './direction'
import { clamp, type Scene } from './scenes'
import { effects, songKey, type Automation, type MasterEffect } from './show'
import type { Studio } from './Studio'

export class ShowRunner {
  private studio: Studio
  director = new Director()
  private pool: Scene[] = []
  private pending?: Cue
  private held = new Set<MasterEffect>()
  private tails: Record<MasterEffect, number> = {
    bloom: 0,
    ripple: 0,
    mirror: 0,
    echo: 0,
    prism: 0,
    flare: 0,
  }
  private last?: Direction
  private nextSync = 0
  private scheduled = false
  syncTempo = 0
  selection = -1
  bypass = false
  looping = false
  source = ''
  constructor(s: Studio) {
    this.studio = s
  }
  get config() {
    return this.studio.set.show
  }
  get assignments() {
    return this.config.cues[this.source] ?? {}
  }
  plan() {
    const s = this.studio
    this.source = songKey(s.audio.key)
    const favorites = s.set.favorites,
      pins = Object.values(this.assignments)
    this.pool = s.library.filter(
      (sc) => favorites.length < 2 || favorites.includes(sc.id) || pins.includes(sc.id),
    )
    this.director.plan(s.audio.map, this.pool, this.assignments, this.config.treatment)
  }
  configure(change: Partial<Automation>) {
    if (change.collection && change.collection !== this.config.collection)
      track('evolve_collection', { collection: change.collection })
    for (const control of ['variation', 'mutation', 'camera', 'period'] as const) {
      const value = change[control]
      if (value !== undefined && value !== this.config[control])
        settled(control, () => track('evolve_settings', { control, setting_value: value }))
    }
    const replan = change.treatment !== undefined || change.cues !== undefined
    if (change.auto) {
      this.studio.stopEvolution()
      this.studio.autopilot = false
      this.director.reset()
    }
    if (change.auto === false) this.pending = undefined
    this.studio.update({ show: { ...this.config, ...change } })
    if (replan) this.plan()
    this.studio.notify()
  }
  setEffect(key: MasterEffect, value: number) {
    const s = this.studio
    if (s.learn) {
      s.target = 'fx.' + key
      s.notify()
      return
    }
    if (!this.config.master[key] && value > 0) track('vj_effect', { effect: key })
    this.bypass = false
    this.configure({ master: { ...this.config.master, [key]: clamp(value) } })
  }
  hold(key: MasterEffect, on: boolean) {
    if (on) {
      if (!this.held.has(key)) track('vj_effect', { effect: key })
      this.held.add(key)
      this.tails[key] = 1
    } else this.held.delete(key)
    this.studio.redraw()
  }
  clearKeys() {
    this.held.clear()
    this.studio.redraw()
  }
  isHeld(key: MasterEffect) {
    return this.held.has(key)
  }
  assign(i: number, id: string) {
    const cues = { ...this.assignments }
    if (id) cues[i] = id
    else delete cues[i]
    track('vj_score', { action: id ? 'assign' : 'unassign' })
    this.configure({ cues: { ...this.config.cues, [this.source]: cues } })
  }
  changeMap(value?: Marker[]) {
    const music = this.studio.audio.music
    if (!music.map || !music.original) return
    track('vj_score', { action: value ? 'edit' : 'reset' })
    const marks = { ...this.config.marks }
    if (value) marks[this.source] = markersOf(value)
    else delete marks[this.source]
    const keep = moveCues(music.map.sections, value ?? music.original.sections, this.assignments)
    this.configure({ marks, cues: { ...this.config.cues, [this.source]: keep } })
    this.changed()
  }
  split() {
    const { map, time } = this.studio.audio
    if (!map || time === undefined) return
    let start = time
    if (map.beats.length && map.confidence > 0.35)
      start = map.beats.reduce((best, v) => (Math.abs(v - time) < Math.abs(best - time) ? v : best))
    const i = map.sections.findIndex((p) => p.start + 0.35 < start && start < p.end - 0.35)
    if (i === -1 || map.sections.length >= 1024) return false
    const cuts = markersOf(map.sections)
    cuts.splice(i + 1, 0, { start, label: 'Flow' })
    this.changeMap(cuts)
    return true
  }
  changed = () => {
    const a = this.studio.audio
    if (a.music.original) {
      a.music.map = rescore(a.music.original, this.config.marks[songKey(a.key)])
      sampleSong(a.music.map, a.time ?? 0, a.music.signal)
    }
    this.looping = false
    this.selection = -1
    this.pending = undefined
    this.syncTempo = 0
    this.last = undefined
    this.director.reset()
    this.plan()
    this.studio.redraw()
  }
  get current() {
    return this.selection < 0 ? this.studio.audio.music.signal.section : this.selection
  }
  loop() {
    this.looping = !this.looping
    track('vj_score', { action: this.looping ? 'loop' : 'unloop' })
    this.selection = this.looping ? this.current : -1
    const section = this.studio.audio.map?.sections[this.selection]
    if (section && this.selection !== this.studio.audio.music.signal.section) this.seek(section.start)
    this.pending = undefined
    this.director.reset()
    this.studio.redraw()
  }
  seek(time: number) {
    const s = this.studio,
      a = s.audio
    if (!a.file || !Number.isFinite(a.file.duration)) return
    this.cancelTransition()
    a.file.currentTime = clamp(time, 0, a.file.duration - 0.01)
    if (a.map) sampleSong(a.map, time, a.music.signal)
    this.director.reset()
    this.pending = undefined
    s.frame.reset = true
    s.redraw()
  }
  follow(value: boolean) {
    this.configure({ auto: value })
    this.pending = undefined
  }
  unschedule() {
    this.pending = undefined
    this.scheduled = false
  }
  manual() {
    this.studio.stopEvolution()
    if (this.studio.audio.name && this.config.auto) this.follow(false)
    this.scheduled = false
  }
  locked() {
    const s = this.studio
    const signal = s.audio.music.signal
    return this.config.sync && signal.bpm > 0 && signal.confidence > 0.35
  }
  advance(dt: number, now: number) {
    const s = this.studio,
      f = s.frame,
      a = s.audio,
      c = this.config,
      signal = a.music.signal
    if (this.looping && a.map && a.file) {
      const section = a.map.sections[this.current]
      if (
        section &&
        (a.file.currentTime >= section.end - 0.012 || a.file.currentTime < section.start - 0.03)
      )
        this.seek(section.start)
    }
    if (s.playing) {
      const before = signal.section
      a.measure()
      if (signal.section !== before) s.notify()
      const lock = this.locked()
      f.beat += (dt * (lock ? signal.bpm : s.set.bpm)) / 60
      if (lock) {
        // Keep transport monotonic across loop boundaries. Correct sub-beat
        // phase errors smoothly without rewinding pending gestures or fades.
        const delta = signal.beat - f.beat
        f.beat += Math.max(
          (-0.75 * dt * signal.bpm) / 60,
          (delta - Math.round(delta)) * (1 - Math.exp(-4 * dt)),
        )
      }
      if (now >= this.nextSync) {
        const tempo = lock ? Math.round(signal.bpm) : 0
        if (tempo !== this.syncTempo) {
          this.syncTempo = tempo
          s.notify()
        }
        this.nextSync = now + 400
      }
      const auto = c.auto && !s.evolving && !s.autopilot && !f.media[0] && !f.media[1]
      if (a.name) {
        const out = (this.last = this.director.step(signal, dt, {
          time: a.time,
          treatment: c.treatment,
          auto,
          amount: c.depth,
          accents: c.accents,
        }))
        if (!auto) this.pending = undefined
        else if (out.cue) {
          if (!this.looping || out.cue.section === this.current) this.pending = out.cue
        }
        if (this.pending && !s.fading) {
          const cue = this.pending
          this.pending = undefined
          const scene = this.pool[cue.index]
          if (scene && scene.id !== s.live.id) {
            const next = a.map?.sections[cue.section]
            let beats = cue.beats
            if (next && a.time !== undefined && a.time < next.start)
              beats = clamp(((next.start - a.time) * (signal.bpm || s.set.bpm)) / 60, 0.25, beats)
            this.scheduled = true
            s.direct(scene, beats)
          }
        }
      }
    }
    const o = this.last
    f.bass = a.bass * (o ? 0.43 : 0) * c.depth
    f.treble = a.treble * (o ? 0.5 : 0) * c.depth
    f.mod.speed = o?.speed ?? 1
    f.mod.hue = o?.hue ?? 0
    f.mod.warp = o?.warp ?? 0
    f.mod.depth = o?.depth ?? 0
    for (const key of effects) {
      const value = o?.fx[key] ?? 0
      if (!this.held.has(key) && this.tails[key] > 0) {
        this.tails[key] *= Math.exp(-dt * (key === 'echo' ? 4 : 9))
        if (this.tails[key] < 0.002 || !s.playing) this.tails[key] = 0
      }
      f.fx[key] = this.bypass ? 0 : 1 - (1 - value) * (1 - c.master[key]) * (1 - this.tails[key])
    }
    f.fx.flash = this.bypass ? 0 : (o?.fx.flash ?? 0)
    f.fx.horizontal = this.held.has('mirror') || c.master.mirror > 0.05 ? 0 : (o?.fx.horizontal ?? 0)
    f.fx.hit = Math.max(o?.fx.hit ?? 0, this.held.has('ripple') ? 1 : 0)
    f.fx.build = o?.fx.build ?? 0
    f.fx.energy = o?.fx.energy ?? 0
  }
  cancelTransition() {
    if (this.scheduled && this.studio.fading) {
      const s = this.studio
      s.fading = false
      s.frame.mix = s.dominant
      s.update({ mix: s.frame.mix, side: s.dominant })
    }
    this.scheduled = false
  }
}
