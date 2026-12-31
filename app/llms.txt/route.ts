import { readFileSync } from 'node:fs'
import { join } from 'node:path'

export const dynamic = 'force-static'

export function GET(): Response {
  const guide = readFileSync(join(process.cwd(), 'app/llms.txt/guide.md'), 'utf8')
  return new Response(guide, { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}
