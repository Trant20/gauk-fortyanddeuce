// The art picker (src/components/ArtPicker.astro): choose what the art is printed on, narrow it to a collection, and move along the art.
// The page is complete without this. Here we only show and hide what the server already drew.

const root = document.querySelector<HTMLElement>('[data-picker]')
if (root) start(root)

function start(root: HTMLElement): void {
  const row = root.querySelector<HTMLElement>('[data-row]')
  const count = root.querySelector<HTMLElement>('[data-count]')
  const empty = root.querySelector<HTMLElement>('[data-empty]')
  if (!row) return
  const slides = Array.from(row.querySelectorAll<HTMLElement>('.slide'))
  const chips = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-chip]'))
  const types = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-type-pick]'))
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)')
  let type = root.dataset.type ?? ''
  let chip = ''

  const placesOf = (s: HTMLElement): string[] => (s.dataset.places ?? '').split(' ').filter(Boolean)
  const inChip = (s: HTMLElement): boolean => chip === '' || placesOf(s).some(p => p === chip || p.startsWith(chip + '/'))
  const visible = (): HTMLElement[] => slides.filter(s => !s.hidden)

  function apply(): void {
    for (const s of slides) {
      const variants = Array.from(s.querySelectorAll<HTMLElement>('.pv'))
      const mine = variants.find(v => v.dataset.type === type)
      s.hidden = !mine || !inChip(s)
      for (const v of variants) v.hidden = v !== mine
    }
    for (const b of chips) b.setAttribute('aria-pressed', String(b.dataset.chip === chip))
    for (const b of types) b.setAttribute('aria-pressed', String(b.dataset.typePick === type))
    row.scrollTo({ left: 0 })
    if (empty) empty.hidden = visible().length > 0
    show()
  }

  // Which art is in the middle of the row now.
  function show(): void {
    const list = visible()
    if (!count) return
    if (list.length === 0) { count.textContent = ''; return }
    const mid = row.scrollLeft + row.clientWidth / 2
    let best = 0
    list.forEach((s, i) => { if (Math.abs(s.offsetLeft + s.offsetWidth / 2 - mid) < Math.abs(list[best].offsetLeft + list[best].offsetWidth / 2 - mid)) best = i })
    count.textContent = `${best + 1} of ${list.length}`
  }

  function step(dir: number): void {
    const first = visible()[0]
    if (!first) return
    const gap = parseFloat(getComputedStyle(row).columnGap) || 0
    row.scrollBy({ left: dir * (first.offsetWidth + gap), behavior: reduce.matches ? 'auto' : 'smooth' })
  }

  chips.forEach(b => b.addEventListener('click', () => { chip = b.dataset.chip ?? ''; apply() }))
  types.forEach(b => b.addEventListener('click', () => { type = b.dataset.typePick ?? type; apply() }))
  root.querySelectorAll<HTMLButtonElement>('[data-dir]').forEach(b => b.addEventListener('click', () => step(Number(b.dataset.dir))))
  row.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); step(1) }
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1) }
  })
  let queued = 0
  row.addEventListener('scroll', () => {
    if (queued) return
    queued = requestAnimationFrame(() => { queued = 0; show() })
  }, { passive: true })
  window.addEventListener('resize', show)
  apply()
}
