import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { factory, firstFiber } from '../src/scenes.ts'

const read = (path) => readFileSync(new URL('../' + path, import.meta.url), 'utf8')
const site = 'https://www.fractalmachine.xyz'
const sitemap = read('public/sitemap.xml')
const pages = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1])

test('Sitemap entries are unique, canonical and reachable from the static homepage', () => {
  assert.equal(new Set(pages).size, pages.length)
  assert.ok(pages.includes(site + '/'))
  const home = read('index.html')
  for (const url of pages) {
    const { origin, pathname } = new URL(url)
    assert.equal(origin, site)
    assert.equal(url, site + pathname)
    if (pathname !== '/') assert.ok(home.includes('href="' + pathname + '"'), url)
    const html = read(pathname.slice(1) + 'index.html')
    assert.ok(html.includes('rel="canonical" href="' + url + '"'), url)
    assert.doesNotMatch(html, /noindex/i)
  }
})

test('Every starting flame in the Electric Sheep guide belongs to Filaments', () => {
  const guide = '/guide/electric-sheep-alternative/'
  assert.ok(pages.includes(site + guide))
  const html = read(guide.slice(1) + 'index.html')
  const ids = new Set([...html.matchAll(/href="\/\?filaments=([^"]+)"/g)].map((m) => m[1]))
  assert.equal(ids.size, 4)
  for (const id of ids) assert.ok(factory.some((s) => s.id === id && s.family >= firstFiber), id)
})
