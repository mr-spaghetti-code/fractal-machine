import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { installSearch, operations, routes } from '../src/direction/Discovery.ts'
import { Evolution } from '../src/direction/Evolution.ts'
import { factory } from '../src/scenes.ts'
import { initial, parseSession } from '../src/session.ts'
import { emptySignal } from '../src/music/types.ts'

installSearch(readFileSync(new URL('../src/direction/discovery.wasm', import.meta.url)))
const genes = (f) => [0, 4, 8].map((i) => f.slice(i, i + 4))

test('A fixed seed breeds reproducible, evolving operations with the same starting scene', () => {
  const starting = factory[30]
  const a = new Evolution(31337),
    b = new Evolution(31337)
  let parent = starting
  const paths = new Set(),
    used = new Set(),
    words = new Set()
  for (let i = 0; i < 160; i++) {
    const child = a.breed(parent, [starting], 0.93)
    const copy = b.breed(parent, [starting], 0.93)
    assert.deepEqual(child, copy)
    assert.equal(child.id, starting.id)
    assert.ok(child.formula.length === 16 && child.formula.every(Number.isFinite))
    if (parent.formula) {
      const old = genes(parent.formula).map((g) => JSON.stringify(g))
      const next = genes(child.formula).map((g) => JSON.stringify(g))
      assert(next.some((g) => old.includes(g)))
      assert(next.some((g) => !old.includes(g)))
    }
    for (const [op] of genes(child.formula)) used.add(op)
    paths.add(child.formula[13])
    words.add([0, 4, 8, 13].map((i) => child.formula[i]).join('/'))
    parent = child
  }
  assert.equal(used.size, operations.length)
  assert.equal(paths.size, routes.length)
  assert(words.size > 120)
  assert.equal(starting.formula, null)
})
test('Turning mutation down leaves saved formulas intact. Old sets still load.', () => {
  const e = new Evolution(7586)
  const saved = { ...e.breed(factory[0], [factory[31]], 1), id: 'custom-test' }
  assert.deepEqual(e.breed(factory[0], [saved], 1, 0).formula, saved.formula)
  assert.deepEqual(e.breed(factory[0], [saved], 0), saved)
  const set = structuredClone(initial())
  delete set.deck[0].formula
  delete set.show.mutation
  delete set.show.camera
  assert.deepEqual(parseSession(JSON.stringify(set)), initial())
  set.saved = [saved]
  const roundtrip = parseSession(JSON.stringify(set))
  assert.deepEqual(roundtrip.saved, [saved])
  const malformed = [[], [...saved.formula, 1]]
  for (const [i, v] of [
    [0, 0],
    [4, 13],
    [8, 3.5],
    [1, 8],
    [3, 2],
    [12, null],
    [13, 6],
    [15, '0'],
  ]) {
    const bad = saved.formula.slice()
    bad[i] = v
    malformed.push(bad)
  }
  for (const formula of malformed) {
    set.saved = [{ ...saved, formula }]
    assert.throws(() => parseSession(JSON.stringify(set)))
  }
})
test('Lens pulls back in silence, follows a sustained phrase and rejects beat jitter', () => {
  const e = new Evolution(17),
    quiet = new Evolution(17)
  const song = emptySignal()
  let prev = 1,
    wide = 1,
    close = 0
  const fixed = { ...factory[0], zoom: 1 }
  for (let i = 0; i < 7200; i++) {
    song.energy = song.bass = i > 400 && i < 2200 ? 1 : 0
    song.pulse = song.onset = i % 30 === 0 ? 1 : 0
    e.advance(1 / 60, 120, 0, 16, 0.8, song)
    quiet.advance(1 / 60, 120, 0, 16, 0.8)
    const zoom = e.pose(fixed, 0).zoom,
      still = quiet.pose(fixed, 1).zoom
    assert.equal(zoom, e.pose(fixed, 1).zoom)
    assert(Math.abs(zoom - prev) < 0.002)
    if (i < 400) assert.equal(zoom, still)
    if (i === 1100) assert(zoom > still + 0.045)
    if (i > 5000) assert(Math.abs(zoom - still) < 0.00001)
    prev = zoom
    wide = Math.min(wide, zoom)
    close = Math.max(close, zoom)
  }
  assert(wide > 0.68 && wide < 0.78 && close < 1.14)
})
