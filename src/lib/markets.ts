// The six places the shop sells to, and which one a visitor is probably in. The shop only guesses for countries GMC ships to
// from that market (for Europe, the eight countries checkout allows); anyone else chooses for themselves.

export const MARKETS = ['US', 'UK', 'EU', 'CA', 'NZ', 'AU'] as const
export type Market = (typeof MARKETS)[number]

export const MARKET_LABEL: Record<Market, string> = {
  US: 'United States', UK: 'United Kingdom', EU: 'Europe', CA: 'Canada', NZ: 'New Zealand', AU: 'Australia',
}

export const MARKET_COOKIE = 'fd_market'

const EU_SHIPPING = ['DE', 'FR', 'IT', 'ES', 'NL', 'PL', 'SE', 'IE']

export const isMarket = (v: unknown): v is Market => typeof v === 'string' && (MARKETS as readonly string[]).includes(v)

export function marketForCountry(country: string | null | undefined): Market | null {
  const c = (country ?? '').toUpperCase()
  if (c === 'US') return 'US'
  if (c === 'GB') return 'UK'
  if (c === 'CA') return 'CA'
  if (c === 'NZ') return 'NZ'
  if (c === 'AU') return 'AU'
  return EU_SHIPPING.includes(c) ? 'EU' : null
}
