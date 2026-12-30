import { ATTRIBUTION_KEY, checkoutBody, validEmail, type Attribution, type CartLine, type View } from '../lib/cart-model'
import { appearanceFrom, cartSignature, carryFrom, EMAIL_KEY, payLabel, sessionIdFrom, stripeColoursOk, tokensFrom, type Carry } from '../lib/checkout-model'
import barlow400 from '@fontsource/barlow/files/barlow-latin-400-normal.woff2?url'
import barlow600 from '@fontsource/barlow/files/barlow-latin-600-normal.woff2?url'

// Payment inside the cart slide-over, on the same scroll as the items. One order per visit: the first time the cart can be paid for, GMC
// starts the order quietly; when the cart changes, GMC changes that same order (it sends back a new payment form for the new total, and
// anything the shopper has typed is carried across). Card, wallet and PayPal buttons are Stripe's secure fields styled with the shop's look.

interface StripeElement { mount: (el: string | HTMLElement) => void, destroy?: () => void, on?: (ev: string, fn: (e: never) => void) => void }
interface Session { canConfirm?: boolean, email?: unknown, phoneNumber?: unknown, shippingAddress?: unknown, total?: { total?: { amount?: string } } }
type Outcome = { type: string, error?: { message?: string } }
interface Actions { confirm: (o?: object) => Promise<Outcome> }
interface Checkout {
  on: (ev: 'change', fn: (s: Session) => void) => void
  createContactDetailsElement: (o?: object) => StripeElement
  createShippingAddressElement: (o?: object) => StripeElement
  createPaymentElement: (o?: object) => StripeElement
  createExpressCheckoutElement: (o?: object) => StripeElement
  confirm?: (o?: object) => Promise<Outcome>
  loadActions?: () => Promise<{ type: string, actions?: Actions }>
}
interface StripeJs { initCheckoutElementsSdk: (o: object) => Checkout | Promise<Checkout> }
declare global { interface Window { Stripe?: (key: string) => StripeJs } }
interface CartView { state: 'pending' | 'ready' | 'blocked', market: string, lines: CartLine[], view: View | null }
interface Started { client_secret: string, order_number: number }

const panel = document.querySelector<HTMLElement>('[data-cart]')
const GMC = document.body.dataset.gmc ?? ''
const SHOP = document.body.dataset.shop ?? ''
const PK = document.body.dataset.stripePk ?? ''
const SECRET_KEY = 'fd_checkout'
if (panel && GMC && SHOP) start(panel)

class Replaced extends Error {}

function start(cart: HTMLElement): void {
  const need = <T extends HTMLElement>(sel: string): T => {
    const found = cart.querySelector<T>(sel)
    if (!found) throw new Error(`cart markup is missing ${sel}`)
    return found
  }
  const scroll = need('[data-cart-scroll]'), section = need('[data-cart-pay]'), msg = need('[data-pay-msg]'), loading = need('[data-pay-loading]'), body = need('[data-pay-body]')
  const walletWrap = need('[data-pay-wallet-wrap]'), walletEl = need('[data-pay-wallet]'), contactEl = need('[data-pay-contact]'), addressEl = need('[data-pay-address]'), paymentEl = need('[data-pay-payment]')
  const submit = need<HTMLButtonElement>('[data-pay-submit]'), errorEl = need('[data-pay-error]')
  const done = need('[data-pay-done]'), doneTitle = need('[data-pay-done-title]'), doneText = need('[data-pay-done-text]'), doneClose = need('[data-pay-done-close]')

  let secret: string | null = null
  let orderNumber = 0
  let syncedFor = ''
  let latest: CartView | null = null
  let mounted: StripeElement[] = []
  let checkout: Checkout | null = null
  let carry: Carry = {}
  let canConfirm = false
  let total: string | null = null
  let running = false
  let again = false
  let paying = false
  let finished = false
  let timer: number | undefined
  let emailTimer: number | undefined
  let emailSent = ''
  let ready = false

  try { const e = sessionStorage.getItem(EMAIL_KEY); if (e && validEmail(e)) carry = { email: e } } catch { /* storage unavailable */ }
  try { const s = sessionStorage.getItem(SECRET_KEY); if (s) secret = s } catch { /* storage unavailable */ }

  const show = (which: 'loading' | 'body' | 'msg' | 'none', text = ''): void => {
    section.hidden = which === 'none'
    loading.hidden = which !== 'loading'; body.hidden = which !== 'body'
    msg.hidden = which !== 'msg'; if (which === 'msg') msg.textContent = text
  }
  const refreshPay = (): void => {
    const waiting = !ready || latest?.state !== 'ready' || running
    submit.disabled = paying || waiting || !canConfirm
    submit.textContent = payLabel(total).toUpperCase()
    body.classList.toggle('updating', waiting && !paying)
  }
  function unmount(): void {
    for (const m of mounted) { try { m.destroy?.() } catch { /* already gone */ } }
    mounted = []; checkout = null; ready = false; canConfirm = false; total = null
    walletWrap.hidden = true
    for (const e of [walletEl, contactEl, addressEl, paymentEl]) e.replaceChildren()
  }
  function forget(): void {
    secret = null; syncedFor = ''; orderNumber = 0; emailSent = ''
    try { sessionStorage.removeItem(SECRET_KEY) } catch { /* storage unavailable */ }
  }

  async function stripeJs(): Promise<StripeJs> {
    for (let i = 0; i < 50 && !window.Stripe; i++) await new Promise(r => setTimeout(r, 100))
    if (!window.Stripe) throw new Error('Payment could not load. Check your connection and try again.')
    return window.Stripe(PK)
  }

  // Starts the order, or changes the one already started (resume). GMC says 409 or 404 if the saved order belongs to another window or is gone.
  async function startOrUpdate(d: CartView, resume: string | null): Promise<Started> {
    let attribution: Attribution | null = null
    try { attribution = JSON.parse(localStorage.getItem(ATTRIBUTION_KEY) ?? 'null') as Attribution | null } catch { attribution = null }
    const res = await fetch(`${GMC}/api/public/shop/checkout?shop=${encodeURIComponent(SHOP)}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...checkoutBody(d.market, null, d.lines, attribution, resume), ui: 'elements' }),
    })
    const json = (await res.json().catch(() => null)) as { data?: { client_secret?: string, order_number?: number } | null, error?: string | null } | null
    if ((res.status === 409 || res.status === 404) && resume) throw new Replaced()
    if (!res.ok || !json?.data?.client_secret) throw new Error(json?.error ?? 'We could not get your payment ready. Please try again.')
    return { client_secret: json.data.client_secret, order_number: json.data.order_number ?? 0 }
  }

  async function mount(clientSecret: string): Promise<void> {
    unmount()
    const stripe = await stripeJs()
    const tokens = tokensFrom(n => getComputedStyle(document.documentElement).getPropertyValue(n))
    if (!stripeColoursOk(tokens)) throw new Error('The shop colours could not be read. Please reload the page.')
    const abs = (u: string): string => new URL(u, location.origin).href
    const defaults: Record<string, unknown> = {}
    if (carry.email) defaults.email = carry.email
    if (carry.phoneNumber) defaults.phoneNumber = carry.phoneNumber
    if (carry.shippingAddress) defaults.shippingAddress = carry.shippingAddress
    const c = await stripe.initCheckoutElementsSdk({
      clientSecret,
      elementsOptions: {
        appearance: appearanceFrom(tokens),
        syncAddressCheckbox: 'none',
        fonts: [{ family: 'Barlow', src: `url(${abs(barlow400)})`, weight: '400' }, { family: 'Barlow', src: `url(${abs(barlow600)})`, weight: '600' }],
      },
      ...(Object.keys(defaults).length > 0 ? { defaultValues: defaults } : {}),
    })
    checkout = c
    const wallet = c.createExpressCheckoutElement({ buttonHeight: 48, layout: { maxColumns: 1, maxRows: 3, overflow: 'auto' }, buttonType: { applePay: 'check-out', googlePay: 'checkout', paypal: 'paypal' } })
    wallet.on?.('availablepaymentmethodschange', ((e: { paymentMethods?: unknown }) => { walletWrap.hidden = !e.paymentMethods }) as never)
    wallet.on?.('confirm', ((ev: unknown) => { void pay({ expressCheckoutConfirmEvent: ev }) }) as never)
    const contact = c.createContactDetailsElement()
    const address = c.createShippingAddressElement({ fields: { phone: 'always' } })
    // The delivery address is already collected above, so the card form asks for no billing address at all. It is sent to Stripe as the billing address when paying.
    const payment = c.createPaymentElement({ fields: { billingDetails: { address: 'never' } } })
    wallet.mount(walletEl); contact.mount(contactEl); address.mount(addressEl); payment.mount(paymentEl)
    mounted = [wallet, contact, address, payment]
    c.on('change', (s) => {
      carry = carryFrom(s, carry)
      canConfirm = Boolean(s.canConfirm); total = s.total?.total?.amount ?? total
      refreshPay(); saveEmail(typeof s.email === 'string' ? s.email : '')
    })
    ready = true
    refreshPay()
    if (carry.email) saveEmail(carry.email)
  }

  // The email is sent to GMC as soon as it looks complete, so a cart left behind can be followed up later. It is never used before then.
  function saveEmail(email: string): void {
    const e = email.trim()
    if (!secret || !validEmail(e)) return
    try { sessionStorage.setItem(EMAIL_KEY, e) } catch { /* only used to prefill */ }
    const key = `${secret}|${e}`
    if (key === emailSent) return
    window.dispatchEvent(new CustomEvent('fd:details'))
    window.clearTimeout(emailTimer)
    emailTimer = window.setTimeout(() => {
      const sent = secret
      if (!sent || `${sent}|${e}` !== key) return
      void fetch(`${GMC}/api/public/shop/checkout/email?shop=${encodeURIComponent(SHOP)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ client_secret: sent, email: e }),
      }).then((r) => { if (r.ok) emailSent = key }).catch(() => { /* tried again on the next change */ })
    }, 700)
  }

  // Brings the payment form in line with the cart. One at a time, and only the latest cart matters.
  async function sync(): Promise<void> {
    if (running) { again = true; return }
    running = true; refreshPay()
    try {
      do {
        again = false
        const d = latest
        if (finished || paying || !d || d.state !== 'ready' || !d.view) break
        const sig = cartSignature(d.market, d.lines)
        if (sig === syncedFor && ready) break
        if (!PK) { show('msg', 'Payment is not set up yet. Please try again soon.'); break }
        if (!ready) show('loading')
        let started: Started
        try { started = await startOrUpdate(d, secret) } catch (e) {
          if (!(e instanceof Replaced)) throw e
          forget(); started = await startOrUpdate(d, null)
        }
        if (latest && cartSignature(latest.market, latest.lines) !== sig) { secret = started.client_secret; again = true; continue }
        const changed = started.client_secret !== secret || !ready
        secret = started.client_secret; orderNumber = started.order_number; syncedFor = sig
        try { sessionStorage.setItem(SECRET_KEY, secret) } catch { /* storage unavailable */ }
        if (changed) await mount(secret)
        show('body')
      }
      while (again)
    } catch (e) {
      show('msg', e instanceof Error ? e.message : 'We could not get your payment ready. Please try again.')
      unmount(); syncedFor = ''
    } finally { running = false; refreshPay() }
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

  // Card button or wallet button: both finish here.
  async function pay(extra: object = {}): Promise<void> {
    if (paying || !checkout || !secret || latest?.state !== 'ready' || running) return
    paying = true; refreshPay(); errorEl.textContent = ''
    window.dispatchEvent(new CustomEvent('fd:paying'))
    const sessionId = sessionIdFrom(secret); const number = orderNumber
    const email = (carry.email ?? '').trim()
    try {
      const express = 'expressCheckoutConfirmEvent' in extra
      const billing = !express && carry.shippingAddress ? { billingAddress: carry.shippingAddress } : {}
      const options = { redirect: 'if_required', ...billing, ...extra }
      let outcome: Outcome
      if (typeof checkout.confirm === 'function' && !('expressCheckoutConfirmEvent' in extra)) outcome = await checkout.confirm(options)
      else {
        const loaded = await checkout.loadActions!()
        if (loaded.type !== 'success' || !loaded.actions) throw new Error('Payment is not ready yet. Please try again.')
        outcome = await loaded.actions.confirm(options)
      }
      if (outcome.type === 'error') { errorEl.textContent = outcome.error?.message ?? 'The payment did not go through. Please check your details and try again.'; return }
      const result = await paidStatus(sessionId)
      finished = true; unmount()
      try { localStorage.removeItem(ATTRIBUTION_KEY); sessionStorage.removeItem(EMAIL_KEY) } catch { /* storage unavailable */ }
      forget()
      window.dispatchEvent(new CustomEvent('fd:paid'))
      const n = result?.order_number ?? number
      doneTitle.textContent = result?.status === 'processing' ? 'Payment is processing' : 'Thank you. Your order is in.'
      doneText.textContent = result?.status === 'processing' ? `Order ${n}. We will email you as soon as it clears.` : `Order ${n}. ${email ? `A confirmation is on its way to ${email}, and we` : 'A confirmation is on its way to your email, and we'} start printing now.`
      scroll.hidden = true; done.hidden = false; doneClose.focus()
    } catch (err) {
      errorEl.textContent = err instanceof Error ? err.message : 'The payment did not go through. Please try again.'
    } finally { paying = false; refreshPay() }
  }

  function reset(): void {
    finished = false; scroll.hidden = false; done.hidden = true
    unmount(); forget(); show('none'); latest = null
  }

  window.addEventListener('fd:cartview', (e) => {
    if (finished || paying) return
    latest = (e as CustomEvent<CartView>).detail
    window.clearTimeout(timer)
    if (latest.state === 'blocked') {
      if (latest.lines.length === 0) { unmount(); forget() }
      show('none'); refreshPay(); return
    }
    if (latest.state === 'pending') { refreshPay(); return }
    if (section.hidden && !ready) show('loading')
    timer = window.setTimeout(() => { void sync() }, 350)
    refreshPay()
  })
  window.addEventListener('fd:cartopen', () => { if (finished) reset() })
  submit.addEventListener('click', () => { void pay() })
  doneClose.addEventListener('click', () => { reset(); cart.querySelector<HTMLElement>('[data-cart-close]')?.click() })
}
