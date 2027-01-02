import { ask, CatalogueDown, type MarketInfo, type Storefront } from './catalogue'
import { swatchFill } from './config'
import type { Market } from './markets'

// "Make your own" and "Word art": what a picture can go on, all from GMC (lib/rides there), and the sums the page needs to answer at once. GMC does the same sums again and has the last word.
export interface RideOption { id: string, colour: string | null, size: string | null, label: string, mm: [number, number], prices: Partial<Record<Market, number>> }
export interface RideType { key: string, shape: string | null, ratio: number, start: number, top: number, material: string | null, options: RideOption[] }
export interface RideProduct { key: string, label: string, kind: 'wall' | 'worn' | 'thing', colours: { key: string, label: string, dark: boolean, hex: string | null }[], types: RideType[] }
// Word art's designs: the lettering each one offers, the colours it comes in, on dark and on light, and what its switches are called.
export interface Tones { main: string, second: string, third: string, shade: string, band: string, fold: string }
export interface WordDesign { key: string, label: string, fonts: string[], palettes: { name: string, dark: Tones, light: Tones, bg: { dark: string, light: string } }[], shade: string | null, extra: string | null }
export interface RidesPage { open: boolean, designs?: WordDesign[], products: RideProduct[], min_dpi: number, max_bytes: number, keep_days: number, markets: MarketInfo[], storefront: Storefront }

export async function getRidesPage(): Promise<RidesPage> {
  const r = await ask<RidesPage>('', true, 'rides')
  if (!r || 'moved' in r || !Array.isArray(r.data.products)) throw new CatalogueDown('GMC has no such page for this shop')
  return r.data
}
// What a page hands its script, safe to put inside a script tag.
export const setupText = (page: RidesPage): string => JSON.stringify({
  products: page.products, designs: page.designs ?? [], minDpi: page.min_dpi, maxBytes: page.max_bytes, currency: Object.fromEntries(page.markets.map(m => [m.market, m.currency])),
  fills: Object.fromEntries(page.products.flatMap(p => p.colours.map(c => [c.key, swatchFill(c)]))),
}).replace(/</g, '\\u003c')
