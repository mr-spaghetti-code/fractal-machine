import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { markersOf, moveCues, rescore } from '../src/music/edit.ts'
import { sampleSong } from '../src/music/playback.ts'
import { emptySignal } from '../src/music/types.ts'
import { defaultShow, songKey } from '../src/show.ts'
import { initial, parseSession } from '../src/session.ts'

const sections = [
  { start: 0, label: 'Build' },
  { start: 4.00100003, label: 'Drop' },
  { start: 6, label: 'Peak' },
]
const spectrum = new Float32Array(80).fill(0.6)
const source = {
  duration: 8,
  bpm: 120,
  fps: 10,
  energy: spectrum,
  bass: spectrum,
  mid: spectrum,
  treble: spectrum,
  brightness: spectrum,
  onset: spectrum,
  beats: new Float32Array(0),
}
test('Moving a drop rebuilds anticipation without changing the measured spectrum', () => {
  const map = rescore(source, sections)
  assert.ok(map.build[39] > 0.9)
  assert.ok(map.drop[40] > 0.99)
  assert.equal(map.energy, source.energy)
  assert.equal(sampleSong(map, 4.001, emptySignal()).section, 1)
  assert.equal(
    rescore(source, [
      { start: 0, label: 'Intro' },
      { start: 40, label: 'Flow' },
    ]),
    source,
  )
  const after = markersOf(map.sections)
  after.splice(1, 0, { start: 1, label: 'Break' })
  assert.deepEqual(moveCues(map.sections, after, { 1: 'spore', 2: 'solar-flare' }), {
    2: 'spore',
    3: 'solar-flare',
  })
})
test('Local names stay out of exported sets, old sets open and bad edits are discarded', () => {
  const s = initial()
  const name = 'some local music.wav',
    key = songKey(name)
  s.show.marks[key] = sections
  s.show.cues[key] = { 2: 'redshift' }
  s.show.master.echo = 0.4
  s.mappings['1:84'] = 'fx.echo'
  const raw = JSON.stringify(s)
  assert.ok(!raw.includes(name))
  assert.deepEqual(parseSession(raw).show, s.show)
  s.show.marks[key] = [{ start: 0, label: 'Bad label' }]
  assert.equal(parseSession(JSON.stringify(s)).show.marks[key], undefined)
  delete s.show
  assert.deepEqual(parseSession(JSON.stringify(s)).show, defaultShow())
})
test('All four AudioWorklet scores produce bounded stereo sound and reset on their sample clock', () => {
  const script = readFileSync(new URL('../src/sound/loom.js', import.meta.url), 'utf8')
  let Synth
  runInNewContext(script, {
    sampleRate: 24000,
    currentTime: 0,
    AudioWorkletProcessor: class {
      port = { postMessage() {} }
    },
    registerProcessor: (_, type) => {
      Synth = type
    },
  })
  for (let style = 0; style < 4; style++) {
    const synth = new Synth({ processorOptions: { style, root: 38, bpm: 120, seed: 34 } })
    const l = new Float32Array(128),
      r = l.slice()
    let energy = 0,
      side = 0
    for (let j = 0; j < 200; j++) {
      synth.process([], [[l, r]])
      for (let i = 0; i < 128; i++) {
        assert.ok(Math.abs(l[i]) <= 1 && Math.abs(r[i]) <= 1)
        energy += l[i] ** 2 + r[i] ** 2
        side += (l[i] - r[i]) ** 2
      }
    }
    assert.ok(energy > 20 && side > 1)
    assert.equal(synth.step, 9)
    synth.port.onmessage({ data: { reset: true } })
    assert.equal(synth.step, 0)
    assert.equal(synth.frame, 0)
  }
})
