import { clamp01 } from './tempo.ts'
import type { Signal } from './types.ts'

const decay = (dt: number, tau: number) => Math.exp(-dt / tau)
function follow(old: number, target: number, dt: number, attack: number, release: number) {
  return target + (old - target) * decay(dt, old < target ? attack : release)
}

// A moving pulse tracker for live capture. Times are in the audio context's
// clock, so a missed animation frame won't silently change the tempo.
class BeatTracker {
  private times: number[] = []
  private weights: number[] = []
  private lastHit = -Infinity
  private beat = 0
  private tempo = 0
  private confidence = 0
  private correction = 0
  private votes = new Float32Array(201)
  advance(t: number, dt: number, strength: number, out: Signal) {
    if (this.tempo) {
      const shift = this.correction * (1 - decay(dt, 0.15))
      this.beat += (dt * this.tempo) / 60 + shift
      this.correction -= shift
    }
    if (strength > 0.36 && t - this.lastHit > 0.205) {
      this.lastHit = t
      this.times.push(t)
      this.weights.push(strength)
      if (this.times.length > 32 || this.times[0] < t - 11) {
        this.times.shift()
        this.weights.shift()
      }
      if (this.times.length >= 4) this.infer()
      if (this.tempo) {
        const error = Math.round(this.beat) - this.beat
        if (Math.abs(error) < 0.27) this.correction = error * 0.48
      }
    }
    if (t - this.lastHit > 2) {
      this.confidence *= decay(dt, 1.4)
      if (t - this.lastHit > 6) {
        this.times.length = this.weights.length = 0
        this.tempo = this.confidence = 0
      }
    }
    out.beat = this.beat
    out.bpm = this.tempo
    out.confidence = this.confidence
    out.pulse = this.tempo
      ? Math.exp(-7.5 * (this.beat - Math.floor(this.beat))) * clamp01(out.energy * 3)
      : out.onset
  }
  private infer() {
    // Fold observed inter-onset intervals onto pulse hypotheses. Adjacent
    // hits vote most strongly and sparse older events expire continuously.
    const { times, weights, votes } = this
    const n = times.length
    votes.fill(0)
    let mass = 0
    for (let i = n - 1; i > 0; i--) {
      for (let j = i - 1; j >= 0 && j >= i - 6; j--) {
        const lag = times[i] - times[j]
        if (lag > 3.6) break
        const amount = (weights[i] * weights[j] * decay(times[n - 1] - times[i], 4)) / Math.sqrt(i - j)
        mass += amount
        for (let k = 1; k <= 6; k++) {
          const target = (60 * k) / lag
          if (target > 204) break
          if (target < 58) continue
          const spread = Math.max(1.4, (target * 0.028) / k)
          const low = Math.max(60, Math.floor(target - 2 * spread)),
            high = Math.min(200, Math.ceil(target + 2 * spread))
          for (let b = low; b <= high; b++) {
            const dist = (b - target) / spread
            votes[b] += amount * Math.exp(-0.5 * dist * dist) * Math.pow(k, -0.27)
          }
        }
      }
    }
    let best = 0,
      bpm = 0
    for (let b = 60; b <= 200; b++) {
      const score = votes[b] * (1 - 0.16 * Math.log2(b / 120) ** 2)
      if (score > best) {
        bpm = b
        best = score
      }
    }
    const quality = clamp01((best / Math.max(mass, 0.001) - 0.13) * 1.75)
    if (quality < 0.22) {
      this.confidence *= 0.91
      return
    }
    if (this.tempo === 0 || (Math.abs(bpm - this.tempo) > 5 && quality > this.confidence * 0.92)) {
      this.tempo = bpm
      this.beat = Math.round(this.beat)
      this.correction = 0
    } else if (Math.abs(bpm - this.tempo) <= 5) {
      this.tempo =
        Math.abs(this.tempo - bpm) < 0.3 ? bpm : Math.round((this.tempo * 0.74 + bpm * 0.26) * 10) / 10
    }
    this.confidence = this.confidence === 0 ? quality : 0.78 * this.confidence + 0.22 * quality
  }
}

export class Live {
  private data = new Float32Array(0)
  private previous = new Float32Array(0)
  private previousTime = -1
  private meanFlux = 0
  private deviation = 0
  private low = 0.04
  private mid = 0.025
  private high = 0.015
  private level = 0.1
  private baseline = 0
  private smoothed = 0
  private lastDrop = -Infinity
  private started = -1
  private clock = new BeatTracker()

  measure(analyzer: AnalyserNode, out: Signal) {
    if (this.data.length !== analyzer.frequencyBinCount) {
      this.data = new Float32Array(analyzer.frequencyBinCount)
      this.previous = new Float32Array(this.data.length)
    }
    analyzer.getFloatFrequencyData(this.data)
    this.update(analyzer.context.currentTime, analyzer.context.sampleRate / analyzer.fftSize, out)
  }

  private update(time: number, binSize: number, out: Signal) {
    const first = this.previousTime < 0
    if (first) this.started = time
    const dt = first ? 1 / 60 : Math.max(0, time - this.previousTime)
    if (dt < 0.001) return
    this.previousTime = time
    let bass = 0,
      mid = 0,
      high = 0,
      flux = 0,
      centroid = 0
    const limit = Math.min(this.data.length, Math.ceil(12000 / binSize))
    for (let i = 1; i < limit; i++) {
      const db = this.data[i],
        hz = i * binSize
      const p = db > -96 ? Math.pow(10, db * 0.1) : 0
      if (hz < 175) bass += p
      else if (hz < 1800) mid += p
      else high += p
      centroid += hz * p
      const bin = Math.log1p(110 * Math.sqrt(p))
      flux += Math.max(0, bin - this.previous[i]) / Math.sqrt(i)
      this.previous[i] = bin
    }
    const power = bass + mid + high
    const level = Math.sqrt(0.65 * bass + mid + high * 1.7)
    bass = Math.sqrt(bass)
    mid = Math.sqrt(mid)
    high = Math.sqrt(high)
    const scale = clamp01((level - 0.00012) / 0.00065)
    this.low = Math.max(0.0012, bass, this.low * decay(dt, 3.5))
    this.mid = Math.max(0.0012, mid, this.mid * decay(dt, 3.5))
    this.high = Math.max(0.0012, high, this.high * decay(dt, 3.5))
    this.level = Math.max(0.0015, level, this.level * decay(dt, 7))
    out.bass = follow(out.bass, (scale * bass) / this.low, dt, 0.014, 0.105)
    out.mid = follow(out.mid, (scale * mid) / this.mid, dt, 0.026, 0.138)
    out.treble = follow(out.treble, (scale * high) / this.high, dt, 0.014, 0.11)
    out.brightness = follow(
      out.brightness,
      power > 1e-8 ? Math.sqrt(centroid / (power * 12000)) : 0,
      dt,
      0.09,
      0.24,
    )
    out.energy = follow(out.energy, scale * Math.sqrt(level / this.level), dt, 0.17, 0.62)

    const noise = Math.max(0.012, this.deviation)
    const attack =
      first || dt > 0.25 ? 0 : scale * clamp01((flux - this.meanFlux - 1.7 * noise) / (4 * noise + 0.09))
    this.meanFlux = follow(this.meanFlux, flux, dt, 0.42, 0.42)
    this.deviation = follow(this.deviation, Math.abs(flux - this.meanFlux), dt, 0.48, 0.48)
    out.onset = Math.max(attack, out.onset * decay(dt, 0.073))
    this.clock.advance(time, dt, attack, out)

    // Causal buildup estimates from rising energy. Reserve drop accents for
    // a fresh transient after a real change in the short/long level ratio.
    this.baseline = follow(this.baseline, out.energy, dt, 3.4, 2.3)
    this.smoothed = follow(this.smoothed, out.energy, dt, 0.58, 0.65)
    const lift = this.smoothed - this.baseline
    out.build = follow(out.build, time - this.started > 2 ? clamp01((lift - 0.022) * 4) : 0, dt, 0.5, 0.34)
    if (
      time - this.started > 3 &&
      time - this.lastDrop > 3 &&
      attack > 0.5 &&
      out.bass > 0.54 &&
      this.baseline > 0.07 &&
      out.energy - this.smoothed > 0.12 &&
      lift > -0.09
    ) {
      out.drop = 1
      out.build = 0
      this.lastDrop = time
    } else out.drop *= decay(dt, 0.4)
  }
}
