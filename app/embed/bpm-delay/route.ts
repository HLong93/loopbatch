import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

// Export a single document, outside the React shell, site events and account UI.
export const dynamic = 'force-static'

export async function GET() {
  const source = (file: string) => readFile(join(process.cwd(), 'widgets', file), 'utf8')
  const [template, script] = await Promise.all([source('bpm-delay.html'), source('bpm-delay.mjs')])
  const html = template.replace('<!-- widget script -->', () => `<script type="module">${script}</script>`)
  return new Response(html.replace(/\r\n?/g, '\n'), {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  })
}
