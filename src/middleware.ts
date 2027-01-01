import { defineMiddleware, sequence } from 'astro:middleware'
import { movedTo } from './lib/old-site'
import { elsewhere, indexableAt, SITE } from './lib/site'
import { countVisits } from './lib/visits'

const SECURITY_HEADERS: Record<string, string> = {
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
}

// One hop, straight to the right page: from an old shop's address, or from another of our addresses, or both at once.
function sendOn(request: Request, url: URL): string | null {
  if (request.method !== 'GET' && request.method !== 'HEAD') return null
  const moved = movedTo(url.pathname)
  if (moved) return new URL(moved, elsewhere(url) ? SITE : url.origin).href
  return elsewhere(url) ? SITE + url.pathname + url.search : null
}

const shop = defineMiddleware(async ({ request, url }, next) => {
  const to = sendOn(request, url)
  if (to) return new Response(null, { status: 301, headers: { Location: to, 'Cache-Control': 'public, max-age=3600' } })
  const response = await next()
  // a new Response so the headers can always be changed
  const out = new Response(response.body, response)
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) out.headers.set(name, value)
  if (!indexableAt(url)) out.headers.set('X-Robots-Tag', 'noindex, nofollow')
  return out
})

// Who visits and what they do, for GMC
const visits = defineMiddleware((context, next) => countVisits(context.request, { host: 'fortyanddeuce.com' }, () => next()))

export const onRequest = sequence(visits, shop)
