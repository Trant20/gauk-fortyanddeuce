import { ask, CatalogueDown, type MarketInfo, type Storefront } from './catalogue'

// The Artists page: its words, how many places there are and which numbers are taken all come from GMC (Forty&Deuce > Artists), with the words already cleaned there.
export interface ArtistsPage {
  html: string, spots: number, taken: number[], taking: boolean
  pieces: number, min_long_side: number, following: string[]
  markets: MarketInfo[], storefront: Storefront
}

export async function getArtistsPage(): Promise<ArtistsPage> {
  const r = await ask<ArtistsPage>('', true, 'artists')
  if (!r || 'moved' in r) throw new CatalogueDown('GMC has no Artists page for this shop')
  return r.data
}
