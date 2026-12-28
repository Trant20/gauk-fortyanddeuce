import { cmToInches } from '../lib/format'
import type { ArtChoice, Colour, MarketInfo, Model, Picture, Shape, ShapeChoice, Variant } from '../lib/catalogue'
import { MARKET_LABEL, type Market } from '../lib/markets'
import { firstColour, hasBothModels, hasSize, pictureLook, picturesFor, priceView, shapeShown, shapesOffered, soldIn, startSize, variantsFor } from '../lib/product-view'
import { lightbox, type Slide } from './lightbox'

// The product page in the browser: colour, size, him or her, the photo, the price for the shopper's market, and the art drawn on a canvas.

interface Data {
  title: string, markets: MarketInfo[], colours: Colour[], sizes: string[], variants: Variant[], pictures: Picture[]
  arts?: ArtChoice[], art?: string | null
  shapes?: ShapeChoice[], shape?: Shape | null
  colour: string, model: Model | null, market: Market, buying: boolean, preview: boolean
}

function drawArt(): void {
  document.querySelectorAll<HTMLCanvasElement>('canvas[data-art]').forEach((canvas) => {
    const ctx = canvas.getContext('2d')
    const img = new Image()
    img.onload = () => { ctx?.drawImage(img, 0, 0, canvas.width, canvas.height) }
    img.src = canvas.dataset.art ?? ''
    canvas.addEventListener('contextmenu', e => e.preventDefault())
    canvas.addEventListener('dragstart', e => e.preventDefault())
  })
}

function parallax(): void {
  const hero = document.querySelector<HTMLElement>('[data-hero]')
  if (!hero || !matchMedia('(hover: hover) and (pointer: fine) and (min-width: 900px)').matches || matchMedia('(prefers-reduced-motion: reduce)').matches) return
  hero.addEventListener('mousemove', (e) => {
    const r = hero.getBoundingClientRect()
    hero.style.setProperty('--mx', String(Math.round(((e.clientX - r.left) / r.width * 2 - 1) * 100) / 100))
    hero.style.setProperty('--my', String(Math.round(((e.clientY - r.top) / r.height * 2 - 1) * 100) / 100))
  })
  hero.addEventListener('mouseleave', () => { hero.style.setProperty('--mx', '0'); hero.style.setProperty('--my', '0') })
}

// On phones the scene is a thumb over the art's corner. Tapping the thumb (or Enter on it) swaps the two. Desktop keeps its side by side layout.
// A room (wall art) is not a thumb: on every screen it is the hero's background, with the art on top, so there is nothing to swap.
function heroSwap(): void {
  const hero = document.querySelector<HTMLElement>('[data-hero]')
  const art = hero?.querySelector<HTMLElement>('.art')
  const photo = hero?.querySelector<HTMLElement>('[data-photo]')
  if (!hero || !art || !photo || hero.classList.contains('only-art')) return
  const phone = matchMedia('(max-width: 899px)')
  const thumb = (): HTMLElement => (hero.classList.contains('swap') ? art : photo)
  const sync = (): void => {
    for (const el of [art, photo]) { el.removeAttribute('role'); el.removeAttribute('tabindex'); el.removeAttribute('aria-label') }
    if (hero.classList.contains('room') && hero.classList.contains('swap')) hero.classList.remove('swap')
    if (!phone.matches || hero.classList.contains('room')) return
    const t = thumb()
    t.setAttribute('role', 'button'); t.tabIndex = 0
    t.setAttribute('aria-label', t === photo ? 'Show the scene larger' : 'Show the art larger')
  }
  const flip = (): void => {
    if (!phone.matches || hero.classList.contains('room')) return
    const change = (): void => { hero.classList.toggle('swap'); sync() }
    const start = (document as Document & { startViewTransition?: (cb: () => void) => unknown }).startViewTransition
    if (start && !matchMedia('(prefers-reduced-motion: reduce)').matches) start.call(document, change); else change()
  }
  for (const el of [art, photo]) {
    el.addEventListener('click', () => { if (el === thumb()) flip() })
    el.addEventListener('keydown', (e) => { if (el === thumb() && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); flip() } })
  }
  // On a phone the scene starts as the small picture beside the art. Choosing On him or On her brings it up large, as tapping it does.
  document.querySelectorAll<HTMLElement>('[data-model]').forEach(b => b.addEventListener('click', () => { if (thumb() === photo) flip() }))
  phone.addEventListener('change', () => { if (!phone.matches) hero.classList.remove('swap'); sync() })
  new MutationObserver(sync).observe(hero, { attributes: true, attributeFilter: ['class'] })   // the picture shown changes whether the hero is a room
  sync()
}

function sizeGuide(): void {
  const buttons = document.querySelectorAll<HTMLButtonElement>('[data-unit]')
  buttons.forEach(b => b.addEventListener('click', () => {
    const inches = b.dataset.unit === 'in'
    buttons.forEach(x => x.setAttribute('aria-pressed', String(x === b)))
    document.querySelectorAll<HTMLElement>('[data-cm]').forEach((td) => {
      const cm = Number(td.dataset.cm)
      if (Number.isFinite(cm)) td.textContent = String(inches ? cmToInches(cm) : cm)
    })
  }))
}

function product(): void {
  const raw = document.getElementById('product-data')
  if (!raw?.textContent) return
  const data = JSON.parse(raw.textContent) as Data
  const state = { colour: data.colour, art: data.art ?? null, shape: data.shape ?? null, size: null as string | null, model: data.model, market: data.market, idx: 0 }
  // Only the variants of the chosen art colour and shape that are sold in the shopper's market can be bought; a product with one artwork has them all.
  const live = (): Variant[] => soldIn(variantsFor(data.variants, state.art, state.shape), state.market)
  const $ = <T extends HTMLElement>(sel: string) => document.querySelector<T>(sel)
  const all = <T extends HTMLElement>(sel: string) => Array.from(document.querySelectorAll<T>(sel))
  const layers = all<HTMLImageElement>('[data-layer]').sort((a, b) => Number(a.dataset.layer) - Number(b.dataset.layer))
  const dots = $('[data-dots]')
  const frame = $('[data-photo]')
  const buy = $<HTMLButtonElement>('[data-buy]')
  const options = $('[data-options]')
  let visible = 0

  // Crops a picture that fills its frame so that its focus (where the board is, in percent) sits where the frame's --aim-x and --aim-y say, as a fraction across and
  // down the frame (the middle when they are not set). A plain object-position percentage cannot: it lines that point of the picture up with the same point of the
  // frame, which is only the middle for 50. With the picture's size and the frame's it is exact.
  function aim(): void {
    const img = layers[visible]
    const fx = Number(frame?.dataset.fx), fy = Number(frame?.dataset.fy)
    if (!frame || !img.naturalWidth || !frame.clientWidth || !frame.clientHeight || Number.isNaN(fx) || Number.isNaN(fy)) return
    const scale = Math.max(frame.clientWidth / img.naturalWidth, frame.clientHeight / img.naturalHeight)
    const css = getComputedStyle(frame)
    const aimed = (name: string): number => { const v = parseFloat(css.getPropertyValue(name)); return Number.isFinite(v) ? v : 0.5 }
    const at = (box: number, full: number, focus: number, target: number): number => {
      const shown = full * scale
      return shown <= box ? 50 : Math.min(100, Math.max(0, (((focus / 100) * shown - target * box) / (shown - box)) * 100))
    }
    frame.style.setProperty('--fx', `${at(frame.clientWidth, img.naturalWidth, fx, aimed('--aim-x'))}%`)
    frame.style.setProperty('--fy', `${at(frame.clientHeight, img.naturalHeight, fy, aimed('--aim-y'))}%`)
  }
  if (frame) new ResizeObserver(aim).observe(frame)   // the frame changes size with the screen, and when the art and the picture swap places on a phone
  layers.forEach(l => l.addEventListener('load', () => { if (l === layers[visible]) aim() }))
  aim()

  function showPicture(): void {
    const pics = picturesFor({ pictures: data.pictures }, state.colour, state.model, state.art, state.shape)
    state.idx = Math.min(state.idx, Math.max(0, pics.length - 1))
    const pic = pics[state.idx]
    if (!pic || layers.length < 2) return
    // The frame takes the look of the picture being shown (its scene's edge fade, and whole or filling).
    if (frame) {
      const look = pictureLook(pic)
      frame.style.setProperty('--fade', String(look.fade)); frame.classList.toggle('whole', look.whole)
      // A room (wall art) is cropped on the board, and on a wide screen it becomes the hero's background.
      frame.dataset.fx = String(look.focusX); frame.dataset.fy = String(look.focusY)
      const hero = $('[data-hero]')
      hero?.classList.toggle('room', look.room); hero?.style.setProperty('--dim', String(look.dim)); hero?.style.setProperty('--art-x', `${look.artX}%`); hero?.style.setProperty('--art-top', `${look.artTop}%`); hero?.style.setProperty('--art-w', `${look.artSize}%`)
    }
    const current = layers[visible]
    if (current.getAttribute('src') !== pic.url) {
      const next = layers[1 - visible]
      next.onload = () => { next.style.display = ''; next.classList.add('on'); current.classList.remove('on'); visible = 1 - visible; aim() }
      next.alt = pic.alt
      next.src = pic.url
    }
    if (dots) {
      dots.hidden = pics.length < 2
      dots.replaceChildren(...pics.map((_, i) => {
        const b = document.createElement('button')
        b.type = 'button'; b.setAttribute('aria-label', `Picture ${i + 1} of ${pics.length}`)
        if (i === state.idx) b.setAttribute('aria-current', 'true')
        b.addEventListener('click', () => { state.idx = i; showPicture() })
        return b
      }))
    }
  }

  function render(): void {
    // A shape that is not sold in this market, or not made in the chosen art colour, is hidden, and the page moves to one that is.
    const shapes = shapesOffered(data.shapes ?? [], data.variants, state.art, state.market)
    const shape = shapeShown(shapes, state.shape)
    if (shape !== state.shape) { state.shape = shape; state.idx = 0 }
    all('[data-shape]').forEach((b) => { b.hidden = !shapes.some(s => s.key === b.dataset.shape); b.setAttribute('aria-pressed', String(b.dataset.shape === state.shape)) })
    const shapeRow = $('[data-shape-row]'); if (shapeRow) shapeRow.hidden = shapes.length < 2
    const vs = live()
    // A colour the chosen art colour is not sold on is hidden, and the page moves to one it is sold on (black art leads to a white garment).
    if (!vs.some(v => v.colour === state.colour)) state.colour = firstColour({ colours: data.colours, variants: vs })
    all('[data-art]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.art === state.art)))
    all('[data-colour]').forEach(b => { b.hidden = !vs.some(v => v.colour === b.dataset.colour) })
    const row = $('[data-colour-row]'); if (row) row.hidden = all('[data-colour]').filter(b => !b.hidden).length < 2
    if (state.size && !hasSize(vs, state.colour, state.size, state.market)) state.size = null
    state.size ??= startSize(data.sizes, vs, state.colour, state.market)
    all('[data-colour]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.colour === state.colour)))
    const label = data.colours.find(c => c.key === state.colour)?.label ?? ''
    const name = $('[data-colour-name]'); if (name) name.textContent = label
    all<HTMLButtonElement>('[data-size]').forEach((b) => {
      const s = b.dataset.size ?? ''
      b.hidden = !hasSize(vs, state.colour, s, state.market)
      b.setAttribute('aria-pressed', String(s === state.size))
    })
    // The size guide shows the same sizes as the buttons.
    all('[data-size-col]').forEach((cell) => { cell.hidden = !hasSize(vs, state.colour, cell.dataset.sizeCol ?? '', state.market) })
    const sizeRow = $('[data-size-row]'); if (sizeRow) sizeRow.hidden = all('[data-size]').every(b => b.hidden)
    const view = priceView(vs, data.markets, state.colour, state.size, state.market)
    const price = $('[data-price]'), cur = $('[data-currency]'), ship = $('[data-ship]'), note = $('[data-note]')
    if (price) price.textContent = view.available ? view.text : 'Not available'
    if (cur) cur.textContent = view.currency
    if (ship) ship.textContent = view.available ? (view.ship ? `Free shipping, ${view.ship}.` : 'Free shipping.') : `Not sold in ${MARKET_LABEL[state.market]} yet.`
    options?.classList.remove('nudge')
    if (buy && data.buying) {
      buy.disabled = !view.available
      buy.textContent = !view.available ? 'NOT AVAILABLE' : state.size ? 'ADD TO CART' : 'PICK YOUR SIZE'
      if (note) note.textContent = 'Card, Apple Pay or Google Pay. No account.'
    }
    all('[data-model]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.model === state.model)))
    showPicture()
  }

  // The expand button opens the viewer on the picture showing now. It goes through this colour's pictures, then the artwork.
  const expand = $<HTMLButtonElement>('[data-expand]')
  const viewer = expand ? lightbox() : null
  if (expand && !viewer) expand.remove()
  expand?.addEventListener('click', () => {
    const pics = picturesFor({ pictures: data.pictures }, state.colour, state.model, state.art, state.shape)
    const slides: Slide[] = pics.map(p => ({ url: p.url, alt: p.alt }))
    const art = document.querySelector<HTMLCanvasElement>('canvas[data-art]')
    if (art?.dataset.art) slides.push({ url: art.dataset.art, alt: art.getAttribute('aria-label') ?? data.title, art: true, onLight: art.parentElement?.classList.contains('make-white') === true })
    // Closing leaves the hero on the picture that was last looked at.
    viewer?.open(slides, state.idx, (i) => { if (i < pics.length && i !== state.idx) { state.idx = i; showPicture() } })
  })

  // Choosing an art colour draws that art in the hero, shows its pictures, and keeps the garment colour when it is sold on it.
  function showArt(): void {
    const choice = data.arts?.find(x => x.key === state.art)?.art
    const a = choice ? (choice.hero ?? choice) : null
    const canvas = $<HTMLCanvasElement>('canvas[data-art]')
    if (!choice || !a || !canvas || canvas.dataset.art === a.preview_url) return
    const img = new Image()
    img.onload = () => {
      canvas.width = Math.min(900, a.width_px); canvas.height = Math.round(canvas.width * a.height_px / a.width_px)
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height)
      canvas.dataset.art = a.preview_url
      canvas.parentElement?.classList.toggle('make-white', choice.on_light === true && !choice.hero)
    }
    img.src = a.preview_url
  }
  all('[data-art]').forEach(b => b.addEventListener('click', () => {
    state.art = b.dataset.art ?? state.art; state.idx = 0; render(); showArt()
    const u = new URL(location.href); if (state.art) u.searchParams.set('art', state.art); history.replaceState(null, '', u)
  }))
  // A shape has its own sizes, so the size is chosen again. The address keeps the shape, so a shared link opens on it.
  all('[data-shape]').forEach(b => b.addEventListener('click', () => {
    if (b.dataset.shape === state.shape) return
    state.shape = (b.dataset.shape as Shape) ?? state.shape; state.size = null; state.idx = 0; render()
    const u = new URL(location.href); if (state.shape) u.searchParams.set('shape', state.shape); history.replaceState(null, '', u)
  }))
  all('[data-colour]').forEach(b => b.addEventListener('click', () => { state.colour = b.dataset.colour ?? state.colour; state.idx = 0; render() }))
  all('[data-size]').forEach(b => b.addEventListener('click', () => { state.size = b.dataset.size ?? null; render() }))
  all('[data-model]').forEach(b => b.addEventListener('click', () => { state.model = (b.dataset.model as Model) ?? null; state.idx = 0; render() }))
  buy?.addEventListener('click', () => {
    if (!data.buying) return
    const view = priceView(live(), data.markets, state.colour, state.size, state.market)
    if (!state.size || !view.variantId) { options?.classList.add('nudge'); return }
    window.dispatchEvent(new CustomEvent('fd:add', { detail: { variant_id: view.variantId, quantity: 1 } }))
  })
  window.addEventListener('fd:market', (e) => { state.market = (e as CustomEvent<{ market: Market }>).detail.market; render() })
  if (!hasBothModels(data.pictures)) state.model = null
  render()
}

drawArt()
parallax()
heroSwap()
sizeGuide()
product()
