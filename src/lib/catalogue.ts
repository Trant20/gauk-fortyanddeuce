import { env } from 'cloudflare:workers'
import type { Market } from './markets'

// What GMC publishes for the shop. These types are the contract with GMC's catalogue address (lib/shop-catalogue.ts in GMC).
// Fields marked optional are not sent by older GMC versions, so the shop still works when they are missing.

export type Model = 'him' | 'her'
// fade (0 to 100) is how much the picture's edges melt into the page; whole says to show all of the picture instead of filling the frame.
// Both are set per scene in GMC. A picture without them (an older answer) looks as it always did: full fade, fills the frame.
export interface Picture { url: string, alt: string, colour: string | null, model: Model | null, fade?: number, whole?: boolean }
export interface VariantPrice { price_minor: number, delivery_min_days: number | null, delivery_max_days: number | null }
export interface Variant { id: string, size: string, colour: string, label: string, prices: Partial<Record<Market, VariantPrice>> }
export interface Colour { key: string, label: string, dark: boolean }
export interface MarketInfo { market: Market, currency: string }
export interface FromPrice { currency: string, price_minor: number }
// art_key, type and places are optional: older GMC answers do not send them. Products sharing an art_key are the same art on different things.
// What can be chosen on a product, sent with the product list so a tile can offer a quick add to cart.
export interface Options { colours: Colour[], sizes: string[], variants: Variant[], pictures?: { url: string, colour: string | null, model: Model | null }[] }
export interface Card { slug: string, title: string, cover_url: string | null, from: Partial<Record<Market, FromPrice>>, art_key?: string, type?: string, places?: string[], art_url?: string }
export interface ProductType { key: string, label: string }
// A branch of the collection tree. path is its web names joined by "/", and is what a card's places and a child's parent refer to.
export interface TreeNode { path: string, name: string, parent: string | null, intro: string }
export interface Art { preview_url: string, width_px: number, height_px: number, scale?: number }
export interface FactTile { title: string, text: string }
export interface Measurement { label: string, note: string, values: Record<string, number | null> }
// The two bands above the footer of the home page. GMC sends them with the standard words when nothing is saved; an older GMC does not send them at all, and then the shop shows neither. `order` is the order the bands are shown in; an older GMC sends only `first` (the quotes or the custom band on top, the quotes when missing) and no testimonials. `image_fit` is how the quotes picture sits: the whole picture, or filling its space and keeping the left, middle or right side (the right side when missing).
export interface Testimonials { on: boolean, background: string | null, heading: string, text: string, items: { image_url: string | null, quote: string, name: string }[] }
export interface HomeBands {
  order?: ('testimonials' | 'love' | 'custom')[]
  testimonials?: Testimonials
  first?: 'love' | 'custom'
  love: { on: boolean, image_url: string | null, image_fit?: 'whole' | 'left' | 'center' | 'right', heading: string, quotes: string[] }
  custom: { on: boolean, image_url: string | null, darkness: number, heading: string, text: string, button_text: string, button_url: string | null }
}
export interface Storefront { hero_url: string | null, hero_darkness: number, home_hero_url?: string | null, home_hero_darkness?: number, accent: string | null, footer_text: string | null, logo_url?: string | null, logo_scale?: number, home_bands?: HomeBands }
export interface Page extends Card {
  headline: string | null
  ghost_word?: string | null
  type_label?: string | null
  description_html: string
  hero_bg_url: string | null
  art: Art | null
  fact_tiles: FactTile[]
  colours: Colour[]
  sizes: string[]
  variants: Variant[]
  pictures: Picture[]
  size_guide: { measurements: Measurement[] } | null
  related: Card[]
  markets: MarketInfo[]
  storefront: Storefront
}
export interface Listing { products: Card[], markets: MarketInfo[], storefront: Storefront, types?: ProductType[], tree?: TreeNode[] }

export class CatalogueDown extends Error {}

// Asks GMC. Answers are kept for a minute at the edge, except a preview, which is never kept. Null means GMC said "not found".
async function ask<T>(query: string, keep: boolean): Promise<{ data: T, preview: boolean } | null> {
  const url = `${env.GMC_URL}/api/public/shop/catalogue?shop=${encodeURIComponent(env.SHOP_SLUG)}${query}`
  const store = keep ? (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default : undefined
  if (store) {
    const hit = await store.match(url)
    if (hit) return (await hit.json()) as { data: T, preview: boolean }
  }
  let res: Response
  try { res = await fetch(url, { headers: { Accept: 'application/json' } }) } catch { throw new CatalogueDown('GMC could not be reached') }
  if (res.status === 404) return null
  if (!res.ok) throw new CatalogueDown(`GMC answered ${res.status}`)
  const body = (await res.json()) as { data: T | null, preview?: boolean }
  if (!body.data) return null
  const out = { data: body.data, preview: body.preview === true }
  if (store) await store.put(url, new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60' } }))
  return out
}

export async function getListing(): Promise<Listing> {
  const r = await ask<Listing>('', true)
  if (!r) throw new CatalogueDown('GMC has no such shop')
  return r.data
}

export async function getPage(slug: string, previewToken: string | null): Promise<{ page: Page, preview: boolean } | null> {
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(slug)) return null
  const q = `&product=${encodeURIComponent(slug)}` + (previewToken ? `&preview=${encodeURIComponent(previewToken)}` : '')
  const r = await ask<Page>(q, previewToken === null)
  return r ? { page: r.data, preview: r.preview } : null
}
