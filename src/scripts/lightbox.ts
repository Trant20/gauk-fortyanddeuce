// A full screen viewer for the product pictures, built on the browser's own dialog so the page behind is locked, Escape closes it and
// focus goes back to the button that opened it. Left and right arrows, the side buttons and a swipe all move between pictures.
// The artwork is drawn on a canvas with the right click blocked, the same as in the hero, so it is no easier to save here than there.

export interface Slide { url: string, alt: string, art?: boolean, onLight?: boolean }

export interface Viewer {
  // Opens on slide `start`. onClose gets the slide that was showing when the viewer closed.
  open: (slides: Slide[], start: number, onClose?: (index: number) => void) => void
}

const SWIPE = 50

export function lightbox(): Viewer | null {
  const dlg = document.querySelector<HTMLDialogElement>('[data-lightbox]')
  if (!dlg || typeof dlg.showModal !== 'function') return null
  const img = dlg.querySelector<HTMLImageElement>('[data-lb-img]')
  const canvas = dlg.querySelector<HTMLCanvasElement>('[data-lb-canvas]')
  const count = dlg.querySelector<HTMLElement>('[data-lb-count]')
  const prev = dlg.querySelector<HTMLButtonElement>('[data-lb-prev]')
  const next = dlg.querySelector<HTMLButtonElement>('[data-lb-next]')
  const stage = dlg.querySelector<HTMLElement>('[data-lb-stage]')
  if (!img || !canvas || !count || !prev || !next || !stage) return null

  let slides: Slide[] = []
  let at = 0
  let done: ((index: number) => void) | undefined
  let token = 0
  let down: { x: number, id: number } | null = null
  let swiped = false   // a swipe that ends on the empty space must not count as a click that closes the viewer

  function show(): void {
    const slide = slides[at]
    if (!slide) return
    const mine = ++token
    count!.textContent = slides.length > 1 ? `${at + 1} of ${slides.length}` : ''
    prev!.hidden = next!.hidden = slides.length < 2
    if (slide.art) {
      img!.hidden = true; img!.removeAttribute('src')
      canvas!.hidden = false
      canvas!.classList.toggle('make-white', slide.onLight === true)
      canvas!.setAttribute('aria-label', slide.alt)
      const pic = new Image()
      pic.onload = () => {
        if (mine !== token) return
        canvas!.width = pic.naturalWidth; canvas!.height = pic.naturalHeight
        canvas!.getContext('2d')?.drawImage(pic, 0, 0)
      }
      pic.src = slide.url
    } else {
      canvas!.hidden = true
      img!.hidden = false
      img!.alt = slide.alt
      img!.src = slide.url
    }
    // The pictures either side are fetched ahead so a step shows at once.
    for (const d of [-1, 1]) {
      const n = slides[(at + d + slides.length) % slides.length]
      if (n && !n.art) new Image().src = n.url
    }
  }

  function step(by: number): void {
    if (slides.length < 2) return
    at = (at + by + slides.length) % slides.length
    show()
  }

  prev.addEventListener('click', () => step(-1))
  next.addEventListener('click', () => step(1))
  dlg.querySelector('[data-lb-close]')?.addEventListener('click', () => dlg.close())
  // A click on the empty space round the picture closes it; a click on the picture itself does not.
  stage.addEventListener('click', (e) => { if (swiped) { swiped = false; return } if (e.target === stage) dlg.close() })
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close() })
  dlg.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1) }
    else if (e.key === 'ArrowRight') { e.preventDefault(); step(1) }
  })
  stage.addEventListener('pointerdown', (e) => { swiped = false; down = e.isPrimary ? { x: e.clientX, id: e.pointerId } : null })
  stage.addEventListener('pointercancel', () => { down = null })
  stage.addEventListener('pointerup', (e) => {
    const start = down
    down = null
    if (!start || start.id !== e.pointerId) return
    const dx = e.clientX - start.x
    if (Math.abs(dx) >= SWIPE) { swiped = true; step(dx < 0 ? 1 : -1) }
  })
  canvas.addEventListener('contextmenu', e => e.preventDefault())
  canvas.addEventListener('dragstart', e => e.preventDefault())
  dlg.addEventListener('close', () => {
    token++
    const cb = done
    done = undefined
    img.removeAttribute('src')
    if (cb) cb(at)
  })

  return {
    open(list, start, onClose) {
      if (list.length === 0) return
      slides = list
      at = Math.min(Math.max(0, start), list.length - 1)
      done = onClose
      show()
      if (!dlg.open) dlg.showModal()
    },
  }
}
