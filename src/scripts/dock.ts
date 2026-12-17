// The "see it on" row under the art carousel (src/components/ArtPicker.astro) behaves like a dock: the pictures near the middle of the row, or near the mouse, grow a little and shrink smoothly away from it.
// A long row scrolls with a finger swipe, or with the mouse wheel and drag. Choosing a product slides it to the middle.

const row = document.querySelector<HTMLElement>('.pick-kind')
if (row) start(row)

function start(row: HTMLElement): void {
  const buttons = [...row.querySelectorAll<HTMLButtonElement>('button')]
  if (buttons.length === 0) return
  let pointerX: number | null = null
  let frame = 0
  const reach = 110
  const grow = 0.3

  function paint(): void {
    frame = 0
    // Positions are measured without the growth (offsetLeft), so the growth cannot move the thing it is measured from.
    const focus = pointerX ?? row.scrollLeft + row.clientWidth / 2
    for (const b of buttons) {
      const d = Math.abs(b.offsetLeft + b.offsetWidth / 2 - focus) / reach
      const k = d >= 1 ? 0 : (1 + Math.cos(Math.PI * d)) / 2
      b.style.setProperty('--dock', (1 + grow * k).toFixed(3))
    }
  }
  const queue = (): void => { if (!frame) frame = requestAnimationFrame(paint) }

  row.addEventListener('scroll', queue, { passive: true })
  row.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return
    pointerX = e.clientX - row.getBoundingClientRect().left + row.scrollLeft
    queue()
  })
  row.addEventListener('pointerleave', () => { pointerX = null; queue() })
  window.addEventListener('resize', queue)
  row.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button')
    if (!b || !row.contains(b)) return
    row.scrollTo({ left: b.offsetLeft + b.offsetWidth / 2 - row.clientWidth / 2, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  })
  queue()
}
