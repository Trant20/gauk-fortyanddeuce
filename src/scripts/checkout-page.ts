import { CART_KEY, ATTRIBUTION_KEY, checkoutBody, requestBody, sanitise, validEmail, type Attribution, type CartLine, type View } from '../lib/cart-model'
import { appearanceFrom, EMAIL_KEY, payLabel, stripeColoursOk, tokensFrom } from '../lib/checkout-model'
import { deliveryText, money } from '../lib/format'
import barlow400 from '@fontsource/barlow/files/barlow-latin-400-normal.woff2?url'
import barlow600 from '@fontsource/barlow/files/barlow-latin-600-normal.woff2?url'

// The checkout page: the order summary on one side, and on the other the delivery address and card fields, which are Stripe's secure
// fields styled with the shop's own look. The card never touches this site. GMC prices the cart again and creates the order first.

interface Element { mount: (el: string | HTMLElement) => void }
interface Session { canConfirm?: boolean, total?: { total?: { amount?: string } } }
type Outcome = { type: string, error?: { message?: string } }
interface Checkout {
  on: (ev: 'change', fn: (s: Session) => void) => void
  createShippingAddressElement: (o?: object) => Element
  createPaymentElement: (o?: object) => Element
  confirm?: () => Promise<Outcome>
  loadActions?: () => Promise<{ type: string, actions?: { confirm: () => Promise<Outcome> } }>
}
interface StripeJs { initCheckoutElementsSdk: (o: object) => Checkout | Promise<Checkout> }
declare global { interface Window { Stripe?: (key: string) => StripeJs } }

const root = document.querySelector<HTMLElement>('[data-checkout]')
const GMC = document.body.dataset.gmc ?? ''
const SHOP = document.body.dataset.shop ?? ''
const PK = document.body.dataset.stripePk ?? ''
if (root && GMC && SHOP) void run(root)

function pick<T extends HTMLElement>(sel: string): T {
  const found = document.querySelector<T>(sel)
  if (!found) throw new Error(`checkout markup is missing ${sel}`)
  return found
}

async function post<T>(path: string, body: object): Promise<T> {
  const res = await fetch(`${GMC}${path}?shop=${encodeURIComponent(SHOP)}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const json = (await res.json().catch(() => null)) as { data?: T | null, error?: string | null } | null
  if (!res.ok || !json?.data) throw new Error(json?.error ?? 'Something went wrong. Please try again.')
  return json.data
}

async function stripeJs(): Promise<StripeJs> {
  for (let i = 0; i < 50 && !window.Stripe; i++) await new Promise(r => setTimeout(r, 100))
  if (!window.Stripe) throw new Error('Payment could not load. Check your connection and try again.')
  return window.Stripe(PK)
}

async function run(page: HTMLElement): Promise<void> {
  const msg = pick('[data-co-msg]'), loading = pick('[data-co-loading]'), form = pick<HTMLFormElement>('[data-co-form]')
  const summary = pick('[data-co-summary]'), pay = pick<HTMLButtonElement>('[data-co-pay]'), errorLine = pick('[data-co-error]')
  const stop = (text: string): void => { loading.hidden = true; msg.textContent = text; msg.hidden = false }

  let lines: CartLine[] = []
  try { lines = sanitise(JSON.parse(localStorage.getItem(CART_KEY) ?? '[]')) } catch { lines = [] }
  let email = ''
  try { email = sessionStorage.getItem(EMAIL_KEY) ?? '' } catch { email = '' }
  const market = page.dataset.market ?? ''
  if (!market) return stop('Choose where to ship to in the shop, then come back to checkout.')
  if (lines.length === 0) return stop('Your cart is empty.')
  if (!validEmail(email)) return stop('Add your email in the cart and press Checkout again.')
  if (!PK) return stop('Payment is not set up yet. Please try again soon.')

  let view: View
  try { view = await post<View>('/api/public/shop/cart', requestBody(market, lines)) } catch (e) { return stop(e instanceof Error ? e.message : 'We could not load your order.') }
  if (!view.all_ok) return stop('Something in your cart is no longer available. Go back to the shop to update it.')

  const list = pick('[data-co-lines]')
  for (const l of view.lines) {
    const li = document.createElement('li'); li.className = 'co-line'
    const thumb = document.createElement('div'); thumb.className = 'co-thumb'
    if (l.image_url) { const img = document.createElement('img'); img.src = l.image_url; img.alt = ''; thumb.append(img) }
    const info = document.createElement('div')
    const name = document.createElement('div'); name.className = 'name'; name.textContent = l.title
    const opt = document.createElement('div'); opt.className = 'opt'; opt.textContent = `${l.option_label} x ${l.quantity}`
    info.append(name, opt)
    const price = document.createElement('div'); price.className = 'price'; price.textContent = money(l.line_total_minor ?? 0, view.currency)
    li.append(thumb, info, price); list.append(li)
  }
  pick('[data-co-subtotal]').textContent = money(view.subtotal_minor, view.currency)
  pick('[data-co-total]').textContent = money(view.subtotal_minor, view.currency)
  const when = deliveryText(view.delivery_min_days, view.delivery_max_days)
  pick('[data-co-delivery]').textContent = when ? `Free shipping. Arrives in ${when}.` : 'Free shipping.'
  pick('[data-co-email]').textContent = email
  summary.hidden = false

  try {
    const stripe = await stripeJs()
    let attribution: Attribution | null = null
    try { attribution = JSON.parse(localStorage.getItem(ATTRIBUTION_KEY) ?? 'null') as Attribution | null } catch { attribution = null }
    const secret = post<{ client_secret: string }>('/api/public/shop/checkout', { ...checkoutBody(market, email, lines, attribution), ui: 'elements' }).then(d => d.client_secret)
    secret.catch(() => undefined)
    const tokens = tokensFrom(n => getComputedStyle(document.documentElement).getPropertyValue(n))
    if (!stripeColoursOk(tokens)) throw new Error('The shop colours could not be read. Please reload the page.')
    const abs = (u: string): string => new URL(u, location.origin).href
    const checkout = await stripe.initCheckoutElementsSdk({
      clientSecret: secret,
      elementsOptions: {
        appearance: appearanceFrom(tokens),
        fonts: [{ family: 'Barlow', src: `url(${abs(barlow400)})`, weight: '400' }, { family: 'Barlow', src: `url(${abs(barlow600)})`, weight: '600' }],
      },
    })
    await secret
    checkout.createShippingAddressElement({ fields: { phone: 'always' } }).mount(pick('[data-co-address]'))
    checkout.createPaymentElement().mount(pick('[data-co-payment]'))
    checkout.on('change', (s) => {
      pay.disabled = !s.canConfirm
      pay.textContent = payLabel(s.total?.total?.amount ?? null)
    })
    form.hidden = false; loading.hidden = true

    let paying = false
    form.addEventListener('submit', async (e) => {
      e.preventDefault()
      if (paying) return
      paying = true; pay.disabled = true; errorLine.textContent = ''
      try {
        let outcome: Outcome
        if (typeof checkout.confirm === 'function') outcome = await checkout.confirm()
        else {
          const loaded = await checkout.loadActions!()
          if (loaded.type !== 'success' || !loaded.actions) throw new Error('Payment is not ready yet. Please try again.')
          outcome = await loaded.actions.confirm()
        }
        if (outcome.type === 'error') errorLine.textContent = outcome.error?.message ?? 'The payment did not go through. Please check your details and try again.'
      } catch (err) {
        errorLine.textContent = err instanceof Error ? err.message : 'The payment did not go through. Please try again.'
      } finally { paying = false; pay.disabled = false }
    })
  } catch (e) { stop(e instanceof Error ? e.message : 'We could not start the payment. Please try again.') }
}
