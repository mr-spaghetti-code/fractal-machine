import { test } from 'node:test'
import assert from 'node:assert/strict'
import { factory, firstFiber, forms, palettes } from '../src/scenes.ts'
import { evolutionPool, Evolution } from '../src/direction/Evolution.ts'
import { initial, parseSession } from '../src/session.ts'

const filaments = evolutionPool(factory, [], 'filaments')
const classic = evolutionPool(factory, [], 'classic')
test('The original bank retains its ordering and both collections contain every family', () => {
  assert.deepEqual(classic, factory.slice(0, 30))
  assert.equal(filaments.length, 12)
  assert.equal(forms.length, 30)
  assert.equal(palettes.length, 18)
  assert.deepEqual(new Set(factory.map((s) => s.family)), new Set(forms.keys()))
  assert.ok(filaments.every((s) => s.family >= firstFiber && s.lineage > 0))
})
test('Only favorites within the current collection narrow its pool', () => {
  const ids = [classic[2].id, filaments[0].id, filaments[4].id]
  assert.deepEqual(evolutionPool(factory, ids, 'all'), [classic[2], filaments[0], filaments[4]])
  assert.deepEqual(evolutionPool(factory, ids, 'classic'), classic)
  assert.deepEqual(evolutionPool(factory, ids, 'filaments'), [filaments[0], filaments[4]])
  assert.deepEqual(evolutionPool(factory, ids.slice(0, 2), 'filaments'), filaments)
})
test('Old sets keep their original optics and new sets preserve the branch', () => {
  const set = structuredClone(initial())
  delete set.deck[0].lineage
  delete set.show.collection
  assert.deepEqual(parseSession(JSON.stringify(set)), initial())
  set.deck[0] = new Evolution(42).breed(classic[1], filaments, 1)
  set.show.collection = 'filaments'
  assert.deepEqual(parseSession(JSON.stringify(set)), set)
  for (const lineage of [1.01, -0.1, null, '0.7']) {
    set.deck[0].lineage = lineage
    assert.throws(() => parseSession(JSON.stringify(set)))
  }
})
test('Mixed evolution explores both banks and only changes topology on the silent deck', () => {
  const motion = new Evolution(2754)
  let parent = factory[0],
    fibers = 0
  const seen = new Set()
  for (let i = 0; i < 600; i++) {
    const child = motion.breed(parent, factory, 0.8)
    if (i === 0) assert(child.family >= firstFiber)
    if (child.family >= firstFiber) fibers++
    seen.add(child.family)
    motion.advance(0.15, 110, 0.8, 16)
    const pose = motion.pose(child, i % 2)
    assert.equal(pose.lineage, child.lineage)
    assert.equal(pose.symmetry, child.symmetry)
    assert.equal(pose.family, child.family)
    assert.notEqual(pose.seed, child.seed)
    parent = child
  }
  assert(fibers > 200 && fibers < 370)
  assert.equal(seen.size, forms.length)
  for (const s of filaments) assert.deepEqual(motion.breed(factory[0], [s], 0), s)
})
