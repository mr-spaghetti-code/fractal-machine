import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import { settled, track, trackFullscreen } from '../src/analytics.ts'

const tag = readFileSync(new URL('../src/google-tag.js', import.meta.url), 'utf8')
const site = 'https://www.fractalmachine.xyz'

function page(origin, navigator = {}) {
  const scripts = []
  const env = {
    location: { origin, pathname: '/', search: '?name=private', hash: '#private' },
    navigator,
    window: {},
    document: {
      referrer: site + '/guide/?name=private',
      head: { append: (el) => scripts.push(el) },
      createElement: () => ({}),
    },
  }
  runInNewContext(tag, env)
  return { scripts, env }
}

test('One Google tag, one destination, no redundant manual page view', () => {
  const { scripts, env } = page(site)
  runInNewContext(tag, env)
  assert.equal(scripts.length, 1)
  assert.equal(scripts[0].src, 'https://www.googletagmanager.com/gtm.js?id=G-2KFWCXS1RE')
  assert.equal(scripts[0].async, true)
  const queue = env.window.dataLayer
  assert.deepEqual(Array.from(queue, (entry) => entry[0]), ['consent', 'set', 'js'])
  assert.ok(!JSON.stringify(queue).includes('private'))
  env.window.fmTrack('audio_source', { source_type: 'local_file' })
  assert.equal(queue.at(-1)[2].send_to, 'G-2KFWCXS1RE')
  scripts[0].onerror()
  assert.equal(env.window.fmTrack, undefined)
})

test('Development, previews, local copies and browser privacy signals skip the tag', () => {
  for (const [url, flags] of [
    ['http://localhost:5173'],
    ['https://fractal-machine-preview.vercel.app'],
    ['null'],
    [site, { doNotTrack: '1' }],
    [site, { globalPrivacyControl: true }],
  ]) {
    const { scripts, env } = page(url, flags)
    assert.equal(scripts.length, 0)
    assert.equal(env.window.fmTrack, undefined)
  }
})

test('Slider changes coalesce independently and a broken tag cannot interrupt a show', async () => {
  const sent = []
  globalThis.window = { setTimeout, fmTrack: (...args) => sent.push(args) }
  try {
    for (let n = 0; n <= 100; n++)
      settled('camera', () => track('evolve_settings', { control: 'camera', setting_value: n / 100 }))
    settled('crossfader', () => track('vj_mix', { transition_type: 'crossfader' }))
    await new Promise((resolve) => setTimeout(resolve, 650))
    assert.deepEqual(sent, [
      ['evolve_settings', { control: 'camera', setting_value: 1 }],
      ['vj_mix', { transition_type: 'crossfader' }],
    ])
    window.fmTrack = () => { throw Error('blocked') }
    assert.doesNotThrow(() => track('recording_start', { height_px: 720, with_audio: true }))
  } finally {
    delete globalThis.window
  }
})

test('A quick fullscreen round trip has just one entry and exit, even with queued change events', () => {
  const events = []
  globalThis.window = { fmTrack: (name, { surface }) => events.push([name, surface]) }
  try {
    for (const surface of ['stage', 'projector']) {
      const doc = new EventTarget()
      doc.fullscreenElement = surface === 'stage' ? null : {}
      trackFullscreen(doc, surface)
      doc.dispatchEvent(new Event('fullscreenchange'))
      doc.fullscreenElement = null
      doc.dispatchEvent(new Event('fullscreenchange'))
      doc.dispatchEvent(new Event('fullscreenchange'))
      assert.deepEqual(events.splice(0), [['fullscreen_enter', surface], ['fullscreen_exit', surface]])
    }
  } finally {
    delete globalThis.window
  }
})
