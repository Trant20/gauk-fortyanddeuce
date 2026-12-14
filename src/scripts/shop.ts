import { money } from '../lib/format'
import { MARKET_COOKIE } from '../lib/markets'
import { ATTRIBUTION_KEY, attributionFrom, mergeAttribution, type Attribution } from '../lib/cart-model'

// Runs on every page: the Ship-to choice, and the "From $x" prices that follow it.

type From = Record<string, { currency: string, price_minor: number }>

function showFrom(market: string): void {
  document.querySelectorAll<HTMLElement>('[data-from]').forEach((el) => {
    try {
      const from = JSON.parse(el.dataset.from ?? '{}') as From
      const p = from[market]
      if (p) el.textContent = `From ${money(p.price_minor, p.currency)}`
    } catch { /* leave the price as drawn */ }
  })
}

const selects = Array.from(document.querySelectorAll<HTMLSelectElement>('[data-market-select]'))
if (selects.length > 0) {
  if (selects[0].value) showFrom(selects[0].value)
  selects.forEach(select => select.addEventListener('change', () => {
    const market = select.value
    selects.forEach((other) => { other.value = market })
    document.cookie = `${MARKET_COOKIE}=${market}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`
    showFrom(market)
    window.dispatchEvent(new CustomEvent('fd:market', { detail: { market } }))
  }))
}

// Remember where this visitor first came from (the first page they land on), for the order if they buy.
try {
  if (!location.pathname.startsWith('/checkout')) {
    let kept: Attribution | null = null
    try { kept = JSON.parse(localStorage.getItem(ATTRIBUTION_KEY) ?? 'null') as Attribution | null } catch { kept = null }
    const next = mergeAttribution(kept, attributionFrom(location.search, document.referrer, location.hostname, location.pathname))
    if (next && next !== kept) localStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(next))
  }
} catch { /* storage unavailable: the order simply has no source */ }
