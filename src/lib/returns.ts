import { ask, CatalogueDown, type MarketInfo, type Storefront } from './catalogue'

// The Shipping and returns page: its words come from GMC (Shop > Settings > Shipping and returns page), already cleaned there.
export interface ReturnsPage { html: string, markets: MarketInfo[], storefront: Storefront }

export async function getReturnsPage(): Promise<ReturnsPage> {
  const r = await ask<ReturnsPage>('', true, 'returns')
  if (!r || 'moved' in r) throw new CatalogueDown('GMC has no returns page for this shop')
  return r.data
}
