// The phone bottom bar's Ship to tab shows the chosen market's code next to its label, and follows the choice from any chooser on the page.

const select = document.querySelector<HTMLSelectElement>('[data-tab-market]')
const out = document.querySelector<HTMLElement>('[data-tab-market-value]')

if (select && out) {
  const show = (): void => { out.textContent = select.value }
  select.addEventListener('change', show)
  window.addEventListener('fd:market', show)
  show()
}
