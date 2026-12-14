import { ATTRIBUTION_KEY, checkoutBody, validEmail, type Attribution, type CartLine } from '../lib/cart-model'

// Card payment inside the cart slide-over: Stripe's own form, mounted in place. Card details go straight to Stripe and never touch
// this site or GMC. GMC prices the cart again and creates the order when the form opens; the form's session is the only thing returned.

interface EmbeddedCheckout { mount: (el: string | HTMLElement) => void, destroy: () => void }
interface StripeJs { createEmbeddedCheckoutPage: (o: { fetchClientSecret: () => Promise<string> }) => Promise<EmbeddedCheckout> }
declare global { interface Window { Stripe?: (key: string) => StripeJs } }

const panel = document.querySelector<HTMLElement>('[data-cart]')
const PK = document.body.dataset.stripePk ?? ''
const GMC = document.body.dataset.gmc ?? ''
const SHOP = document.body.dataset.shop ?? ''
if (panel && GMC && SHOP) start(panel)

function start(cart: HTMLElement): void {
  const need = <T extends HTMLElement>(sel: string): T => {
    const el = cart.querySelector<T>(sel)
    if (!el) throw new Error(`cart markup missing ${sel}`)
    return el
  }
  const mount = need('[data-pay-mount]')
  const back = need('[data-pay-back]')
  const note = need('[data-pay-note]')
  const email = need<HTMLInputElement>('[data-cart-email]')
  const msg = need('[data-cart-msg]')
  let live: EmbeddedCheckout | null = null
  let starting = false

  const say = (t: string): void => { msg.textContent = t }
  const paying = (on: boolean): void => { cart.classList.toggle('paying', on); if (!on) { note.textContent = ''; mount.replaceChildren() } }

  function leave(): void {
    try { live?.destroy() } catch { /* already gone */ }
    live = null; paying(false)
    email.focus()
  }

  async function stripeJs(): Promise<StripeJs | null> {
    for (let i = 0; i < 50 && !window.Stripe; i++) await new Promise(r => setTimeout(r, 100))
    return window.Stripe ? window.Stripe(PK) : null
  }

  async function begin(detail: { market: string, lines: CartLine[] }): Promise<void> {
    if (starting) return
    if (!PK) { say('Payment is not set up yet. Please try again soon.'); return }
    if (!validEmail(email.value)) { say('Enter a full email address so we can send your order confirmation.'); email.focus(); return }
    starting = true; say(''); paying(true); note.textContent = 'Starting payment…'
    try {
      const stripe = await stripeJs()
      if (!stripe) throw new Error('Payment could not load. Check your connection and try again.')
      let attribution: Attribution | null = null
      try { attribution = JSON.parse(localStorage.getItem(ATTRIBUTION_KEY) ?? 'null') as Attribution | null } catch { attribution = null }
      const fetchClientSecret = async (): Promise<string> => {
        const res = await fetch(`${GMC}/api/public/shop/checkout?shop=${encodeURIComponent(SHOP)}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(checkoutBody(detail.market, email.value, detail.lines, attribution)),
        })
        const json = (await res.json().catch(() => null)) as { data?: { client_secret?: string } | null, error?: string | null } | null
        if (!res.ok || !json?.data?.client_secret) throw new Error(json?.error ?? 'We could not start the payment. Please try again.')
        return json.data.client_secret
      }
      live = await stripe.createEmbeddedCheckoutPage({ fetchClientSecret })
      note.textContent = ''
      live.mount(mount)
    } catch (e) {
      leave()
      say(e instanceof Error ? e.message : 'We could not start the payment. Please try again.')
    } finally { starting = false }
  }

  window.addEventListener('fd:checkout', (e) => {
    e.preventDefault()
    void begin((e as CustomEvent<{ market: string, lines: CartLine[] }>).detail)
  })
  back.addEventListener('click', leave)
}
