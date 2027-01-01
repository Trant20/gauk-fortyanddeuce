import type { APIRoute } from 'astro'
import { indexableAt, SITE } from '../lib/site'

// Search engines are kept out until the shop goes live (INDEXABLE in wrangler.jsonc). After that they are told where the sitemap is.
export const GET: APIRoute = ({ url }) => {
  return new Response(indexableAt(url) ? `User-agent: *\nAllow: /\nSitemap: ${SITE}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}
