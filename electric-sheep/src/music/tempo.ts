export const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
export function quantile(input: Float32Array, q: number) {
  return input.slice().sort()[Math.round((input.length - 1) * q)] || 0
}

// A four-beat comb reduces the pull of offbeat hats and syncopated kicks.
// Favor the faster of two equally strong pulse trains (e.g. 120 vs 60).
export function estimateTempo(flux: Float32Array, fps: number, contrast: number) {
  const empty = { bpm: 0, confidence: 0, beats: new Float32Array(0) }
  if (flux.length < 2.5 * fps || contrast < 0.025) return empty
  const maxLag = Math.ceil(4.1 * fps)
  const acf = new Float32Array(maxLag + 2)
  let mean = 0
  for (const x of flux) mean += x
  mean /= flux.length
  let variance = 0
  for (const x of flux) variance += (x - mean) ** 2
  if (variance < 0.00001) return empty
  for (let lag = Math.floor(0.27 * fps); lag <= maxLag; lag++) {
    let dot = 0
    for (let i = lag; i < flux.length; i++) dot += (flux[i] - mean) * (flux[i - lag] - mean)
    acf[lag] = clamp01((dot / variance) * Math.min(1.24, flux.length / Math.max(1, flux.length - lag)))
  }
  function corr(lag: number) {
    const j = Math.floor(lag)
    return acf[j] + (acf[j + 1] - acf[j]) * (lag - j)
  }
  let period = 0,
    best = 0
  for (let lag = fps * 0.3; lag <= fps; lag += 0.125) {
    const bpm = (60 * fps) / lag
    const strength = 0.52 * corr(lag) + 0.25 * corr(lag * 2) + 0.14 * corr(lag * 3) + 0.09 * corr(lag * 4)
    // An equally strong off-pulse at half the interval indicates a
    // complete faster pulse train rather than a slow beat with fills.
    const halfTime = bpm <= 100 && corr(lag * 0.5) > 0.86 * corr(lag) ? 0.82 : 1
    const score = strength * (1 - 0.17 * Math.log2(bpm / 119) ** 2) * halfTime
    if (score > best) {
      period = lag
      best = score
    }
  }
  if (best < 0.11) return empty

  // Dynamic programming on local novelty. Small period changes cost little.
  // Continue at the inferred pulse through rests instead of reacting to noise.
  const local = new Float32Array(flux.length)
  const previous = new Int32Array(flux.length)
  const minStep = Math.floor(period * 0.78),
    maxStep = Math.ceil(period * 1.22)
  const penalty = Float32Array.from({ length: maxStep + 1 }, (_, i) => 23 * ((i - period) / period) ** 2)
  for (let i = 0; i < flux.length; i++) {
    let score = -Infinity,
      parent = -1
    const max = Math.min(maxStep, i)
    for (let j = minStep; j <= max; j++) {
      const cost = local[i - j] - penalty[j]
      if (cost > score) {
        score = cost
        parent = i - j
      }
    }
    previous[i] = parent
    local[i] = (i < period && score < 0 ? 0 : score) + flux[i]
  }
  let end = flux.length - 1
  for (let i = flux.length - 1; i > flux.length - period; i--) if (local[i] > local[end]) end = i
  const path: number[] = []
  let hits = 0
  for (let i = end; i >= 0; i = previous[i]) {
    path.push(i)
    if (flux[i] > 0.24) hits++
  }
  path.reverse()
  if (path[0] < 0.2 * period && !flux[path[0]] && flux[path[1]] > 0.35) path.shift()
  if (hits < 4 || path.length < 4) return empty
  const confidence = clamp01((best - 0.09) * 1.65 + (0.24 * hits) / path.length) * clamp01(contrast / 0.16)
  if (confidence < 0.2) return empty

  // Smooth frame quantization while retaining gradual tempo changes.
  const beats = Float32Array.from(path, (frame, i) => {
    let sum = 0,
      weight = 0
    for (let j = Math.max(0, i - 3); j <= Math.min(path.length - 1, i + 3); j++) {
      const w = (4 - Math.abs(j - i)) * (0.2 + flux[path[j]])
      sum += w * (path[j] + (i - j) * period)
      weight += w
    }
    // Flux on the rising edge of a centered window leads a transient slightly.
    return Math.max(0, Math.min(flux.length - 0.01, (frame + sum / weight) / 2 + 0.009 * fps)) / fps
  })
  const intervals = new Float32Array(beats.length - 3)
  for (let i = 0; i < intervals.length; i++) intervals[i] = (beats[i + 3] - beats[i]) / 3
  const bpm = Math.round(600 / quantile(intervals, 0.5)) / 10
  const last = beats.at(-1)!
  const grid =
    beats.length > 4 && last > (flux.length - 1.5) / fps && flux.at(-1)! < 0.3 ? beats.slice(0, -1) : beats
  return { bpm: Math.max(60, Math.min(200, bpm)), confidence, beats: grid }
}
