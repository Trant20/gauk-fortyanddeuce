import type { Card, Listing } from './catalogue'
import type { Market } from './markets'
import { money } from './format'

// Shapes the product list for the art picker: one card for each artwork, with a version of it for every product type it is made on.
// Pure, so it is easy to check. Products without an art_key, a type or a picture are left out (they cannot be placed in the picker).

export interface PickVariant { type: string, slug: string, title: string, cover: string, from: Card['from'], price: string, options?: Card['options'] }
export interface PickArt { key: string, art: string, places: string[], variants: PickVariant[] }
export interface PickChip { path: string, name: string }
export interface PickType { key: string, label: string }
export interface Picker { arts: PickArt[], chips: PickChip[], types: PickType[] }

function priceOf(card: Card, market: Market | null): string {
  const f = (market && card.from[market]) || card.from.US || Object.values(card.from)[0] || null
  return f ? `From ${money(f.price_minor, f.currency)}` : ''
}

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
    art.variants.push({ type: c.type, slug: c.slug, title: c.title, cover: c.cover_url, from: c.from, price: priceOf(c, market), ...(c.options ? { options: c.options } : {}) })
    for (const p of c.places ?? []) if (!art.places.includes(p)) art.places.push(p)
  }
  const arts = [...byKey.values()]
  if (arts.length === 0) return null
  for (const a of arts) a.variants.sort((x, y) => order.indexOf(x.type) - order.indexOf(y.type))
  const used = new Set(arts.flatMap(a => a.variants.map(v => v.type)))
  const placed = new Set(arts.flatMap(a => a.places))
  return {
    arts,
    // A chip for each branch some artwork is filed in, in the order GMC sets.
    chips: (listing.tree ?? []).filter(n => placed.has(n.path)).map(n => ({ path: n.path, name: n.name })),
    types: order.filter(k => used.has(k)).map(k => ({ key: k, label: labels.get(k) as string })),
  }
}

// For trying the page before there is much art: repeats the real art up to a count, so the whole flow can be seen. Never used on a live page.
export function padArts(picker: Picker, count: number): Picker {
  if (picker.arts.length === 0 || picker.arts.length >= count) return picker
  const real = picker.arts
  const arts = [...real]
  for (let i = 0; arts.length < count; i++) arts.push({ ...real[i % real.length], key: `${real[i % real.length].key}-p${i}` })
  return { ...picker, arts }
}
