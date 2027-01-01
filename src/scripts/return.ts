import { CART_KEY, ATTRIBUTION_KEY } from '../lib/cart-model'
import { EMAIL_KEY } from '../lib/checkout-model'
import { tell } from './track'

// Where Stripe sends the customer after paying. Asks GMC whether the payment went through, then says so. A paid order empties the cart.

type Status = 'paid' | 'processing' | 'open' | 'expired'
const root = document.querySelector<HTMLElement>('[data-return]')
const title = document.querySelector<HTMLElement>('[data-return-title]')
const text = document.querySelector<HTMLElement>('[data-return-text]')
const GMC = document.body.dataset.gmc ?? ''
const SHOP = document.body.dataset.shop ?? ''
if (root && title && text) void run(title, text)

function show(t: HTMLElement, p: HTMLElement, head: string, body: string): void { t.textContent = head; p.textContent = body }

async function run(t: HTMLElement, p: HTMLElement): Promise<void> {
  const id = new URLSearchParams(location.search).get('session_id') ?? ''
  if (!id) { show(t, p, 'Nothing to show', 'This page is for people who have just paid.'); return }
  // The address the customer lands on is not kept in history with the session id.
  history.replaceState(null, '', location.pathname)
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      const res = await fetch(`${GMC}/api/public/shop/checkout/status?shop=${encodeURIComponent(SHOP)}&session_id=${encodeURIComponent(id)}`)
      const json = (await res.json().catch(() => null)) as { data?: { status: Status, order_number: number } | null } | null
      if (res.status === 404) { show(t, p, 'We could not find that payment', 'If you were charged, email support@fortyanddeuce.com and we will sort it out.'); return }
      const d = json?.data
      if (res.ok && d) {
        if (d.status === 'paid') {
          try { localStorage.removeItem(CART_KEY); localStorage.removeItem(ATTRIBUTION_KEY); sessionStorage.removeItem(EMAIL_KEY) } catch { /* storage unavailable */ }
          tell('order_paid')
          show(t, p, 'Thank you. Your order is in.', `Order ${d.order_number}. A confirmation is on its way to your email, and we start printing now.`)
          document.querySelector<HTMLElement>('[data-return-orders]')?.removeAttribute('hidden')
          return
        }
        if (d.status === 'processing') { show(t, p, 'Payment is processing', `Order ${d.order_number}. We will email you as soon as it clears.`); return }
        if (d.status === 'open') { show(t, p, 'Payment was not finished', 'Nothing has been charged. Your cart is still saved.'); return }
        show(t, p, 'That payment expired', 'Nothing has been charged. Your cart is still saved.'); return
      }
    } catch { /* try again */ }
    await new Promise(r => setTimeout(r, 1500))
  }
  show(t, p, 'We could not check your payment', 'Do not pay again. If you were charged you will get a confirmation email. If not, email support@fortyanddeuce.com.')
}
