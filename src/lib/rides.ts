import { ask, CatalogueDown, type MarketInfo, type Storefront } from './catalogue'
import type { Market } from './markets'

// "Make your own": what a picture can go on, all from GMC (lib/rides there), and the sums the page needs to answer at once. GMC does the same sums again and has the last word.
export interface RideOption { id: string, colour: string | null, size: string | null, label: string, mm: [number, number], prices: Partial<Record<Market, number>> }
export interface RideType { key: string, shape: string | null, ratio: number, start: number, top: number, material: string | null, options: RideOption[] }
export interface RideProduct { key: string, label: string, kind: 'wall' | 'worn' | 'thing', colours: { key: string, label: string, dark: boolean, hex: string | null }[], types: RideType[] }
export interface RidesPage { open: boolean, products: RideProduct[], min_dpi: number, max_bytes: number, keep_days: number, markets: MarketInfo[], storefront: Storefront }

export async function getRidesPage(): Promise<RidesPage> {
  const r = await ask<RidesPage>('', true, 'rides')
  if (!r || 'moved' in r || !Array.isArray(r.data.products)) throw new CatalogueDown('GMC has no such page for this shop')
  return r.data
}
