import type { APIRoute } from 'astro'
import { env } from 'cloudflare:workers'

// Search engines are kept out until the shop goes live (INDEXABLE in wrangler.jsonc).
export const GET: APIRoute = () => {
  const open = env.INDEXABLE === 'true'
  return new Response(open ? 'User-agent: *\nAllow: /\n' : 'User-agent: *\nDisallow: /\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}
