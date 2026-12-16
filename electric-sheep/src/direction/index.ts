import { beatAt } from '../music/playback.ts'
import { planReflections, Reflections } from './Reflections.ts'
import { Accents } from './Accents.ts'
import { clamp, factory, type Scene } from '../scenes.ts'
import type { Signal, SongMap } from '../music/types.ts'
import { Casting, compileScore, type Cue } from './score.ts'
export { treatments, type Cue } from './score.ts'

export type Direction = {
  fx: {
    bloom: number
    ripple: number
    mirror: number
    echo: number
    prism: number
    flare: number
    flash: number
    horizontal: number
    hit: number
    build: number
    energy: number
  }
  speed: number
  warp: number
  hue: number
  depth: number
  cue: Cue | null
}

export type DirectionOptions = {
  time?: number
  treatment?: number
  /** Linear director gain, 0 to 1. Independent of scene automation. */
  accents?: number
  amount?: number
  auto?: boolean
}

function neutral(): Direction {
  return {
    fx: {
      flash: 0,
      horizontal: 0,
      bloom: 0,
      ripple: 0,
      mirror: 0,
      echo: 0,
      prism: 0,
      flare: 0,
      hit: 0,
      build: 0,
      energy: 0,
    },
    speed: 1,
    warp: 0,
    hue: 0,
    depth: 0,
    cue: null,
  }
}

// Continuous-time one-pole smoothing. A controller still plays at its
// musical rate when the display refresh rate or GPU load changes.
function follow(value: number, target: number, dt: number, attack: number, release = attack) {
  return value + (target - value) * -Math.expm1(-dt / (target > value ? attack : release))
}

function smoothstep(x: number) {
  const t = clamp(x)
  return t * t * (3 - 2 * t)
}

export class Director {
  score: Cue[] = []
  private map?: SongMap
  private cast = new Casting(factory)
  private out = neutral()
  private accents = new Accents()
  private reflections = new Reflections()
  private passages: number[] = []
  private treatment = 0
  private last?: Cue
  private time = -1
  private liveBeats = 0
  private liveSequence = 0
  private liveSection = -1
  private phase = 0
  private energy = 0
  private impact = 0
  private tension = 0
  private release = 0
  private afterglow = 0

  plan(
    map: SongMap | undefined,
    scenePool: readonly Scene[] = factory,
    assignments: Readonly<Record<number, string>> = {},
    treatment = 0,
  ) {
    if (map !== this.map) this.reset()
    if (map !== this.map || treatment !== this.treatment)
      this.passages = map ? planReflections(map, treatment) : []
    this.map = map
    this.treatment = treatment
    this.cast = new Casting(scenePool)
    this.score = map ? compileScore(map, this.cast, assignments, treatment) : []
    return this.score
  }

  /** Erase temporal history, preserving the planned score. */
  reset() {
    this.out = neutral()
    this.accents = new Accents()
    this.reflections = new Reflections()
    this.time = this.liveSection = -1
    this.last = undefined
    this.liveBeats = this.liveSequence = this.phase = 0
    this.energy = this.impact = this.tension = this.release = this.afterglow = 0
  }

  private schedule(s: Signal, time: number | undefined) {
    let index = s.section
    if (time !== undefined) {
      let lo = 0,
        hi = this.score.length
      while (lo < hi) {
        const m = (lo + hi) >>> 1
        if (this.score[m].at <= time + 0.00001) lo = m + 1
        else hi = m
      }
      index = Math.max(0, lo - 1)
    }
    const cue = this.score[index]
    if (!cue || (this.last?.section === index && this.last.sceneId === cue.sceneId)) return null
    this.last = cue
    return cue
  }

  // With no file to look ahead into, wait for evidence of a change. A
  // phrase timeout is a backstop for steady music, never for silence.
  private live(s: Signal, dt: number, treatment: number, time: number | undefined): Cue | null {
    const changed = this.liveSection >= 0 && this.liveSection !== s.section
    this.liveSection = s.section
    if (!this.cast.pool.length || s.energy < 0.055) return null
    const locked = s.confidence > 0.35 && s.bpm > 0
    this.liveBeats += dt * (locked ? s.bpm / 60 : 2)
    const period = treatment === 1 ? 16 : 32
    const accent = s.drop > 0.6 && this.liveBeats > 8
    const bar = locked && s.beat % 4 < 0.24
    if (
      !changed &&
      !accent &&
      !(this.liveBeats >= period && (bar || !locked || this.liveBeats > period + 4))
    )
      return null
    const index = this.cast.choose(
      this.liveSequence++,
      accent ? 'Drop' : s.build > 0.4 ? 'Build' : 'Flow',
      s.energy,
      s.brightness,
      treatment,
    )
    this.liveBeats = 0
    return {
      index,
      sceneId: this.cast.pool[index].id,
      section: s.section,
      assigned: false,
      at: time ?? 0,
      beats: accent ? 1 : treatment === 2 ? 8 : 4,
    }
  }

  /**
   * Called once per playback frame. The returned object is reused to keep
   * the audio/render loop allocation-free. Consume cue in this frame only.
   */
  step(s: Signal, dt: number, options: DirectionOptions): Direction {
    const { time, treatment = this.treatment, amount = 1, auto = false } = options
    const gain = clamp(amount)
    dt = clamp(dt, 0, 0.25)
    if (time !== undefined && this.time >= 0 && (time < this.time - 0.12 || time > this.time + dt + 0.5)) {
      // A naturally looping source should carry light and motion over its
      // seam. Explicit transport seeks clear history via reset().
      const remaining = this.map ? this.map.duration - this.time : Infinity
      if (time < this.time && remaining + time <= dt + 0.12) this.last = undefined
      else this.reset()
    }
    this.time = time ?? -1
    const out = this.out
    if (!auto) {
      this.last = undefined
      this.liveBeats = 0
      this.liveSection = -1
      out.cue = null
    } else out.cue = this.score.length ? this.schedule(s, time) : this.live(s, dt, treatment, time)
    const slot = this.map?.sections[s.section]
    const duration = slot ? Math.max(0.001, slot.end - slot.start) : 1
    const progress = slot && time !== undefined ? clamp((time - slot.start) / duration) : 0
    const part = slot?.label
    const beatSeconds = 60 / (s.bpm || 120)
    const trust = clamp(s.confidence * 1.6)
    const presence = smoothstep(s.energy * 7)
    const meter = presence * trust * s.pulse
    // A preparatory pull can span many kicks. Punch through it only at
    // the release, leaving short-lived overtones after the kick itself.
    const rise = Math.max(s.build, part === 'Build' ? smoothstep(progress) * 0.84 : 0)
    const down = part === 'Drop' && time !== undefined ? Math.exp((-progress * duration) / beatSeconds) : 0
    const drop = presence * Math.max(s.drop, down)
    // Precomputed builds can run through silence before a return. Only
    // live estimates should be gated by what is audible right now.
    this.tension = follow(this.tension, slot ? rise : presence * rise, dt, 0.24, drop > 0.12 ? 0.065 : 0.32)
    this.energy = follow(this.energy, s.energy, dt, 0.13, 0.53)
    this.release = follow(this.release, drop, dt, 0.025, beatSeconds * 0.78)
    this.afterglow = follow(this.afterglow, this.release, dt, beatSeconds * 0.64, beatSeconds * 2.5)
    const stroke = Math.max(
      meter * (0.32 + 0.68 * s.bass),
      presence * s.onset * (0.48 + 0.52 * s.treble),
      drop,
    )
    this.impact = follow(this.impact, stroke, dt, 0.012, 0.105)

    const e = this.energy
    const hit = this.impact
    const lift = this.release
    const tail = this.afterglow
    const build = this.tension
    const gate = smoothstep(e * 6)
    const air = s.treble * gate
    const bass = s.bass * gate
    const motion = gate * (0.3 + 0.7 * e)
    // Crossfade between free-running motion and beat-locked arcs. There
    // is no hard change of phase when a live tempo estimate locks.
    this.phase += (dt * Math.PI) / 8
    const phi = (s.beat * Math.PI) / 16
    const arc = Math.sin(this.phase) * (1 - trust) + Math.sin(phi) * trust
    const sway = Math.cos(this.phase * 2) * (1 - trust) + Math.cos(phi * 2) * trust
    const open = part === 'Break' || part === 'Outro'
    const relief = open ? 1 : 1 - smoothstep((e - 0.18) * 2.5)
    const prism = treatment === 1
    const echo = treatment === 2
    const tilt = gate * (s.brightness - 0.24)
    const high = prism ? 0.86 : echo ? 0.42 : 0.57
    const bright = hit * (0.36 + 0.64 * air)
    const fx = out.fx

    this.accents.step(s, dt)
    const accent = clamp(options.accents ?? 0.84) * gain
    fx.flash = this.accents.flash * accent
    const passage =
      this.map && time !== undefined
        ? this.reflections.mapped(this.passages, beatAt(this.map, time))
        : this.reflections.live(s, dt, treatment, e)
    // Lock symmetry and dispersion together. No transient (including
    // another drop) changes either lens until the phrase has finished.
    const mix = passage * accent
    fx.horizontal = mix > 0 ? this.reflections.horizontal : 0
    fx.mirror = passage * clamp(accent * (prism ? 1.35 : echo ? 1.05 : 1.24))
    fx.prism = mix * (prism ? 0.49 : echo ? 0.12 : 0.2)
    fx.hit = hit * gain
    fx.build = build * gain
    fx.energy = e * gain
    fx.bloom = follow(
      fx.bloom,
      gain * clamp(0.085 * gate + 0.22 * e + 0.065 * air + 0.19 * lift + 0.095 * tail),
      dt,
      0.13,
      0.42,
    )
    fx.ripple = follow(
      fx.ripple,
      gain * clamp((echo ? 0.13 : 0.18) * bass + high * (0.45 * hit + 0.62 * lift)),
      dt,
      0.035,
      0.23,
    )
    fx.echo = follow(
      fx.echo,
      gain *
        clamp(
          (echo ? 0.34 : 0.11) * motion + (echo ? 0.42 : 0.16) * relief * gate + 0.25 * build + 0.16 * tail,
        ),
      dt,
      0.23,
      0.52,
    )
    fx.flare = follow(
      fx.flare,
      clamp(gain * (0.16 * e + 0.1 * air + 0.27 * bright + 0.52 * lift + 0.08 * tail) + 0.86 * fx.flash),
      dt,
      0.026,
      0.18,
    )

    // Subtractive movement before impact leaves space for the release.
    // Echo drags behind the pulse. Orbit carries light in broad arcs.
    const push = echo ? 0.35 * tail : 0.62 * lift
    const pace =
      (echo ? -0.24 : -0.11) * gate + (prism ? 0.41 : 0.29) * e - 0.39 * build + push + 0.12 * hit
    out.speed = follow(out.speed, 1 + gain * pace, dt, 0.095, 0.36)
    const turn =
      (echo ? 0.23 : prism ? 0.115 : 0.29) * motion * arc +
      0.14 * lift -
      0.16 * build +
      0.08 * s.mid * gate * sway
    out.warp = follow(out.warp, gain * turn, dt, 0.28)
    out.hue = follow(
      out.hue,
      gain * ((prism ? 42 : 25) * tilt + (echo ? 24 : 12) * motion * sway - 15 * build + 23 * tail),
      dt,
      0.64,
    )
    out.depth = follow(
      out.depth,
      gain * clamp((echo ? 0.13 : prism ? 0.08 : 0.28) * motion + 0.16 * build + 0.1 * tail),
      dt,
      0.41,
    )
    // Bypass must be exact, including the low-pass tails. It leaves scene
    // edits, the dry image, and any manually dialed-in effects untouched.
    if (!gain) {
      fx.bloom = fx.ripple = fx.mirror = fx.echo = fx.prism = fx.flare = 0
      out.speed = 1
      out.warp = out.hue = out.depth = 0
    }
    return out
  }
}
