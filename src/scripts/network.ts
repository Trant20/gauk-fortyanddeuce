// On a phone the GAUK sites are a list that drops down from the bar. A tap outside it, or Escape, closes it.
const bar = document.querySelector<HTMLElement>('[data-net]')
const toggle = bar?.querySelector<HTMLButtonElement>('[data-net-toggle]')
const list = bar?.querySelector<HTMLElement>('[data-net-list]')

if (bar && toggle && list) {
  const open = (on: boolean): void => { toggle.setAttribute('aria-expanded', String(on)); list.hidden = !on }
  toggle.addEventListener('click', () => open(toggle.getAttribute('aria-expanded') !== 'true'))
  document.addEventListener('click', e => { if (!bar.contains(e.target as Node)) open(false) })
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !list.hidden) { open(false); toggle.focus() } })
}

export {}
