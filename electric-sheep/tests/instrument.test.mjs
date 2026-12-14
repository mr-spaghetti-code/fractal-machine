import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync } from 'node:fs'
import { Gesture } from '../src/Gesture.ts'
import { parseSession, initial, clockText } from '../src/session.ts'
import { factory, adjust, shuffleScene } from '../src/scenes.ts'

test('Factory bank has unique, playable scenes and matching thumbnails', () => {
  assert.equal(new Set(factory.map((s) => s.id)).size, factory.length)
  for (const scene of factory) {
    assert.ok(existsSync('public/scenes/' + scene.id + '.webp'))
    const set = { ...initial(), deck: [scene, shuffleScene(scene)] }
    assert.deepEqual(parseSession(JSON.stringify(set)), set)
  }
})
test('Saved flames and CC assignments round trip without clamping valid controls', () => {
  const saved = { ...factory[2], id: 'custom-1', name: 'Sea glass', thumb: 'data:image/webp;base64,AAAA' }
  const set = {
    ...initial(),
    bpm: 142,
    mix: 0.275,
    saved: [saved],
    favorites: [saved.id],
    mappings: { '1:4': '1.zoom', '0:9': 'mix' },
  }
  assert.deepEqual(parseSession(JSON.stringify(set)), set)
})
test('Reject corrupt sets before replacing a running performance', () => {
  const set = initial()
  for (const change of [
    { deck: [] },
    { mode: -1 },
    { bpm: null },
    { mappings: { x: '0.zz' } },
    { saved: [{ ...factory[0], id: 'custom', thumb: 'https://invalid' }] },
    { saved: [factory[0]] },
  ]) {
    assert.throws(() => parseSession(JSON.stringify({ ...set, ...change })))
  }
})
test('Quantization, range limits and time display', () => {
  assert.equal(adjust('speed', -0.327), -0.33)
  assert.equal(adjust('zoom', -1), 0.25)
  assert.equal(adjust('symmetry', 81), 12)
  assert.equal(clockText(3905.89), '01:05:05')
})
test('An eight-beat gesture can play, be overridden, and be cleared', () => {
  const g = new Gesture()
  const lens = new Float32Array(4)
  const notes = []
  const tick = (beat) => g.advance(beat, 1 / 60, lens, (x, y) => notes.push([x, y]))
  g.toggle()
  tick(11)
  assert.equal(g.state, 'armed')
  g.point(0.6, 0.3, 1, 1)
  tick(12)
  assert.equal(g.state, 'writing')
  g.point(0, 0, 0, 1)
  tick(13)
  tick(20)
  assert.equal(g.state, 'loop')
  assert.equal(notes.length, 1)
  g.point(-0.6, 0.2, 1, 1)
  tick(28)
  assert.equal(notes.length, 1)
  g.toggle()
  assert.equal(g.state, 'off')
})
