// Lives on the audio thread. Derive hits from the sample counter, independent
// of display frame rate. No timers, sample packs or network requests.
const tau = Math.PI * 2
const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12)
const progressions = [
  [0, 5, 8, 3, 0, 10, 5, 7],
  [0, 0, 8, 5, 0, 3, 10, 5],
  [0, 8, 5, 10, 0, 8, 3, 10],
  [0, 3, 5, 0, 10, 8, 5, 7],
]
const scale = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15, 17, 19, 20, 22, 24]
class Loom extends AudioWorkletProcessor {
  constructor(options) {
    super()
    const o = options.processorOptions
    this.style = o.style
    this.root = o.root
    this.seed = o.seed
    this.density = 0.68
    this.tone = 0.59
    this.beatLen = (sampleRate * 60) / o.bpm
    this.step = 0
    this.frame = 0
    this.next = 0
    this.left = new Float32Array(Math.round(this.beatLen * 0.75))
    this.right = new Float32Array(Math.round(this.beatLen * 1.25))
    this.timeL = 0
    this.timeR = 0
    this.pad = new Float64Array(8)
    this.rates = new Float64Array(8)
    this.arps = new Float64Array(30)
    this.voice = 0
    this.kick = this.snare = this.hat = this.low = this.ping = this.sweep = 0
    this.bPhase = this.kPhase = this.sPhase = this.prev = this.bFreq = 0
    this.smooth = 0
    this.start = currentTime
    this.port.postMessage({ start: this.start })
    this.port.onmessage = ({ data }) => {
      if (data.reset) {
        this.frame = this.next = this.step = 0
        this.port.postMessage({ start: currentTime })
      }
      if (data.seed !== undefined) this.seed = data.seed
      if (data.density !== undefined) this.density = data.density
      if (data.tone !== undefined) this.tone = data.tone
    }
  }
  rand() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0
    return this.seed / 4294967296
  }
  strike(n, g) {
    const i = this.voice * 5
    this.voice = (this.voice + 1) % 6
    const v = this.arps
    v[i] = 0
    v[i + 1] = (tau * hz(n)) / sampleRate
    v[i + 2] = g
    v[i + 3] = Math.exp(-(this.style === 0 ? 2.4 : 5.8 + this.rand() * 4) / sampleRate)
    v[i + 4] = 0.14 + 0.72 * this.rand()
  }
  sequence() {
    const t = this.step++,
      k = t % 16,
      b = Math.floor(t / 16)
    const part = (b >> 3) % 8
    const inPart = (t % 128) / 128
    const build = part === 2 || part === 5
    const drop = part === 3 || part === 6
    const open = part === 4 || part === 7
    const w = this.style
    const cloud = w === 0,
      garage = w === 2,
      dub = w === 3
    const strength = this.density * (drop ? 1.3 : open ? 0.37 : build ? 0.5 + inPart : 0.83)
    const degree = progressions[w][(b >> 1) % 8]
    const third = degree === 8 || degree === 3 || degree === 10 ? 4 : 3
    const chord = [0, third, 7, degree === 5 ? 10 : 14]
    if (k === 0) {
      for (let j = 0; j < 8; j++) {
        this.rates[j] =
          ((hz(this.root + 12 + degree + chord[j >> 1] + (j % 2) * 12) * tau) / sampleRate) *
          (j % 2 ? 1.0018 : 0.9984)
      }
    }
    this.padTarget = (cloud ? 0.48 : dub ? 0.32 : 0.225) * (1 - 0.45 * strength)
    this.sweep = build ? inPart ** 3 * 0.26 : 0
    const drum = cloud
      ? k === 0 || k === 10
      : garage
        ? [0, 6, 10].includes(k) || (k === 15 && this.rand() < 0.52)
        : dub
          ? k === 0 || k === 7 || k === 10
          : k % 4 === 0
    if (drum && (!open || k === 0) && !(build && inPart > 0.96)) {
      this.kick = cloud ? 0.31 : drop ? 0.84 : 0.67
      this.kPhase = 0
      this.glide = 1
    }
    if (
      !cloud &&
      ((!open && (k === 4 || k === 12)) || (build && inPart > 0.7 && k % (inPart > 0.89 ? 1 : 2) === 0))
    ) {
      this.snare = build ? 0.13 + inPart * 0.17 : dub ? 0.34 : 0.46
      this.sPhase = 0
    }
    if (!cloud && this.rand() < strength * (k % 4 === 2 ? 1.65 : 0.47)) {
      this.hat = k % 4 === 2 ? 0.22 : 0.08
      this.hatDecay = Math.exp(-(k % 4 === 2 ? 25 : 65) / sampleRate)
    }
    if (k === 0 || ((k === 6 || k === 10 || k === 14) && !cloud && this.rand() < strength + 0.2)) {
      this.bFreq =
        (hz(this.root + (degree === 10 ? -2 : degree) + (k === 6 && this.rand() < 0.4 ? 7 : 0)) * tau) /
        sampleRate
      this.low = cloud ? 0.13 : open ? 0.19 : drop ? 0.5 : 0.37
    }
    const melody = this.rand()
    if (k === 0 || melody < strength * (cloud ? 0.2 : garage ? 0.44 : dub ? 0.25 : 0.68)) {
      const note =
        k % 4 === 0
          ? degree + chord[Math.floor(this.rand() * 4)]
          : scale[(Math.floor(this.rand() * 4) + (t % 7) + (b % 4)) % 13]
      this.strike(
        this.root + 24 + note + (this.rand() < 0.17 ? 12 : 0),
        (0.118 + 0.108 * this.rand()) * (w === 1 ? 0.77 : 1),
      )
    }
    const swing = garage ? 0.155 : dub ? 0.085 : 0
    this.next = Math.round(((this.step + (this.step % 2 ? swing : 0)) * this.beatLen) / 4)
  }
  process(_, outputs) {
    const [L, R] = outputs[0]
    if (!R) return true
    const v = this.arps,
      pad = this.pad,
      freq = this.rates
    const sec = 1 / sampleRate,
      unit = sec * tau
    const decK = Math.exp(-12 * sec),
      decS = Math.exp(-22 * sec),
      decG = Math.exp(-85 * sec)
    const decB = Math.exp(-(this.style === 0 ? 0.9 : 3.2) * sec)
    for (let i = 0; i < L.length; i++) {
      if (this.frame++ >= this.next) this.sequence()
      const noise = 2 * Math.random() - 1
      const fizz = noise - this.prev
      this.prev = noise
      this.kPhase += unit * (49 + 130 * this.glide)
      this.glide *= decG
      const k = this.kick * Math.sin(this.kPhase)
      this.kick *= decK
      this.sPhase += unit * 190
      const hit = this.snare * (Math.sin(this.sPhase) * 0.5 + noise * 0.68) + this.hat * fizz * 0.55
      this.snare *= decS
      if (this.hat) this.hat *= this.hatDecay
      this.bPhase += this.bFreq
      const bass = this.low * (Math.sin(this.bPhase) + 0.21 * Math.sin(2 * this.bPhase))
      this.low *= decB
      this.smooth += (this.padTarget - this.smooth) * (0.00009 * 48000 * sec)
      let a = 0,
        b = 0
      for (let j = 0; j < 8; j += 2) {
        a += Math.sin((pad[j] += freq[j]))
        b += Math.sin((pad[j + 1] += freq[j + 1]))
      }
      const padL = (a * 0.155 + b * 0.085) * this.smooth
      const padR = (b * 0.155 + a * 0.085) * this.smooth
      let pl = 0,
        pr = 0
      for (let j = 0; j < v.length; j += 5) {
        if (v[j + 2] < 0.00003) continue
        const p = (v[j] += v[j + 1]),
          g = (v[j + 2] *= v[j + 3])
        const sound = g * Math.sin(p + (this.style === 3 ? 5 : 10) * this.tone * g * Math.sin(p * 2.003))
        pl += sound * (1 - v[j + 4])
        pr += sound * v[j + 4]
      }
      this.ping += (noise - this.ping) * 0.125
      const sweep = this.ping * this.sweep
      const l = this.left[this.timeL],
        r = this.right[this.timeR]
      this.left[this.timeL] = pr + padR * 0.29 + r * 0.5
      this.right[this.timeR] = pl + padL * 0.29 + l * 0.42
      if (++this.timeL === this.left.length) this.timeL = 0
      if (++this.timeR === this.right.length) this.timeR = 0
      const duck = 1 - 0.95 * this.kick
      const center = k + hit + sweep + duck * bass
      L[i] = Math.tanh(1.15 * (center + duck * (padL + pl + 0.53 * l)))
      R[i] = Math.tanh(1.15 * (center + duck * (padR + pr + 0.53 * r)))
    }
    return true
  }
}
registerProcessor('fractal-loom', Loom)
