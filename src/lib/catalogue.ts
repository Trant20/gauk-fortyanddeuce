import type { ThumbAt } from './thumb'
import { env } from 'cloudflare:workers'
import type { Market } from './markets'
import type { Front } from './front-card'

// What GMC publishes for the shop. These types are the contract with GMC's catalogue address (lib/shop-catalogue.ts in GMC).
// Fields marked optional are not sent by older GMC versions, so the shop still works when they are missing.

export type Model = 'him' | 'her'
// A print sold in more than one shape (Wood Print) has one page. shape, on a picture or a variant, says which shape it is.
export type Shape = 'landscape' | 'portrait' | 'square'
// The shapes this artwork comes in, in the order they are offered, each with the address of its own product, which opens the same page on that shape.
export interface ShapeChoice { key: Shape, label: string, slug: string }
// fade (0 to 100) is how much the picture's edges melt into the page; whole says to show all of the picture instead of filling the frame.
// Both are set per scene in GMC. A picture without them (an older answer) looks as it always did: full fade, fills the frame.
// art, on a product that carries several art colours (one page for the same art in White, Black and Red), is the key of the art colour a picture shows; null shows for all.
// room says the picture is a room with the product on its wall (a wall art scene): the hero draws it full width behind the art, centred on the board, which is
// focus_x and focus_y percent across and down the picture. dim is how dark the room is made on a phone, 0 to 100, art_x where the art's middle is across the hero on a phone (percent), art_top how far down the hero the art starts on a phone (percent) and art_size how wide it is (percent).
export interface Picture { url: string, alt: string, colour: string | null, model: Model | null, fade?: number, whole?: boolean, room?: boolean, focus_x?: number, focus_y?: number, dim?: number, art_x?: number, art_top?: number, art_size?: number, art?: string | null, shape?: Shape }
export interface VariantPrice { price_minor: number, delivery_min_days: number | null, delivery_max_days: number | null }
// art is the key of the variant's art colour, only on a product that carries several.
export interface Variant { id: string, size: string, colour: string, label: string, prices: Partial<Record<Market, VariantPrice>>, art?: string, shape?: Shape }
// hex is the colour's shade (#rrggbb) that paints its swatch. Older GMC answers do not send it.
export interface Colour { key: string, label: string, dark: boolean, hex?: string | null }
export interface MarketInfo { market: Market, currency: string }
export interface FromPrice { currency: string, price_minor: number }
// art_key, type and places are optional: older GMC answers do not send them. Products sharing an art_key are the same art on different things.
// What can be chosen on a product, sent with the product list so a tile can offer a quick add to cart.
export interface Options { colours: Colour[], sizes: string[], variants: Variant[], pictures?: { url: string, colour: string | null, model: Model | null }[] }
// grouped is set by the shop (never sent by GMC) on a card that stands for the same artwork on several types of one group, such as the shapes of a wood print.
// family is sent when the artwork is one colour of a family (Racing One Ball in White, Red and Black); the shop shows the family as one card for each type.
export interface Family { key: string, label: string, colour: string }
// Who the art is by, sent when they have a page here (/artists/<slug>). Older GMC answers do not send it.
export interface Credit { slug: string, name: string }
// An artist with a page. bio is plain text, and links come without their https://.
export interface Artist extends Credit { place: number, bio: string, links: string[], photo_url: string | null }
export interface Card { slug: string, title: string, cover_url: string | null, cover_at?: ThumbAt, from: Partial<Record<Market, FromPrice>>, art_key?: string, type?: string, places?: string[], art_url?: string, grouped?: boolean, family?: Family, artist?: Credit }
// group is sent for a type that is one shape of a print sold on one page (the square, landscape and portrait wood prints are Wood Print).
export interface ProductType { key: string, label: string, group?: { key: string, label: string } }
// The same artwork on the other kinds of thing in its range (the canvas and the alloy print of a wood print), including the page's own, in the order GMC sets. Older GMC answers do not send it.
export interface Sibling { slug: string, type: string, label: string, from: Partial<Record<Market, FromPrice>> }
// The same product in the other colours of the art's family, including the page's own, white first. Older GMC answers do not send it.
export interface ArtColour { slug: string, colour: string, from: Partial<Record<Market, FromPrice>> }
// A branch of the collection tree. path is its web names joined by "/", and is what a card's places and a child's parent refer to.
export interface TreeNode { path: string, name: string, parent: string | null, intro: string }
// on_light: the art is dark ink (black art), which does not read on the dark hero. hero is then the white version of the same artwork, which the hero draws in its place;
// without one the black art is drawn as white. Older GMC answers send neither.
export interface HeroArt { preview_url: string, width_px: number, height_px: number }
export interface Art { preview_url: string, width_px: number, height_px: number, scale?: number, on_light?: boolean, hero?: HeroArt }
// One art colour of a product that carries several, white first. Older GMC answers do not send them.
export interface ArtChoice { key: string, colour: string, art: Art | null }
export interface FactTile { title: string, text: string }
export interface Measurement { label: string, note: string, values: Record<string, number | null> }
// The two bands above the footer of the home page. GMC sends them with the standard words when nothing is saved; an older GMC does not send them at all, and then the shop shows neither. `order` is the order the bands are shown in; an older GMC sends only `first` (the quotes or the custom band on top, the quotes when missing) and no testimonials. `image_fit` is how the quotes picture sits: the whole picture, or filling its space and keeping the left, middle or right side (the right side when missing).
export interface Testimonials { on: boolean, background: string | null, heading: string, text: string, items: { image_url: string | null, quote: string, name: string }[] }
export interface HomeBands {
  order?: ('testimonials' | 'love' | 'custom')[]
  testimonials?: Testimonials
  first?: 'love' | 'custom'
  love: { on: boolean, image_url: string | null, image_fit?: 'whole' | 'left' | 'center' | 'right', heading: string, quotes: string[] }
  custom: { on: boolean, image_url: string | null, darkness: number, heading: string, text: string, button_text: string, button_url: string | null }
}
// The footer set in GMC. An older GMC does not send one, and then only the logo, the name and the legal links show.
export interface ShopFooter { strip: string, about_title: string, about_text: string, columns: { title: string, text: string, links: { label: string, url: string }[] }[], small: string }
export interface Storefront { hero_url: string | null, hero_darkness: number, home_hero_url?: string | null, home_hero_darkness?: number, accent: string | null, footer?: ShopFooter, logo_url?: string | null, logo_scale?: number, home_bands?: HomeBands, front_card?: Front, artists_pill?: string | null, rides?: boolean, network?: Network }
// The tabs to the other GAUK sites. address has no https://, and here is this shop's own tab. Older GMC answers do not send them, and then there is no bar.
export interface Network { links: { name: string, address: string, colour: string | null, here: boolean }[], background: string, font: string }
export interface Page extends Card {
  headline: string | null
  ghost_word?: string | null
  type_label?: string | null
  description_html: string
  hero_bg_url: string | null
  art: Art | null
  fact_tiles: FactTile[]
  colours: Colour[]
  sizes: string[]
  variants: Variant[]
  pictures: Picture[]
  size_guide: { measurements: Measurement[] } | null
  related: Card[]
  siblings?: Sibling[]
  shapes?: ShapeChoice[]
  shape?: Shape | null
  art_colours?: ArtColour[]
  arts?: ArtChoice[]
  markets: MarketInfo[]
  storefront: Storefront
}
export interface Listing { products: Card[], markets: MarketInfo[], storefront: Storefront, types?: ProductType[], tree?: TreeNode[], artists?: Artist[] }

export class CatalogueDown extends Error {}

// Some products are shown together as one card. Types in a group (the square, landscape and portrait wood prints: Wood Print) are one card for each artwork, and the colour versions
// of one artwork (Racing One Ball in White, Red and Black) are one card for each type or group. The card is the first type's own, in the family's first colour (white, then
// black, then red), with the lowest price of them all; its page offers the choices (see Page.shapes and Page.art_colours). A card with nothing to join keeps its plain
// look. Every card of a family gets the family's own art_key and picture, so the art picker shows the family once. Pure.
const COLOUR_ORDER = ['white', 'black', 'red']
const colourRank = (c: string | undefined): number => { const i = COLOUR_ORDER.indexOf((c ?? '').trim().toLowerCase()); return i === -1 ? COLOUR_ORDER.length : i }
const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const without = (title: string, word: string): string => (word === '' ? title : title.replace(new RegExp(`\\b${escapeRe(word)}\\b`, 'i'), '').replace(/\s+/g, ' ').trim())

export function collapseGroups(l: Listing): Listing {
  const types = l.types ?? []
  const rank = new Map<string, number>()
  const groupOf = new Map<string, { key: string, label: string }>()
  types.forEach((t, i) => { rank.set(t.key, i); if (t.group) groupOf.set(t.key, t.group) })
  if (groupOf.size === 0 && !l.products.some(c => c.family)) return l
  const unitOf = (c: Card): string | undefined => (c.family ? `fam-${c.family.key}` : c.art_key)
  const slot = (c: Card): { key: string, unit: string, group: { key: string, label: string } | null } | null => {
    const unit = unitOf(c)
    if (!unit || !c.type) return null
    const g = groupOf.get(c.type) ?? null
    if (!g && !c.family) return null
    return { key: `${unit}|${g ? `g:${g.key}` : `t:${c.type}`}`, unit, group: g }
  }
  const order = (a: Card, b: Card): number => (rank.get(a.type ?? '') ?? 0) - (rank.get(b.type ?? '') ?? 0) || colourRank(a.family?.colour) - colourRank(b.family?.colour)
  const members = new Map<string, Card[]>()
  const familyArt = new Map<string, Card>()
  for (const c of l.products) {
    const s = slot(c)
    if (s) members.set(s.key, [...(members.get(s.key) ?? []), c])
    if (c.family && s) { const have = familyArt.get(s.unit); if (!have || colourRank(c.family.colour) < colourRank(have.family?.colour)) familyArt.set(s.unit, c) }
  }
  const done = new Set<string>()
  const products: Card[] = []
  for (const c of l.products) {
    const s = slot(c)
    if (!s) { products.push(c); continue }
    if (done.has(s.key)) continue
    done.add(s.key)
    const all = [...(members.get(s.key) ?? [c])].sort(order)
    const lead = all[0]
    const fam = lead.family ? familyArt.get(s.unit) : undefined
    const base: Card = { ...lead, ...(s.group ? { type: s.group.key } : {}), ...(fam ? { art_key: s.unit, art_url: fam.art_url ?? fam.cover_url ?? undefined } : {}) }
    if (all.length === 1) { products.push(base); continue }
    const from: Card['from'] = {}
    for (const m of all) for (const [mk, p] of Object.entries(m.from) as [Market, FromPrice][]) { const have = from[mk]; if (!have || p.price_minor < have.price_minor) from[mk] = p }
    let title = without(lead.title, lead.family?.colour ?? '')
    if (s.group) {
      const word = types.find(t => t.key === lead.type)?.label ?? ''
      const trimmed = word !== '' && title.toLowerCase().endsWith(` ${word.toLowerCase()}`) ? title.slice(0, title.length - word.length - 1) : title
      // The artwork's name may already end in the group's (AC Cobra Wood Print).
      title = trimmed.toLowerCase().endsWith(s.group.label.toLowerCase()) ? trimmed : `${trimmed} ${s.group.label}`.trim()
    }
    products.push({ ...base, title, from, places: [...new Set(all.flatMap(m => m.places ?? []))], grouped: true })
  }
  const seen = new Set<string>()
  const outTypes: ProductType[] = []
  for (const t of types) {
    if (!t.group) { outTypes.push(t); continue }
    if (seen.has(t.group.key)) continue
    seen.add(t.group.key)
    outTypes.push({ key: t.group.key, label: t.group.label })
  }
  return { ...l, products, types: outTypes }
}

// Asks GMC. Answers are kept for a minute at the edge, except a preview, which is never kept. Null means GMC said "not found".
// moved is set when GMC says the address now belongs to another product (colour versions that were joined into one).
type Asked<T> = { data: T, preview: boolean } | { moved: string } | null
const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/
// what is the GMC address asked: the products, the blog's articles, the shipping and returns page, or the Artists page.
export async function ask<T>(query: string, keep: boolean, what: 'catalogue' | 'articles' | 'returns' | 'artists' | 'rides' = 'catalogue'): Promise<Asked<T>> {
  const url = `${env.GMC_URL}/api/public/shop/${what}?shop=${encodeURIComponent(env.SHOP_SLUG)}${query}`
  const store = keep ? (globalThis as unknown as { caches?: { default?: Cache } }).caches?.default : undefined
  if (store) {
    const hit = await store.match(url)
    if (hit) return (await hit.json()) as Asked<T>
  }
  let res: Response
  try { res = await fetch(url, { headers: { Accept: 'application/json' } }) } catch { throw new CatalogueDown('GMC could not be reached') }
  if (res.status === 404) return null
  if (!res.ok) throw new CatalogueDown(`GMC answered ${res.status}`)
  const body = (await res.json()) as { data: T | null, preview?: boolean, moved_to?: unknown }
  let out: Asked<T>
  if (body.data) out = { data: body.data, preview: body.preview === true }
  else if (typeof body.moved_to === 'string' && SLUG.test(body.moved_to)) out = { moved: body.moved_to }
  else return null
  if (store) await store.put(url, new Response(JSON.stringify(out), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=60' } }))
  return out
}

export async function getListing(): Promise<Listing> {
  const r = await ask<Listing>('', true)
  if (!r || 'moved' in r) throw new CatalogueDown('GMC has no such shop')
  return r.data
}

// The product list as a signed preview link shows it: with the promo card before its time. Null when the link is out of date or made up.
export async function getListingPreview(token: string): Promise<Listing | null> {
  const r = await ask<Listing>(`&preview=${encodeURIComponent(token)}`, false)
  return r && !('moved' in r) && r.preview ? r.data : null
}

// A page, or { moved } when the address was passed on to another product (the shop sends the shopper there), or null when there is no such product.
export async function getPage(slug: string, previewToken: string | null): Promise<{ page: Page, preview: boolean } | { moved: string } | null> {
  if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(slug)) return null
  const q = `&product=${encodeURIComponent(slug)}` + (previewToken ? `&preview=${encodeURIComponent(previewToken)}` : '')
  const r = await ask<Page>(q, previewToken === null)
  if (!r) return null
  return 'moved' in r ? r : { page: r.data, preview: r.preview }
}
