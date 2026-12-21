// Inline the Vite build and the library for a single-file, offline show.
import { readFile, writeFile, readdir } from 'node:fs/promises'
import path from 'node:path'
const dist = path.resolve('dist')
const asset = async (file, type) =>
  'data:' + type + ';base64,' + (await readFile(path.join(dist, file))).toString('base64')
let html = (await readFile(path.join(dist, 'index.html'), 'utf8'))
  .replace(/<meta name="google-site-verification"[^>]*>/, '')
  .replace(/<script id="fm-google-tag">[\s\S]*?<\/script>/, '')
if (html.includes('googletagmanager.com')) throw Error('The offline build must omit analytics')
const jsPath = html.match(/<script[^>]+src="([^"]+)"/)[1]
const stylePath = html.match(/<link rel="stylesheet"[^>]+href="([^"]+)"/)[1]
const js = await readFile(path.join(dist, jsPath), 'utf8')
let css = await readFile(path.join(dist, stylePath), 'utf8')
const fonts = [...css.matchAll(/url\((["']?)(\/assets\/[^)'" ]+\.woff2)\1\)/g)]
for (const [, , url] of fonts) css = css.replaceAll(url, await asset(url, 'font/woff2'))
const entries = {
  '/mark.svg': await asset('mark.svg', 'image/svg+xml'),
  '/helix.mp3': await asset('helix.mp3', 'audio/mpeg'),
}
for (const file of await readdir(path.join(dist, 'scenes'))) {
  if (file.endsWith('.webp'))
    entries['/scenes/' + file] = await asset(path.join('scenes', file), 'image/webp')
}
const licenses = []
for (const pkg of [
  '@fontsource-variable/jetbrains-mono',
  '@fontsource-variable/unbounded',
  '@fontsource-variable/inter',
  'react',
  'react-dom',
  'lucide-react',
]) {
  licenses.push(pkg + '\n' + (await readFile(path.join('node_modules', pkg, 'LICENSE'), 'utf8')))
}
html = html
  .replace('/mark.svg', entries['/mark.svg'])
  .replace(/<link rel="stylesheet"[^>]+>/, () => '<style>' + css + '</style>')
  .replace(
    /<script[^>]*><\/script>/,
    () =>
      '<script type="module">window.__fm=' +
      JSON.stringify(entries) +
      ';\n' +
      js.replaceAll('</script', '<\\/script') +
      '</script>',
  )
  .replace('</html>', () => '<!--\n' + licenses.join('\n\n').replaceAll('--', '—') + '\n-->\n</html>')
const output = process.argv[2] || 'dist/Fractal-Machine.html'
await writeFile(output, html)
console.log(output, Math.round(html.length / 1024) + ' KiB')
