import type { AstroGlobal } from 'astro'
import { isMarket, marketForCountry, MARKET_COOKIE, type Market } from './markets'

// The shopper's market: the one they chose, else a guess from their country, else none (they are asked to choose).
export function marketFor(Astro: Pick<AstroGlobal, 'cookies' | 'request'>): { market: Market | null, chosen: boolean } {
  const cookie = Astro.cookies.get(MARKET_COOKIE)?.value
  if (isMarket(cookie)) return { market: cookie, chosen: true }
  const country = (Astro.request as unknown as { cf?: { country?: string } }).cf?.country
  const guess = marketForCountry(country)
  return { market: guess, chosen: false }
}
