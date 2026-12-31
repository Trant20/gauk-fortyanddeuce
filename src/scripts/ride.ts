import { money } from '../lib/format'
import { isMarket, type Market } from '../lib/markets'
import type { RideOption, RideProduct, RideType } from '../lib/rides'
import { START, cropOf, dpiOf, freeRatio, photoSize, widest, type Finish, type Look, type Tone } from '../lib/ride-sums'

// Print your own ride (src/pages/print-your-ride.astro). The photo goes to private storage once. From then on the page only holds a secret token for it, and GMC draws every picture.

interface Setup { products: RideProduct[], minDpi: number, maxBytes: number, currency: Record<string, string> }
const KEPT = 'fd_ride'
const TOKEN = /^[A-Za-z0-9_-]{43}$/
const WAIT = 450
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
    x.onload = () => { if (x.status === 200) done(null); else { try { done((JSON.parse(x.responseText) as { error: string }).error) } catch { done('Your photo did not get through. Please try again.') } } }
    x.onerror = () => done('Your photo did not get through. Check your connection and try again.')
    x.send(blob)
  })
}

function start(setup: Setup, fills: Record<string, string>): void {
  const $ = <T extends HTMLElement = HTMLElement>(sel: string): T => { const f = document.querySelector<T>(sel); if (!f) throw new Error(`the ride page is missing ${sel}`); return f }
  const all = (sel: string): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>(sel))
  const startBox = $('[data-start]'), work = $('[data-work]'), drop = $('[data-drop]'), file = $<HTMLInputElement>('[data-file]'), bar = $('[data-bar]'), startError = $('[data-start-error]')
  const show = $('[data-show]'), shot = $<HTMLImageElement>('[data-shot]'), note = $('[data-show-note]'), crop = $('[data-crop]'), cropImg = $<HTMLImageElement>('[data-crop-img]')
  const error = $('[data-error]'), add = $<HTMLButtonElement>('[data-add]'), own = $<HTMLInputElement>('[data-own]'), nameText = $<HTMLInputElement>('[data-name-text]'), yearText = $<HTMLInputElement>('[data-year-text]')

  let token = '', width = 1, height = 1, busy = false
  let product = setup.products[0], type: RideType = product.types[0], option: RideOption = type.options[0], colour: string | null = null
  let look: Look = { ...START }
  const market = (): Market | null => { const v = document.querySelector<HTMLSelectElement>('[data-market-select]')?.value ?? ''; return isMarket(v) ? v : null }

  // ---- the photo
  const say = (title: string, words: string, share: number | null): void => {
    $('[data-drop-title]').textContent = title; $('[data-drop-text]').textContent = words
    bar.hidden = share === null; bar.querySelector('i')!.style.width = `${Math.round((share ?? 0) * 100)}%`
    drop.classList.toggle('is-busy', share !== null)
  }
  const idle = (): void => say('Drop your photo here', 'or tap to choose one. The original from your phone or camera prints best.', null)
  async function take(f: File): Promise<void> {
    if (busy) return
    busy = true; startError.textContent = ''
    const stop = (text: string): void => { busy = false; idle(); startError.textContent = text }
    say('Getting it ready', '', 0)
    const blob = await printable(f)
    if (!blob) return stop('That file could not be opened. Use a JPG or a PNG.')
    if (blob.size > setup.maxBytes) return stop(`That photo is over ${Math.round(setup.maxBytes / 1024 / 1024)} MB. Save it as a JPG and try again.`)
    const go = await ask<{ token: string, uploadUrl: string }>('', { type: blob.type, size: blob.size })
    if ('error' in go) return stop(go.error)
    const bad = await send(blob, go.data.uploadUrl, s => say(s < 1 ? 'Sending your photo' : 'Checking your photo', '', s))
    if (bad) return stop(bad)
    say('Checking your photo', '', 1)
    const wrong = await open(go.data.token)
    if (wrong) return stop(wrong)
    busy = false
  }
  // Opens a photo we already have, by its token.
  async function open(t: string): Promise<string | null> {
    const r = await ask<{ width: number, height: number }>('/ready', { token: t })
    if ('error' in r) { if (r.status === 404) forget(); return r.error }
    const pic = await post('/photo', { token: t }).then(x => (x.ok ? x.blob() : null)).catch(() => null)
    if (!pic) return 'Your photo could not be shown. Please try again.'
    token = t; width = r.data.width; height = r.data.height
    try { localStorage.setItem(KEPT, t) } catch { /* private mode: it lasts this visit */ }
    if (cropImg.src) URL.revokeObjectURL(cropImg.src)
    cropImg.src = URL.createObjectURL(pic)
    look = { ...START, name: nameText.value, year: yearText.value }; own.checked = false; error.textContent = ''; shot.hidden = true
    startBox.hidden = true; work.hidden = false
    choose(product)
    window.scrollTo({ top: 0 })
    return null
  }
  const forget = (): void => { try { localStorage.removeItem(KEPT) } catch { /* nothing kept */ } }

  file.addEventListener('change', () => { const f = file.files?.[0]; file.value = ''; if (f) void take(f) })
  for (const e of ['dragenter', 'dragover']) drop.addEventListener(e, (ev) => { ev.preventDefault(); drop.classList.add('is-over') })
  for (const e of ['dragleave', 'drop']) drop.addEventListener(e, () => drop.classList.remove('is-over'))
  drop.addEventListener('drop', (e) => { e.preventDefault(); const f = (e as DragEvent).dataTransfer?.files[0]; if (f) void take(f) })
  $('[data-again]').addEventListener('click', () => { forget(); token = ''; work.hidden = true; startBox.hidden = false; idle(); window.scrollTo({ top: 0 }); file.focus({ preventScroll: true }) })

  // ---- what it is on
  const artRatio = (): number => (product.kind === 'wall' ? type.ratio : freeRatio(width, height))
  const sharp = (o: RideOption): boolean => {
    const wide = product.kind === 'wall' ? 100 : Math.min(look.size ?? type.start, widest(type.ratio, artRatio())), w = (o.mm[0] * wide) / 100
    return dpiOf(width, height, look, w, product.kind === 'wall' ? o.mm[1] : w / artRatio()) >= setup.minDpi
  }
  function choose(p: RideProduct): void {
    product = p
    const want = width / height
    type = [...p.types].sort((a, b) => Math.abs(Math.log(a.ratio / want)) - Math.abs(Math.log(b.ratio / want)))[0]
    colour = p.colours.find(c => c.key === colour)?.key ?? (p.colours.find(c => c.dark) ?? p.colours[0])?.key ?? null
    look = { ...look, size: null, drop: null, side: 50 }
    draw(true)
  }
  const sizesNow = (): RideOption[] => type.options.filter(o => o.colour === colour)

  function press(sel: string, key: string, value: string): void { for (const b of all(sel)) b.setAttribute('aria-pressed', String(b.dataset[key] === value)) }
  function pick(label: string, on: boolean, act: () => void): HTMLButtonElement {
    const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.setAttribute('aria-pressed', String(on)); b.addEventListener('click', act); return b
  }
  // Redraws the choices. picture asks GMC for a new picture too.
  function draw(picture: boolean): void {
    press('[data-product]', 'product', product.key); press('[data-tone]', 'tone', look.tone); press('[data-finish]', 'finish', look.finish)
    const shapes = $('[data-shapes]')
    shapes.hidden = product.types.length < 2
    shapes.replaceChildren(...product.types.map(t => pick(t.shape ? t.shape.charAt(0).toUpperCase() + t.shape.slice(1) : t.key, t === type, () => { type = t; draw(true) })))
    $('[data-name]').hidden = look.finish !== 'name'
    $('[data-place]').hidden = product.kind === 'wall'; $('[data-worn]').hidden = product.kind !== 'worn'
    $('[data-colours]').hidden = product.colours.length < 2
    $('[data-colour-name]').textContent = product.colours.find(c => c.key === colour)?.label ?? ''
    $('[data-swatches]').replaceChildren(...product.colours.map((c) => { const b = pick('', c.key === colour, () => { colour = c.key; draw(true) }); b.className = 'ride-swatch'; b.style.background = fills[c.key] ?? ''; b.setAttribute('aria-label', c.label); b.title = c.label; return b }))
    const m = market(), sizes = sizesNow(), can = sizes.filter(o => sharp(o) && (!m || o.prices[m] !== undefined))
    option = can.find(o => o.size === option.size && o.label === option.label) ?? can[0] ?? sizes[0] ?? type.options[0]
    $('[data-sizes]').replaceChildren(...sizes.map((o) => {
      const fits = sharp(o), here = !m || o.prices[m] !== undefined, b = pick(o.label, o === option && can.length > 0, () => { option = o; draw(false) })
      b.disabled = !fits || !here; if (!fits) b.title = 'Your photo is not sharp enough for this size'; else if (!here) b.title = 'Not sold where you are'
      return b
    }))
    const blocked = sizes.filter(o => !sharp(o)).length, sizeNote = $('[data-size-note]')
    sizeNote.hidden = blocked === 0
    sizeNote.textContent = can.length === 0 && blocked === sizes.length ? 'Your photo is not sharp enough for this. Zoom out, make it smaller, or try the original from your camera.' : 'The crossed out sizes are too big for your photo. It would look blurry.'
    const price = m ? option.prices[m] : undefined
    add.disabled = can.length === 0
    add.textContent = can.length === 0 ? 'Not available' : price !== undefined && m ? `Add to cart, ${money(price, setup.currency[m] ?? '')}` : 'Add to cart'
    frame(); if (picture) later()
  }
  const now = (): object => ({ token, product: type.key, option: option.id, look: { ...look, ...(look.finish === 'name' ? {} : { name: '', year: '' }) } })

  // ---- the crop box: the photo behind a window of the right shape
  const ratioNow = (): number => { const a = artRatio(), s = photoSize(look.finish, a, 1); return s.w / s.h }
  function frame(): void {
    const c = cropOf(width, height, ratioNow(), look), full = cropOf(width, height, ratioNow(), { ...look, zoom: 1 })
    crop.style.aspectRatio = String(ratioNow())
    crop.classList.toggle('is-tall', ratioNow() < 1)
    crop.dataset.tone = look.tone
    Object.assign(cropImg.style, { width: `${(100 * width) / c.w}%`, left: `${(-100 * c.x) / c.w}%`, top: `${(-100 * c.y) / c.h}%` })
    const free = { x: width - c.w > 1, y: height - c.h > 1 }
    for (const k of ['x', 'y'] as const) $(`[data-only="${k}"]`).hidden = !free[k]
    for (const i of all('[data-l]') as HTMLInputElement[]) {
      const k = i.dataset.l as 'zoom' | 'x' | 'y' | 'size' | 'drop' | 'side'
      if (k === 'size') i.max = String(Math.floor(widest(type.ratio, artRatio())))
      i.value = String(look[k] ?? (k === 'size' ? type.start : product.kind === 'thing' ? 50 : 0))
    }
    crop.classList.toggle('can-move', free.x || free.y || full.w < width || full.h < height)
  }
  let held: { px: number, py: number, x: number, y: number } | null = null
  crop.addEventListener('pointerdown', (e) => { held = { px: e.clientX, py: e.clientY, x: look.x, y: look.y }; crop.setPointerCapture(e.pointerId) })
  crop.addEventListener('pointermove', (e) => {
    if (!held) return
    const c = cropOf(width, height, ratioNow(), look), box = crop.getBoundingClientRect(), spareX = width - c.w, spareY = height - c.h, keep = (n: number) => Math.min(100, Math.max(0, n))
    look = { ...look, x: spareX > 1 ? keep(held.x - (((e.clientX - held.px) / box.width) * c.w * 100) / spareX) : look.x, y: spareY > 1 ? keep(held.y - (((e.clientY - held.py) / box.height) * c.h * 100) / spareY) : look.y }
    frame()
  })
  for (const e of ['pointerup', 'pointercancel']) crop.addEventListener(e, () => { if (held && (held.x !== look.x || held.y !== look.y)) later(); held = null })

  // ---- the picture on the real thing
  let timer: number | undefined, ctl: AbortController | null = null, shown = ''
  function later(): void {
    window.clearTimeout(timer); ctl?.abort(); show.classList.add('is-drawing')
    timer = window.setTimeout(() => { void picture() }, WAIT)
  }
  async function picture(): Promise<void> {
    if (look.finish === 'name' && look.name.trim() === '') { show.classList.remove('is-drawing'); note.textContent = 'Type the name of your ride to see it'; note.hidden = false; return }
    const mine = ctl = new AbortController()
    if (shot.hidden) { note.textContent = 'Putting it together'; note.hidden = false }
    try {
      const res = await post('/preview', now(), mine.signal)
      if (!res.ok) throw new Error(((await res.json().catch(() => null)) as { error?: string } | null)?.error ?? 'The picture could not be made. Please try again.')
      const url = URL.createObjectURL(await res.blob())
      if (mine.signal.aborted) { URL.revokeObjectURL(url); return }
      shot.src = url; await shot.decode().catch(() => undefined); shot.hidden = false; note.hidden = true
      if (shown) URL.revokeObjectURL(shown)
      shown = url
    } catch (e) {
      if (mine.signal.aborted) return
      note.textContent = e instanceof TypeError ? 'The picture could not be loaded. Check your connection.' : e instanceof Error ? e.message : ''; note.hidden = false
    }
    show.classList.remove('is-drawing')
  }

  // ---- the controls
  for (const b of all('[data-product]')) b.addEventListener('click', () => { const p = setup.products.find(x => x.key === b.dataset.product); if (p && p !== product) choose(p) })
  for (const b of all('[data-tone]')) b.addEventListener('click', () => { look = { ...look, tone: b.dataset.tone as Tone }; draw(true) })
  for (const b of all('[data-finish]')) b.addEventListener('click', () => { look = { ...look, finish: b.dataset.finish as Finish }; draw(true); if (look.finish === 'name' && !look.name) nameText.focus() })
  nameText.addEventListener('input', () => { look = { ...look, name: nameText.value }; later() })
  yearText.addEventListener('input', () => { look = { ...look, year: yearText.value }; later() })
  for (const i of all('[data-l]') as HTMLInputElement[]) i.addEventListener('input', () => { look = { ...look, [i.dataset.l as string]: Number(i.value) }; draw(true) })
  window.addEventListener('fd:market', () => { if (token) draw(false) })

  add.addEventListener('click', async () => {
    error.textContent = ''
    if (!market()) { error.textContent = 'Choose where to ship to first, at the top or bottom of the page.'; return }
    if (look.finish === 'name' && look.name.trim() === '') { error.textContent = 'Type the name of your ride first.'; nameText.focus(); return }
    if (!own.checked) { error.textContent = 'Tick the box to say the photo is yours to print.'; own.focus(); return }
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
  const asked = location.hash.slice(1), kept = (() => { try { return localStorage.getItem(KEPT) ?? '' } catch { return '' } })()
  if (asked) history.replaceState(null, '', location.pathname)
  const back = TOKEN.test(asked) ? asked : TOKEN.test(kept) ? kept : ''
  if (back) { busy = true; say('Opening your photo', '', 1); void open(back).then((wrong) => { busy = false; if (wrong) { idle(); startError.textContent = wrong } }) }
}

// Last, once everything above is there to be used.
const setupText = document.getElementById('ride-setup')?.textContent
const first = document.querySelector<HTMLElement>('[data-drop]')
if (setupText && first && GMC && SHOP) start(JSON.parse(setupText) as Setup, JSON.parse(document.getElementById('ride-fills')?.textContent ?? '{}') as Record<string, string>)
