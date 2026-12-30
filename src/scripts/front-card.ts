import { track } from './track'

// Plays the front card (src/components/FrontCard.astro) once the carousel stops turning. The look is in styles/front-card.css, driven by data-step on the card:
// "wait" while the carousel turns, "art" and "thing" during the show, "end" when the headline is up. Any tap, swipe or key goes straight to the end.

const SEEN = 'fd_front_seen'
const ART_MS = 260
const THING_MS = 430

export interface FrontPlayer { play: () => void, finish: () => void, playing: () => boolean }

export function frontPlayer(card: HTMLElement): FrontPlayer {
  const faces = Array.from(card.querySelectorAll<HTMLImageElement>('.front-faces img'))
  const say = card.querySelector<HTMLElement>('[data-say]')
  const lines = Array.from(card.querySelectorAll<HTMLElement>('[data-line]')).map(l => (l.textContent ?? '').trim())
  const kind = card.dataset.front === 'promo' ? 'promo' : 'everyday'
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  let seen = false
  try { seen = sessionStorage.getItem(SEEN) === '1' } catch { /* storage unavailable: it plays again */ }
  let state: 'waiting' | 'playing' | 'done' = 'waiting'
  let timers: number[] = []
  if (!calm) card.dataset.step = 'wait'

  const face = (img: HTMLImageElement | undefined): void => { if (img) for (const f of faces) f.classList.toggle('on', f === img) }
  const at = (ms: number, fn: () => void): void => { timers.push(window.setTimeout(fn, ms)) }

  function finish(): void {
    if (state === 'done') return
    state = 'done'
    timers.forEach(t => window.clearTimeout(t)); timers = []
    face(faces[faces.length - 1])
    card.dataset.step = 'end'
    try { sessionStorage.setItem(SEEN, '1') } catch { /* it plays again next time */ }
  }

  async function show(): Promise<void> {
    // The show needs its pictures. On a slow connection it is skipped, so nobody waits for the headline.
    const ready = await Promise.race([
      Promise.all(faces.map(f => f.decode())).then(() => true, () => false),
      new Promise<boolean>(r => window.setTimeout(() => r(false), 900)),
    ])
    if (state !== 'playing') return
    if (!ready || lines.length < 3) { finish(); return }
    const arts = faces.filter(f => f.dataset.face === 'art'), things = faces.filter(f => f.dataset.face === 'thing')
    const step = (name: string, words: string): void => { card.dataset.step = name; if (say) say.textContent = words }
    arts.forEach((f, i) => at(i * ART_MS, () => { if (i === 0) step('art', lines[0]); face(f) }))
    const next = arts.length * ART_MS + 160
    things.forEach((f, i) => at(next + i * THING_MS, () => { if (i === 0) step('thing', lines[1]); face(f); card.classList.toggle('odd', i % 2 === 1) }))
    at(next + things.length * THING_MS, finish)
  }

  function play(): void {
    if (state !== 'waiting') return
    track(kind === 'promo' ? 'promo_card_shown' : 'everyday_card_shown')
    if (calm || seen || card.dataset.play === undefined) { finish(); return }
    state = 'playing'
    void show()
  }

  card.querySelector('[data-front-go]')?.addEventListener('click', () => track(kind === 'promo' ? 'promo_card_clicked' : 'everyday_card_clicked'))
  return { play, finish, playing: () => state === 'playing' }
}
