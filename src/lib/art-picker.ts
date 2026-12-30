import type { Card, Listing } from './catalogue'
import type { Market } from './markets'
import { money } from './format'
import type { ThumbAt } from './thumb'

// Shapes the product list for the art picker: one card for each artwork, with a version of it for every product type it is made on.
// Pure, so it is easy to check. Products without an art_key, a type or a picture are left out (they cannot be placed in the picker).

export interface PickVariant { type: string, slug: string, title: string, cover: string, at?: ThumbAt, from: Card['from'], price: string, grouped?: boolean }
export interface PickArt { key: string, art: string, places: string[], variants: PickVariant[] }
// label is short, because it sits under a small round picture: Hoodie, not Unisex Hoodie.
export interface PickType { key: string, label: string }
export interface Picker { arts: PickArt[], types: PickType[] }

function priceOf(card: Card, market: Market | null): string {
  const f = (market && card.from[market]) || card.from.US || Object.values(card.from)[0] || null
  return f ? `From ${money(f.price_minor, f.currency)}` : ''
}

export const shortLabel = (label: string): string => label.replace(/^unisex\s+/i, '').replace(/^tank top$/i, 'Tank')

export function buildPicker(listing: Listing, market: Market | null): Picker | null {
  const labels = new Map((listing.types ?? []).map(t => [t.key, t.label]))
  const order: string[] = [...labels.keys()]
  const byKey = new Map<string, PickArt>()
  for (const c of listing.products) {
    if (!c.art_key || !c.type || !c.cover_url) continue
    if (!labels.has(c.type)) { labels.set(c.type, c.type); order.push(c.type) }
    let art = byKey.get(c.art_key)
    if (!art) { art = { key: c.art_key, art: c.art_url ?? c.cover_url, places: [], variants: [] }; byKey.set(c.art_key, art) }
    if (art.variants.some(v => v.type === c.type)) continue
    art.variants.push({ type: c.type, slug: c.slug, title: c.title, cover: c.cover_url, ...(c.cover_at ? { at: c.cover_at } : {}), from: c.from, price: priceOf(c, market), ...(c.grouped ? { grouped: true } : {}) })
    for (const p of c.places ?? []) if (!art.places.includes(p)) art.places.push(p)
  }
  const arts = [...byKey.values()]
  if (arts.length === 0) return null
  for (const a of arts) a.variants.sort((x, y) => order.indexOf(x.type) - order.indexOf(y.type))
  const used = new Set(arts.flatMap(a => a.variants.map(v => v.type)))
  return {
    arts,
    types: order.filter(k => used.has(k)).map(k => ({ key: k, label: shortLabel(labels.get(k) as string) })),
  }
}
