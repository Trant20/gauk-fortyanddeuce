import { money } from '../lib/format'
import { MARKET_COOKIE } from '../lib/markets'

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

const select = document.querySelector<HTMLSelectElement>('[data-market-select]')
if (select) {
  if (select.value) showFrom(select.value)
  select.addEventListener('change', () => {
    const market = select.value
    document.cookie = `${MARKET_COOKIE}=${market}; Path=/; Max-Age=31536000; SameSite=Lax; Secure`
    showFrom(market)
    window.dispatchEvent(new CustomEvent('fd:market', { detail: { market } }))
  })
}
