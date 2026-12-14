import { ATTRIBUTION_KEY, checkoutBody, validEmail, type Attribution, type CartLine, type View } from '../lib/cart-model'
import { appearanceFrom, EMAIL_KEY, payLabel, sessionIdFrom, stripeColoursOk, tokensFrom } from '../lib/checkout-model'
import { deliveryText, money } from '../lib/format'
import barlow400 from '@fontsource/barlow/files/barlow-latin-400-normal.woff2?url'
import barlow600 from '@fontsource/barlow/files/barlow-latin-600-normal.woff2?url'

// Payment inside the cart slide-over, in one place: the cart slides to a payment view with the order, the delivery address and the card
// fields, which are Stripe's secure fields styled with the shop's own look. The card never touches this site. GMC prices the cart again
// and creates the order when Checkout is pressed.

interface StripeElement { mount: (el: string | HTMLElement) => void, destroy?: () => void }
interface Session { canConfirm?: boolean, total?: { total?: { amount?: string } } }
type Outcome = { type: string, error?: { message?: string } }
interface Checkout {
  on: (ev: 'change', fn: (s: Session) => void) => void
  createShippingAddressElement: (o?: object) => StripeElement
  createPaymentElement: (o?: object) => StripeElement
  confirm?: (o?: object) => Promise<Outcome>
  loadActions?: () => Promise<{ type: string, actions?: { confirm: (o?: object) => Promise<Outcome> } }>
}
interface StripeJs { initCheckoutElementsSdk: (o: object) => Checkout | Promise<Checkout> }
declare global { interface Window { Stripe?: (key: string) => StripeJs } }

const panel = document.querySelector<HTMLElement>('[data-cart]')
const GMC = document.body.dataset.gmc ?? ''
const SHOP = document.body.dataset.shop ?? ''
const PK = document.body.dataset.stripePk ?? ''
if (panel && GMC && SHOP) start(panel)

function start(cart: HTMLElement): void {
  const need = <T extends HTMLElement>(sel: string): T => {
    const found = cart.querySelector<T>(sel)
    if (!found) throw new Error(`cart markup is missing ${sel}`)
    return found
  }
  const cartMsg = need('[data-cart-msg]'), cartEmail = need<HTMLInputElement>('[data-cart-email]')
  const back = need('[data-pay-back]'), msg = need('[data-pay-msg]'), loading = need('[data-pay-loading]'), body = need('[data-pay-body]')
  const linesEl = need('[data-pay-lines]'), totalEl = need('[data-pay-total]'), deliveryEl = need('[data-pay-delivery]'), emailEl = need('[data-pay-email]')
  const addressEl = need('[data-pay-address]'), paymentEl = need('[data-pay-payment]'), submit = need<HTMLButtonElement>('[data-pay-submit]'), errorEl = need('[data-pay-error]')
  const done = need('[data-pay-done]'), doneTitle = need('[data-pay-done-title]'), doneText = need('[data-pay-done-text]'), doneClose = need('[data-pay-done-close]')

  let mounted: StripeElement[] = []
  let starting = false
  let paying = false
  let ticket = 0

  const show = (which: 'loading' | 'body' | 'msg' | 'done' | 'none', text = ''): void => {
    loading.hidden = which !== 'loading'; body.hidden = which !== 'body'; done.hidden = which !== 'done'
    msg.hidden = which !== 'msg'; if (which === 'msg') msg.textContent = text
  }
  function leave(): void {
    ticket++
    for (const m of mounted) { try { m.destroy?.() } catch { /* already gone */ } }
    mounted = []; starting = false; paying = false
    addressEl.replaceChildren(); paymentEl.replaceChildren(); linesEl.replaceChildren(); errorEl.textContent = ''
    submit.disabled = true; submit.textContent = 'PAY'
    cart.classList.remove('paying'); show('none')
    cartEmail.focus()
  }

  async function stripeJs(): Promise<StripeJs> {
    for (let i = 0; i < 50 && !window.Stripe; i++) await new Promise(r => setTimeout(r, 100))
    if (!window.Stripe) throw new Error('Payment could not load. Check your connection and try again.')
    return window.Stripe(PK)
  }

  async function createSession(market: string, email: string, lines: CartLine[]): Promise<{ client_secret: string, order_number: number }> {
    let attribution: Attribution | null = null
    try { attribution = JSON.parse(localStorage.getItem(ATTRIBUTION_KEY) ?? 'null') as Attribution | null } catch { attribution = null }
    const res = await fetch(`${GMC}/api/public/shop/checkout?shop=${encodeURIComponent(SHOP)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...checkoutBody(market, email, lines, attribution), ui: 'elements' }),
    })
    const json = (await res.json().catch(() => null)) as { data?: { client_secret?: string, order_number?: number } | null, error?: string | null } | null
    if (!res.ok || !json?.data?.client_secret) throw new Error(json?.error ?? 'We could not start the payment. Please try again.')
    return { client_secret: json.data.client_secret, order_number: json.data.order_number ?? 0 }
  }

  // Asks GMC whether the payment has gone through. A card is usually paid at once, but the answer can lag a moment behind the confirmation.
  async function paidStatus(sessionId: string): Promise<{ status: string, order_number: number } | null> {
    for (let i = 0; i < 6; i++) {
      try {
        const res = await fetch(`${GMC}/api/public/shop/checkout/status?shop=${encodeURIComponent(SHOP)}&session_id=${encodeURIComponent(sessionId)}`)
        const json = (await res.json().catch(() => null)) as { data?: { status: string, order_number: number } | null } | null
        if (res.ok && json?.data && json.data.status !== 'open') return json.data
      } catch { /* try again */ }
      await new Promise(r => setTimeout(r, 1200))
    }
    return null
  }

  function summarise(view: View, email: string): void {
    for (const l of view.lines) {
      const li = document.createElement('li')
      const name = document.createElement('span'); name.textContent = `${l.title} (${l.option_label}) x ${l.quantity}`
      const price = document.createElement('strong'); price.textContent = money(l.line_total_minor ?? 0, view.currency)
      li.append(name, price); linesEl.append(li)
    }
    totalEl.textContent = money(view.subtotal_minor, view.currency)
    const when = deliveryText(view.delivery_min_days, view.delivery_max_days)
    deliveryEl.textContent = when ? `Free shipping. Arrives in ${when}.` : 'Free shipping.'
    emailEl.textContent = email
  }

  async function begin(d: { market: string, lines: CartLine[], view: View | null }): Promise<void> {
    if (starting || paying) return
    if (!validEmail(cartEmail.value)) { cartMsg.textContent = 'Enter a full email address so we can send your order confirmation.'; cartEmail.focus(); return }
    if (!d.market || d.lines.length === 0 || !d.view?.all_ok) { cartMsg.textContent = 'Check your cart first: something needs your attention.'; return }
    if (!PK) { cartMsg.textContent = 'Payment is not set up yet. Please try again soon.'; return }
    const email = cartEmail.value.trim()
    try { sessionStorage.setItem(EMAIL_KEY, email) } catch { /* only used to prefill */ }
    starting = true; const mine = ++ticket
    cartMsg.textContent = ''; cart.classList.add('paying'); show('loading'); cart.scrollTop = 0
    try {
      const stripe = await stripeJs()
      const session = await createSession(d.market, email, d.lines)
      if (mine !== ticket) return
      const tokens = tokensFrom(n => getComputedStyle(document.documentElement).getPropertyValue(n))
      if (!stripeColoursOk(tokens)) throw new Error('The shop colours could not be read. Please reload the page.')
      const abs = (u: string): string => new URL(u, location.origin).href
      const checkout = await stripe.initCheckoutElementsSdk({
        clientSecret: session.client_secret,
        elementsOptions: {
          appearance: appearanceFrom(tokens),
          fonts: [{ family: 'Barlow', src: `url(${abs(barlow400)})`, weight: '400' }, { family: 'Barlow', src: `url(${abs(barlow600)})`, weight: '600' }],
        },
      })
      if (mine !== ticket) return
      summarise(d.view, email)
      const address = checkout.createShippingAddressElement({ fields: { phone: 'always' } }); address.mount(addressEl)
      const payment = checkout.createPaymentElement(); payment.mount(paymentEl)
      mounted = [address, payment]
      checkout.on('change', (s) => { submit.disabled = paying || !s.canConfirm; submit.textContent = payLabel(s.total?.total?.amount ?? null).toUpperCase() })
      show('body')

      submit.onclick = async () => {
        if (paying) return
        paying = true; submit.disabled = true; errorEl.textContent = ''
        try {
          const options = { redirect: 'if_required' }
          let outcome: Outcome
          if (typeof checkout.confirm === 'function') outcome = await checkout.confirm(options)
          else {
            const loaded = await checkout.loadActions!()
            if (loaded.type !== 'success' || !loaded.actions) throw new Error('Payment is not ready yet. Please try again.')
            outcome = await loaded.actions.confirm(options)
          }
          if (outcome.type === 'error') { errorEl.textContent = outcome.error?.message ?? 'The payment did not go through. Please check your details and try again.'; return }
          const result = await paidStatus(sessionIdFrom(session.client_secret))
          for (const m of mounted) { try { m.destroy?.() } catch { /* already gone */ } }
          mounted = []
          try { localStorage.removeItem(ATTRIBUTION_KEY); sessionStorage.removeItem(EMAIL_KEY) } catch { /* storage unavailable */ }
          window.dispatchEvent(new CustomEvent('fd:paid'))
          const number = result?.order_number ?? session.order_number
          doneTitle.textContent = result?.status === 'processing' ? 'Payment is processing' : 'Thank you. Your order is in.'
          doneText.textContent = result?.status === 'processing' ? `Order ${number}. We will email you as soon as it clears.` : `Order ${number}. A confirmation is on its way to ${email}, and we start printing now.`
          show('done'); doneClose.focus()
        } catch (err) {
          errorEl.textContent = err instanceof Error ? err.message : 'The payment did not go through. Please try again.'
        } finally { paying = false; if (done.hidden) submit.disabled = false }
      }
    } catch (e) {
      if (mine !== ticket) return
      show('msg', e instanceof Error ? e.message : 'We could not start the payment. Please try again.')
    } finally { starting = false }
  }

  window.addEventListener('fd:checkout', (e) => {
    e.preventDefault()
    void begin((e as CustomEvent<{ market: string, lines: CartLine[], view: View | null }>).detail)
  })
  back.addEventListener('click', leave)
  doneClose.addEventListener('click', () => { leave(); cart.querySelector<HTMLElement>('[data-cart-close]')?.click() })
}
