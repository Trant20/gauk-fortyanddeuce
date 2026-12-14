// Switches that change as the shop is built up. Buying is open: the cart and checkout are in.
export const BUYING_OPEN = true

export const COLOUR_FILL: Record<string, string> = { black: '#1c1c1a', white: '#ece7dc', grey: '#8a8a86', navy: '#1f2a44' }
export const FALLBACK_FILL = '#8a8a86'

// The central pages every GAUK property points to.
export const LEGAL = [
  { label: 'Privacy', href: 'https://preferences.gaukmedia.com/privacy/' },
  { label: 'Terms', href: 'https://preferences.gaukmedia.com/terms/' },
  { label: 'Contact', href: 'https://preferences.gaukmedia.com/contact/' },
]

// The footer's link columns. Shipping and returns is added here once the central terms page has its section.
export const FOOTER_COLUMNS = [
  { title: 'Shop', links: [{ label: 'All products', href: '/' }] },
  { title: 'Help', links: [LEGAL[2]] },
  { title: 'Legal', links: [LEGAL[0], LEGAL[1]] },
]

// The logo size GMC sends is a percentage (50 to 200). Anything else means the standard size.
export const logoScale = (v: number | null | undefined): number => (typeof v === 'number' && Number.isFinite(v) && v >= 50 && v <= 200 ? v / 100 : 1)
