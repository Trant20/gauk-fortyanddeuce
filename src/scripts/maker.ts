import { money } from '../lib/format'
import { isMarket, type Market } from '../lib/markets'
import type { RideOption, RideProduct, RideType, WordDesign } from '../lib/rides'
import { START, checksOf, lookFrom, photoBox, placedRatio, pulled, rectOf, scaled, type Box, type Finish, type Fit, type Look, type Stage, type Tone } from '../lib/ride-sums'
import { $, all, ask, pick, post, press, swatch } from './ride-ask'

// The part Make your own and Word art share (the markup is src/components/Maker.astro): a picture on a product. It can be dragged and sized, is seen on the real thing, and goes in
// the cart. The print is drawn here as it is moved about, with the same sums GMC prints by, and GMC draws it in the room.

export interface Setup { products: RideProduct[], designs: WordDesign[], minDpi: number, maxBytes: number, currency: Record<string, string>, fills: Record<string, string> }
// The picture. width is 0 for words, which are sharp at any size: then ratio is their shape, and small how tall their smallest capitals are as a share of the width.
export interface Piece { width: number, ratio: number, small: number | null, clear: boolean, edge: string | null, light: number }
// One part of the picture that can be picked up by itself (a line of words). Everything is in percent of the picture: dx and dy of its width.
export interface Part { down: (x: number, y: number) => boolean, move: (dx: number, dy: number, by: number) => void, up: () => void, box: () => Box | null, off: () => void }
interface Kept { token: string, look?: Look, product?: string, type?: string, colour?: string | null, option?: string, more?: unknown }
export interface Host {
  key: string                          // where it is remembered on this device
  first: 'wall' | 'worn'               // what it starts on
  more?: () => unknown                 // what else to remember
  say?: () => unknown                  // the words, as GMC is sent them
  part?: Part
  ground?: (dark: boolean) => void     // what is behind the picture went from dark to light, or back
  backs?: () => { fill: string, name: string }[]   // backgrounds to offer first
}
export interface Maker {
  show: (token: string, piece: Piece, src: string, was: Kept | null) => void
  swap: (piece: Piece, src: string) => void      // the same thing, changed
  draw: (picture: boolean) => void, lay: () => void, keep: () => void, kept: () => Kept | null, forget: () => void
  part: (on: boolean) => void                    // a part of it was picked up, or put down, somewhere else on the page
  dark: () => boolean, ground: (hex: string) => void, back: () => string, product: () => string
}
const TOKEN = /^[A-Za-z0-9_-]{43}$/
const WAIT = 500, WAIT_WORDS = 1300   // milliseconds before the room is drawn again. Words are changed many times in a row, and the print itself comes first
const SMALLEST_MM = 2   // the shortest capitals that print cleanly, the same as GMC allows
const SHARP = 200       // photo pixels for each printed inch, from here up it looks crisp close to
const WORDS_WIDE = 0.84 // how much of a wall print words take up to start with

export function readSetup(): Setup | null { const t = document.getElementById('make-setup')?.textContent; return t ? JSON.parse(t) as Setup : null }
export const isToken = (t: string): boolean => TOKEN.test(t)
export const dim = (hex: string): boolean => 0.2126 * parseInt(hex.slice(1, 3), 16) + 0.7152 * parseInt(hex.slice(3, 5), 16) + 0.0722 * parseInt(hex.slice(5, 7), 16) < 128

export function maker(setup: Setup, host: Host): Maker {
  const table = $('[data-table]'), board = $('[data-board]'), print = $('[data-print]'), pane = $('[data-window]'), pic = $<HTMLImageElement>('[data-pic]'), ghost = $<HTMLImageElement>('[data-ghost]'), over = $<SVGSVGElement>('[data-over]'), grip = $('[data-grip]'), layer = $('[data-layer]')
  const room = $('[data-room]'), shot = $<HTMLImageElement>('[data-shot]'), note = $('[data-shot-note]'), slider = $<HTMLInputElement>('[data-size]')
  const error = $('[data-error]'), add = $<HTMLButtonElement>('[data-add]'), own = $<HTMLInputElement>('[data-own]')

  let token = '', piece: Piece = { width: 0, ratio: 1, small: null, clear: true, edge: null, light: 128 }
  let product = setup.products[0], type: RideType = product.types[0], option: RideOption = type.options[0], colour: string | null = null, look: Look = { ...START }
  let ground: boolean | null = null, parted = false   // parted: a part of it is picked up, and not the whole of it
  const isWords = (): boolean => piece.width === 0
  const market = (): Market | null => { const v = document.querySelector<HTMLSelectElement>('[data-market-select]')?.value ?? ''; return isMarket(v) ? v : null }

  // ---- what is remembered on this phone or computer, so a reload does not lose the work
  const kept = (): Kept | null => { try { const k = JSON.parse(localStorage.getItem(host.key) ?? 'null') as Kept | null; return k && TOKEN.test(k.token) ? k : null } catch { return null } }
  const keep = (): void => { if (!token) return; try { localStorage.setItem(host.key, JSON.stringify({ token, look, product: product.key, type: type.key, colour, option: option.id, more: host.more?.() } satisfies Kept)) } catch { /* private mode: it lasts this visit */ } }
  const forget = (): void => { token = ''; window.clearTimeout(timer); ctl?.abort(); try { localStorage.removeItem(host.key) } catch { /* nothing kept */ } }

  // ---- what it is on
  const wall = (): boolean => product.kind === 'wall'
  const dark = (): boolean => (wall() ? dim(look.bg) : product.colours.find(c => c.key === colour)?.dark ?? false)
  // A tee has a usual place for art, down from the collar. A mug has none, so it starts in the middle.
  const stageOf = (o: RideOption): Stage => ({ wall: wall(), w: o.mm[0], h: o.mm[1], ratio: wall() ? piece.ratio : placedRatio(piece.ratio, look.finish), usual: { w: type.start, top: product.kind === 'worn' ? type.top : null } })
  const stage = (): Stage => stageOf(option)
  // Words never blur, but tiny ones fill in.
  const tiny = (s: Stage): boolean => piece.small !== null && piece.small * rectOf(s, look).w < SMALLEST_MM
  const sharp = (o: RideOption): boolean => { const s = stageOf(o); return (isWords() || checksOf(s, look, piece.width).dpi >= setup.minDpi) && !tiny(s) }
  // A photo fills the print to start with. Art with a clear or plain edge is shown whole, because its edge is part of it, and words have room round them.
  const placed = (): Pick<Look, 'fit' | 'z' | 'cx' | 'cy'> => ({ fit: !wall() ? 'all' : isWords() ? 'free' : piece.clear || piece.edge ? 'all' : 'fill', z: wall() && isWords() ? WORDS_WIDE : 1, cx: 50, cy: 50 })
  function choose(p: RideProduct): void {
    product = p
    type = [...p.types].sort((a, b) => Math.abs(Math.log(a.ratio / piece.ratio)) - Math.abs(Math.log(b.ratio / piece.ratio)))[0]
    // Light art starts on a dark tee and dark art on a light one.
    const light = piece.light > 110
    colour = p.colours.find(c => c.key === colour)?.key ?? (p.colours.find(c => c.dark === light) ?? p.colours[0])?.key ?? null
    look = { ...look, ...placed() }
    draw(true)
  }

  // Redraws the choices. picture asks GMC for a new room picture too.
  function draw(picture: boolean): void {
    press('[data-product]', 'product', product.key); press('[data-tone]', 'tone', look.tone); press('[data-finish]', 'finish', look.finish)
    const shapes = $('[data-shapes]')
    shapes.hidden = product.types.length < 2
    shapes.replaceChildren(...product.types.map(t => pick(t.shape ? t.shape.charAt(0).toUpperCase() + t.shape.slice(1) : t.key, t === type, () => { type = t; look = { ...look, ...(look.fit === 'free' || isWords() ? placed() : { z: 1, cx: 50, cy: 50 }) }; draw(true) })))
    $('[data-colours]').hidden = product.colours.length < 2
    $('[data-colour-name]').textContent = product.colours.find(c => c.key === colour)?.label ?? ''
    $('[data-swatches]').replaceChildren(...product.colours.map(c => swatch(setup.fills[c.key] ?? '', c.label, c.key === colour, () => { colour = c.key; draw(true) })))
    const m = market(), sizes = type.options.filter(o => o.colour === colour), can = sizes.filter(o => sharp(o) && (!m || o.prices[m] !== undefined))
    const same = sizes.find(o => o.size === option.size && o.label === option.label)
    option = (same && can.includes(same) ? same : null) ?? can[0] ?? same ?? sizes[0] ?? type.options[0]
    $('[data-sizes]').replaceChildren(...sizes.map((o) => {
      const fits = sharp(o), here = !m || o.prices[m] !== undefined, b = pick(o.label, o === option && can.length > 0, () => { option = o; draw(wall()) })
      b.disabled = !fits || !here; if (!fits) b.title = tiny(stageOf(o)) ? 'The small words would be too small to print' : 'Your picture is not sharp enough for this size'; else if (!here) b.title = 'Not sold where you are'
      return b
    }))
    const sizeNote = $('[data-size-note]')
    sizeNote.hidden = sizes.every(sharp) || can.length === 0
    sizeNote.textContent = isWords() ? 'The small words would be too small to print at the crossed out sizes.' : 'The crossed out sizes would not print well with what you have made.'
    const price = m ? option.prices[m] : undefined
    add.disabled = can.length === 0
    add.textContent = can.length === 0 ? tiny(stage()) ? 'The small words are too small' : 'Not sharp enough to print' : price !== undefined && m ? `Add to cart, ${money(price, setup.currency[m] ?? '')}` : 'Add to cart'
    lay(); if (picture) later(); keep()
    if (ground !== dark()) { ground = dark(); host.ground?.(ground) }
  }
  const now = (): object => ({ token, product: type.key, option: option.id, look: { ...look, say: host.say?.() ?? null, name: '', year: '' } })

  // ---- the print, drawn as it will come out
  const pc = (n: number, of: number): string => `${(100 * n) / of}%`
  const put = (e: HTMLElement, b: Box, w: number, h: number): void => { Object.assign(e.style, { left: pc(b.x, w), top: pc(b.y, h), width: pc(b.w, w), height: pc(b.h, h) }) }
  // The frame, with the sums GMC draws it by.
  function finish(w: number, h: number): void {
    over.setAttribute('viewBox', `0 0 ${w} ${h}`)
    over.replaceChildren()
    if (look.finish !== 'frame') return
    const b = photoBox('frame', w, h), t = Math.min(w, h) * 0.007, e = document.createElementNS('http://www.w3.org/2000/svg', 'rect'), at: Record<string, string | number> = { x: b.x + t / 2, y: b.y + t / 2, width: b.w - t, height: b.h - t, class: 'line', 'stroke-width': t }
    for (const k in at) e.setAttribute(k, String(at[k]))
    over.append(e)
  }
  function lay(): void {
    const s = stage(), r = rectOf(s, look)
    board.style.setProperty('--shape', String(s.w / s.h))
    table.dataset.kind = product.kind; table.dataset.tone = look.tone; table.style.setProperty('--thing', wall() ? '' : (colour && setup.fills[colour]) || '#f4f2ee')
    const art = wall() ? { x: 0, y: 0, w: s.w, h: s.h } : r, box = photoBox(look.finish, art.w, art.h)
    put(print, art, s.w, s.h); put(pane, box, art.w, art.h); put(layer, r, s.w, s.h)
    print.style.background = look.finish === 'plain' ? '' : 'var(--bg)'
    pane.style.background = wall() || look.finish !== 'plain' ? look.bg : ''
    if (wall()) { put(pic, { x: r.x - box.x, y: r.y - box.y, w: r.w, h: r.h }, box.w, box.h); put(ghost, r, s.w, s.h) } else put(pic, { x: 0, y: 0, w: 1, h: 1 }, 1, 1)
    ghost.hidden = !wall()
    for (const b of all('[data-fit]')) { const fill = b.dataset.fit === 'fill'; b.textContent = fill ? (wall() ? 'Fill it' : 'As big as it goes') : wall() ? 'Show all of it' : 'Usual spot'; b.hidden = wall() && isWords() }
    finish(art.w, art.h)
    // The corners stay in reach when the picture is bigger than the table it is on.
    const t = table.getBoundingClientRect(), g = board.getBoundingClientRect(), k = g.width / s.w || 1, edge = 14, p = parted ? host.part?.box() ?? null : null, d = p ? { x: r.x + (r.w * p.x) / 100, y: r.y + (r.h * p.y) / 100, w: (r.w * p.w) / 100, h: (r.h * p.h) / 100 } : r
    const x0 = Math.max(d.x, (t.left - g.left + edge) / k), y0 = Math.max(d.y, (t.top - g.top + edge) / k), x1 = Math.min(d.x + d.w, (t.right - g.left - edge) / k), y1 = Math.min(d.y + d.h, (t.bottom - g.top - edge) / k)
    put(grip, { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) }, s.w, s.h); grip.classList.toggle('is-part', p !== null)
    slider.value = String(toSlide(s, r))
    press('[data-fit]', 'fit', look.fit)
    checks(s)
  }
  // The slider goes from small to big in even steps to the eye.
  const ends = (s: Stage): [number, number] => { const a = rectOf(s, { ...look, fit: 'free', z: 0.0001, cx: 50, cy: 50 }), f = rectOf(s, { ...look, fit: 'fill' }); return !s.wall ? [a.w, f.w] : isWords() ? [s.w * 0.2, Math.min(s.w, s.h * s.ratio)] : [f.w * 0.15, f.w * 3] }
  const toSlide = (s: Stage, r: Box): number => { const [lo, hi] = ends(s); return hi > lo ? Math.min(100, Math.max(0, (100 * Math.log(r.w / lo)) / Math.log(hi / lo))) : 100 }

  function checks(s: Stage): void {
    const c = checksOf(s, look, piece.width), out: [string, string][] = [], cloth = product.colours.find(x => x.key === colour)?.dark
    if (tiny(s)) out.push(['bad', 'The small words would print too small to read. Make them bigger.'])
    else if (isWords()) out.push(['ok', 'Sharp at any size'])
    if (!isWords()) out.push(c.dpi < setup.minDpi ? ['bad', 'Too big for your picture. It would print blurry.'] : c.dpi < SHARP ? ['ok', 'Sharp from where you would stand to look at it'] : ['ok', 'Sharp right up close'])
    if (c.cut >= 1) out.push([c.cut >= 40 ? 'warn' : 'info', `${c.cut}% of it is off the edge`])
    if (c.gap && !piece.clear) out.push(['info', 'The background shows round it'])
    if (type.material === 'metal' && ((!isWords() && piece.light > 170) || (c.gap && look.bg === '#ffffff'))) out.push(['info', 'White prints as bare metal on alloy'])
    if (product.kind === 'worn' && !piece.clear) out.push(['info', 'It prints as a solid block. For art with no block round it, use a PNG with a clear background.'])
    if (product.kind === 'worn' && !isWords() && piece.clear && look.finish === 'plain' && cloth !== undefined && (cloth ? piece.light < 60 : piece.light > 215)) out.push(['warn', cloth ? 'Dark art is hard to see on a dark colour' : 'Light art is hard to see on a light colour'])
    $('[data-checks]').replaceChildren(...out.map(([k, t]) => { const li = document.createElement('li'); li.className = `is-${k}`; li.textContent = t; return li }))
    const back = wall() && (c.gap || piece.clear), offered = [...(host.backs?.() ?? []), ...(piece.edge ? [{ fill: piece.edge, name: 'Same as the edge of your picture' }] : []), { fill: '#ffffff', name: 'White' }, { fill: '#0a0a09', name: 'Black' }, { fill: '#8a8a86', name: 'Grey' }]
    $('[data-back]').hidden = !back
    if (back) $('[data-backs]').replaceChildren(...offered.filter((b, i) => offered.findIndex(x => x.fill === b.fill) === i).map(b => swatch(b.fill, b.name, b.fill === look.bg, () => { look = { ...look, bg: b.fill }; draw(true) })))
    $<HTMLInputElement>('[data-any]').value = look.bg
  }

  // ---- moving it about: one finger or the mouse moves it, a corner sizes it, two fingers do both. A part that is picked up is moved and sized by itself
  const fingers = new Map<number, { x: number, y: number }>()
  let held: { rect: Box, grip: Box, corner: string, x: number, y: number, apart: number } | null = null
  const gripBox = (): Box => { const b = grip.getBoundingClientRect(); return { x: b.left, y: b.top, w: b.width, h: b.height } }
  const hold = (corner: string): void => {
    const p = [...fingers.values()], two = p.length > 1
    held = { rect: rectOf(stage(), look), grip: gripBox(), corner: two ? '' : corner, x: two ? (p[0].x + p[1].x) / 2 : p[0].x, y: two ? (p[0].y + p[1].y) / 2 : p[0].y, apart: two ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 }
  }
  function moved(): void {
    if (!held) return
    const s = stage(), mm = s.w / (board.getBoundingClientRect().width || 1), p = [...fingers.values()], two = p.length > 1
    const px = (two ? (p[0].x + p[1].x) / 2 : p[0].x) - held.x, py = (two ? (p[0].y + p[1].y) / 2 : p[0].y) - held.y, by = two && held.apart > 0 ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / held.apart : 1
    if (parted && host.part) {
      const wide = held.rect.w / mm
      if (held.corner) host.part.move(0, 0, pulled(held.grip, held.corner, px, py).w / held.grip.w); else host.part.move((100 * px) / wide, (100 * py) / wide, by)
      lay(); return
    }
    let r = held.corner ? pulled(held.rect, held.corner, px * mm, py * mm) : { ...held.rect, x: held.rect.x + px * mm, y: held.rect.y + py * mm }
    if (by !== 1) r = scaled(r, by)
    look = lookFrom(s, look, r)
    const at = rectOf(s, look), b = wall() ? photoBox(look.finish, s.w, s.h) : { x: 0, y: 0, w: s.w, h: s.h }
    $('[data-guide="x"]').classList.toggle('is-on', Math.abs(at.x + at.w / 2 - b.x - b.w / 2) < s.w * 0.001); $('[data-guide="y"]').classList.toggle('is-on', Math.abs(at.y + at.h / 2 - b.y - b.h / 2) < s.h * 0.001)
    lay()
  }
  table.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    e.preventDefault(); grip.focus({ preventScroll: true }); table.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); table.classList.add('is-held')
    const corner = (e.target as HTMLElement).dataset.corner ?? ''
    if (!corner && fingers.size === 1 && host.part) { const a = layer.getBoundingClientRect(); parted = host.part.down((100 * (e.clientX - a.left)) / a.width, (100 * (e.clientY - a.top)) / a.height); lay() }
    hold(corner)
  })
  table.addEventListener('pointermove', (e) => { if (fingers.has(e.pointerId)) { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved() } })
  for (const n of ['pointerup', 'pointercancel']) table.addEventListener(n, (e) => {
    if (!fingers.delete((e as PointerEvent).pointerId)) return
    if (fingers.size > 0) { if (parted) host.part?.up(); hold(''); return }
    held = null; table.classList.remove('is-held')
    if (parted) host.part?.up(); else draw(true)
  })
  const nudge = (r: Box, snap: boolean): void => { look = lookFrom(stage(), look, r, snap); draw(true) }
  grip.addEventListener('keydown', (e) => {
    const step = e.shiftKey ? 5 : 0.5, by: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }, d = by[e.key], size = e.key === '+' || e.key === '=' ? 1.03 : e.key === '-' ? 1 / 1.03 : 1
    if (e.key === 'Escape' && parted) { parted = false; host.part?.off(); lay(); return }
    if (!d && size === 1) return
    e.preventDefault()
    if (parted && host.part) { host.part.move(d?.[0] ?? 0, d?.[1] ?? 0, size); host.part.up(); return }
    const s = stage(), r = rectOf(s, look); nudge(d ? { ...r, x: r.x + (d[0] * s.w) / 100, y: r.y + (d[1] * s.w) / 100 } : scaled(r, size), false)
  })
  slider.addEventListener('input', () => { const s = stage(), r = rectOf(s, look), [lo, hi] = ends(s); nudge(scaled(r, (lo * Math.pow(hi / lo, Number(slider.value) / 100)) / r.w), true) })
  for (const b of all('[data-fit]')) b.addEventListener('click', () => { look = { ...look, fit: b.dataset.fit as Fit, z: 1, cx: 50, cy: 50 }; draw(true) })
  $('[data-centre]').addEventListener('click', () => { const s = stage(), r = rectOf(s, look), b = wall() ? photoBox(look.finish, s.w, s.h) : { x: 0, y: 0, w: s.w, h: s.h }; nudge({ ...r, x: b.x + (b.w - r.w) / 2, y: b.y + (b.h - r.h) / 2 }, true) })
  new ResizeObserver(() => { if (token) lay() }).observe(table)
  // The print and the room stay in sight while the choices scroll. When both are too tall for the window, they stop once the room is all in view.
  const left = $('[data-left]'), stick = (): void => left.style.setProperty('--room-stop', `${Math.min(0, window.innerHeight - left.offsetHeight - 108)}px`)
  new ResizeObserver(stick).observe(left); window.addEventListener('resize', stick)
  void document.fonts?.ready.then(() => { if (token) lay() })

  // ---- the room
  let timer: number | undefined, ctl: AbortController | null = null, shown = ''
  function later(): void {
    window.clearTimeout(timer); ctl?.abort(); room.classList.add('is-drawing')
    timer = window.setTimeout(() => { void picture() }, isWords() && !shot.hidden ? WAIT_WORDS : WAIT)
  }
  async function picture(): Promise<void> {
    if (!token) return
    const mine = ctl = new AbortController()
    if (shot.hidden) { note.textContent = 'Putting it together'; note.hidden = false }
    try {
      const res = await post('/preview', now(), mine.signal)
      if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? 'The picture could not be made. Please try again.')
      const url = URL.createObjectURL(await res.blob())
      if (mine.signal.aborted) { URL.revokeObjectURL(url); return }
      shot.src = url; await shot.decode().catch(() => undefined); shot.hidden = false; note.hidden = true
      $<HTMLImageElement>('[data-big-img]').src = url
      if (shown) URL.revokeObjectURL(shown)
      shown = url
    } catch (e) {
      if (mine.signal.aborted) return
      note.textContent = e instanceof TypeError ? 'The picture could not be loaded. Check your connection.' : e instanceof Error ? e.message : ''; note.hidden = false
    }
    room.classList.remove('is-drawing')
  }
  const big = $<HTMLDialogElement>('[data-big]')
  room.addEventListener('click', () => { if (!shot.hidden) big.showModal() })
  big.addEventListener('click', () => big.close())

  // ---- the other choices
  for (const b of all('[data-product]')) b.addEventListener('click', () => { const p = setup.products.find(x => x.key === b.dataset.product); if (p && p !== product) choose(p) })
  for (const b of all('[data-tone]')) b.addEventListener('click', () => { look = { ...look, tone: b.dataset.tone as Tone }; draw(true) })
  for (const b of all('[data-finish]')) b.addEventListener('click', () => { look = { ...look, finish: b.dataset.finish as Finish }; draw(true) })
  $<HTMLInputElement>('[data-any]').addEventListener('input', (e) => { look = { ...look, bg: (e.target as HTMLInputElement).value }; draw(true) })
  window.addEventListener('fd:market', () => { if (token) draw(false) })

  add.addEventListener('click', async () => {
    error.textContent = ''
    if (!market()) { error.textContent = 'Choose where to ship to first, at the top or bottom of the page.'; return }
    if (!own.checked) { error.textContent = 'Tick the box to say it is yours to print.'; own.focus(); return }
    add.disabled = true; const was = add.textContent; add.textContent = 'Adding'
    const r = await ask<{ variant_id: string }>('/add', { ...now(), own: true })
    add.disabled = false; add.textContent = was
    if ('error' in r) { error.textContent = r.error; return }
    window.dispatchEvent(new CustomEvent('fd:add', { detail: { variant_id: r.data.variant_id, quantity: 1 } }))
  })

  const src = (to: string): void => { if (pic.src === to) return; const old = pic.src; pic.src = ghost.src = to; if (old.startsWith('blob:')) URL.revokeObjectURL(old) }
  return {
    show(t, p, picture, was) {
      token = t; piece = p; src(picture); parted = false; ground = null; own.checked = false; error.textContent = ''; shot.hidden = true
      const have = was?.look ? setup.products.find(x => x.key === was.product) : undefined
      if (was?.look && have) {
        product = have; type = have.types.find(x => x.key === was.type) ?? have.types[0]; colour = was.colour ?? null; option = type.options.find(o => o.id === was.option) ?? type.options[0]
        const l = was.look; look = { ...START, tone: l.tone, finish: l.finish === 'frame' ? 'frame' : 'plain', bg: l.bg, fit: l.fit, z: l.z, cx: l.cx, cy: l.cy }
        draw(true)
      } else { look = { ...START, bg: p.edge ?? look.bg }; choose(setup.products.find(x => x.kind === host.first) ?? setup.products[0]) }
    },
    swap(p, picture) { piece = p; src(picture); parted = parted && host.part?.box() !== null; draw(true) },
    draw, lay, keep, kept, forget, dark,
    part(on) { parted = on; lay() },
    ground(hex) { look = { ...look, bg: hex } }, back: () => look.bg, product: () => product.key,
  }
}
