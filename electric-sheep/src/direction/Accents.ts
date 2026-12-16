import { clamp } from '../scenes.ts'
import type { Signal } from '../music/types.ts'

// Causal rhythm events. A broad pulse is a single event even if it lasts
// for several frames. An energy floor rules out phantom hits in silence.
export class Accents {
  private beat = -Infinity
  private section = -1
  private since = 10
  private lastDrop = 0
  private lastOnset = 0
  private bass = 0
  private level = 0
  private burst = 0
  flash = 0
  step(s: Signal, dt: number) {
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
    this.burst *= Math.exp(-dt * 9)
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
    this.flash += (this.burst - this.flash) * -Math.expm1(-dt * (this.flash < this.burst ? 55 : 15))
    if (this.flash < 0.001) this.flash = 0
  }
}
