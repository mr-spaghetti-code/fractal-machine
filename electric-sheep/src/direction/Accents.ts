import { clamp } from '../scenes.ts'
import type { Signal } from '../music/types.ts'

// Causal rhythm events. A broad pulse is a single event even if it lasts
// for several frames. An energy floor rules out phantom hits in silence.
export class Accents {
  private beat = -Infinity
  private section = -1
  private since = 10
  private sinceFold = 10
  private lastDrop = 0
  private lastOnset = 0
  private bass = 0
  private level = 0
  private burst = 0
  private fold = 0
  private sustain = 0
  flash = 0
  mirror = 0
  horizontal = 0
  step(s: Signal, dt: number, treatment: number) {
    const beat = Math.floor(s.beat)
    const strike = beat !== this.beat && s.confidence > 0.35
    const bar = strike && beat % 4 === 0
    const change = this.section !== -1 && s.section !== this.section
    const rise = Math.max(0, s.energy - this.level)
    const kick = Math.max(0, s.bass - this.bass)
    const release = s.drop > 0.36 && this.lastDrop <= 0.36
    const onset = s.onset > 0.48 && this.lastOnset < 0.48
    const power = clamp(s.energy * 2.5 - 0.12)
    this.beat = beat
    this.section = s.section
    this.lastOnset = s.onset
    this.lastDrop = s.drop
    this.bass += (s.bass - this.bass) * -Math.expm1(-dt * 4)
    this.level += (s.energy - this.level) * -Math.expm1(-dt * 1.65)
    this.since += dt
    this.sinceFold += dt
    this.burst *= Math.exp(-dt * 9)
    this.sustain -= dt
    if (this.sustain <= 0) this.fold *= Math.exp(-dt * 3.75)
    const hit =
      power *
      clamp(
        0.2 + 0.28 * s.bass + 0.24 * s.treble + 0.32 * s.onset + 0.64 * rise + 0.4 * kick + 0.28 * s.build,
      )
    // Leave negative space. A drum roll should build pressure, not
    // retrigger the entire screen on every sixteenth.
    if (
      this.since > 0.44 &&
      power > 0.1 &&
      (release || change || bar || (strike && hit > 0.39) || (onset && hit > 0.46))
    ) {
      this.burst = clamp(Math.max(hit, release ? 1 : change ? 0.9 : bar ? 0.62 : 0) * power)
      this.since = 0
    }
    const accent =
      release ||
      change ||
      (bar && hit > 0.23) ||
      (strike && beat % 2 === 0 && hit > 0.72) ||
      (onset && kick > 0.28 && rise > 0.08)
    if (accent && power > 0.18 && this.sinceFold > (release ? 0.65 : treatment === 1 ? 0.86 : 1.42)) {
      if (this.mirror < 0.13) this.horizontal = s.treble > 0.53 || beat % 8 === 4 || change ? 1 : 0
      this.fold = (release || change ? 1 : clamp(0.47 + hit * 0.8)) * power
      this.sustain = ((release ? 0.94 : change ? 0.75 : bar ? 0.45 : 0.21) * 60) / (s.bpm || 120)
      this.sinceFold = 0
    }
    this.flash += (this.burst - this.flash) * -Math.expm1(-dt * (this.flash < this.burst ? 55 : 15))
    this.mirror += (this.fold - this.mirror) * -Math.expm1(-dt * (this.mirror < this.fold ? 20 : 9))
    if (this.mirror < 0.001) this.mirror = 0
    if (this.flash < 0.001) this.flash = 0
  }
}
