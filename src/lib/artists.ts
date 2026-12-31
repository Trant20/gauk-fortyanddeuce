import { ask, CatalogueDown, type Artist, type MarketInfo, type Storefront } from './catalogue'

// The Artists page: every word on it, how many places there are and which numbers are taken all come from GMC (Forty&Deuce > Artists > Settings), already cleaned there.
export interface ArtistsTop { line1: string, line2: string, text: string, button: string, form_title: string, form_text: string }
export interface ArtistsPage {
  top: ArtistsTop, html: string, spots: number, taken: number[], artists?: Artist[], taking: boolean
  pieces: number, min_long_side: number, following: string[]
  markets: MarketInfo[], storefront: Storefront
}

export async function getArtistsPage(): Promise<ArtistsPage> {
  const r = await ask<ArtistsPage>('', true, 'artists')
  if (!r || 'moved' in r || !r.data.top) throw new CatalogueDown('GMC has no Artists page for this shop')
  return r.data
}

// "instagram.com/mia" is shown as Instagram, uk.pinterest.com as Pinterest, and any site we do not know by its own address.
const KNOWN: Record<string, string> = { 'instagram.com': 'Instagram', 'facebook.com': 'Facebook', 'tiktok.com': 'TikTok', 'youtube.com': 'YouTube', 'x.com': 'X', 'twitter.com': 'X', 'pinterest.com': 'Pinterest', 'behance.net': 'Behance', 'artstation.com': 'ArtStation', 'deviantart.com': 'DeviantArt', 'threads.net': 'Threads', 'threads.com': 'Threads', 'linkedin.com': 'LinkedIn' }
export function linkFor(l: string): { href: string, label: string } | null {
  let u: URL
  try { u = new URL(`https://${l}`) } catch { return null }
  const host = u.hostname.replace(/^(www|m)\./, '')
  return u.username || u.password || !host.includes('.') ? null : { href: u.href, label: KNOWN[host] ?? KNOWN[host.replace(/^[a-z]{2}\./, '')] ?? host }
}
