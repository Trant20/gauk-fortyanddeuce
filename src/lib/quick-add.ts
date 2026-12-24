import type { Colour, Options } from './catalogue'
import type { Market } from './markets'
import { money } from './format'

// The scene for a colour: that colour's pictures worn by him when there are both, otherwise its first picture, and the product's own first picture when the colour has none.
// The same rule as the product page, so the tile and the page open on the same picture.
export function pictureFor(o: Options, colour: string): string | null {
  const all = o.pictures ?? []
  const pool = all.some(p => p.colour === colour) ? all.filter(p => p.colour === colour) : all
  const both = new Set(all.map(p => p.model).filter(m => m !== null)).size > 1
  return (both ? pool.find(p => p.model === 'him') : null)?.url ?? pool[0]?.url ?? null
}

// The quick add to cart on a tile: what can be chosen, and which variant a choice lands on. Pure, so the browser and the checks use the same rules.
// A colour or size is offered only if something priced in the shopper's market has it.

export interface Choice { colour: string, size: string | null }

const priced = (o: Options, market: Market) => o.variants.filter(v => v.prices[market])

export function offered(o: Options, market: Market): { colours: Colour[], sizes: string[] } {
  const vs = priced(o, market)
  return { colours: o.colours.filter(c => vs.some(v => v.colour === c.key)), sizes: o.sizes.filter(s => vs.some(v => v.size === s)) }
}

// Whether the shopper has anything to choose. When not, the one variant is added straight away. A product that comes in sizes always asks, even when only one of them
// can be had in this market, so a size never goes in the cart without being seen.
export function needsChoice(o: Options, market: Market): boolean {
  const x = offered(o, market)
  return x.colours.length > 1 || o.sizes.length > 1
}

export function onlyVariant(o: Options, market: Market): string | null {
  const vs = priced(o, market)
  return vs.length === 1 ? vs[0].id : null
}

export const sizeAvailable = (o: Options, market: Market, colour: string, size: string): boolean => priced(o, market).some(v => v.colour === colour && v.size === size)

// Where the panel opens: black when it is there, otherwise the first colour. The size is filled in only for a product made in one size, so a shopper picks their own.
export function startChoice(o: Options, market: Market): Choice {
  const x = offered(o, market)
  const colour = (x.colours.find(c => c.key.toLowerCase() === 'black') ?? x.colours[0])?.key ?? ''
  return { colour, size: o.sizes.length === 1 ? x.sizes[0] ?? null : null }
}

export function landing(o: Options, market: Market, currency: string, c: Choice): { variantId: string | null, text: string } {
  const hits = priced(o, market).filter(v => v.colour === c.colour && (c.size === null || v.size === c.size))
  if (hits.length === 0) return { variantId: null, text: '' }
  const prices = hits.map(v => v.prices[market]!.price_minor)
  const low = Math.min(...prices)
  const differ = new Set(prices).size > 1
  return { variantId: c.size !== null && hits.length === 1 ? hits[0].id : null, text: (c.size === null && differ ? 'From ' : '') + money(low, currency) }
}
