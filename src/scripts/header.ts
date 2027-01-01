// The header's behaviour. See-through over a hero picture; once the hero is behind you it becomes a slim solid bar that hides when
// you scroll down and returns when you scroll up. A floating cart button (CSS) shows while it is hidden and the cart has items.
// Under the GAUK Network bar the see-through header starts below it and follows it up as it scrolls away.
// On a phone the see-through header fades out the moment you start to scroll the hero (the big logo would sit over the picture), and comes back at the top.

const header = document.querySelector<HTMLElement>('[data-header]')

if (header) {
  const root = document.documentElement
  const hero = document.querySelector<HTMLElement>('[data-hero], .home-hero')
  const overlay = header.classList.contains('over')
  const net = document.querySelector<HTMLElement>('[data-net]')
  const STEP = 6
  const AWAY = 8
  let solidAt = 0
  let last = window.scrollY
  let ticking = false

  const measure = (): void => {
    solidAt = overlay && hero ? Math.max(0, hero.getBoundingClientRect().bottom + window.scrollY - header.offsetHeight) : 0
    const bar = document.querySelector<HTMLElement>('.preview-bar')
    root.style.setProperty('--preview-h', `${bar ? bar.offsetHeight : 0}px`)
  }

  const hide = (hidden: boolean): void => {
    header.classList.toggle('is-hidden', hidden)
    document.body.classList.toggle('header-hidden', hidden)
  }

  const update = (): void => {
    ticking = false
    const y = Math.max(0, window.scrollY)
    const above = net?.offsetHeight ?? 0
    if (net) document.body.style.setProperty('--net-off', `${Math.max(0, above - y)}px`)
    const solid = !overlay || y > solidAt
    header.classList.toggle('is-solid', solid)
    header.classList.toggle('is-away', overlay && !solid && y > AWAY)
    if (!solid || y <= above || document.body.classList.contains('cart-open')) { hide(false); last = y; return }
    if (y > last + STEP) { hide(true); last = y } else if (y < last - STEP) { hide(false); last = y }
  }

  const onScroll = (): void => { if (!ticking) { ticking = true; window.requestAnimationFrame(update) } }

  measure()
  update()
  window.addEventListener('scroll', onScroll, { passive: true })
  window.addEventListener('resize', () => { measure(); update() })
  window.addEventListener('load', () => { measure(); update() })
  // Someone tabbing into the header should always see it.
  header.addEventListener('focusin', () => hide(false))
}
