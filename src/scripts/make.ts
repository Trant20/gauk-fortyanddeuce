import { $, ask, post, ready } from './ride-ask'
import { isToken, maker, readSetup, type Setup } from './maker'
import { tell } from './track'

// Make your own (src/pages/make-your-own.astro): a picture of theirs on a product. It goes to private storage once. From then on the page only holds a secret token for it. Putting it
// on things is in maker.ts.

interface Facts { width: number, height: number, clear: boolean, edge: string | null, light: number }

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
  const startBox = $('[data-start]'), work = $('[data-work]'), drop = $('[data-drop]'), file = $<HTMLInputElement>('[data-file]'), bar = $('[data-bar]'), startError = $('[data-start-error]')
  const m = maker(setup, { key: 'fd_make', first: 'wall' })
  let token = '', busy = false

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
    tell('photo_added'); busy = false
  }
  // Opens a picture we already have, by its token, set up as it was left if that was on this device.
  let openRun = 0   // starting again while something is still opening leaves the old one behind
  async function open(t: string): Promise<string | null> {
    const mine = ++openRun, r = await ask<Facts>('/ready', { token: t })
    if (mine !== openRun) return null
    if ('error' in r) { if (r.status === 404) m.forget(); return r.error }
    if (r.data.width === 0) { m.forget(); return 'Words have moved to Word art. Set yours again there.' }
    const img = await post('/photo', { token: t }).then(x => (x.ok ? x.blob() : null)).catch(() => null)
    if (mine !== openRun) return null
    if (!img) return 'Your picture could not be shown. Please try again.'
    const was = m.kept()
    token = t; startBox.hidden = true; work.hidden = false
    m.show(t, { width: r.data.width, ratio: r.data.width / r.data.height, small: null, clear: r.data.clear, edge: r.data.edge, light: r.data.light }, URL.createObjectURL(img), was?.token === t ? was : null)
    window.scrollTo({ top: 0 })
    return null
  }

  file.addEventListener('change', () => { const f = file.files?.[0]; file.value = ''; if (f) void take(f) })
  for (const e of ['dragenter', 'dragover']) drop.addEventListener(e, (ev) => { ev.preventDefault(); drop.classList.add('is-over') })
  for (const e of ['dragleave', 'drop']) drop.addEventListener(e, () => drop.classList.remove('is-over'))
  drop.addEventListener('drop', (e) => { e.preventDefault(); const f = (e as DragEvent).dataTransfer?.files[0]; if (f) void take(f) })
  $('[data-again]').addEventListener('click', () => { openRun++; busy = false; m.forget(); token = ''; work.hidden = true; startBox.hidden = false; idle(); window.scrollTo({ top: 0 }); file.focus({ preventScroll: true }) })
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
  const back = isToken(asked) ? asked : m.kept()?.token ?? ''
  if (back) { busy = true; say('Opening your picture', '', 1); void open(back).then((wrong) => { busy = false; if (wrong) { idle(); startError.textContent = wrong } }) }
}

const setup = readSetup()
if (setup && ready && document.querySelector('[data-drop]')) start(setup)
