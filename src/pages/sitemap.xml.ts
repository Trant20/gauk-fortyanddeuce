import type { APIRoute } from 'astro'
import { getBlog } from '../lib/blog'
import { CatalogueDown, collapseGroups, getListing } from '../lib/catalogue'
import { indexableAt, SITE } from '../lib/site'

// Every page search engines should know: the shop, its products and the blog. Not there until the shop goes live (INDEXABLE in wrangler.jsonc).
const escape = (t: string): string => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

export const GET: APIRoute = async ({ url }) => {
  if (!indexableAt(url)) return new Response('Not found', { status: 404 })
  try {
    const [listing, blog] = await Promise.all([getListing(), getBlog()])
    const pages: { path: string, changed?: string }[] = [
      { path: '/' }, { path: '/shipping-returns' }, { path: '/artists' }, ...(listing.storefront?.rides ? [{ path: '/make-your-own' }, { path: '/word-art' }] : []), ...(listing.artists ?? []).map(a => ({ path: `/artists/${a.slug}` })), ...collapseGroups(listing).products.map(p => ({ path: `/products/${p.slug}` })),
      ...(blog.articles.length > 0 ? [{ path: '/blog' }] : []), ...blog.articles.map(a => ({ path: `/blog/${a.slug}`, changed: a.updated_at.slice(0, 10) })),
    ]
    const rows = pages.map(p => `<url><loc>${escape(SITE + p.path)}</loc>${p.changed ? `<lastmod>${escape(p.changed)}</lastmod>` : ''}</url>`).join('\n')
    return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${rows}\n</urlset>\n`, { headers: { 'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600' } })
  } catch (e) {
    if (e instanceof CatalogueDown) return new Response('Try again shortly', { status: 503, headers: { 'Retry-After': '300' } })
    throw e
  }
}
