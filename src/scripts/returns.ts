// Reporting a problem with an order (src/pages/shipping-returns.astro). First the order is found by its number and email, then the customer says what is wrong and
// adds photos. GMC checks everything again. Photos are made smaller here first, which also drops where they were taken, and each one is sent as soon as it is added.

interface Item { id: string, title: string, option: string, image: string | null, quantity: number }
interface Found { items: Item[], closed: string | null, waiting: { number: number, item_id: string | null } | null }
interface Photo { key: string | null, tile: HTMLElement }

const root = document.querySelector<HTMLElement>('[data-report]')
const GMC = document.body.dataset.gmc ?? ''
const SHOP = document.body.dataset.shop ?? ''
if (root && GMC && SHOP) start(root)

const LONG_SIDE = 2000
const MAX_BYTES = 4 * 1024 * 1024
const OFFLINE = 'That did not go through. Check your connection and try again.'

async function ask<T>(path: string, body: BodyInit, json: boolean): Promise<{ data: T } | { error: string }> {
  try {
    const res = await fetch(`${GMC}/api/public/shop/claims${path}?shop=${encodeURIComponent(SHOP)}`, { method: 'POST', body, ...(json ? { headers: { 'Content-Type': 'application/json' } } : {}) })
    const out = (await res.json().catch(() => null)) as { data?: T | null, error?: string | null } | null
    return res.ok && out?.data ? { data: out.data } : { error: out?.error ?? 'Something went wrong. Please try again.' }
  } catch { return { error: OFFLINE } }
}

// A phone photo is often 5 to 10 MB. This keeps plenty of detail for a print problem and takes a second to send. One the browser cannot open goes as it is, if small enough.
async function smaller(file: File): Promise<Blob | null> {
  try {
    const pic = await createImageBitmap(file, { imageOrientation: 'from-image' })
    const scale = Math.min(1, LONG_SIDE / Math.max(pic.width, pic.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(pic.width * scale); canvas.height = Math.round(pic.height * scale)
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('no canvas')
    ctx.fillStyle = 'white'; ctx.fillRect(0, 0, canvas.width, canvas.height) // a see-through PNG has no see-through as a JPG
    ctx.drawImage(pic, 0, 0, canvas.width, canvas.height)
    pic.close()
    const out = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', 0.86))
    if (out && out.size <= MAX_BYTES) return out
  } catch { /* not a picture this browser can open */ }
  return file.size <= MAX_BYTES ? file : null
}

function start(root: HTMLElement): void {
  const need = <T extends HTMLElement>(sel: string): T => {
    const found = root.querySelector<T>(sel)
    if (!found) throw new Error(`returns markup is missing ${sel}`)
    return found
  }
  const find = need<HTMLFormElement>('[data-find]'), tell = need<HTMLFormElement>('[data-tell]'), done = need('[data-done]')
  const findGo = need<HTMLButtonElement>('[data-find-go]'), tellGo = need<HTMLButtonElement>('[data-tell-go]')
  const findError = need('[data-find-error]'), tellError = need('[data-tell-error]')
  const itemsBox = need('[data-items]'), photosBox = need('[data-photos]'), add = need('[data-add]'), files = need<HTMLInputElement>('[data-files]')
  const max = Number(root.dataset.max) || 5
  let who = { order_number: '', email: '' }
  let waiting: Found['waiting'] = null
  let photos: Photo[] = []
  let sending = 0

  const field = (form: HTMLFormElement, name: string): string => (String(new FormData(form).get(name) ?? '')).trim()
  const busy = (b: HTMLButtonElement, on: boolean, text: string): void => { b.disabled = on; b.textContent = text }
  const show = (which: HTMLElement): void => { for (const e of [find, tell, done]) e.hidden = e !== which }

  function item(i: Item | null, checked: boolean): HTMLElement {
    const l = document.createElement('label'); l.className = 'report-item'
    const r = document.createElement('input'); r.type = 'radio'; r.name = 'item_id'; r.value = i?.id ?? ''; r.checked = checked
    const box = document.createElement('span'); box.className = 'report-item-in'
    if (i?.image) { const p = document.createElement('img'); p.src = i.image; p.alt = ''; p.width = 56; p.height = 56; box.append(p) }
    const words = document.createElement('span')
    const t = document.createElement('b'); t.textContent = i ? i.title : 'The whole order'; words.append(t)
    if (i?.option) { const o = document.createElement('small'); o.textContent = i.quantity > 1 ? `${i.option}, ${i.quantity} of them` : i.option; words.append(o) }
    box.append(words); l.append(r, box)
    return l
  }

  const photoNeeded = (): boolean => waiting !== null || tell.querySelector<HTMLInputElement>('[name="kind"]:checked')?.dataset.photo === '1'
  const note = (): void => { need('[data-photo-note]').textContent = photoNeeded() ? '(at least one)' : '(if you have any)'; add.hidden = photos.length >= max }

  find.addEventListener('submit', async (e) => {
    e.preventDefault()
    who = { order_number: field(find, 'order_number').replace(/^#\s*/, ''), email: field(find, 'email') }
    findError.textContent = ''
    busy(findGo, true, 'Looking…')
    const r = await ask<Found>('/order', JSON.stringify(who), true)
    busy(findGo, false, 'Find my order')
    if ('error' in r) { findError.textContent = r.error; return }
    if (r.data.closed) { findError.textContent = r.data.closed; return }
    waiting = r.data.waiting
    for (const p of photos) p.tile.remove()
    photos = []
    need('[data-tell-lead]').textContent = waiting ? `Order ${who.order_number}. We have your claim ${waiting.number} and asked for more photos. Add them here.` : `Found it. Order ${who.order_number}.`
    need('[data-items-wrap]').hidden = waiting !== null
    need('[data-kinds-wrap]').hidden = waiting !== null
    const one = r.data.items.length === 1
    itemsBox.replaceChildren(...r.data.items.map(i => item(i, one)), ...(one ? [] : [item(null, false)]))
    tellError.textContent = ''
    note(); show(tell)
    tell.scrollIntoView({ block: 'nearest' })
  })
  need('[data-back]').addEventListener('click', () => show(find))
  tell.addEventListener('change', (e) => { if ((e.target as HTMLInputElement).name === 'kind') note() })

  async function addPhoto(file: File): Promise<void> {
    if (photos.length >= max) { tellError.textContent = `You can add up to ${max} photos.`; return }
    const tile = document.createElement('div'); tile.className = 'report-photo is-sending'
    const img = document.createElement('img'); img.alt = 'Your photo'
    const x = document.createElement('button'); x.type = 'button'; x.setAttribute('aria-label', 'Remove this photo'); x.textContent = '\u00d7'
    tile.append(img, x)
    const photo: Photo = { key: null, tile }
    const drop = (): void => { photos = photos.filter(p => p !== photo); tile.remove(); if (img.src) URL.revokeObjectURL(img.src); note() }
    x.addEventListener('click', drop)
    photos.push(photo); photosBox.insertBefore(tile, add); note()
    sending++
    const body = await smaller(file)
    const fail = (text: string): void => { sending--; drop(); tellError.textContent = text }
    if (!body) { fail('That photo is too big or is not a photo we can open. Try a JPG.'); return }
    img.src = URL.createObjectURL(body)
    const form = new FormData(); form.set('order_number', who.order_number); form.set('email', who.email); form.set('photo', body, 'photo')
    const r = await ask<{ key: string }>('/photo', form, false)
    if ('error' in r) { fail(r.error); return }
    sending--
    photo.key = r.data.key
    tile.classList.remove('is-sending')
  }
  const take = (list: FileList | null | undefined): void => {
    tellError.textContent = ''
    for (const f of Array.from(list ?? [])) if (f.type.startsWith('image/') || /\.(heic|heif)$/i.test(f.name)) void addPhoto(f)
  }
  files.addEventListener('change', () => { take(files.files); files.value = '' })
  // On a computer photos can be dropped anywhere on the photo area.
  const zone = need('[data-photos-wrap]')
  zone.addEventListener('dragover', (e) => { e.preventDefault(); zone.classList.add('is-over') })
  zone.addEventListener('dragleave', () => zone.classList.remove('is-over'))
  zone.addEventListener('drop', (e) => { e.preventDefault(); zone.classList.remove('is-over'); take(e.dataTransfer?.files) })

  tell.addEventListener('submit', async (e) => {
    e.preventDefault()
    const chosen = tell.querySelector<HTMLInputElement>('[name="item_id"]:checked')
    const kind = waiting ? 'other' : tell.querySelector<HTMLInputElement>('[name="kind"]:checked')?.value ?? ''
    const problem = !waiting && !chosen ? 'Choose which item it is.'
      : kind === '' ? 'Choose what is wrong.'
        : field(tell, 'description').length < 10 ? 'Tell us a little more about it. A sentence is plenty.'
          : sending > 0 ? 'Your photos are still uploading. Give them a moment.'
            : photoNeeded() && photos.length === 0 ? 'Please add at least one photo, so we can get it sorted.' : ''
    tellError.textContent = problem
    if (problem) return
    busy(tellGo, true, 'Sending…')
    const r = await ask<{ number: number, added?: boolean }>('', JSON.stringify({
      ...who, item_id: waiting ? waiting.item_id : chosen?.value || null, kind, description: field(tell, 'description'), website: field(tell, 'website'),
      photo_keys: photos.flatMap(p => (p.key ? [p.key] : [])),
    }), true)
    busy(tellGo, false, 'Send it')
    if ('error' in r) { tellError.textContent = r.error; return }
    need('[data-done-title]').textContent = r.data.added ? 'Thanks. We have your photos.' : 'Got it. We\u2019re on it.'
    need('[data-done-text]').textContent = `Your claim number is ${r.data.number}. We will email ${who.email} as soon as we have looked at it.${kind === 'lost' ? '' : ' Hang on to the item until then, but you do not need to send it back.'}`
    show(done); done.focus({ preventScroll: true }); root.scrollIntoView({ block: 'start' })
  })

  // Arriving from one of our emails, the order number is already there.
  if (find.querySelector<HTMLInputElement>('[name="order_number"]')?.value) root.scrollIntoView({ block: 'start' })
}

export {}
