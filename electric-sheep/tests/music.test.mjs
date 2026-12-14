import test from 'node:test'
import assert from 'node:assert/strict'
import { analyzePCM, SAMPLE_RATE } from '../src/music/analysis.ts'
import { sampleSong } from '../src/music/playback.ts'
import { emptySignal } from '../src/music/types.ts'
import { Live } from '../src/music/Live.ts'

// All fixtures are deterministic and require neither the browser nor codecs.
const clicks = (bpm, len, gain = () => 0.7, offset = 0.2) =>
  Float32Array.from({ length: SAMPLE_RATE * len }, (_, i) => {
    const t = i / SAMPLE_RATE,
      phase = (t - offset) % (60 / bpm)
    return t < offset ? 0 : Math.sin(2 * Math.PI * 70 * phase) * Math.exp(-phase / 0.045) * gain(t)
  })
test('Offline beat tracker follows offset, low tempo, club tempo and double time', () => {
  for (const bpm of [72, 98, 120, 130, 174]) {
    const map = analyzePCM(clicks(bpm, 18))
    assert.ok(Math.abs(map.bpm - bpm) < 0.8, `estimated ${map.bpm} for ${bpm}`)
    assert.ok(map.confidence > 0.7)
    assert.ok(Math.abs(map.beats[0] - 0.2) < 0.03)
    for (let i = 1; i < map.beats.length; i++)
      assert.ok(Math.abs(map.beats[i] - map.beats[i - 1] - 60 / bpm) < 0.035)
    assert.ok(map.waveform.every((v) => v >= 0 && v <= 1))
  }
})
test('Arrangement and pre-drop ramps follow changes in measured energy', () => {
  const map = analyzePCM(
    clicks(120, 32, (t) => (t < 8 ? 0.14 : t < 16 ? 0.18 + (t - 8) * 0.02 : t < 24 ? 1 : 0.14)),
  )
  const drop = map.sections.find((s) => s.label === 'Drop')
  assert.ok(drop)
  assert.ok(Math.abs(drop.start - 16.2) < 0.1)
  assert.ok(map.sections.some((s) => s.label === 'Build'))
  const sample = (t) => sampleSong(map, t, emptySignal())
  assert.ok(sample(15.9).build > sample(11).build)
  assert.ok(sample(16.3).drop > 0.4)
  assert.ok(sample(18).drop < 0.1)
  assert.ok(sample(21).energy > sample(5).energy + 0.24)
  assert.equal(map.sections[0].start, 0)
  assert.equal(map.sections.at(-1).end, map.duration)
  for (let i = 1; i < map.sections.length; i++) assert.equal(map.sections[i - 1].end, map.sections[i].start)
})
test('Song position controls playback, including reverse seeks and loop wraps', () => {
  const map = analyzePCM(clicks(120, 32))
  const out = emptySignal()
  const first = { ...sampleSong(map, 0.45, out) }
  sampleSong(map, 27, out)
  assert.ok(out.section > 0)
  assert.ok(Math.abs(out.beat - 53.6) < 0.1)
  sampleSong(map, 0.45, out)
  assert.deepEqual(out, first)
  assert.ok(Math.abs(out.beat - 0.5) < 0.1)
  assert.ok(map.sections.every((s) => s.label !== 'Drop'))
})
test('Silence, a steady sine and a one-sample file do not invent a tempo', () => {
  for (const data of [
    new Float32Array(1),
    new Float32Array(8 * SAMPLE_RATE),
    Float32Array.from(
      { length: SAMPLE_RATE * 12 },
      (_, i) => Math.sin((2 * Math.PI * 250 * i) / SAMPLE_RATE) * 0.4,
    ),
  ]) {
    const map = analyzePCM(data)
    assert.equal(map.bpm, 0)
    assert.equal(map.beats.length, 0)
    for (const time of [0, 0.35, 40, NaN])
      assert.ok(Object.values(sampleSong(map, time, emptySignal())).every(Number.isFinite))
  }
})
test('Live analyzer locks to audio-clock transients, then releases in silence', () => {
  const live = new Live(),
    signal = emptySignal()
  let activity = 0
  const run = (time, playing) => {
    live.measure(
      {
        frequencyBinCount: 512,
        fftSize: 1024,
        context: { currentTime: time, sampleRate: 48000 },
        getFloatFrequencyData: (data) => {
          data.fill(-Infinity)
          if (playing) data[1] = -22 - (60 * ((time + 0.0001) % (60 / 125))) / 0.25
        },
      },
      signal,
    )
    activity = Math.max(activity, signal.onset)
  }
  for (let i = 0; i < 720; i++) run(i / 60, true)
  assert.ok(activity > 0.7)
  assert.ok(Math.abs(signal.bpm - 125) < 1)
  assert.ok(signal.confidence > 0.6)
  for (let i = 720; i < 1200; i++) run(i / 60, false)
  assert.ok(signal.energy < 0.01)
  assert.equal(signal.confidence, 0)
  assert.equal(signal.bpm, 0)
})
