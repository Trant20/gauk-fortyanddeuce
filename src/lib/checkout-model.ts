// What the checkout page needs that is not about the screen itself. Pure functions, no browser access.

export const EMAIL_KEY = 'fd_email'

// The shop's look, read from the page's own design tokens so Stripe's card and address fields always match the shop.
export interface Tokens { accent: string, accentInk: string, card: string, text: string, muted: string, line: string, danger: string, radius: string, font: string }

export const TOKEN_NAMES: Record<keyof Tokens, string> = {
  accent: '--accent', accentInk: '--accent-ink', card: '--card', text: '--text', muted: '--muted', line: '--line-3', danger: '--danger', radius: '--radius', font: '--body',
}

export const tokensFrom = (read: (name: string) => string): Tokens => {
  const out = {} as Tokens
  for (const key of Object.keys(TOKEN_NAMES) as (keyof Tokens)[]) out[key] = read(TOKEN_NAMES[key]).trim()
  return out
}

// Stripe draws these fields inside its own frames, which cannot see the page's CSS variables, so real values are passed in.
export function appearanceFrom(t: Tokens) {
  return {
    theme: 'night' as const,
    variables: {
      colorPrimary: t.accent, colorBackground: t.card, colorText: t.text, colorDanger: t.danger, colorTextSecondary: t.muted, colorTextPlaceholder: t.muted,
      fontFamily: t.font, borderRadius: t.radius, spacingUnit: '4px',
    },
    rules: {
      '.Input': { border: `1px solid ${t.line}`, boxShadow: 'none' },
      '.Input:focus': { border: `1px solid ${t.accent}`, boxShadow: 'none', outline: 'none' },
      '.Label': { color: t.muted, fontWeight: '500' },
      '.Tab': { border: `1px solid ${t.line}`, boxShadow: 'none' },
      '.Tab--selected': { border: `1px solid ${t.accent}`, boxShadow: 'none' },
    },
  }
}

export const payLabel = (total: string | null): string => (total ? `Pay ${total}` : 'Pay')

// Whether every colour handed to Stripe is a plain hex value, which is all its frames accept for the main colours.
export const plainHex = (v: string): boolean => /^#[0-9a-fA-F]{6}$/.test(v)
export const stripeColoursOk = (t: Tokens): boolean => [t.accent, t.card, t.text, t.danger].every(plainHex)

// A Checkout Session id is the part of its client secret before "_secret_".
export const sessionIdFrom = (clientSecret: string): string => clientSecret.split('_secret_')[0]

// ---- one order per visit: which cart a checkout was made for, and what the shopper has typed so far ----

// Two carts with the same signature need the same checkout; a different one needs it changed.
export const cartSignature = (market: string, lines: { variant_id: string, quantity: number }[]): string =>
  `${market}|${lines.map(l => `${l.variant_id}:${l.quantity}`).sort().join(',')}`

export interface Carry { email?: string, phoneNumber?: string, shippingAddress?: { name?: string, address: Record<string, string> } }

const text = (v: unknown): string | null => (typeof v === 'string' && v.trim() !== '' ? v : null)

// What Stripe reports the shopper has typed, kept so a changed cart does not make them type it all again.
export function carryFrom(s: { email?: unknown, phoneNumber?: unknown, shippingAddress?: unknown }, was: Carry): Carry {
  const out: Carry = { ...was }
  const email = text(s.email); if (email) out.email = email
  const phone = text(s.phoneNumber); if (phone) out.phoneNumber = phone
  const ship = s.shippingAddress && typeof s.shippingAddress === 'object' ? (s.shippingAddress as { name?: unknown, address?: unknown }) : null
  const addr = ship?.address && typeof ship.address === 'object' ? (ship.address as Record<string, unknown>) : null
  if (addr && text(addr.country)) {
    const clean: Record<string, string> = {}
    for (const [k, v] of Object.entries(addr)) { const t = text(v); if (t) clean[k] = t }
    out.shippingAddress = { ...(text(ship?.name) ? { name: ship?.name as string } : {}), address: clean }
  }
  return out
}
