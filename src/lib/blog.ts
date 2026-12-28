import { ask, CatalogueDown, type Card, type MarketInfo, type Storefront } from './catalogue'

// The blog's articles, written in GMC (Forty&Deuce, Blog). These types are the contract with GMC's articles address (lib/shop-articles.ts in GMC).

export interface BlogCategory { slug: string, name: string }
export interface BlogCard { slug: string, title: string, excerpt: string, image_url: string | null, category: BlogCategory | null, featured: boolean, updated_at: string }
export interface BlogList { articles: BlogCard[], categories: BlogCategory[], markets: MarketInfo[], storefront: Storefront }
export interface BlogPage extends BlogCard {
  body_html: string, summary: string, gallery: { url: string, caption: string }[]
  products: Card[], see_all: { path: string, name: string } | null, more: BlogCard[]
  markets: MarketInfo[], storefront: Storefront
}

export async function getBlog(): Promise<BlogList> {
  const r = await ask<BlogList>('', true, 'articles')
  if (!r || 'moved' in r) throw new CatalogueDown('GMC has no blog for this shop')
  return r.data
}

// One article, or null when there is none at that address. A draft needs the signed link GMC makes.
export async function getArticle(slug: string, previewToken: string | null): Promise<{ page: BlogPage, preview: boolean } | null> {
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(slug)) return null
  const r = await ask<BlogPage>(`&article=${encodeURIComponent(slug)}${previewToken ? `&preview=${encodeURIComponent(previewToken)}` : ''}`, previewToken === null, 'articles')
  return !r || 'moved' in r ? null : { page: r.data, preview: r.preview }
}
