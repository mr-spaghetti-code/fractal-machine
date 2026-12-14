import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Evolution } from '../src/direction/Evolution.ts'
import { Director } from '../src/direction/index.ts'
import { emptySignal } from '../src/music/types.ts'
import { factory, parameters } from '../src/scenes.ts'
import { initial, parseSession } from '../src/session.ts'

test('Evolution has run-specific paths, stays in the favorite pool and never mutates a preset', () => {
  const pool = [factory[0], factory[4], factory[15], factory[18]]
  const before = structuredClone(pool)
  const sequence = (seed) => {
    const evo = new Evolution(seed)
    let last = pool[0]
    const output = []
    for (let j = 0; j < 80; j++) {
      const branch = evo.breed(last, pool, 0.9)
      assert(pool.some((s) => s.id === branch.id))
      assert.notEqual(branch.id, last.id)
      assert.notEqual(branch.seed, 0)
      assert.equal(evo.duration(16) % 4, 0)
      output.push(branch)
      last = branch
    }
    return output
  }
  assert.deepEqual(sequence(12), sequence(12))
  assert.notDeepEqual(sequence(12), sequence(13))
  assert.deepEqual(pool, before)
})
test('Accelerating musical motion stays continuous at spline joins and decays to the original deck', () => {
  const evo = new Evolution(36)
  const base = factory[0]
  let previous = { ...base },
    hues = []
  for (let i = 0; i < 5400; i++) {
    evo.advance(1 / 60, i < 2100 ? 94 : 168, 1, i < 2900 ? 8 : 32)
    const p = evo.pose(base, 0)
    for (const [key, [, lo, hi]] of Object.entries(parameters)) {
      assert(p[key] >= lo && p[key] <= hi)
    }
    assert(Math.abs(p.zoom - previous.zoom) < 0.024)
    assert(Math.abs(p.seed - previous.seed) < 0.11)
    assert(Math.abs(p.hue - previous.hue) < 5)
    previous = { ...p }
    hues.push(p.hue)
  }
  assert(Math.max(...hues) - Math.min(...hues) > 38)
  for (let i = 0; i < 360; i++) evo.advance(1 / 60, 120, 0, 16)
  assert.equal(evo.pose(base, 0), base)
})
test('Continuous variation follows musical time at different refresh rates', () => {
  const pose = (rate) => {
    const e = new Evolution(1122)
    for (let i = 0; i < rate * 37; i++) e.advance(1 / rate, 123, 0.76, 16)
    return e.pose(factory[3], 1)
  }
  const a = pose(30),
    b = pose(120)
  for (const key of ['seed', 'warp', 'hue', 'zoom', 'pitch']) assert(Math.abs(a[key] - b[key]) < 1e-7)
})
test('Accents respond to the drum grid, decay between hits, never invent light in silence and mute independently', () => {
  for (const treatment of [0, 1, 2]) {
    const d = new Director()
    let flash = 0,
      mirror = 0,
      prev = 0,
      count = 0
    for (let i = 0; i < 480; i++) {
      const beat = i / 30,
        pulse = Math.exp(-7 * (beat % 1))
      const song = {
        ...emptySignal(),
        bpm: 120,
        confidence: 1,
        energy: 0.64,
        bass: 0.82 * pulse,
        treble: 0.48,
        onset: pulse,
        beat,
        pulse,
      }
      const v = d.step(song, 1 / 60, { treatment, accents: 1 })
      flash = Math.max(flash, v.fx.flash)
      mirror = Math.max(mirror, v.fx.mirror)
      if (v.fx.flash > 0.25 && prev <= 0.25) count++
      prev = v.fx.flash
    }
    assert(flash > 0.39 && mirror > 0.54)
    assert(count >= 4 && count <= 16)
    const quiet = d.step({ ...emptySignal(), energy: 0.9, drop: 1 }, 1 / 60, { treatment, accents: 0 })
    assert.equal(quiet.fx.flash, 0)
    assert.equal(quiet.fx.horizontal, 0)
    d.reset()
    for (let i = 0; i < 180; i++) {
      const v = d.step({ ...emptySignal(), bpm: 120, beat: i / 30, confidence: 1, pulse: 1 }, 1 / 60, {
        treatment,
      })
      assert.equal(v.fx.flash, 0)
      assert.equal(v.fx.mirror, 0)
    }
  }
})
test('Older sets accept the new controls and invalid values never reach the GPU', () => {
  const s = initial()
  s.show.variation = 4
  s.show.period = 0
  delete s.show.accents
  const { show } = parseSession(JSON.stringify(s))
  assert.equal(show.variation, 1)
  assert.equal(show.period, 16)
  assert.equal(show.accents, 0.84)
})
