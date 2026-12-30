// Asking for an invitation (src/pages/artists.astro). Each picture is made smaller here first, which also drops where it was taken, and is sent as soon as it is added,
// with the size of the artist's own file. GMC checks everything again.

const LONG_SIDE = 2000
const MAX_BYTES = 4 * 1024 * 1024
const GMC = document.body.dataset.gmc ?? ''
const SHOP = document.body.dataset.shop ?? ''
const apply = document.querySelector<HTMLFormElement>('[data-apply]')
if (apply && GMC && SHOP) start(apply)

interface Shot { id: string | null, tile: HTMLElement }
interface Shots { list: Shot[], max: number, box: HTMLElement }

async function ask<T>(path: string, body: FormData | object): Promise<{ data: T } | { error: string }> {
  try {
    const form = body instanceof FormData
    const res = await fetch(`${GMC}/api/public/shop/artists${path}?shop=${encodeURIComponent(SHOP)}`, { method: 'POST', body: form ? body : JSON.stringify(body), ...(form ? {} : { headers: { 'Content-Type': 'application/json' } }) })
    const out = (await res.json().catch(() => null)) as { data?: T | null, error?: string | null } | null
    return res.ok && out?.data ? { data: out.data } : { error: out?.error ?? 'Something went wrong. Please try again.' }
  } catch { return { error: 'That did not go through. Check your connection and try again.' } }
}

interface Ready { blob: Blob, width: number, height: number }
async function prepare(file: File): Promise<Ready | null> {
  try {
    const pic = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const { width, height } = pic
    const scale = Math.min(1, LONG_SIDE / Math.max(width, height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(width * scale)); canvas.height = Math.max(1, Math.round(height * scale))
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.fillStyle = 'white'; ctx.fillRect(0, 0, canvas.width, canvas.height) // a see-through PNG has no see-through as a JPG
    ctx.drawImage(pic, 0, 0, canvas.width, canvas.height)
    pic.close()
    for (const quality of [0.88, 0.75]) {
      const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', quality))
      if (blob && blob.size <= MAX_BYTES) return { blob, width, height }
    }
  } catch { /* not a picture this browser can open */ }
  return null
}

function start(form: HTMLFormElement): void {
  const need = <T extends HTMLElement>(root: ParentNode, sel: string): T => {
    const found = root.querySelector<T>(sel)
    if (!found) throw new Error(`the artists form is missing ${sel}`)
    return found
  }
  const pieces = Number(form.dataset.pieces) || 5, min = Number(form.dataset.min) || 3000
  const error = need(form, '[data-error]'), send = need<HTMLButtonElement>(form, '[data-send]')
  let sending = 0
  const shots: Record<'piece' | 'making', Shots> = {
    piece: { list: [], max: pieces, box: need(form, '[data-shots="piece"]') },
    making: { list: [], max: 1, box: need(form, '[data-shots="making"]') },
  }
  const say = (text: string): void => { error.textContent = text }

  for (const kind of ['piece', 'making'] as const) {
    const s = shots[kind], add = need(s.box, '[data-add]'), files = need<HTMLInputElement>(s.box, '[data-files]'), left = s.box.querySelector('[data-left]')
    const count = (): void => {
      add.hidden = s.list.length >= s.max
      if (left) left.textContent = s.list.length === 0 ? 'Add pieces' : `${s.max - s.list.length} to go`
    }
    const addOne = async (file: File): Promise<void> => {
      if (s.list.length >= s.max) return
      const tile = document.createElement('div'); tile.className = 'shot is-sending'
      const img = document.createElement('img'); img.alt = file.name
      const x = document.createElement('button'); x.type = 'button'; x.setAttribute('aria-label', `Remove ${file.name}`); x.textContent = '\u00d7'
      tile.append(img, x)
      const shot: Shot = { id: null, tile }
      const drop = (): void => { s.list = s.list.filter(o => o !== shot); tile.remove(); if (img.src) URL.revokeObjectURL(img.src); count() }
      x.addEventListener('click', drop)
      s.list.push(shot); add.before(tile); count()
      sending++
      const fail = (text: string): void => { sending--; drop(); say(text) }
      const pic = await prepare(file)
      if (!pic) { fail(`${file.name} could not be opened. Use a JPG or a PNG.`); return }
      if (kind === 'piece' && Math.max(pic.width, pic.height) < min) { fail(`${file.name} is ${pic.width} x ${pic.height} pixels. We need at least ${min.toLocaleString('en')} on the long side to print it.`); return }
      img.src = URL.createObjectURL(pic.blob)
      const data = new FormData()
      data.set('kind', kind); data.set('width', String(pic.width)); data.set('height', String(pic.height)); data.set('photo', pic.blob, 'photo.jpg')
      const r = await ask<{ id: string }>('/photo', data)
      if ('error' in r) { fail(r.error); return }
      sending--
      shot.id = r.data.id
      tile.classList.remove('is-sending')
    }
    // One after another, so five big pictures at once cannot fill a phone's memory.
    let line = Promise.resolve()
    const take = (list: FileList | null | undefined): void => {
      say('')
      const all = Array.from(list ?? []), room = s.max - s.list.length
      if (all.length > room) say(kind === 'piece' ? `Just ${s.max}, so pick your best.` : 'One is enough.')
      for (const f of all.slice(0, Math.max(0, room))) line = line.then(() => addOne(f))
    }
    files.addEventListener('change', () => { take(files.files); files.value = '' })
    s.box.addEventListener('dragover', (e) => { e.preventDefault(); s.box.classList.add('is-over') })
    s.box.addEventListener('dragleave', () => s.box.classList.remove('is-over'))
    s.box.addEventListener('drop', (e) => { e.preventDefault(); s.box.classList.remove('is-over'); take(e.dataTransfer?.files) })
  }

  const field = (name: string): HTMLInputElement => need<HTMLInputElement>(form, `[name="${name}"]`)
  const value = (name: string): string => field(name).value.trim()
  // The first thing still missing, and where it is.
  const missing = (links: string[], following: string | undefined): { text: string, at: HTMLElement } | null => {
    const at = (name: string, text: string) => ({ text, at: field(name) as HTMLElement })
    if (!value('name')) return at('name', 'Tell us the name you make art under.')
    if (!field('email').checkValidity() || !value('email')) return at('email', 'Enter your email address.')
    if (!value('country')) return at('country', 'Tell us which country you are in.')
    if (links.length === 0) return at('link', 'Add at least one link to your work or your socials.')
    if (!following) return at('following', 'Choose how many people follow you.')
    if (value('about').length < 50) return at('about', 'Tell us a bit more about you and your art. A few sentences.')
    if (sending > 0) return { text: 'Your pictures are still uploading. Give them a moment.', at: send }
    if (shots.piece.list.length < pieces) return { text: `Add ${pieces} pieces of your art. ${shots.piece.list.length === 0 ? '' : `${pieces - shots.piece.list.length} to go.`}`.trim(), at: need(shots.piece.box, '[data-files]') }
    if (shots.making.list.length === 0) return { text: 'Add one picture of your art being made.', at: need(shots.making.box, '[data-files]') }
    if (!field('own_work').checked) return at('own_work', 'Please confirm that it is all your own work.')
    return null
  }

  form.addEventListener('input', () => say(''))
  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    const links = Array.from(form.querySelectorAll<HTMLInputElement>('[name="link"]')).map(i => i.value.trim()).filter(Boolean)
    const following = form.querySelector<HTMLInputElement>('[name="following"]:checked')?.value
    const gap = missing(links, following)
    say(gap?.text ?? '')
    if (gap) { gap.at.focus(); return }
    send.disabled = true; send.textContent = 'Sending...'
    const r = await ask<{ received: true }>('', {
      name: value('name'), email: value('email'), country: value('country'), links, following, about: value('about'),
      pieces: shots.piece.list.map(s => s.id), making: shots.making.list[0]?.id ?? null, own_work: true, website: value('website'),
    })
    send.disabled = false; send.textContent = 'Send it'
    if ('error' in r) { say(r.error); return }
    const done = need(document, '[data-done]')
    need(done, '[data-done-text]').textContent = `Thanks for showing us your work. A person will look at it properly, so give us a few days. We will email ${value('email')} either way.`
    need(document, '#apply-h').textContent = 'Got it.'
    form.hidden = true; done.hidden = false; done.focus({ preventScroll: true })
    need(document, '#apply').scrollIntoView({ block: 'start' })
  })
}

export {}
