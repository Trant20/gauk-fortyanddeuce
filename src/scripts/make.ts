import { money } from '../lib/format'
import { isMarket, type Market } from '../lib/markets'
import type { RideOption, RideProduct, RideType } from '../lib/rides'
import { START, checksOf, lookFrom, photoBox, placedRatio, pulled, rectOf, sayFrom, sayRect, scaled, type Box, type Finish, type Fit, type Look, type Say, type Stage, type Tone } from '../lib/ride-sums'

// Make your own (src/pages/make-your-own.astro). The picture goes to private storage once. From then on the page only holds a secret token for it. The print is drawn here as it is
// moved about, with the same sums GMC prints by, and GMC draws it in the room.

interface Setup { products: RideProduct[], minDpi: number, maxBytes: number, currency: Record<string, string>, fills: Record<string, string> }
// One set of words as GMC designed them. small is how tall the smallest capitals are, as a share of the width.
interface Shown { say: Say, label: string, ratio: number, small: number, picture: string }
interface Facts { width: number, height: number, clear?: boolean, edge?: string | null, light?: number }
const KEPT = 'fd_make'
const TOKEN = /^[A-Za-z0-9_-]{43}$/
const WAIT = 500
const SMALLEST_MM = 2   // the shortest capitals that print cleanly, the same as GMC allows
const LOOK_W = 48, LOOK_H = 24   // how finely the picture behind some words is looked at
const LIGHT_INK = '#ffffff', DARK_INK = '#0a0a09'   // black or white words, the same two GMC prints
const SHARP = 200   // photo pixels for each printed inch, from here up it looks crisp close to
const GMC = document.body.dataset.gmc ?? '', SHOP = document.body.dataset.shop ?? ''

const address = (step: string): string => `${GMC}/api/public/shop/rides${step}?shop=${encodeURIComponent(SHOP)}`
const post = (step: string, body: object, signal?: AbortSignal): Promise<Response> => fetch(address(step), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal })
async function ask<T>(step: string, body: object): Promise<{ data: T } | { error: string, status: number }> {
  try {
    const res = await post(step, body), out = (await res.json().catch(() => null)) as { data?: T | null, error?: string | null } | null
    return res.ok && out?.data ? { data: out.data } : { error: out?.error ?? 'Something went wrong. Please try again.', status: res.status }
  } catch { return { error: 'That did not go through. Check your connection and try again.', status: 0 } }
}

// Phones hand over a JPG, but a photo dragged from a computer may be another kind. If this browser can open it, it is sent as a JPG.
async function printable(file: File): Promise<Blob | null> {
  if (file.type === 'image/jpeg' || file.type === 'image/png') return file
  try {
    const pic = await createImageBitmap(file, { imageOrientation: 'from-image' }), c = document.createElement('canvas')
    c.width = pic.width; c.height = pic.height
    c.getContext('2d')?.drawImage(pic, 0, 0)
    pic.close()
    return await new Promise<Blob | null>(done => c.toBlob(done, 'image/jpeg', 0.95))
  } catch { return null }
}
function send(blob: Blob, to: string, progress: (share: number) => void): Promise<string | null> {
  return new Promise((done) => {
    const x = new XMLHttpRequest()
    x.open('PUT', '/api/ride-photo'); x.setRequestHeader('Content-Type', blob.type); x.setRequestHeader('X-Upload-To', to)
    x.upload.onprogress = (e) => { if (e.lengthComputable) progress(e.loaded / e.total) }
    x.onload = () => { if (x.status === 200) done(null); else { try { done((JSON.parse(x.responseText) as { error: string }).error) } catch { done('Your picture did not get through. Please try again.') } } }
    x.onerror = () => done('Your picture did not get through. Check your connection and try again.')
    x.send(blob)
  })
}

function start(setup: Setup): void {
  const $ = <T extends Element = HTMLElement>(sel: string): T => { const f = document.querySelector<T>(sel); if (!f) throw new Error(`the page is missing ${sel}`); return f }
  const all = (sel: string): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>(sel))
  const startBox = $('[data-start]'), work = $('[data-work]'), drop = $('[data-drop]'), file = $<HTMLInputElement>('[data-file]'), bar = $('[data-bar]'), startError = $('[data-start-error]')
  const table = $('[data-table]'), board = $('[data-board]'), print = $('[data-print]'), pane = $('[data-window]'), pic = $<HTMLImageElement>('[data-pic]'), ghost = $<HTMLImageElement>('[data-ghost]'), over = $<SVGSVGElement>('[data-over]'), grip = $('[data-grip]')
  const room = $('[data-room]'), shot = $<HTMLImageElement>('[data-shot]'), note = $('[data-shot-note]'), slider = $<HTMLInputElement>('[data-size]')
  const error = $('[data-error]'), add = $<HTMLButtonElement>('[data-add]'), own = $<HTMLInputElement>('[data-own]')
  const studio = $('[data-studio]'), wordsText = $<HTMLTextAreaElement>('[data-words]'), wallOf = $('[data-wall]'), studioError = $('[data-studio-error]'), sayPic = $<HTMLImageElement>('[data-say-pic]')

  let token = '', photo: Facts = { width: 1, height: 1 }, busy = false
  let product = setup.products[0], type: RideType = product.types[0], option: RideOption = type.options[0], colour: string | null = null
  let look: Look = { ...START }
  // The words in use, and what is being dragged: the picture, or the words over it. With no picture the words are the picture.
  let words: { ratio: number, small: number } | null = null, grabbed: 'pic' | 'say' = 'pic'
  const hasPhoto = (): boolean => photo.width > 0
  const overlaid = (): boolean => hasPhoto() && look.say !== null && words !== null
  const saying = (): boolean => overlaid() && grabbed === 'say'
  const ratioNow = (): number => (hasPhoto() ? photo.width / photo.height : words?.ratio ?? 1)
  const market = (): Market | null => { const v = document.querySelector<HTMLSelectElement>('[data-market-select]')?.value ?? ''; return isMarket(v) ? v : null }

  // ---- what is remembered on this phone or computer, so a reload does not lose the work
  interface Kept { token: string, look?: Look, product?: string, type?: string, colour?: string | null, option?: string }
  const kept = (): Kept | null => { try { const k = JSON.parse(localStorage.getItem(KEPT) ?? 'null') as Kept | null; return k && TOKEN.test(k.token) ? k : null } catch { return null } }
  const keep = (): void => { try { localStorage.setItem(KEPT, JSON.stringify({ token, look, product: product.key, type: type.key, colour, option: option.id } satisfies Kept)) } catch { /* private mode: it lasts this visit */ } }
  const forget = (): void => { try { localStorage.removeItem(KEPT) } catch { /* nothing kept */ } }

  // ---- the picture
  const say = (title: string, words: string, share: number | null): void => {
    $('[data-drop-title]').textContent = title; $('[data-drop-text]').textContent = words
    bar.hidden = share === null; $('[data-bar] i').style.width = `${Math.round((share ?? 0) * 100)}%`
    drop.classList.toggle('is-busy', share !== null)
  }
  const idle = (): void => say('Drop your picture here', 'or tap to choose one. The original prints best. A PNG with a clear background stays clear.', null)
  async function take(f: File): Promise<void> {
    if (busy) return
    busy = true; startError.textContent = ''
    const stop = (text: string): void => { busy = false; idle(); startError.textContent = text }
    say('Getting it ready', '', 0)
    const blob = await printable(f)
    if (!blob) return stop('That file could not be opened. Use a JPG or a PNG.')
    if (blob.size > setup.maxBytes) return stop(`That picture is over ${Math.round(setup.maxBytes / 1024 / 1024)} MB. Save it as a JPG and try again.`)
    const go = await ask<{ token: string, uploadUrl: string }>('', { type: blob.type, size: blob.size })
    if ('error' in go) return stop(go.error)
    const bad = await send(blob, go.data.uploadUrl, s => say(s < 1 ? 'Sending your picture' : 'Checking your picture', '', s))
    if (bad) return stop(bad)
    say('Checking your picture', '', 1)
    const wrong = await open(go.data.token)
    if (wrong) return stop(wrong)
    busy = false
  }
  // Opens a picture we already have, by its token, set up as it was left if that was on this device.
  let openRun = 0   // starting again while something is still opening leaves the old one behind
  async function open(t: string, say: Say | null = null): Promise<string | null> {
    const thisRun = ++openRun, r = await ask<Facts>('/ready', { token: t })
    if (thisRun !== openRun) return null
    if ('error' in r) { if (r.status === 404) forget(); return r.error }
    const was = kept(), mine = was?.token === t ? was : null
    if (r.data.width > 0) {
      const img = await post('/photo', { token: t }).then(x => (x.ok ? x.blob() : null)).catch(() => null)
      if (thisRun !== openRun) return null
      if (!img) return 'Your picture could not be shown. Please try again.'
      if (pic.src.startsWith('blob:')) URL.revokeObjectURL(pic.src)
      pic.src = ghost.src = URL.createObjectURL(img)
      await pic.decode().catch(() => undefined)
      if (thisRun !== openRun) return null
    } else if (!say && !mine?.look?.say) { forget(); return 'Type your words again and carry on.' }
    token = t; photo = r.data; words = null; grabbed = 'pic'
    own.checked = false; error.textContent = ''; shot.hidden = true
    startBox.hidden = true; shut(); work.hidden = false
    const p = setup.products.find(x => x.key === mine?.product)
    if (mine?.look && p) {
      product = p; type = p.types.find(x => x.key === mine.type) ?? p.types[0]; colour = mine.colour ?? null; option = type.options.find(o => o.id === mine.option) ?? type.options[0]
      look = { ...START, ...mine.look, finish: mine.look.finish === 'frame' ? 'frame' : 'plain' }
    } else { look = { ...START, bg: photo.edge ?? '#ffffff' }; product = hasPhoto() ? product : setup.products.find(x => x.kind === 'worn') ?? product }
    if (say) look = { ...look, say }
    if (look.say) { const bad = await setWords(look.say); if (thisRun !== openRun) return null; if (bad) { if (!hasPhoto()) return bad; look = { ...look, say: null } } }
    if (mine?.look && p) draw(true); else choose(product)
    window.scrollTo({ top: 0 })
    return null
  }

  file.addEventListener('change', () => { const f = file.files?.[0]; file.value = ''; if (f) void take(f) })
  for (const e of ['dragenter', 'dragover']) drop.addEventListener(e, (ev) => { ev.preventDefault(); drop.classList.add('is-over') })
  for (const e of ['dragleave', 'drop']) drop.addEventListener(e, () => drop.classList.remove('is-over'))
  drop.addEventListener('drop', (e) => { e.preventDefault(); const f = (e as DragEvent).dataTransfer?.files[0]; if (f) void take(f) })
  $('[data-again]').addEventListener('click', () => { openRun++; turn++; busy = false; forget(); token = ''; work.hidden = true; shut(); startBox.hidden = false; look = { ...START }; words = null; idle(); window.scrollTo({ top: 0 }); file.focus({ preventScroll: true }) })

  // ---- what it is on
  const wall = (): boolean => product.kind === 'wall'
  const stageOf = (o: RideOption): Stage => {
    const r = ratioNow()
    // A tee has a usual place for art, down from the collar. A mug has none, so it starts in the middle.
    return { wall: wall(), w: o.mm[0], h: o.mm[1], ratio: wall() ? r : placedRatio(r, look.finish), usual: { w: type.start, top: product.kind === 'worn' ? type.top : null } }
  }
  const stage = (): Stage => stageOf(option)
  // How tall the smallest words print, in millimetres. Words never blur, but tiny ones fill in.
  const sayWide = (s: Stage): number => (overlaid() && words && look.say ? sayRect(s.w, s.h, words.ratio, look.say).w : rectOf(s, look).w)
  const tiny = (s: Stage): boolean => words !== null && look.say !== null && words.small * sayWide(s) < SMALLEST_MM
  const sharp = (o: RideOption): boolean => { const s = stageOf(o); return (!hasPhoto() || checksOf(s, look, photo.width).dpi >= setup.minDpi) && !tiny(s) }
  // A photo fills the print to start with. Art with a clear or plain edge is shown whole, because its edge is part of it.
  const opening = (): Fit => (wall() && !photo.clear && !photo.edge ? 'fill' : 'all')
  function choose(p: RideProduct): void {
    product = p
    const want = ratioNow()
    type = [...p.types].sort((a, b) => Math.abs(Math.log(a.ratio / want)) - Math.abs(Math.log(b.ratio / want)))[0]
    // Light art starts on a dark tee and dark art on a light one.
    const light = (photo.light ?? 128) > 110
    colour = p.colours.find(c => c.key === colour)?.key ?? (p.colours.find(c => c.dark === light) ?? p.colours[0])?.key ?? null
    look = { ...look, fit: opening(), z: 1, cx: 50, cy: 50 }
    draw(true)
    freshen()
  }

  function press(sel: string, key: string, value: string): void { for (const b of all(sel)) b.setAttribute('aria-pressed', String(b.dataset[key] === value)) }
  function pick(label: string, on: boolean, act: () => void): HTMLButtonElement {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.setAttribute('aria-pressed', String(on)); b.addEventListener('click', act); return b
  }
  function swatch(fill: string, name: string, on: boolean, act: () => void): HTMLButtonElement {
    const b = pick('', on, act); b.className = 'make-swatch'; b.style.background = fill; b.setAttribute('aria-label', name); b.title = name; return b
  }
  // Redraws the choices. picture asks GMC for a new room picture too.
  function draw(picture: boolean): void {
    press('[data-product]', 'product', product.key); press('[data-tone]', 'tone', look.tone); press('[data-finish]', 'finish', look.finish)
    const shapes = $('[data-shapes]')
    shapes.hidden = product.types.length < 2
    shapes.replaceChildren(...product.types.map(t => pick(t.shape ? t.shape.charAt(0).toUpperCase() + t.shape.slice(1) : t.key, t === type, () => { type = t; look = { ...look, fit: look.fit === 'free' ? opening() : look.fit, z: 1, cx: 50, cy: 50 }; draw(true); freshen() })))
    sayControls()
    $('[data-colours]').hidden = product.colours.length < 2
    $('[data-colour-name]').textContent = product.colours.find(c => c.key === colour)?.label ?? ''
    $('[data-swatches]').replaceChildren(...product.colours.map(c => swatch(setup.fills[c.key] ?? '', c.label, c.key === colour, () => { colour = c.key; draw(true); freshen() })))
    const m = market(), sizes = type.options.filter(o => o.colour === colour), can = sizes.filter(o => sharp(o) && (!m || o.prices[m] !== undefined))
    const same = sizes.find(o => o.size === option.size && o.label === option.label)
    option = (same && can.includes(same) ? same : null) ?? can[0] ?? same ?? sizes[0] ?? type.options[0]
    $('[data-sizes]').replaceChildren(...sizes.map((o) => {
      const fits = sharp(o), here = !m || o.prices[m] !== undefined, b = pick(o.label, o === option && can.length > 0, () => { option = o; draw(wall()); freshen() })
      b.disabled = !fits || !here; if (!fits) b.title = tiny(stageOf(o)) ? 'The small words would be too small to print' : 'Your picture is not sharp enough for this size'; else if (!here) b.title = 'Not sold where you are'
      return b
    }))
    const blocked = sizes.filter(o => !sharp(o)).length, sizeNote = $('[data-size-note]')
    sizeNote.hidden = blocked === 0 || can.length === 0
    sizeNote.textContent = hasPhoto() ? 'The crossed out sizes would not print well with what you have made.' : 'The small words would be too small to print at the crossed out sizes.'
    const price = m ? option.prices[m] : undefined
    add.disabled = can.length === 0
    add.textContent = can.length === 0 ? tiny(stage()) ? 'The small words are too small' : 'Not sharp enough to print' : price !== undefined && m ? `Add to cart, ${money(price, setup.currency[m] ?? '')}` : 'Add to cart'
    lay(); if (picture) later(); if (token) keep()
  }
  // Words over a picture go to GMC in the colour shown here, so the print always matches the board.
  const inked = (): Say | null => (look.say && overlaid() && look.say.ink === 'auto' ? { ...look.say, ink: behind() ? LIGHT_INK : DARK_INK } : look.say)
  const now = (): object => ({ token, product: type.key, option: option.id, look: { ...look, say: inked(), name: '', year: '' } })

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
  // What is being dragged about, and how it is written down once it has been.
  const dragged = (s: Stage): Box => (saying() && look.say && words ? sayRect(s.w, s.h, words.ratio, look.say) : rectOf(s, look))
  const letGo = (s: Stage, r: Box, snap = true): void => { look = saying() && look.say && words ? { ...look, say: sayFrom(s.w, s.h, words.ratio, look.say, r, snap) } : lookFrom(s, look, r, snap) }
  function lay(): void {
    const s = stage(), r = rectOf(s, look)
    board.style.setProperty('--shape', String(s.w / s.h))
    table.dataset.kind = product.kind; table.dataset.tone = look.tone; table.style.setProperty('--thing', wall() ? '' : (colour && setup.fills[colour]) || '#f4f2ee')
    const art = wall() ? { x: 0, y: 0, w: s.w, h: s.h } : r, box = photoBox(look.finish, art.w, art.h)
    put(print, art, s.w, s.h); put(pane, box, art.w, art.h)
    print.style.background = look.finish === 'plain' ? '' : 'var(--bg)'
    pane.style.background = wall() || look.finish !== 'plain' ? look.bg : ''
    if (wall()) { put(pic, { x: r.x - box.x, y: r.y - box.y, w: r.w, h: r.h }, box.w, box.h); put(ghost, r, s.w, s.h) } else put(pic, { x: 0, y: 0, w: 1, h: 1 }, 1, 1)
    ghost.hidden = !wall()
    sayPic.hidden = !overlaid()
    if (overlaid() && look.say && words) put(sayPic, sayRect(s.w, s.h, words.ratio, look.say), s.w, s.h)
    $('[data-fit="all"]').textContent = wall() ? 'Show all of it' : 'Usual spot'; $('[data-fit="fill"]').textContent = wall() ? 'Fill it' : 'As big as it goes'
    finish(art.w, art.h)
    // The corners stay in reach when the picture is bigger than the table it is on.
    const t = table.getBoundingClientRect(), g = board.getBoundingClientRect(), k = g.width / s.w || 1, edge = 14, d = dragged(s)
    const x0 = Math.max(d.x, (t.left - g.left + edge) / k), y0 = Math.max(d.y, (t.top - g.top + edge) / k), x1 = Math.min(d.x + d.w, (t.right - g.left - edge) / k), y1 = Math.min(d.y + d.h, (t.bottom - g.top - edge) / k)
    put(grip, { x: x0, y: y0, w: Math.max(1, x1 - x0), h: Math.max(1, y1 - y0) }, s.w, s.h)
    slider.value = String(toSlide(s, d))
    press('[data-fit]', 'fit', saying() ? '' : look.fit)
    for (const b of all('[data-fit]')) b.hidden = saying()
    checks(s)
  }
  // The slider goes from small to big in even steps to the eye.
  const ends = (s: Stage): [number, number] => { if (saying() && words) { const m = Math.min(s.w, s.h * words.ratio); return [s.w * 0.1, m] } const a = rectOf(s, { ...look, fit: 'free', z: 0.0001, cx: 50, cy: 50 }), f = rectOf(s, { ...look, fit: 'fill' }); return s.wall ? [f.w * 0.15, f.w * 3] : [a.w, f.w] }
  const toSlide = (s: Stage, r: Box): number => { const [lo, hi] = ends(s); return hi > lo ? Math.min(100, Math.max(0, (100 * Math.log(r.w / lo)) / Math.log(hi / lo))) : 100 }

  function checks(s: Stage): void {
    const c = checksOf(s, look, photo.width), out: [string, string][] = [], dark = product.colours.find(x => x.key === colour)?.dark
    if (tiny(s)) out.push(['bad', 'The small words would print too small to read. Make them bigger.'])
    if (!hasPhoto()) { if (!tiny(s)) out.push(['ok', 'Sharp at any size']) } else out.push(c.dpi < setup.minDpi ? ['bad', 'Too big for your picture. It would print blurry.'] : c.dpi < SHARP ? ['ok', 'Sharp from where you would stand to look at it'] : ['ok', 'Sharp right up close'])
    if (c.cut >= 1) out.push([c.cut >= 40 ? 'warn' : 'info', `${c.cut}% of it is off the edge`])
    if (c.gap && !photo.clear && hasPhoto()) out.push(['info', 'The background shows round it'])
    if (type.material === 'metal' && ((photo.light ?? 0) > 170 || (c.gap && look.bg === '#ffffff'))) out.push(['info', 'White prints as bare metal on alloy'])
    if (product.kind === 'worn' && !photo.clear) out.push(['info', 'It prints as a solid block. For art with no block round it, use a PNG with a clear background.'])
    if (product.kind === 'worn' && hasPhoto() && photo.clear && look.finish === 'plain' && dark !== undefined && (dark ? (photo.light ?? 128) < 60 : (photo.light ?? 128) > 215)) out.push(['warn', dark ? 'Dark art is hard to see on a dark colour' : 'Light art is hard to see on a light colour'])
    $('[data-checks]').replaceChildren(...out.map(([k, t]) => { const li = document.createElement('li'); li.className = `is-${k}`; li.textContent = t; return li }))
    const back = wall() && (c.gap || !!photo.clear)
    $('[data-back]').hidden = !back
    if (back) $('[data-backs]').replaceChildren(...[...new Set([photo.edge ?? '#ffffff', '#ffffff', '#0a0a09', '#8a8a86'])].map((b, i) => swatch(b, i === 0 && photo.edge ? 'Same as the edge of your picture' : b === '#ffffff' ? 'White' : b === '#0a0a09' ? 'Black' : 'Grey', b === look.bg, () => { look = { ...look, bg: b }; draw(true); freshen() })))
    $<HTMLInputElement>('[data-any]').value = look.bg
  }

  // ---- moving it about: one finger or the mouse moves it, a corner sizes it, two fingers do both
  const fingers = new Map<number, { x: number, y: number }>()
  let held: { rect: Box, corner: string, x: number, y: number, apart: number } | null = null
  const hold = (corner: string): void => {
    const p = [...fingers.values()], two = p.length > 1
    held = { rect: dragged(stage()), corner: two ? '' : corner, x: two ? (p[0].x + p[1].x) / 2 : p[0].x, y: two ? (p[0].y + p[1].y) / 2 : p[0].y, apart: two ? Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) : 0 }
  }
  function moved(): void {
    if (!held) return
    const s = stage(), mm = s.w / (board.getBoundingClientRect().width || 1), p = [...fingers.values()], two = p.length > 1
    const dx = ((two ? (p[0].x + p[1].x) / 2 : p[0].x) - held.x) * mm, dy = ((two ? (p[0].y + p[1].y) / 2 : p[0].y) - held.y) * mm
    let r = held.corner ? pulled(held.rect, held.corner, dx, dy) : { ...held.rect, x: held.rect.x + dx, y: held.rect.y + dy }
    if (two && held.apart > 0) r = scaled(r, Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y) / held.apart)
    letGo(s, r)
    const at = dragged(s), b = wall() && !saying() ? photoBox(look.finish, s.w, s.h) : { x: 0, y: 0, w: s.w, h: s.h }
    $('[data-guide="x"]').classList.toggle('is-on', Math.abs(at.x + at.w / 2 - b.x - b.w / 2) < s.w * 0.001); $('[data-guide="y"]').classList.toggle('is-on', Math.abs(at.y + at.h / 2 - b.y - b.h / 2) < s.h * 0.001)
    lay()
  }
  table.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return
    e.preventDefault(); grip.focus({ preventScroll: true }); table.setPointerCapture(e.pointerId)
    fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); table.classList.add('is-held')
    const corner = (e.target as HTMLElement).dataset.corner ?? ''
    // A tap picks up what is under it: the words when it is on them, or else the picture.
    if (!corner && fingers.size === 1 && overlaid() && look.say && words) {
      const s = stage(), g = board.getBoundingClientRect(), x = ((e.clientX - g.left) / g.width) * s.w, y = ((e.clientY - g.top) / g.height) * s.h, w = sayRect(s.w, s.h, words.ratio, look.say)
      grabbed = x > w.x && x < w.x + w.w && y > w.y && y < w.y + w.h ? 'say' : 'pic'; lay()
    }
    hold(corner)
  })
  table.addEventListener('pointermove', (e) => { if (fingers.has(e.pointerId)) { fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); moved() } })
  for (const n of ['pointerup', 'pointercancel']) table.addEventListener(n, (e) => {
    if (!fingers.delete((e as PointerEvent).pointerId)) return
    if (fingers.size > 0) { hold(''); return }
    held = null; table.classList.remove('is-held'); draw(true); freshen()
  })
  const nudge = (r: Box, snap: boolean): void => { letGo(stage(), r, snap); draw(true); freshen() }
  grip.addEventListener('keydown', (e) => {
    const s = stage(), r = dragged(s), step = (e.shiftKey ? 5 : 0.5) * s.w / 100, by: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }, d = by[e.key]
    if (d) nudge({ ...r, x: r.x + d[0], y: r.y + d[1] }, false)
    else if (e.key === '+' || e.key === '=') nudge(scaled(r, 1.03), false)
    else if (e.key === '-') nudge(scaled(r, 1 / 1.03), false)
    else return
    e.preventDefault()
  })
  slider.addEventListener('input', () => { const s = stage(), r = dragged(s), [lo, hi] = ends(s); nudge(scaled(r, (lo * Math.pow(hi / lo, Number(slider.value) / 100)) / r.w), true) })
  for (const b of all('[data-fit]')) b.addEventListener('click', () => { look = { ...look, fit: b.dataset.fit as Fit, z: 1, cx: 50, cy: 50 }; draw(true); freshen() })
  $('[data-centre]').addEventListener('click', () => { const s = stage(), r = dragged(s), b = wall() && !saying() ? photoBox(look.finish, s.w, s.h) : { x: 0, y: 0, w: s.w, h: s.h }; nudge({ ...r, x: b.x + (b.w - r.w) / 2, y: b.y + (b.h - r.h) / 2 }, true) })
  new ResizeObserver(() => { if (token) lay() }).observe(table)
  // The print and the room stay in sight while the choices scroll. When both are too tall for the window, they stop once the room is all in view.
  const left = $('[data-left]'), stick = (): void => left.style.setProperty('--room-stop', `${Math.min(0, window.innerHeight - left.offsetHeight - 108)}px`)
  new ResizeObserver(stick).observe(left); window.addEventListener('resize', stick)
  void document.fonts?.ready.then(() => { if (token) lay() })

  // ---- the room
  let timer: number | undefined, ctl: AbortController | null = null, shown = ''
  function later(): void {
    window.clearTimeout(timer); ctl?.abort(); room.classList.add('is-drawing')
    timer = window.setTimeout(() => { void picture() }, WAIT)
  }
  async function picture(): Promise<void> {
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
  $<HTMLInputElement>('[data-any]').addEventListener('input', (e) => { look = { ...look, bg: (e.target as HTMLInputElement).value }; draw(true); freshen() })
  window.addEventListener('fd:market', () => { if (token) draw(false) })

  // ---- words
  // What is behind them, for words with no colour of their own: the cloth, the background, or whatever part of the picture they are sitting on.
  const dim = (hex: string): boolean => 0.2126 * parseInt(hex.slice(1, 3), 16) + 0.7152 * parseInt(hex.slice(3, 5), 16) + 0.0722 * parseInt(hex.slice(5, 7), 16) < 128
  const eye = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
  function behind(): boolean {
    const plain = wall() ? dim(look.bg) : product.colours.find(c => c.key === colour)?.dark ?? false
    if (!hasPhoto() || !eye || !pic.complete || pic.naturalWidth === 0) return plain
    const s = stage(), r = rectOf(s, look), w = sayRect(s.w, s.h, words?.ratio ?? 2.4, look.say ?? { z: 0.7, x: 50, y: 82 }), kx = LOOK_W / w.w, ky = LOOK_H / w.h
    eye.canvas.width = LOOK_W; eye.canvas.height = LOOK_H
    eye.fillStyle = wall() ? look.bg : plain ? '#0a0a09' : '#ffffff'; eye.fillRect(0, 0, LOOK_W, LOOK_H)
    eye.drawImage(pic, (r.x - w.x) * kx, (r.y - w.y) * ky, r.w * kx, r.h * ky)
    const d = eye.getImageData(0, 0, LOOK_W, LOOK_H).data
    let sum = 0
    for (let i = 0; i < d.length; i += 4) sum += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]
    return sum / (d.length / 4) < 140
  }
  let drawnFor = '', turn = 0
  // Has the words drawn for the board. Asked again when what is behind them changes from light to dark.
  async function setWords(say: Say): Promise<string | null> {
    const dark = behind(), mine = ++turn, r = await ask<{ designs: Shown[] }>('/saying', { say, dark })
    if (mine !== turn) return null
    if ('error' in r) return r.error
    const d = r.data.designs[0]
    words = { ratio: d.ratio, small: d.small }; look = { ...look, say: { ...d.say, z: look.say?.z ?? d.say.z, x: look.say?.x ?? d.say.x, y: look.say?.y ?? d.say.y } }
    drawnFor = `${dark}`
    if (hasPhoto()) sayPic.src = d.picture; else pic.src = ghost.src = d.picture
    return null
  }
  const freshen = (): void => { if (look.say && look.say.ink === 'auto' && drawnFor !== `${behind()}`) void setWords(look.say).then(() => lay()) }
  async function change(say: Say): Promise<void> {
    look = { ...look, say }
    table.classList.add('is-thinking')
    const bad = await setWords(say)
    table.classList.remove('is-thinking')
    error.textContent = bad ?? ''
    draw(true)
  }
  function sayControls(): void {
    const s = look.say
    $('[data-say-none]').hidden = s !== null; $('[data-say-some]').hidden = s === null
    $('[data-say-off]').hidden = !hasPhoto(); $('[data-tones]').hidden = !hasPhoto()
    if (!s) return
    press('[data-ink]', 'ink', s.ink); press('[data-accent]', 'accent', s.accent); $('[data-worn]').setAttribute('aria-pressed', String(s.worn))
  }
  for (const b of all('[data-ink]')) b.addEventListener('click', () => { if (look.say) void change({ ...look.say, ink: b.dataset.ink ?? 'auto' }) })
  for (const b of all('[data-accent]')) b.addEventListener('click', () => { if (look.say) void change({ ...look.say, accent: b.dataset.accent ?? 'same' }) })
  $<HTMLInputElement>('[data-ink-any]').addEventListener('change', (e) => { if (look.say) void change({ ...look.say, ink: (e.target as HTMLInputElement).value }) })
  $<HTMLInputElement>('[data-accent-any]').addEventListener('change', (e) => { if (look.say) void change({ ...look.say, accent: (e.target as HTMLInputElement).value }) })
  $('[data-worn]').addEventListener('click', () => { if (look.say) void change({ ...look.say, worn: !look.say.worn }) })
  $('[data-say-off]').addEventListener('click', () => { look = { ...look, say: null }; words = null; grabbed = 'pic'; draw(true) })

  // The studio: what they typed, designed every way we know. Tap one to use it. It starts as a page of its own, but once there is a print it opens beside it,
  // so the words are seen landing on the print and nobody is taken away from what they are making.
  const home = studio.parentElement as HTMLElement, panel = $('[data-panel]'), backTo = $('[data-studio-back]')
  const beside = (): boolean => studio.parentElement === panel
  function shut(): void { round2++; window.clearTimeout(typing); studio.hidden = true; work.classList.remove('is-wording'); home.insertBefore(studio, work) }
  const toStudio = (): void => { if (beside()) studio.scrollIntoView({ block: 'start' }); else window.scrollTo({ top: 0 }) }
  let bigs = '', like: string | null = null, round2 = 0, typing: number | undefined
  function openStudio(text: string, style: string | null = null): void {
    startBox.hidden = true; studio.hidden = false
    if (token) { panel.prepend(studio); work.classList.add('is-wording') } else work.hidden = true
    backTo.textContent = token ? 'Done' : 'Back'
    wordsText.value = text; bigs = look.say && look.say.text === text ? look.say.big : ''; like = style; studioError.textContent = ''; wallOf.replaceChildren(); $('[data-bigs-box]').hidden = $('[data-like-box]').hidden = true
    toStudio()
    if (text) void design(); else wordsText.focus({ preventScroll: true })
  }
  // With land, the words were changed, so what is on the print changes with them, in the style it is in.
  async function design(land = false): Promise<void> {
    const text = wordsText.value.trim(), mine = ++round2
    if (text === '') { wallOf.replaceChildren(); $('[data-bigs-box]').hidden = true; return }
    wallOf.classList.add('is-thinking')
    const s = look.say, dark = token ? behind() : true
    const r = await ask<{ big: string, designs: Shown[] }>('/sayings', { text, big: bigs, dark, like, ink: s?.ink ?? 'auto', accent: s?.accent ?? '#c9302c', worn: s?.worn ?? false })
    if (mine !== round2) return
    wallOf.classList.remove('is-thinking')
    studioError.textContent = 'error' in r ? r.error : ''
    if ('error' in r) return
    bigs = r.data.big
    const typed = r.data.designs[0]?.say.text.split(' ') ?? []
    $('[data-bigs-box]').hidden = typed.length < 2
    $('[data-bigs]').replaceChildren(...typed.map((w, i) => pick(w, bigs[i] === '1', () => { bigs = [...bigs].map((b, j) => (j === i ? (b === '1' ? '0' : '1') : b)).join(''); void design(true) })))
    $('[data-like-box]').hidden = like === null; $('[data-like-title]').textContent = like ? r.data.designs[0]?.label ?? '' : ''
    wallOf.dataset.behind = dark ? 'dark' : 'light'
    wallOf.replaceChildren(...r.data.designs.map((d) => {
      const card = document.createElement('div'), use = document.createElement('button'), img = document.createElement('img'), foot = document.createElement('div'), name = document.createElement('span')
      card.className = 'make-card'; card.dataset.is = nameOf(d.say); use.type = 'button'; use.className = 'make-use'; use.setAttribute('aria-label', `Use ${d.label}`); img.src = d.picture; img.alt = `${d.say.text}, ${d.label}`; use.append(img); name.textContent = d.label
      use.addEventListener('click', () => { void useIt(d) })
      foot.append(name)
      if (!like) { const more = document.createElement('button'); more.type = 'button'; more.textContent = 'More like this'; more.addEventListener('click', () => { like = d.say.style; void design(); toStudio() }); foot.append(more) }
      card.append(use, foot)
      return card
    }))
    mark()
    if (land && beside()) await useIt(r.data.designs.find(d => look.say && nameOf(d.say) === nameOf(look.say)) ?? r.data.designs.find(d => d.say.style === look.say?.style) ?? r.data.designs[0])
  }
  const nameOf = (s: Say): string => `${s.style} ${s.font} ${s.v}`
  const mark = (): void => { for (const c of all('.make-card')) c.classList.toggle('is-on', beside() && look.say !== null && c.dataset.is === nameOf(look.say)) }
  async function useIt(d: Shown): Promise<void> {
    const say = { ...d.say, ...(look.say ? { z: look.say.z, x: look.say.x, y: look.say.y } : { z: 0.7, x: 50, y: 82 }) }
    let bad: string | null
    if (token) {
      // The small one goes on the print at once, and the sharp one takes its place.
      const t = token
      look = { ...look, say }; words = { ratio: d.ratio, small: d.small }; grabbed = 'say'
      if (hasPhoto()) sayPic.src = d.picture; else pic.src = ghost.src = d.picture
      mark(); lay()
      bad = await setWords(say)
      if (t !== token) return
      if (!bad) draw(true)
    } else { wallOf.classList.add('is-thinking'); const go = await ask<{ token: string }>('', { words: true }); bad = 'error' in go ? go.error : await open(go.data.token, say) }
    wallOf.classList.remove('is-thinking')
    studioError.textContent = bad ?? ''
  }
  $<HTMLFormElement>('[data-type]').addEventListener('submit', (e) => { e.preventDefault(); openStudio($<HTMLInputElement>('[data-first]').value.trim()) })
  wordsText.addEventListener('input', () => { bigs = ''; window.clearTimeout(typing); typing = window.setTimeout(() => { void design(true) }, 700) })
  $('[data-like-back]').addEventListener('click', () => { like = null; void design() })
  $('[data-say-add]').addEventListener('click', () => openStudio(''))
  $('[data-say-edit]').addEventListener('click', () => openStudio(look.say?.text ?? ''))
  $('[data-say-like]').addEventListener('click', () => openStudio(look.say?.text ?? '', look.say?.style ?? null))
  $('[data-studio-back]').addEventListener('click', () => { shut(); if (token) { work.hidden = false; lay() } else startBox.hidden = false; window.scrollTo({ top: 0 }) })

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
  $<HTMLFormElement>('[data-save]').addEventListener('submit', async (e) => {
    e.preventDefault()
    const out = $('[data-saved]'), email = $<HTMLInputElement>('[data-email]').value
    out.textContent = 'Sending'
    const r = await ask<{ sent: true }>('/email', { token, email })
    out.textContent = 'error' in r ? r.error : 'Sent. Check your email.'
  })

  // Back again: from the link in the email, or on the same phone or computer. The token is taken out of the address so it is not left lying about or passed on.
  const asked = location.hash.slice(1)
  if (asked) history.replaceState(null, '', location.pathname)
  const back = TOKEN.test(asked) ? asked : kept()?.token ?? ''
  if (back) { busy = true; say('Opening your picture', '', 1); void open(back).then((wrong) => { busy = false; if (wrong) { idle(); startError.textContent = wrong } }) }
}

// Last, once everything above is there to be used.
const setupText = document.getElementById('make-setup')?.textContent
if (setupText && document.querySelector('[data-drop]') && GMC && SHOP) start(JSON.parse(setupText) as Setup)
