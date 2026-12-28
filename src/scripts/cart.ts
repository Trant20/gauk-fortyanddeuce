import { thumbPosition } from '../lib/thumb'
import { deliveryText, money } from '../lib/format'
import { MARKET_LABEL, isMarket } from '../lib/markets'
import {
  CART_KEY, MAX_CART_LINES, MAX_LINE_QUANTITY, addLine, countItems, problemText, rememberPrices, requestBody, sanitise, setQuantity,
  type CartLine, type View, type ViewLine,
} from '../lib/cart-model'

// The cart slide-over, on every page. The browser keeps only item and quantity; GMC prices the cart each time it is shown.

const root = document.querySelector<HTMLElement>('[data-cart]')
const GMC = document.body.dataset.gmc ?? ''
const SHOP = document.body.dataset.shop ?? ''
if (root && GMC && SHOP) start(root)

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag)
  if (cls) e.className = cls
  if (text) e.textContent = text
  return e
}

function start(panel: HTMLElement): void {
  const scrim = document.querySelector<HTMLElement>('[data-cart-scrim]')
  const need = <T extends HTMLElement>(sel: string): T => {
    const found = panel.querySelector<T>(sel)
    if (!found) throw new Error(`cart markup is missing ${sel}`)
    return found
  }
  const body = need('[data-cart-body]')
  const msg = need('[data-cart-msg]')
  const subtotal = need('[data-cart-subtotal]')
  const total = need('[data-cart-total]')
  const totals = need('[data-cart-totals]')
  const delivery = need('[data-cart-delivery]')
  const counts = document.querySelectorAll<HTMLElement>('[data-cart-count]')

  let lines: CartLine[] = []
  try { lines = sanitise(JSON.parse(localStorage.getItem(CART_KEY) ?? '[]')) } catch { lines = [] }
  let view: View | null = null
  let opener: HTMLElement | null = null
  let busy = false
  let ticket = 0
  let timer: number | undefined

  const market = (): string => {
    const v = document.querySelector<HTMLSelectElement>('[data-market-select]')?.value ?? ''
    return isMarket(v) ? v : ''
  }
  const save = (): void => {
    try { localStorage.setItem(CART_KEY, JSON.stringify(lines)) } catch { /* private mode: the cart lasts this visit */ }
    counts.forEach((c) => { const n = countItems(lines); c.textContent = String(n); c.hidden = n === 0 })
  }

  function say(text: string): void { msg.textContent = text }

  // Tells the payment part below what the cart is doing: still changing, ready to pay for, or not payable (empty, a problem line, no country).
  function announce(state: 'pending' | 'ready' | 'blocked'): void {
    window.dispatchEvent(new CustomEvent('fd:cartview', { detail: { state, market: market(), lines, view: state === 'ready' ? view : null } }))
  }

  function row(l: CartLine): HTMLElement {
    const v: ViewLine | undefined = view?.lines.find(x => x.variant_id === l.variant_id)
    const li = el('li', v && v.status !== 'ok' ? 'line bad' : 'line')
    const img = el('div', 'thumb')
    if (v?.image_url) { const i = el('img'); i.src = v.image_url; i.alt = ''; i.width = 72; i.height = 72; i.loading = 'lazy'; i.style.objectPosition = thumbPosition(v.image_at); img.append(i) }
    const info = el('div', 'info')
    info.append(el('div', 'name', v?.title ?? 'Loading…'))
    if (v?.option_label) info.append(el('div', 'opt', v.option_label))
    if (v && v.status !== 'ok') info.append(el('div', 'warn', problemText(v.status, MARKET_LABEL[market() as keyof typeof MARKET_LABEL] ?? 'your country')))
    if (v?.price_changed && v.was_price_minor && v.unit_price_minor && view) info.append(el('div', 'warn', `Price changed from ${money(v.was_price_minor, view.currency)} to ${money(v.unit_price_minor, view.currency)}`))
    const qty = el('div', 'qty')
    const minus = el('button', '', '−'); minus.type = 'button'; minus.setAttribute('aria-label', `One less ${v?.title ?? 'item'}`)
    const plus = el('button', '', '+'); plus.type = 'button'; plus.setAttribute('aria-label', `One more ${v?.title ?? 'item'}`); plus.disabled = l.quantity >= MAX_LINE_QUANTITY
    minus.dataset.id = plus.dataset.id = l.variant_id; minus.dataset.act = 'minus'; plus.dataset.act = 'plus'
    minus.addEventListener('click', () => change(l.variant_id, l.quantity - 1))
    plus.addEventListener('click', () => change(l.variant_id, l.quantity + 1))
    qty.append(minus, el('span', '', String(l.quantity)), plus)
    const rm = el('button', 'remove', 'Remove'); rm.type = 'button'; rm.dataset.id = l.variant_id; rm.dataset.act = 'remove'; rm.addEventListener('click', () => change(l.variant_id, 0))
    const price = el('div', 'total', v?.line_total_minor != null && view ? money(v.line_total_minor, view.currency) : '')
    const side = el('div', 'side'); side.append(price, qty, rm)
    li.append(img, info, side)
    return li
  }

  function render(): void {
    // Lines are redrawn on every update, so remember which button had the focus and give it back afterwards.
    const had = document.activeElement instanceof HTMLElement && body.contains(document.activeElement) ? document.activeElement.dataset : null
    const keep = had?.id && had.act ? { id: had.id, act: had.act } : null
    body.replaceChildren()
    if (lines.length === 0) {
      const empty = el('div', 'empty'); empty.append(el('p', '', 'Your cart is empty.'))
      const more = el('a', 'keep', 'Keep shopping'); more.setAttribute('href', '/'); empty.append(more)
      body.append(empty)
    } else {
      const ul = el('ul', 'lines'); lines.forEach(l => ul.append(row(l))); body.append(ul)
    }
    const sum = view && lines.length > 0 ? money(view.subtotal_minor, view.currency) : '–'
    subtotal.textContent = sum; total.textContent = sum; totals.hidden = lines.length === 0
    const days = view ? deliveryText(view.delivery_min_days, view.delivery_max_days) : ''
    delivery.textContent = lines.length > 0 && days ? `Free shipping. Arrives in ${days}.` : lines.length > 0 ? 'Free shipping.' : ''
    if (keep) {
      const same = Array.from(body.querySelectorAll<HTMLButtonElement>('button')).find(b => b.dataset.id === keep.id && b.dataset.act === keep.act && !b.disabled)
      ;(same ?? panel.querySelector<HTMLElement>('[data-cart-close]'))?.focus()
    }
  }

  async function reprice(): Promise<void> {
    const mine = ++ticket
    if (lines.length === 0) { view = null; say(''); render(); announce('blocked'); return }
    if (!market()) { view = null; say('Choose where to ship to, so we can show the price and delivery.'); render(); announce('blocked'); return }
    busy = true; render(); announce('pending')
    const ctl = new AbortController()
    const t = window.setTimeout(() => ctl.abort(), 12000)
    try {
      const res = await fetch(`${GMC}/api/public/shop/cart?shop=${encodeURIComponent(SHOP)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(requestBody(market(), lines)), signal: ctl.signal,
      })
      const json = (await res.json().catch(() => null)) as { data?: View | null, error?: string | null } | null
      if (mine !== ticket) return
      if (!res.ok || !json?.data) throw new Error(json?.error ?? 'Could not update your prices.')
      view = json.data
      say(view.lines.some(l => l.price_changed) ? 'A price has changed since you added it. Check your cart before paying.' : '')
      lines = rememberPrices(lines, view); save()
    } catch (e) {
      if (mine !== ticket) return
      view = null
      say(e instanceof DOMException && e.name === 'AbortError' ? 'That took too long. Check your connection and try again.' : e instanceof Error ? e.message : 'Could not update your prices.')
    } finally {
      window.clearTimeout(t)
      if (mine === ticket) { busy = false; render(); announce(view?.all_ok && lines.length > 0 ? 'ready' : 'blocked') }
    }
  }

  function change(id: string, quantity: number): void {
    lines = setQuantity(lines, id, quantity); save(); render(); announce('pending')
    window.clearTimeout(timer); timer = window.setTimeout(() => { void reprice() }, 300)
  }

  const focusable = (): HTMLElement[] => Array.from(panel.querySelectorAll<HTMLElement>('button, a[href], select, input')).filter(e => !(e as HTMLButtonElement).disabled && e.offsetParent !== null)
  function open(from?: HTMLElement | null): void {
    opener = from ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null)
    panel.hidden = false; if (scrim) scrim.hidden = false
    document.body.classList.add('cart-open')
    window.dispatchEvent(new CustomEvent('fd:cartopen'))
    panel.querySelector<HTMLElement>('[data-cart-close]')?.focus()
    void reprice()
  }
  function close(): void {
    panel.hidden = true; if (scrim) scrim.hidden = true
    document.body.classList.remove('cart-open'); opener?.focus()
  }

  document.querySelectorAll<HTMLElement>('[data-cart-open]').forEach(b => b.addEventListener('click', () => open(b)))
  panel.querySelector('[data-cart-close]')?.addEventListener('click', close)
  scrim?.addEventListener('click', close)
  document.addEventListener('keydown', (e) => {
    if (panel.hidden) return
    if (e.key === 'Escape') { close(); return }
    if (e.key !== 'Tab') return
    const f = focusable(); if (f.length === 0) return
    const first = f[0], last = f[f.length - 1]
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus() }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus() }
  })
  window.addEventListener('fd:add', (e) => {
    const d = (e as CustomEvent<{ variant_id: string, quantity: number }>).detail
    const r = addLine(lines, d.variant_id, d.quantity); lines = r.lines; save()
    open(null)
    if (r.result === 'limit') say(`You can buy up to ${MAX_LINE_QUANTITY} of one item.`)
    if (r.result === 'full') say(`Your cart holds up to ${MAX_CART_LINES} different items. Remove one to add another.`)
  })
  window.addEventListener('fd:market', () => { if (!panel.hidden) void reprice() })
  // A payment went through: the cart is empty now.
  window.addEventListener('fd:paid', () => { lines = []; view = null; save(); render() })
  save(); render()
}
