// Counts what shoppers do, for Forty&Deuce > Analytics in GMC. No cookie is set and nothing about the person is sent: GMC turns a visit into a code that changes
// every day. Counting never gets in the way: a problem here is ignored. The names are GMC's (lib/shop-analytics.ts there).

export type EventName = 'list_viewed' | 'item_viewed' | 'size_selected' | 'add_to_cart' | 'cart_viewed' | 'checkout_started' | 'details_entered'
  | 'everyday_card_shown' | 'everyday_card_clicked' | 'promo_card_shown' | 'promo_card_clicked'

interface Queued { id: string, name: EventName, slug?: string, market?: string, path: string }

const GMC = document.body.dataset.gmc ?? ''
const SHOP = document.body.dataset.shop ?? ''
const preview = document.body.classList.contains('has-preview') // someone checking a draft or a promo is not a visit
const once = new Set<string>()
let queue: Queued[] = []
let timer: number | undefined

const newId = (): string => (typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 12)}`)

function send(): void {
  window.clearTimeout(timer); timer = undefined
  while (queue.length > 0) {
    const events = queue.slice(0, 10); queue = queue.slice(10)
    try {
      void fetch(`${GMC}/api/public/shop/analytics?shop=${encodeURIComponent(SHOP)}`, {
        method: 'POST', keepalive: true, credentials: 'omit', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ref: document.referrer, q: location.search, events }),
      }).catch(() => undefined)
    } catch { /* counting never gets in the way */ }
  }
}

// The same step, named to the counting every GAUK site has (src/lib/visits.ts). It may load after this script, so a step that comes first waits for it.
type Counting = Window & { gauk?: (name: string, label?: string) => void, gaukq?: [string, string?][] }
export function tell(name: string, label?: string): void {
  const w = window as Counting
  if (w.gauk) w.gauk(name, label)
  else (w.gaukq ??= []).push([name, label])
}

// Each thing is counted once a page, except adding to the cart, which can happen again.
export function track(name: EventName, slug?: string): void {
  if (!GMC || !SHOP || preview) return
  const key = `${name}|${slug ?? ''}`
  if (name !== 'add_to_cart') { if (once.has(key)) return; once.add(key) }
  tell(name, slug)
  const market = document.querySelector<HTMLSelectElement>('[data-market-select]')?.value ?? ''
  queue.push({ id: newId(), name, path: location.pathname, ...(slug ? { slug } : {}), ...(market ? { market } : {}) })
  if (timer === undefined) timer = window.setTimeout(send, 600)
}

// Someone leaving the page still has what they did counted.
window.addEventListener('pagehide', send)
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') send() })

// The product a product page is about, from its address.
const pageSlug = /^\/products\/([a-z0-9-]+)\/?$/.exec(location.pathname)?.[1]
if (location.pathname === '/') track('list_viewed')
if (pageSlug && document.getElementById('product-data')) track('item_viewed', pageSlug)

window.addEventListener('fd:add', (e) => track('add_to_cart', (e as CustomEvent<{ slug?: string }>).detail.slug ?? pageSlug))
window.addEventListener('fd:cartopen', () => track('cart_viewed'))
document.addEventListener('click', (e) => { if (pageSlug && (e.target as HTMLElement).closest('[data-size]')) track('size_selected', pageSlug) })

// Paying starts when someone goes into the payment form. The form is Stripe's own frame, so the page only sees that it lost the focus to a frame inside that part of the cart.
window.addEventListener('blur', () => window.setTimeout(() => {
  if (document.activeElement instanceof HTMLIFrameElement && document.activeElement.closest('[data-cart-pay]')) track('checkout_started')
}, 0))
window.addEventListener('fd:paying', () => track('checkout_started'))
window.addEventListener('fd:details', () => track('details_entered'))
