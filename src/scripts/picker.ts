import './quick-add'
import './dock'
import './filter'
import { frontPlayer } from './front-card'
import { nudger } from './nudge'

// The art picker (src/components/ArtPicker.astro): flow through the art. The Collection filter above the cards (scripts/filter.ts) narrows it, and the Product filter picks what it is shown on.
// The page is complete without this. Here we only place what the server already drew, and turn the ring.

const root = document.querySelector<HTMLElement>('[data-picker]')
if (root) start(root)

function start(root: HTMLElement): void {
  const flow = root.querySelector<HTMLElement>('[data-flow]')
  const empty = root.querySelector<HTMLElement>('[data-empty]')
  if (!flow) return
  const slides = Array.from(flow.querySelectorAll<HTMLElement>('.slide'))
  const box = document.querySelector<HTMLDialogElement>('[data-lb]')
  const boxImg = box?.querySelector<HTMLImageElement>('img') ?? null
  const reach = 3 // how many slides each side of the middle are drawn: the middle one and three each side, seven in all
  const kinds = Array.from(root.querySelectorAll<HTMLButtonElement>('.pick-kind button'))
  const note = root.querySelector<HTMLElement>('[data-note]')
  const bar = document.querySelector<HTMLElement>('[data-shopbar]')
  let chosen = (bar?.dataset.sel ?? '').split(' ').filter(Boolean) // the branches chosen in the filter (one for each of its trees): only art filed in all of them is in the ring
  let kind = '' // what the art is shown on: nothing (the art itself), or a product type. It stays as you swipe.
  // The front card (src/components/FrontCard.astro) is the first card, when there is one. It is not art: a product cannot be shown on it, and the full screen view passes it by.
  const front = slides.find(s => s.dataset.front !== undefined) ?? null
  const player = front ? frontPlayer(front) : null
  let list: HTMLElement[] = []
  let at = 0

  const sceneOf = (s: HTMLElement, k: string): HTMLImageElement | null => (k ? s.querySelector<HTMLImageElement>(`.scene[data-kind="${k}"]`) : null)

  const placesOf = (s: HTMLElement): string[] => (s.dataset.places ?? '').split(' ').filter(Boolean)
  const inCollection = (s: HTMLElement): boolean => chosen.every(c => placesOf(s).some(p => p === c || p.startsWith(c + '/')))

  // The art in the ring: everything, or only the art that is in every chosen branch.
  function show(): void {
    for (const s of slides) { s.hidden = !inCollection(s); if (s.hidden) s.classList.remove('is-mid') } // a hidden tile must not stay the middle one: the cart button looks for it
    list = slides.filter(s => !s.hidden)
    at = Math.min(at, Math.max(list.length - 1, 0))
    if (empty) empty.hidden = list.length > 0
    place()
  }

  // Only the middle tile shows the product picture; every other tile stays as the art. A tile turns over when its face changes.
  function face(s: HTMLElement, want: HTMLImageElement | null): void {
    if (s === front) return
    const now = s.querySelector<HTMLImageElement>('.scene:not([hidden])')
    if (now === want) return
    s.querySelector<HTMLElement>('.art')!.hidden = !!want
    s.querySelectorAll<HTMLImageElement>('.scene').forEach(i => { i.hidden = i !== want })
    s.classList.remove('flip'); void s.offsetWidth; s.classList.add('flip')
    window.setTimeout(() => s.classList.remove('flip'), 700)
  }

  // Put every slide where it belongs, measured from the middle one. The look itself (angle, size, fade) is in picker.css.
  function place(): void {
    const n = list.length
    const wrap = n >= 7 // with enough art for all seven to be different, the flow goes round like a ring
    list.forEach((s, i) => {
      let d = i - at
      if (wrap) { if (d > n / 2) d -= n; else if (d <= -n / 2) d += n }
      const a = Math.abs(d)
      s.style.setProperty('--d', String(d))
      s.style.setProperty('--ad', String(a))
      s.style.setProperty('--sg', String(Math.sign(d)))
      s.classList.toggle('is-mid', d === 0)
      s.classList.toggle('is-far', a > reach)
      s.setAttribute('aria-hidden', String(d !== 0))
      if (s === front) s.querySelector<HTMLElement>('.front-in')!.inert = d !== 0 // its button cannot be reached while the card is to one side, but a tap still brings the card back
      if (a <= reach + 1) s.querySelectorAll<HTMLImageElement>('.art[loading="lazy"]').forEach((i) => { i.loading = 'eager' })
      const buy = s.querySelector<HTMLElement>('.slide-buy')
      const go = buy?.querySelector<HTMLAnchorElement>('.slide-go')
      const scene = sceneOf(s, kind)
      if (buy && go) {
        buy.hidden = !(d === 0 && scene)
        if (d === 0 && scene) { go.href = scene.dataset.href ?? '#'; go.setAttribute('aria-label', `${scene.dataset.title ?? ''}: buy now`) }
      }
      face(s, d === 0 ? scene : null)
    })
    // Under the front card the row shows the first artwork, which is where a tap on it goes.
    const mid = list[at] === front ? list[at + 1] : list[at]
    for (const b of kinds) {
      const k = b.dataset.kind ?? ''
      const img = b.querySelector<HTMLImageElement>('img')
      const own = mid ? (k ? sceneOf(mid, k) : mid.querySelector<HTMLImageElement>('.art')) : null
      if (img && own && img.src !== own.src) { img.src = own.src; img.style.objectPosition = own.style.objectPosition }
      b.classList.toggle('is-off', !!k && !!mid && !own)
    }
    if (note) {
      const label = kinds.find(b => (b.dataset.kind ?? '') === kind)?.querySelector('.k-name')?.textContent ?? ''
      note.textContent = kind && mid && !sceneOf(mid, kind) ? `Not available as ${label}` : ''
    }
    window.dispatchEvent(new CustomEvent('fd:pickchange'))
  }

  // Choose what the middle tile is shown on, or back to the art. The chosen product stays as you swipe.
  async function chooseKind(k: string): Promise<void> {
    if (k === kind) return
    kind = k
    leaveFront()
    for (const b of kinds) b.setAttribute('aria-pressed', String((b.dataset.kind ?? '') === kind))
    const scenes = k ? slides.flatMap(s => { const i = sceneOf(s, k); return i ? [i] : [] }) : []
    // Load the pictures first so the turn-over never shows a blank.
    await Promise.race([Promise.all(scenes.map(i => i.decode().catch(() => undefined))), new Promise(r => window.setTimeout(r, 1500))])
    if (kind !== k) return
    place()
  }

  // Full screen view of the art in the middle. Arrows and the keys move along without closing it.
  function showBox(): void {
    const img = list[at] === front ? null : list[at]?.querySelector<HTMLImageElement>('.pic img:not([hidden])')
    if (boxImg && img) boxImg.src = img.currentSrc || img.src
  }
  function openBox(): void {
    if (!box || list.length === 0 || list[at] === front || typeof box.showModal !== 'function') return
    showBox()
    box.showModal()
  }
  if (box) {
    box.querySelectorAll<HTMLElement>('[data-lb-close]').forEach(b => b.addEventListener('click', () => box.close()))
    const turn = (by: number): void => { move(at + by); if (list[at] === front) move(at + by); showBox() }
    box.querySelectorAll<HTMLElement>('[data-lb-dir]').forEach(b => b.addEventListener('click', () => turn(Number(b.dataset.lbDir))))
    box.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') turn(1)
      if (e.key === 'ArrowLeft') turn(-1)
    })
    box.addEventListener('click', (e) => { if (e.target === box) box.close() })
  }

  function move(to: number): void {
    const n = list.length
    if (n === 0) return
    const next = n >= 7 ? ((to % n) + n) % n : Math.max(0, Math.min(n - 1, to))
    if (next === at) return
    at = next
    player?.finish()
    place()
  }

  // From the front card to the first artwork.
  function leaveFront(): void { if (front && list[at] === front) { move(at + 1); nudge.again() } }

  // Choosing a product here sets the Product filter too (the art alone means all products), so the row and the filter agree.
  kinds.forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.kind ?? ''
    leaveFront()
    void chooseKind(k)
    window.dispatchEvent(new CustomEvent('fd:kind', { detail: { kind: k } }))
  }))
  // The filter above the cards: a new choice of branches narrows the art, a product turns the middle tile to it (a product the row does not have leaves it as it is).
  window.addEventListener('fd:filter', (e) => {
    const d = (e as CustomEvent<{ sel: string[], t: string }>).detail
    if (d.sel.join(' ') !== chosen.join(' ')) { chosen = d.sel; at = 0; show() }
    if (kinds.some(b => (b.dataset.kind ?? '') === d.t)) void chooseKind(d.t)
  })
  root.querySelectorAll<HTMLButtonElement>('[data-dir]').forEach(b => b.addEventListener('click', () => { nudge.used(); move(at + Number(b.dataset.dir)) }))
  flow.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); nudge.used(); move(at + 1) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); nudge.used(); move(at - 1) }
  })

  // Drag or swipe: every slide's width of travel moves one along. A tap on a side slide brings it to the middle; a tap on the middle one opens it.
  let startX = 0
  let lastX = 0
  let stepped = false
  let dragging = false
  let moved = false
  let down = false
  // Shows a newcomer that the carousel moves, until they have moved it.
  const nudge = nudger(flow, () => !down && list.length > 1)
  const stepPx = (): number => Math.max(48, (list[0]?.offsetWidth ?? 240) * 0.45)
  flow.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('.flow-arrow')) return
    down = true; dragging = false; moved = false; stepped = false; startX = lastX = e.clientX
  })
  flow.addEventListener('pointermove', (e) => {
    if (!down) return
    if (!dragging && Math.abs(e.clientX - startX) > 8) {
      dragging = true; moved = true; nudge.used()
      try { flow.setPointerCapture(e.pointerId) } catch { /* the swipe still works without it */ }
    }
    if (!dragging) return
    const dx = e.clientX - lastX
    if (Math.abs(dx) >= stepPx()) { move(at + (dx < 0 ? 1 : -1)); lastX = e.clientX; stepped = true }
  })
  const end = (): void => { down = false; dragging = false }
  // A short flick is one step too. Without this only a long swipe would move the art.
  const lift = (e: PointerEvent): void => {
    const dx = e.clientX - startX
    if (dragging && !stepped && Math.abs(dx) >= 24) move(at + (dx < 0 ? 1 : -1))
    end()
  }
  // Once a finger is moving the art sideways the page stays still, however it wanders up or down.
  flow.addEventListener('touchmove', (e) => { if (dragging && e.cancelable) e.preventDefault() }, { passive: false })
  flow.addEventListener('dragstart', (e) => e.preventDefault())
  flow.addEventListener('pointerup', lift)
  flow.addEventListener('pointercancel', end)
  flow.addEventListener('click', (e) => {
    if ((e.target as HTMLElement).closest('.slide-buy, .slide-sheet')) return
    const slide = (e.target as HTMLElement).closest<HTMLElement>('.slide')
    if (moved) { e.preventDefault(); moved = false; return }
    if (!slide) return
    // The whole front card works as its button. A tap during the show goes to the end of it, and the button with no address brings up the art.
    if (slide === front && list[at] === front) {
      const go = front.querySelector<HTMLAnchorElement>('[data-front-go]')
      const onGo = !!go && go.contains(e.target as Node)
      if (player?.playing()) { e.preventDefault(); player.finish(); return }
      if (!onGo) { if (go) go.click(); else leaveFront(); return }
      if (go.dataset.frontGo === 'art') { e.preventDefault(); leaveFront() }
      return
    }
    const i = list.indexOf(slide)
    if (i === at) openBox()
    else if (i >= 0) { nudge.used(); move(i) }
  })
  show()
  intro()
  const first = bar?.dataset.t ?? ''
  if (first !== '' && kinds.some(b => (b.dataset.kind ?? '') === first)) void chooseKind(first)

  // On load the art comes in round a ring, turning, then settles into the flow and each tile grows to its place.
  function intro(): void {
    const n = list.length
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (calm || n < 3 || !flow) { player?.play(); nudge.start(); return }
    const w = list[0].offsetWidth || 240
    const r = Math.min(w * 3.2, Math.max(w * 0.9, (w * 0.62) / (2 * Math.tan(Math.PI / n))))
    flow.style.setProperty('--r', `${r}px`)
    flow.style.setProperty('--per', `${360 / n}deg`)
    list.forEach((s, i) => s.style.setProperty('--i', String(i)))
    flow.style.setProperty('--spin', '540deg')
    flow.style.setProperty('--grow', '.04')
    flow.classList.add('intro')
    const t0 = performance.now()
    const run = 1700
    const tick = (now: number): void => {
      const t = Math.min(1, (now - t0) / run)
      const eased = 1 - Math.pow(1 - t, 3)
      flow!.style.setProperty('--spin', `${540 * (1 - eased)}deg`)
      // The tiles start tiny and grow to the ring's size over the first part of the spin, so they rise out of the page while turning.
      const up = 1 - Math.pow(1 - Math.min(1, t / 0.8), 2)
      flow!.style.setProperty('--grow', String(0.04 + (0.5 - 0.04) * up))
      if (t < 1) { requestAnimationFrame(tick); return }
      flow!.style.removeProperty('--grow')
      flow!.classList.add('settle')
      flow!.classList.remove('intro')
      const plays = front !== null && list[at] === front
      if (plays) window.setTimeout(() => player?.play(), 350)
      window.setTimeout(() => nudge.start(), plays ? 2600 : 600) // after the front card's show
      window.setTimeout(() => flow!.classList.remove('settle'), 1100)
    }
    requestAnimationFrame(tick)
  }
}
