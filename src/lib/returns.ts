import { ask, CatalogueDown, type MarketInfo, type Storefront } from './catalogue'

// The Shipping and returns page: its words come from GMC (Shop > Settings > Shipping and returns page), already cleaned there.
export interface ReturnsPage { html: string, markets: MarketInfo[], storefront: Storefront }

export async function getReturnsPage(): Promise<ReturnsPage> {
  const r = await ask<ReturnsPage>('', true, 'returns')
  if (!r || 'moved' in r) throw new CatalogueDown('GMC has no returns page for this shop')
  return r.data
}

// What can be wrong, in GMC's names (lib/shop-claims.ts there), and whether a photo is needed for it.
export const PROBLEMS = [
  { key: 'damaged', label: 'Arrived damaged', photo: true },
  { key: 'defective', label: 'Faulty print', photo: true },
  { key: 'wrong_item', label: 'Wrong item', photo: true },
  { key: 'lost', label: 'Never arrived', photo: false },
  { key: 'other', label: 'Something else', photo: false },
] as const
export const MAX_PHOTOS = 5
