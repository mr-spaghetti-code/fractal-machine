import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Director, treatments } from '../src/direction/index.ts'
import { factory } from '../src/scenes.ts'
import { emptySignal } from '../src/music/types.ts'

function song() {
  const sections = ['Intro', 'Build', 'Drop', 'Break', 'Peak', 'Outro'].map((label, i) => ({
    label,
    energy: [0.1, 0.59, 0.9, 0.2, 0.88, 0.25][i],
    start: i * 8,
    end: i * 8 + 8,
  }))
  return {
    bpm: 120,
    confidence: 1,
    duration: 48,
    fps: 8,
    bass: new Float32Array(384).fill(0.7),
    treble: new Float32Array(384).fill(0.3),
    sections,
  }
}
const signal = {
  ...emptySignal(),
  bpm: 120,
  confidence: 1,
  bass: 0.72,
  mid: 0.42,
  treble: 0.64,
  energy: 0.72,
  brightness: 0.36,
}

test('The score respects assignments, pool membership and musical boundaries', () => {
  const d = new Director()
  const map = song(),
    pool = [factory[4], factory[7], factory[0], factory[1]]
  const assignments = { 2: pool[1].id, 4: 'missing-id' }
  const first = d.plan(map, pool, assignments)
  assert.equal(first.length, map.sections.length)
  assert.deepEqual(first, d.plan(song(), pool, assignments))
  assert.equal(first[2].assigned, true)
  assert.equal(first[2].index, 1)
  assert.equal(first[4].assigned, false)
  for (const [i, cue] of first.entries()) {
    assert.equal(cue.sceneId, pool[cue.index].id)
    if (i === 0) continue
    assert.notEqual(cue.sceneId, first[i - 1].sceneId)
    assert.ok(cue.at > map.sections[i - 1].start)
    assert.ok(cue.at < map.sections[i].start)
    assert.equal(cue.at + (cue.beats * 60) / map.bpm, map.sections[i].start)
  }
  assert.deepEqual(d.plan(map, []), [])
})

test('Cues fire once per transition, allow scrubbing and never hijack manual playback', () => {
  const d = new Director(),
    map = song()
  d.plan(map)
  const tick = (time, auto = true) => d.step(signal, 1 / 60, { time, auto }).cue
  assert.equal(tick(0, false), null)
  assert.equal(tick(0).section, 0)
  assert.equal(tick(0.1), null)
  const cue = d.score[2]
  assert.equal(tick(cue.at - 0.01).section, 1)
  assert.equal(tick(cue.at), cue)
  assert.equal(tick(cue.at + 0.1), null)
  assert.equal(tick(cue.at + 0.2, false), null)
  assert.equal(tick(40).section, 5)
  assert.equal(tick(2).section, 0)
  assert.equal(tick(2.01), null)
})

test('Pre-analysis pulls back into a drop and releases through the next measure', () => {
  const d = new Director()
  d.plan(song())
  const tick = (section, seconds) =>
    structuredClone(d.step({ ...signal, section, beat: seconds * 2 }, 1 / 60, { time: seconds }))
  for (let i = 0; i < 479; i++) tick(1, 8 + i / 60)
  const peak = tick(1, 16 - 1 / 60)
  for (let i = 0; i < 7; i++) tick(2, 16 + i / 60)
  const release = tick(2, 16 + 7 / 60)
  assert.ok(peak.fx.build > 0.73 && release.fx.build < 0.2)
  assert.ok(release.fx.flare > peak.fx.flare + 0.28)
  assert.ok(release.fx.ripple > peak.fx.ripple + 0.28)
  assert.ok(release.speed > peak.speed + 0.29)
  assert.ok(release.fx.hit > 0.7)
  for (let i = 8; i < 240; i++) tick(2, 16 + i / 60)
  assert.ok(tick(2, 20).fx.hit < 0.01)
})

test('Treatments orchestrate distinct channels and bypass exactly', () => {
  const held = treatments.map((_, treatment) => {
    const d = new Director()
    let v
    for (let i = 0; i < 240; i++) v = d.step({ ...signal, beat: 22, energy: 0.96 }, 1 / 60, { treatment })
    const active = structuredClone(v)
    const muted = d.step(signal, 1 / 60, { amount: 0, treatment })
    assert.equal(muted.speed, 1)
    assert.ok([muted.warp, muted.hue, muted.depth, ...Object.values(muted.fx)].every((x) => x === 0))
    return active
  })
  const [orbit, prism, echo] = held
  assert.ok(orbit.depth > echo.depth && orbit.depth > prism.depth)
  assert.ok(prism.fx.mirror > 0.75 && orbit.fx.mirror === 0)
  assert.ok(echo.fx.echo > orbit.fx.echo * 2 && echo.speed < prism.speed)
})

test('Live cues require active music and respect the refractory period', () => {
  const d = new Director()
  const step = (s) => d.step(s, 1 / 30, { treatment: 1, auto: true })
  for (let i = 0; i < 600; i++) assert.equal(step(emptySignal()).cue, null)
  const cues = []
  for (let i = 0; i < 300; i++) {
    const v = step({ ...signal, beat: i / 15 })
    if (v.cue) cues.push(i)
  }
  assert.equal(cues.length, 1)
  assert.ok(cues[0] >= 239)
  for (let i = 0; i < 48; i++) assert.equal(step({ ...signal, drop: 1 }).cue, null)
})

test('Frame-independent envelopes stay in bounds at both 30 and 120 Hz', () => {
  const sample = (hz) => {
    const d = new Director()
    let frame
    for (let i = 0; i < hz * 4; i++) {
      const x = i / hz
      frame = d.step(
        { ...signal, beat: 2 * x, build: x < 3 ? x / 3 : 0, drop: x >= 3 ? Math.exp(-2 * (x - 3)) : 0 },
        1 / hz,
        { time: x },
      )
      assert.ok(Object.values(frame.fx).every((n) => n >= 0 && n <= 1))
      assert.ok(frame.speed > 0)
    }
    return frame
  }
  const low = sample(30),
    high = sample(120)
  for (const key in low.fx) assert.ok(Math.abs(low.fx[key] - high.fx[key]) < 0.033, key)
  assert.ok(Math.abs(low.speed - high.speed) < 0.025)
})

test('Tempo drift uses the detected grid for the lead-in, not just the average BPM', () => {
  const d = new Director(),
    map = song()
  map.beats = Float32Array.from({ length: 96 }, (_, i) => i * 0.5)
  map.beats[30] = 14.92
  const score = d.plan(map, factory, {}, 0)
  assert.equal(score[2].at, map.beats[30])
})

test('A quiet mapped buildup can draw tension through silence without inventing a hit', () => {
  const d = new Director(),
    map = song()
  d.plan(map)
  let frame
  for (let i = 0; i < 300; i++)
    frame = d.step({ ...emptySignal(), section: 1 }, 1 / 60, { time: 11 + i / 60 })
  assert.ok(frame.fx.build > 0.7)
  assert.equal(frame.fx.hit, 0)
  assert.equal(frame.fx.flare, 0)
})

test('Steady tracks vary their scene vocabulary and avoid immediate repetition', () => {
  const map = song()
  map.sections = Array.from({ length: 24 }, (_, i) => ({
    label: 'Flow',
    energy: 0.85,
    start: i * 2,
    end: i * 2 + 2,
  }))
  for (let i = 0; i < treatments.length; i++) {
    const score = new Director().plan(map, factory, {}, i)
    assert.ok(new Set(score.map((c) => c.sceneId)).size > 12)
    for (let j = 1; j < score.length; j++) {
      assert.notEqual(score[j - 1].sceneId, score[j].sceneId)
      assert.ok(score[j - 1].at + score[j - 1].beats * 0.5 <= score[j].at)
    }
  }
})

test('A natural wrap keeps motion continuous and re-arms the opening cue', () => {
  const d = new Director()
  d.plan(song())
  const tick = (time) => d.step(signal, 1 / 60, { time, auto: true })
  for (let i = 0; i < 60; i++) tick(47 + i / 60)
  const opening = tick(0)
  assert.equal(opening.cue.section, 0)
  assert.ok(opening.fx.energy > 0.7)
  assert.equal(tick(1 / 60).cue, null)
  assert.ok(tick(8).fx.energy < 0.1)
})

test('A drop gets one four-bar optical passage, including after a seek or tempo change', () => {
  const map = song()
  map.beats = Float32Array.from({ length: 96 }, (_, i) => i * 0.5)
  map.beats[33] = 16.58
  map.beats[47] = 23.4
  for (const treatment of [0, 1, 2]) {
    const d = new Director()
    d.plan(map, factory, {}, treatment)
    const frame = (beat, accents = 0.75) => {
      const t = map.beats[beat]
      const pulse = beat % 2
      const s = { ...signal, section: Math.floor(t / 8), beat, treble: pulse, bass: 1 - pulse, drop: pulse }
      const { mirror, prism, horizontal } = d.step(s, 1 / 60, { time: t, accents }).fx
      return [mirror, prism, horizontal]
    }
    const dry = [0, 0, 0]
    for (let i = 0; i <= 32; i++) assert.deepEqual(frame(i), dry)
    const held = frame(34)
    assert.ok(held[0] > 0.6 && held[1] > 0.08)
    for (let i = 35; i <= 46; i++) assert.deepEqual(frame(i), held)
    for (const i of [47, 33]) {
      const half = frame(i)
      assert.equal(half[0], held[0] / 2)
      assert.equal(half[1], held[1] / 2)
    }
    for (let i = 48; i <= 63; i++) assert.deepEqual(frame(i), dry)
    d.reset()
    assert.deepEqual(frame(40), held)
    assert.deepEqual(frame(40, 0), dry)
  }
})

test('Live drums and lost beat lock cannot pivot, pulse or retrigger a held reflection', () => {
  for (const hz of [30, 120]) {
    const d = new Director()
    const steps = hz / 2
    let held
    for (let i = 0; i <= steps * 40; i++) {
      const beat = i / steps
      const hit = beat % 1 < 0.25 ? 1 : 0
      const s = {
        ...signal, beat, confidence: beat > 11 && beat < 13 ? 0 : 1,
        treble: hit, bass: 1 - hit, drop: hit, onset: hit, section: Math.floor(beat / 4),
      }
      const { mirror, prism, horizontal } = d.step(s, 1 / hz, {}).fx
      if (beat < 8 || beat > 24) assert.deepEqual([mirror, prism], [0, 0])
      if (beat === 11) {
        held = [mirror, prism, horizontal]
        assert.ok(mirror > 0.8 && prism > 0.1 && horizontal === 1)
      }
      if (beat >= 11 && beat <= 21) assert.deepEqual([mirror, prism, horizontal], held)
    }
  }
})
