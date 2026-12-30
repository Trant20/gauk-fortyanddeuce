// Switches that change as the shop is built up. Buying is open: the cart and checkout are in.
export const BUYING_OPEN = true

export const COLOUR_FILL: Record<string, string> = { black: '#1c1c1a', white: '#ece7dc', grey: '#8a8a86', navy: '#1f2a44' }
export const FALLBACK_FILL = '#8a8a86'
// A swatch is painted with the shade GMC holds for the colour. It is checked here too, because it goes into a style. Without one, the colour's name picks a fill.
export const swatchFill = (c: { key: string, hex?: string | null }): string => (typeof c.hex === 'string' && /^#[0-9a-f]{6}$/i.test(c.hex) ? c.hex : (COLOUR_FILL[c.key] ?? FALLBACK_FILL))

// At the foot of every page: the shop's own shipping and returns page, then the central pages every GAUK property points to.
export const LEGAL = [
  { label: 'Shipping and returns', href: '/shipping-returns' },
  { label: 'Privacy', href: 'https://preferences.gaukmedia.com/privacy/' },
  { label: 'Terms', href: 'https://preferences.gaukmedia.com/terms/' },
  { label: 'Contact', href: 'https://preferences.gaukmedia.com/contact/' },
]

// The logo size GMC sends is a percentage (50 to 200). Anything else means the standard size.
export const logoScale = (v: number | null | undefined): number => (typeof v === 'number' && Number.isFinite(v) && v >= 50 && v <= 200 ? v / 100 : 1)

// The customer's account: their orders, messages and details, and for an artist their page. It lives on the members area every property shares, and is told which shop they
// came from, so it opens in the shop's colours and offers the way back. The shop cannot see whether they are signed in, so the link never says "log in".
export const accountHref = (here: URL): string => `https://gaukauth.com/account?${new URLSearchParams({ from: here.hostname, return: '/' })}`

// Orders are kept in the customer's GAUK account, which every property shares: they sign in with the email they ordered with. It is told which shop they came
// from, so it can offer the way back, and it can be asked to open one order.
export function ordersHref(here: URL, to: { back?: string, order?: string } = {}): string {
  const q = new URLSearchParams({ from: here.hostname, return: to.back ?? '/' })
  if (to.order) q.set('order', to.order)
  return `https://gaukauth.com/account/orders?${q}`
}
