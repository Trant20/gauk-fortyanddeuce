import type { Market } from './markets'
import type { MarketInfo, Model, Page, Picture, Shape, ShapeChoice, Variant } from './catalogue'
import { deliveryText, money } from './format'

// What a product page shows for a chosen colour, size and market. Used by the server for the first paint and by the browser when the
// shopper changes something, so the two can never disagree. Pure.

export interface PriceView {
  available: boolean
  text: string       // "$26.99", or "From $26.99" when sizes differ
  currency: string   // "USD"
  ship: string       // "about 5 days"
  variantId: string | null
}

export function priceView(variants: Variant[], markets: MarketInfo[], colour: string, size: string | null, market: Market): PriceView {
  const currency = markets.find(m => m.market === market)?.currency ?? ''
  const candidates = variants.filter(v => v.colour === colour && (size === null || v.size === size))
  const priced = candidates.flatMap(v => (v.prices[market] ? [{ v, p: v.prices[market]! }] : []))
  if (priced.length === 0 || !currency) return { available: false, text: '', currency, ship: '', variantId: null }
  const lowest = Math.min(...priced.map(x => x.p.price_minor))
  const differ = new Set(priced.map(x => x.p.price_minor)).size > 1
  const mins = priced.map(x => x.p.delivery_min_days).filter((n): n is number => n !== null)
  const maxs = priced.map(x => x.p.delivery_max_days).filter((n): n is number => n !== null)
  return {
    available: true,
    text: (size === null && differ ? 'From ' : '') + money(lowest, currency),
    currency,
    ship: deliveryText(mins.length ? Math.max(...mins) : null, maxs.length ? Math.max(...maxs) : null),
    variantId: size !== null && priced.length === 1 ? priced[0].v.id : null,
  }
}

// A product that carries several art colours sends each variant with the key of its art colour. The page works on the variants of the chosen one.
// A print sold in several shapes does the same with its shape.
export const variantsFor = (variants: Variant[], art: string | null, shape: Shape | null = null): Variant[] =>
  variants.filter(v => (art === null || v.art === art) && (shape === null || v.shape === shape))

// The shapes that can be chosen: the ones sold in this market in the chosen art colour, or every shape it comes in when none is sold here.
export function shapesOffered(shapes: ShapeChoice[], variants: Variant[], art: string | null, market: Market): ShapeChoice[] {
  const made = variantsFor(variants, art)
  const some = shapes.filter(s => made.some(v => v.shape === s.key))
  const here = some.filter(s => made.some(v => v.shape === s.key && v.prices[market]))
  return here.length > 0 ? here : some
}

// The shape a page shows: the one asked for when it can be chosen, otherwise the first that can. Null for a product that has no shapes.
export const shapeShown = (offered: ShapeChoice[], asked: string | null | undefined): Shape | null => (offered.find(s => s.key === asked) ?? offered[0])?.key ?? null

export const hasSize = (variants: Variant[], colour: string, size: string, market: Market): boolean =>
  variants.some(v => v.colour === colour && v.size === size && v.prices[market])

// What can be bought in this market. The page only offers these, so nothing is shown that cannot be chosen. A product not sold in the market at all keeps
// everything, and the page says so.
export function soldIn(variants: Variant[], market: Market): Variant[] {
  const here = variants.filter(v => v.prices[market])
  return here.length > 0 ? here : variants
}

// The size a page starts on: a product made in one size has nothing to pick, so it is already chosen. A product with sizes always asks, even when only one of them
// can be had here, so nobody buys a size without seeing it.
export const startSize = (sizes: string[], variants: Variant[], colour: string, market: Market): string | null =>
  sizes.length === 1 && hasSize(variants, colour, sizes[0], market) ? sizes[0] : null

export const hasBothModels = (pictures: Picture[]): boolean => pictures.some(p => p.model === 'him') && pictures.some(p => p.model === 'her')

// The pictures to show for a colour (and, when the product has both, for him or for her), best first.
export function picturesFor(page: Pick<Page, 'pictures'>, colour: string, model: Model | null, art: string | null = null, shape: Shape | null = null): Picture[] {
  // On a product with several art colours only the chosen art colour's pictures show, and pictures added by hand for all of them.
  const ofArt = art === null ? page.pictures : page.pictures.filter(p => p.art == null || p.art === art)
  const mine = shape === null ? ofArt : ofArt.filter(p => p.shape === undefined || p.shape === shape)
  const inColour = mine.filter(p => p.colour === colour)
  const pool = inColour.length > 0 ? inColour : mine
  const worn = model ? pool.filter(p => p.model === model) : []
  return worn.length > 0 ? worn : pool
}

// How a picture sits in the hero frame: the fade as a number from 0 to 1 and whether the whole picture shows. Anything missing or out of range
// gets the look every picture had before this setting existed.
// A room picture (wall art) also says where the board is, as a percentage across and down, which is where the picture is centred when it is cropped, and how
// dark to make it on a phone (0 to 1) where the art sits on top of it, and where the art goes there, in percent (its middle across the hero, how far
// down the hero it starts, and how wide it is), placed by hand in GMC. The ranges are GMC's (lib/shop-phone-hero.ts). A room that says nothing gets 0.55, 50, 50 and 80.
export function pictureLook(p: Pick<Picture, 'fade' | 'whole' | 'room' | 'focus_x' | 'focus_y' | 'dim' | 'art_x' | 'art_top' | 'art_size'> | undefined): { fade: number, whole: boolean, room: boolean, focusX: number, focusY: number, dim: number, artX: number, artTop: number, artSize: number } {
  const f = p?.fade
  const within = (v: number | undefined, lo: number, hi: number, otherwise: number): number => (typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi ? v : otherwise)
  const at = (v: number | undefined): number => (typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100 ? v : 50)
  return { fade: typeof f === 'number' && Number.isFinite(f) && f >= 0 && f <= 100 ? f / 100 : 1, whole: p?.whole === true, room: p?.room === true, focusX: at(p?.focus_x), focusY: at(p?.focus_y), dim: typeof p?.dim === 'number' && Number.isFinite(p.dim) && p.dim >= 0 && p.dim <= 100 ? p.dim / 100 : 0.55, artX: within(p?.art_x, 0, 100, 50), artTop: within(p?.art_top, -20, 95, 50), artSize: within(p?.art_size, 20, 120, 80) }
}

// The colour a product opens on: black when it has it, otherwise the first colour that has something to buy.
export const firstColour = (page: Pick<Page, 'colours' | 'variants'>): string => {
  const stocked = page.colours.filter(c => page.variants.some(v => v.colour === c.key))
  return (stocked.find(c => c.key.toLowerCase() === 'black') ?? stocked[0] ?? page.colours[0])?.key ?? ''
}
