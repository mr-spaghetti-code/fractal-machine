import type { SongMap } from './types.ts'
import { clamp01, estimateTempo, quantile } from './tempo.ts'
import { sections } from './sections.ts'

export const SAMPLE_RATE = 12000
const FPS = 100,
  HOP = SAMPLE_RATE / FPS
const N = 512,
  bins = N / 2
const freqs = [100, 175, 300, 550, 1000, 1800, 3100, 6000]

// Reuse one in-place, bit-reversed radix-2 FFT for the whole track.
function spectrum() {
  const re = new Float32Array(N)
  const im = new Float32Array(N)
  const rev = new Uint16Array(N)
  const hann = new Float32Array(N)
  const cosine = new Float32Array(bins)
  const sine = new Float32Array(bins)
  for (let i = 0; i < N; i++) {
    rev[i] = (rev[i >> 1] >> 1) | ((i & 1) * bins)
    hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1))
    if (i < bins) {
      cosine[i] = Math.cos((2 * Math.PI * i) / N)
      sine[i] = -Math.sin((2 * Math.PI * i) / N)
    }
  }
  return (pcm: Float32Array, center: number, power: Float32Array) => {
    im.fill(0)
    for (let i = 0; i < N; i++) re[rev[i]] = (pcm[center - bins + i] || 0) * hann[i]
    for (let step = 1; step < N; step *= 2) {
      const stride = N / (2 * step)
      for (let base = 0; base < N; base += step * 2) {
        for (let j = 0; j < step; j++) {
          const a = base + j,
            b = a + step
          const x = re[b] * cosine[j * stride] - im[b] * sine[j * stride]
          const y = re[b] * sine[j * stride] + im[b] * cosine[j * stride]
          re[b] = re[a] - x
          im[b] = im[a] - y
          re[a] += x
          im[a] += y
        }
      }
    }
    for (let i = 1; i < bins; i++) power[i] = (re[i] * re[i] + im[i] * im[i]) * (16 / (N * N))
  }
}

// Zero-phase smoothing for song envelopes. The live analyzer uses causal
// attack/decay instead, because those samples have no future context.
function smooth(a: Float32Array, tau: number) {
  const gain = 1 - Math.exp(-1 / (FPS * tau))
  for (let i = 1; i < a.length; i++) a[i] = a[i - 1] + (a[i] - a[i - 1]) * gain
  for (let i = a.length - 2; i >= 0; i--) a[i] = a[i + 1] + (a[i] - a[i + 1]) * gain
  return a
}

function normalize(values: Float32Array, minimum: number) {
  const scale = 1 / Math.max(minimum, quantile(values, 0.96), quantile(values, 0.997) * 0.57)
  for (let i = 0; i < values.length; i++) values[i] = clamp01(values[i] * scale)
}

export function analyzePCM(pcm: Float32Array): SongMap {
  const duration = pcm.length / SAMPLE_RATE
  if (!Number.isFinite(duration) || duration <= 0) throw Error('The track is empty.')
  const frames = Math.ceil(pcm.length / HOP)
  const series = () => new Float32Array(frames)
  const bass = series(),
    mid = series(),
    treble = series(),
    energy = series(),
    brightness = series()
  const onset = series(),
    build = series(),
    drop = series()
  const color = freqs.map(series)
  const fft = spectrum()
  const power = new Float32Array(bins)
  const prev = new Float32Array(bins)
  const index = Uint8Array.from(power, (_, i) => freqs.findIndex((f) => (i * SAMPLE_RATE) / N < f))
  let maxPower = 0

  for (let t = 0; t < frames; t++) {
    fft(pcm, t * HOP, power)
    let attack = 0,
      lo = 0,
      m = 0,
      hi = 0,
      centroid = 0
    for (let j = 1; j < bins; j++) {
      const k = index[j],
        p = power[j]
      color[k][t] += p
      if (k < 2) lo += p
      else if (k < 6) m += p
      else hi += p
      centroid += p * j
      // Compressed multiband flux. Balance the number of bins in each band
      // so rhythmic low frequencies survive the larger high-frequency band.
      const x = Math.log1p(96 * Math.sqrt(p))
      attack += Math.max(0, x - prev[j]) / Math.sqrt(j)
      prev[j] = x
    }
    const total = lo + m + hi
    maxPower = Math.max(maxPower, total)
    onset[t] = attack
    bass[t] = Math.sqrt(lo)
    mid[t] = Math.sqrt(m)
    treble[t] = Math.sqrt(hi)
    brightness[t] = total > 1e-8 ? Math.sqrt(centroid / (bins * total)) : 0
    energy[t] = Math.sqrt(0.65 * lo + m + 1.7 * hi)
  }

  // A local noise floor suppresses steady noise. Short-window flux follows
  // attack timing more closely than peaks in the smoothed loudness curve.
  const floor = smooth(onset.slice(), 0.105)
  let totalFlux = 0,
    totalContrast = 0
  for (let i = 0; i < frames; i++) {
    totalFlux += onset[i]
    onset[i] = Math.max(0, onset[i] - floor[i] * 1.24)
    totalContrast += onset[i]
  }
  smooth(onset, 0.013)
  normalize(onset, 0.002)
  const contrast = maxPower < 1e-7 ? 0 : totalContrast / (totalFlux + 0.0001)
  const rhythm = estimateTempo(onset, FPS, contrast)

  const waveform = new Float32Array(Math.min(2000, frames))
  for (let i = 0; i < frames; i++) {
    const j = Math.floor((i * waveform.length) / frames)
    waveform[j] = Math.max(waveform[j], energy[i])
  }
  normalize(waveform, 0.0005)
  for (let i = 0; i < waveform.length; i++) waveform[i] = Math.sqrt(waveform[i])
  for (const band of [bass, mid, treble]) {
    smooth(band, 0.055)
    normalize(band, 0.001)
  }
  for (let i = 0; i < frames; i++) {
    let total = 0
    for (const band of color) total += Math.sqrt(band[i])
    for (const band of color) band[i] = Math.sqrt(band[i]) / (total + 0.00001)
    energy[i] = Math.sqrt(energy[i])
  }
  smooth(energy, 0.28)
  normalize(energy, 0.03)
  smooth(brightness, 0.11)
  const map: SongMap = {
    duration,
    ...rhythm,
    waveform,
    sections: [],
    fps: FPS,
    bass,
    mid,
    treble,
    energy,
    brightness,
    onset,
    build,
    drop,
  }
  map.sections = sections(map, color)
  return map
}
