import { ask, CatalogueDown, type MarketInfo, type Storefront } from './catalogue'

// The Artists page: every word on it, how many places there are and which numbers are taken all come from GMC (Forty&Deuce > Artists > Settings), already cleaned there.
export interface ArtistsTop { line1: string, line2: string, text: string, button: string, form_title: string, form_text: string }
export interface ArtistsPage {
  top: ArtistsTop, html: string, spots: number, taken: number[], taking: boolean
  pieces: number, min_long_side: number, following: string[]
  markets: MarketInfo[], storefront: Storefront
}

export async function getArtistsPage(): Promise<ArtistsPage> {
  const r = await ask<ArtistsPage>('', true, 'artists')
  if (!r || 'moved' in r || !r.data.top) throw new CatalogueDown('GMC has no Artists page for this shop')
  return r.data
}
