import { defineMiddleware } from 'astro:middleware'
import { env } from 'cloudflare:workers'

const SECURITY_HEADERS: Record<string, string> = {
  'X-Frame-Options': 'DENY',
  'Content-Security-Policy': "frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
}

export const onRequest = defineMiddleware(async (_context, next) => {
  const response = await next()
  // a new Response so the headers can always be changed
  const out = new Response(response.body, response)
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) out.headers.set(name, value)
  if (env.INDEXABLE !== 'true') out.headers.set('X-Robots-Tag', 'noindex, nofollow')
  return out
})
