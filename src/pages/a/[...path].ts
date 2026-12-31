import type { APIRoute } from 'astro'

// The short links artists put in their posts: /a/mia-rae is their page, and /a/mia-rae/loud-stag-t-shirt is one product. The address they are sent on to says whose link it was, so an
// order that starts here is counted for them (src/lib/cart-model.ts keeps it, GMC reads it).
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/

export const GET: APIRoute = ({ params, redirect, rewrite }) => {
  const [artist, product, ...more] = (params.path ?? '').toLowerCase().split('/').filter(Boolean)
  if (!artist || more.length > 0 || !SLUG.test(artist) || artist.length > 60 || (product !== undefined && (!SLUG.test(product) || product.length > 80))) return rewrite('/404')
  const q = new URLSearchParams({ utm_source: 'artist', utm_medium: 'social', utm_campaign: artist })
  return redirect(`${product ? `/products/${product}` : `/artists/${artist}`}?${q}`, 302)
}
