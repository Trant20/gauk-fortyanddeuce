// The back to top button: shown once the page has been scrolled down a screen and a half, and hidden again near the top.
const button = document.querySelector<HTMLButtonElement>('[data-to-top]')

if (button) {
  let ticking = false
  const update = (): void => { ticking = false; button.hidden = window.scrollY < window.innerHeight * 1.5 }
  window.addEventListener('scroll', () => { if (!ticking) { ticking = true; window.requestAnimationFrame(update) } }, { passive: true })
  button.addEventListener('click', () => {
    window.scrollTo({ top: 0, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    // The button is about to go, so a keyboard carries on from the top of the page.
    const first = document.querySelector<HTMLElement>('[data-header] a')
    first?.focus({ preventScroll: true })
  })
  update()
}
