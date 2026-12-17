// The art picker (src/components/ArtPicker.astro): choose what the art is printed on, narrow it to a collection, and flow through the art.
// The page is complete without this. Here we only place what the server already drew, and swap the details under the middle one.

import { money } from '../lib/format'

const root = document.querySelector<HTMLElement>('[data-picker]')
if (root) start(root)

function start(root: HTMLElement): void {
  const flow = root.querySelector<HTMLElement>('[data-flow]')
  const title = root.querySelector<HTMLElement>('[data-info-title]')
  const price = root.querySelector<HTMLElement>('[data-info-from]')
  const go = root.querySelector<HTMLAnchorElement>('[data-go]')
  const count = root.querySelector<HTMLElement>('[data-count]')
  const empty = root.querySelector<HTMLElement>('[data-empty]')
  const info = root.querySelector<HTMLElement>('[data-info]')
  if (!flow || !title || !price || !go) return
  const slides = Array.from(flow.querySelectorAll<HTMLElement>('.slide'))
  const chips = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-chip]'))
  const types = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-type-pick]'))
  const reach = 2 // how many slides each side of the middle are drawn
  let type = root.dataset.type ?? ''
  let chip = ''
  let list: HTMLElement[] = []
  let at = 0

  const placesOf = (s: HTMLElement): string[] => (s.dataset.places ?? '').split(' ').filter(Boolean)
  const inChip = (s: HTMLElement): boolean => chip === '' || placesOf(s).some(p => p === chip || p.startsWith(chip + '/'))
  const variantOf = (s: HTMLElement): HTMLElement | null => s.querySelector<HTMLElement>('.pv:not([hidden])')

  function filter(): void {
    for (const s of slides) {
      const variants = Array.from(s.querySelectorAll<HTMLElement>('.pv'))
      const mine = variants.find(v => v.dataset.type === type)
      s.hidden = !mine || !inChip(s)
      for (const v of variants) v.hidden = v !== mine
    }
    for (const b of chips) b.setAttribute('aria-pressed', String(b.dataset.chip === chip))
    for (const b of types) b.setAttribute('aria-pressed', String(b.dataset.typePick === type))
    list = slides.filter(s => !s.hidden)
    at = Math.min(at, Math.max(list.length - 1, 0))
    if (empty) empty.hidden = list.length > 0
    if (info) info.hidden = list.length === 0
    place()
  }

  // Put every slide where it belongs, measured from the middle one. The look itself (angle, size, fade) is in picker.css.
  function place(): void {
    const n = list.length
    const wrap = n >= 5 // with enough art the flow goes round, like a ring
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
      const link = s.querySelector<HTMLAnchorElement>('.pv:not([hidden]) .pic')
      if (link) link.tabIndex = d === 0 ? 0 : -1
    })
    const mid = list[at] ? variantOf(list[at]) : null
    if (!mid) { title!.textContent = ''; return }
    title!.textContent = mid.dataset.title ?? ''
    price!.textContent = mid.dataset.price ?? ''
    price!.dataset.from = mid.dataset.pvFrom ?? '{}' // the shop's market switch rewrites the price from this
    const chosen = document.querySelector<HTMLSelectElement>('[data-market-select]')?.value
    try {
      const p = chosen ? (JSON.parse(mid.dataset.pvFrom ?? '{}') as Record<string, { currency: string, price_minor: number }>)[chosen] : null
      if (p) price!.textContent = `From ${money(p.price_minor, p.currency)}`
    } catch { /* keep the price as drawn */ }
    go!.href = mid.dataset.href ?? '#'
    go!.setAttribute('aria-label', `${mid.dataset.title ?? ''}: see the product`)
    if (count) count.textContent = `${at + 1} of ${list.length}`
  }

  function move(to: number): void {
    const n = list.length
    if (n === 0) return
    const next = n >= 5 ? ((to % n) + n) % n : Math.max(0, Math.min(n - 1, to))
    if (next === at) return
    at = next
    place()
  }

  chips.forEach(b => b.addEventListener('click', () => { chip = b.dataset.chip ?? ''; at = 0; filter() }))
  types.forEach(b => b.addEventListener('click', () => { type = b.dataset.typePick ?? type; filter() }))
  root.querySelectorAll<HTMLButtonElement>('[data-dir]').forEach(b => b.addEventListener('click', () => move(at + Number(b.dataset.dir))))
  flow.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); move(at + 1) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); move(at - 1) }
  })

  // Drag or swipe: every slide's width of travel moves one along. A tap on a side slide brings it to the middle; a tap on the middle one opens it.
  let startX = 0
  let lastX = 0
  let dragging = false
  let moved = false
  let down = false
  const stepPx = (): number => Math.max(48, (list[0]?.offsetWidth ?? 240) * 0.45)
  flow.addEventListener('pointerdown', (e) => {
    if ((e.target as HTMLElement).closest('.flow-arrow')) return
    down = true; dragging = false; moved = false; startX = lastX = e.clientX
  })
  flow.addEventListener('pointermove', (e) => {
    if (!down) return
    if (!dragging && Math.abs(e.clientX - startX) > 8) {
      dragging = true; moved = true
      try { flow.setPointerCapture(e.pointerId) } catch { /* the swipe still works without it */ }
    }
    if (!dragging) return
    const dx = e.clientX - lastX
    if (Math.abs(dx) >= stepPx()) { move(at + (dx < 0 ? 1 : -1)); lastX = e.clientX }
  })
  const end = (): void => { down = false; dragging = false }
  flow.addEventListener('dragstart', (e) => e.preventDefault())
  flow.addEventListener('pointerup', end)
  flow.addEventListener('pointercancel', end)
  flow.addEventListener('click', (e) => {
    const slide = (e.target as HTMLElement).closest<HTMLElement>('.slide')
    if (moved) { e.preventDefault(); moved = false; return }
    if (!slide) return
    const i = list.indexOf(slide)
    if (i >= 0 && i !== at) { e.preventDefault(); move(i) }
  })
  filter()
  intro()

  // On load the art comes in round a ring, turning, then settles into the flow and each tile grows to its place.
  function intro(): void {
    const n = list.length
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (calm || n < 3 || !flow) return
    const w = list[0].offsetWidth || 240
    const r = Math.min(w * 3.2, Math.max(w * 0.9, (w * 0.62) / (2 * Math.tan(Math.PI / n))))
    flow.style.setProperty('--r', `${r}px`)
    flow.style.setProperty('--per', `${360 / n}deg`)
    list.forEach((s, i) => s.style.setProperty('--i', String(i)))
    flow.style.setProperty('--spin', '540deg')
    flow.classList.add('intro')
    const t0 = performance.now()
    const run = 1700
    const tick = (now: number): void => {
      const t = Math.min(1, (now - t0) / run)
      const eased = 1 - Math.pow(1 - t, 3)
      flow!.style.setProperty('--spin', `${540 * (1 - eased)}deg`)
      if (t < 1) { requestAnimationFrame(tick); return }
      flow!.classList.add('settle')
      flow!.classList.remove('intro')
      window.setTimeout(() => flow!.classList.remove('settle'), 1100)
    }
    requestAnimationFrame(tick)
  }
}
