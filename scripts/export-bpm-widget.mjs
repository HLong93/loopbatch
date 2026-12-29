// Next exports route handlers as extensionless files, even with trailingSlash.
// Give the asset server and CSP scanner the same directory index as page routes.
import { mkdir, readFile, rename, stat } from 'node:fs/promises'
import { join } from 'node:path'

const path = join('dist', 'embed', 'bpm-delay')
if ((await stat(path)).isFile()) {
  await rename(path, `${path}.html`)
  await mkdir(path)
  await rename(`${path}.html`, join(path, 'index.html'))
}
const index = join(path, 'index.html')
const html = await readFile(index, 'utf8')
if (!html.includes('<script type="module">') || !html.includes('<style>') || html.includes('<!-- widget script -->')) {
  throw new Error('Incomplete BPM widget export')
}
