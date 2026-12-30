// Shows a newcomer that the art carousel moves: now and then the whole ring leans towards the next card and springs back, and the right arrow lights up with it
// (the look is in styles/picker.css, .flow.nudge). It happens a few times, further and further apart, and stops for good once they have moved the carousel themselves.
// Nothing moves for someone who asked their device for less motion, or while they are busy with something else on the page.

const USED = 'fd_flow_used'
const FORGET_DAYS = 60 // someone who has not been back for this long is shown it again
const WAITS = [2600, 7000, 14000]
const AGAIN = [1800, 7000] // after the front card's button has brought up the first artwork
const LASTS = 1250

export interface Nudger { start: () => void, again: () => void, used: () => void }

export function nudger(flow: HTMLElement, free: () => boolean): Nudger {
  let timer: number | undefined
  let queue: number[] = []
  let learned = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  try { const t = Number(localStorage.getItem(USED)); if (t > 0 && Date.now() - t < FORGET_DAYS * 86_400_000) learned = true } catch { /* storage unavailable: shown again next time */ }

  // Only when the carousel is what they are looking at: most of it on the screen, nothing open over it, and the mouse not on a button that would move.
  function clear(): boolean {
    const r = flow.getBoundingClientRect()
    const seen = Math.min(r.bottom, window.innerHeight) - Math.max(r.top, 0)
    return document.visibilityState === 'visible' && seen > r.height * 0.6 && free()
      && !document.body.classList.contains('cart-open') && !document.querySelector('dialog[open], .slide-sheet, .sb-lock') && !flow.querySelector('.is-mid a:hover, .is-mid .slide-add:hover')
  }
  function next(): void {
    window.clearTimeout(timer)
    if (learned || queue.length === 0) return
    timer = window.setTimeout(fire, queue[0])
  }
  function fire(): void {
    if (!clear()) { timer = window.setTimeout(fire, 2000); return }
    queue.shift()
    flow.classList.add('nudge')
    timer = window.setTimeout(() => { flow.classList.remove('nudge'); next() }, LASTS)
  }
  return {
    start: () => { queue = [...WAITS]; next() },
    again: () => { flow.classList.remove('nudge'); queue = [...AGAIN]; next() },
    used: () => {
      if (learned) return
      learned = true
      window.clearTimeout(timer); flow.classList.remove('nudge')
      try { localStorage.setItem(USED, String(Date.now())) } catch { /* shown again next time */ }
    },
  }
}
