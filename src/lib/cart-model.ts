import type { ThumbAt } from './thumb'
// The shopper's cart as the browser holds it: only which item and how many (plus the price they last saw, to spot a change).
// Prices are never stored here. GMC prices the cart every time it is shown. Pure functions, no browser access.

export const CART_KEY = 'fd_cart'
export const MAX_CART_LINES = 20
export const MAX_LINE_QUANTITY = 10

export interface CartLine { variant_id: string, quantity: number, seen: number | null }
export type AddResult = 'added' | 'more' | 'limit' | 'full'

// What GMC sends back (see the cart address in GMC). Only the fields the slide-over uses.
export type LineStatus = 'ok' | 'gone' | 'region' | 'not_ready'
export interface ViewLine {
  variant_id: string, quantity: number, title: string, option_label: string, image_url: string | null, image_at?: ThumbAt, status: LineStatus
  unit_price_minor: number | null, line_total_minor: number | null, price_changed: boolean, was_price_minor: number | null
}
export interface View {
  market: string, currency: string, lines: ViewLine[], subtotal_minor: number, all_ok: boolean
  delivery_min_days: number | null, delivery_max_days: number | null
}

const ID = /^[0-9a-f-]{36}$/i
const clamp = (n: number): number => Math.min(MAX_LINE_QUANTITY, Math.max(1, Math.floor(n)))

// Whatever was saved, cleaned: bad lines dropped, duplicates merged, limits applied.
export function sanitise(raw: unknown): CartLine[] {
  if (!Array.isArray(raw)) return []
  const out: CartLine[] = []
  for (const item of raw) {
    const o = item && typeof item === 'object' ? (item as Record<string, unknown>) : {}
    if (typeof o.variant_id !== 'string' || !ID.test(o.variant_id) || typeof o.quantity !== 'number' || !Number.isFinite(o.quantity)) continue
    const id = o.variant_id.toLowerCase()
    const seen = typeof o.seen === 'number' && Number.isInteger(o.seen) && o.seen > 0 ? o.seen : null
    const have = out.find(l => l.variant_id === id)
    if (have) have.quantity = clamp(have.quantity + o.quantity)
    else if (out.length < MAX_CART_LINES) out.push({ variant_id: id, quantity: clamp(o.quantity), seen })
  }
  return out
}

export function addLine(lines: CartLine[], variantId: string, quantity: number): { lines: CartLine[], result: AddResult } {
  const id = variantId.toLowerCase()
  const have = lines.find(l => l.variant_id === id)
  if (have) {
    if (have.quantity >= MAX_LINE_QUANTITY) return { lines, result: 'limit' }
    return { lines: lines.map(l => (l === have ? { ...l, quantity: clamp(l.quantity + quantity) } : l)), result: 'more' }
  }
  if (!ID.test(id)) return { lines, result: 'limit' }
  if (lines.length >= MAX_CART_LINES) return { lines, result: 'full' }
  return { lines: [...lines, { variant_id: id, quantity: clamp(quantity), seen: null }], result: 'added' }
}

export const setQuantity = (lines: CartLine[], id: string, quantity: number): CartLine[] =>
  quantity < 1 ? lines.filter(l => l.variant_id !== id) : lines.map(l => (l.variant_id === id ? { ...l, quantity: clamp(quantity) } : l))

export const countItems = (lines: CartLine[]): number => lines.reduce((n, l) => n + l.quantity, 0)

// What is sent to GMC to price the cart.
export const requestBody = (market: string, lines: CartLine[]) => ({
  market,
  lines: lines.map(l => ({ variant_id: l.variant_id, quantity: l.quantity, ...(l.seen ? { seen_price_minor: l.seen } : {}) })),
})

// After pricing, remember the price the shopper has now been shown, so a change is announced once.
export const rememberPrices = (lines: CartLine[], view: View): CartLine[] =>
  lines.map((l) => {
    const v = view.lines.find(x => x.variant_id === l.variant_id)
    return v?.status === 'ok' && v.unit_price_minor ? { ...l, seen: v.unit_price_minor } : l
  })

export function problemText(status: LineStatus, marketName: string): string {
  if (status === 'gone') return 'No longer available'
  if (status === 'region') return `Not available in ${marketName}`
  if (status === 'not_ready') return 'Not available right now'
  return ''
}

// ---- checkout ----
export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
export const validEmail = (v: string): boolean => v.length <= 200 && EMAIL.test(v.trim())

export interface Attribution { utm_source?: string, utm_medium?: string, utm_campaign?: string, utm_term?: string, utm_content?: string, referrer?: string, landing_path?: string }
const UTM = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'] as const

// Where a visitor came from, read once on their first page: the campaign tags in the address, who sent them, and the page they landed on.
// Only the sender's host name and the path are kept, never a full address or anything typed in. GMC cleans it again before saving.
export function attributionFrom(search: string, referrer: string, ownHost: string, path: string): Attribution | null {
  const out: Attribution = {}
  const q = new URLSearchParams(search)
  for (const k of UTM) { const v = (q.get(k) ?? '').trim().slice(0, 100); if (v) out[k] = v }
  try { const h = new URL(referrer).hostname; if (h && h !== ownHost) out.referrer = h.slice(0, 100) } catch { /* no referrer */ }
  if (path.startsWith('/') && !path.startsWith('//')) out.landing_path = path.slice(0, 200)
  return Object.keys(out).length > 0 ? out : null
}

export const checkoutBody = (market: string, email: string | null, lines: CartLine[], attribution: Attribution | null, resume: string | null) => ({
  market, ...(email ? { email: email.trim() } : {}), ...(resume ? { resume } : {}),
  lines: lines.map(l => ({ variant_id: l.variant_id, quantity: l.quantity })), ...(attribution ? { attribution } : {}),
})
export const ATTRIBUTION_KEY = 'fd_attr'

// First touch wins, but a visit that only landed on a page (no campaign tags, no sender) does not block a later visit that carries them.
const hasSource = (a: Attribution): boolean => Boolean(a.utm_source || a.utm_medium || a.utm_campaign || a.referrer)
export const mergeAttribution = (kept: Attribution | null, now: Attribution | null): Attribution | null => {
  if (!now) return kept
  if (!kept) return now
  return !hasSource(kept) && hasSource(now) ? now : kept
}
