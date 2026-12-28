import type { APIRoute } from 'astro'
import { env } from 'cloudflare:workers'

// Search engines are kept out until the shop goes live (INDEXABLE in wrangler.jsonc). After that they are told where the sitemap is.
export const GET: APIRoute = ({ url }) => {
  const open = env.INDEXABLE === 'true'
  return new Response(open ? `User-agent: *\nAllow: /\nSitemap: ${url.origin}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}
