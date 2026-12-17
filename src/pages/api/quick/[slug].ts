import type { APIRoute } from 'astro'
import { CatalogueDown, getPage, type Options } from '../../../lib/catalogue'

// What the quick add to cart needs for ONE product, asked for when someone taps its cart button: its colours, sizes, variants with prices, and its pictures by colour.
// Taken from the same page data the product page uses, so the choices are always the same ones. Kept for a minute, like the catalogue.
const json = (body: unknown, status: number, keep: boolean): Response =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': keep ? 'public, max-age=60' : 'no-store' } })

export const GET: APIRoute = async ({ params }) => {
  try {
    const r = await getPage(params.slug ?? '', null)
    if (!r) return json({ data: null, error: 'not found' }, 404, false)
    const p = r.page
    const options: Options = {
      colours: p.colours,
      sizes: p.sizes,
      variants: p.variants,
      pictures: p.pictures.slice(0, 24).map(x => ({ url: x.url, colour: x.colour, model: x.model })),
    }
    return json({ data: options, error: null }, 200, true)
  } catch (e) {
    if (e instanceof CatalogueDown) return json({ data: null, error: 'unavailable' }, 503, false)
    throw e
  }
}
