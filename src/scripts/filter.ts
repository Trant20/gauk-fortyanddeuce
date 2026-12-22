import { money } from '../lib/format'
import { createFacets, type FFacet, type Pill } from './filter-facets'

// Search and filter for the All products cards on the home page (src/components/ShopFilter.astro). Everything happens on the cards already there.
// The picture strips for the collection tree are in scripts/filter-facets.ts. The choice is kept in the address (?q=, f=, t=, sort=, max=) so a filtered view can be shared. Sorting uses the grid's order, which also keeps the stacked cards in the right order.
// The art ring above (scripts/picker.ts) follows the branches and the product: they are kept on the bar (data-sel, data-t) and announced as fd:filter. Choosing a product
// in the ring's row comes back as fd:kind and sets the Product choice, so the two never disagree.

interface Price { price_minor: number, currency: string }
interface Info { el: HTMLElement, title: string, type: string, places: string[], prices: Record<string, Price>, at: number }
interface State { q: string, t: string, sort: string, max: number | null }

const root = document.querySelector<HTMLElement>('[data-shopbar]')
if (root) start(root)

function start(root: HTMLElement): void {
  const q = root.querySelector<HTMLInputElement>('[data-q]')
  const jump = root.querySelector<HTMLElement>('[data-jump]')
  const toggle = root.querySelector<HTMLButtonElement>('[data-toggle]')
  const panel = root.querySelector<HTMLElement>('[data-panel]')
  const scrim = root.querySelector<HTMLElement>('[data-scrim]')
  const done = root.querySelector<HTMLButtonElement>('[data-done]')
  const typeSel = root.querySelector<HTMLSelectElement>('[data-type]')
  const sort = root.querySelector<HTMLSelectElement>('[data-sort]')
  const max = root.querySelector<HTMLInputElement>('[data-max]')
  const maxOut = root.querySelector<HTMLOutputElement>('[data-maxout]')
  const priceGroup = root.querySelector<HTMLElement>('[data-price-group]')
  const clear = root.querySelector<HTMLButtonElement>('[data-clear]')
  const status = root.querySelector<HTMLElement>('[data-status]')
  const active = root.querySelector<HTMLElement>('[data-active]')
  const pillsEl = root.querySelector<HTMLElement>('[data-pills]')
  const grid = document.querySelector<HTMLElement>('.pick-below .grid')
  if (!q || !jump || !toggle || !panel || !scrim || !done || !typeSel || !sort || !max || !maxOut || !priceGroup || !clear || !status || !active || !pillsEl || !grid) return

  let data: FFacet[] = []
  try { data = JSON.parse(root.querySelector<HTMLElement>('[data-facets]')?.textContent ?? '[]') as FFacet[] } catch { data = [] }
  const facets = createFacets(root, data, () => apply())

  let market = root.dataset.market ?? ''
  const typeLabels = new Map<string, string>([...typeSel.options].filter(o => o.value !== '').map(o => [o.value, o.textContent ?? '']))

  const cards: Info[] = [...grid.querySelectorAll<HTMLElement>('.card-wrap')].map((el, at) => {
    let prices: Record<string, Price> = {}
    try { prices = JSON.parse(el.querySelector<HTMLElement>('.from')?.dataset.from ?? '{}') as Record<string, Price> } catch { prices = {} }
    const places = (el.dataset.places ?? '').split(' ').filter(Boolean)
    return { el, title: `${el.dataset.title ?? ''} ${typeLabels.get(el.dataset.type ?? '') ?? ''} ${facets.namesFor(places).join(' ')}`.toLowerCase(), type: el.dataset.type ?? '', places, prices, at }
  })
  const priceOf = (c: Info): number | null => (c.prices[market] ?? c.prices.US ?? Object.values(c.prices)[0])?.price_minor ?? null
  const currencyOf = (): string => (cards.map(c => c.prices[market] ?? c.prices.US ?? Object.values(c.prices)[0]).find(Boolean)?.currency ?? '')

  const state: State = { q: '', t: '', sort: '', max: null }
  let sent = '|' // the branches and product last announced to the ring
  const params = new URLSearchParams(location.search)
  state.q = (params.get('q') ?? '').slice(0, 80)
  facets.restore([...params.getAll('f'), ...params.getAll('c')]) // c is what shared links used before the picture strips
  state.t = typeLabels.has(params.get('t') ?? '') ? (params.get('t') as string) : ''
  state.sort = ['low', 'high', 'az'].includes(params.get('sort') ?? '') ? (params.get('sort') as string) : ''
  const askedMax = Number(params.get('max'))
  state.max = Number.isFinite(askedMax) && askedMax > 0 ? Math.round(askedMax) : null

  // The price slider runs from the cheapest to the dearest product, in whole currency units.
  let lo = 0
  let hi = 0
  const bounds = (): void => {
    const ps = cards.map(priceOf).filter((n): n is number => n !== null)
    lo = ps.length ? Math.floor(Math.min(...ps) / 100) : 0
    hi = ps.length ? Math.ceil(Math.max(...ps) / 100) : 0
    priceGroup.hidden = hi - lo < 2
    max.min = String(lo); max.max = String(hi)
  }

  const inTree = (c: Info, s: string): boolean => c.places.some(p => p === s || p.startsWith(s + '/'))
  const cross = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>'

  // The chosen filters as small pills you can take off one at a time.
  const pills = (list: Pill[]): void => {
    pillsEl.replaceChildren(...list.map((p) => {
      const b = document.createElement('button')
      b.type = 'button'; b.className = 'pill'; b.title = p.title
      b.setAttribute('aria-label', `Remove ${p.label}`)
      b.append(p.label)
      b.insertAdjacentHTML('beforeend', cross)
      b.addEventListener('click', p.drop)
      return b
    }))
  }

  // Typing a name that is a branch of the tree (a make, a style) offers to jump straight to it.
  const suggestions = (): void => {
    const list = document.activeElement === q ? facets.suggest(state.q) : []
    jump.replaceChildren(...list.map((s) => {
      const b = document.createElement('button')
      b.type = 'button'
      const name = document.createElement('strong'); name.textContent = s.name
      const where = document.createElement('span'); where.textContent = s.where
      b.append(name, where)
      b.addEventListener('click', () => { state.q = ''; q.value = ''; facets.pick(s.path) })
      return b
    }))
    jump.hidden = list.length === 0
  }

  const apply = (): void => {
    const words = state.q.toLowerCase().split(/\s+/).filter(Boolean)
    const limit = state.max !== null ? state.max * 100 : null
    // over counts as if that branch were the one chosen in its tree, which is how each choice shows what it would give.
    const pass = (c: Info, over?: { root: string, path: string }): boolean => {
      if (!words.every(w => c.title.includes(w))) return false
      if (state.t !== '' && c.type !== state.t) return false
      const p = priceOf(c)
      if (limit !== null && p !== null && p > limit) return false
      return facets.selected(over).every(s => inTree(c, s))
    }
    let shown = 0
    for (const c of cards) {
      const ok = pass(c)
      c.el.hidden = !ok
      if (ok) shown++
    }
    const by = (a: Info, b: Info): number => {
      if (state.sort === 'az') return a.title.localeCompare(b.title)
      const pa = priceOf(a) ?? Infinity
      const pb = priceOf(b) ?? Infinity
      if (state.sort === 'low') return pa - pb || a.at - b.at
      if (state.sort === 'high') return (pb === Infinity ? 0 : pb) - (pa === Infinity ? 0 : pa) || a.at - b.at
      return a.at - b.at
    }
    ;[...cards].sort(by).forEach((c, i) => { c.el.style.order = String(i) })
    const sels = facets.selected()
    facets.render((f, p) => cards.filter(c => pass(c, { root: f, path: p })).length)
    const chips: Pill[] = [...facets.pills()]
    if (state.t !== '') chips.push({ label: typeLabels.get(state.t) ?? state.t, title: 'Product', drop: () => { state.t = ''; fill(); apply() } })
    if (state.max !== null) chips.push({ label: `${money(state.max * 100, currencyOf())} or less`, title: 'Price', drop: () => { state.max = null; fill(); apply() } })
    pills(chips)
    const filters = chips.length + (state.sort !== '' ? 1 : 0)
    const n = filters + (state.q !== '' ? 1 : 0)
    active.hidden = filters === 0
    active.textContent = String(filters)
    clear.hidden = n === 0
    status.textContent = n === 0 ? '' : shown === 0 ? 'No products match. Try fewer filters.' : `${shown} of ${cards.length} products`
    status.classList.toggle('is-empty', shown === 0 && n > 0)
    done.textContent = shown === cards.length ? 'Done' : `Show ${shown} ${shown === 1 ? 'product' : 'products'}`
    maxOut.textContent = state.max !== null ? money(state.max * 100, currencyOf()) + ' or less' : 'Any'
    const next = new URLSearchParams()
    if (state.q) next.set('q', state.q)
    for (const s of sels) next.append('f', s)
    if (state.t) next.set('t', state.t)
    if (state.sort) next.set('sort', state.sort)
    if (state.max !== null) next.set('max', String(state.max))
    const qs = next.toString()
    history.replaceState(null, '', location.pathname + (qs ? `?${qs}` : '') + location.hash)
    suggestions()
    const now = `${sels.join(' ')}|${state.t}`
    if (now !== sent) {
      sent = now
      root.dataset.sel = sels.join(' '); root.dataset.t = state.t
      window.dispatchEvent(new CustomEvent('fd:filter', { detail: { sel: sels, t: state.t } }))
    }
  }

  const fill = (): void => {
    q.value = state.q
    typeSel.value = state.t
    sort.value = state.sort
    max.value = String(state.max !== null ? Math.min(Math.max(state.max, lo), hi) : hi)
  }

  // On a phone the panel is a sheet that slides up over the page; on a big screen it is always open and these do nothing.
  const sheet = (open: boolean): void => {
    panel.hidden = !open; scrim.hidden = !open
    toggle.setAttribute('aria-expanded', String(open))
    document.documentElement.classList.toggle('sb-lock', open)
  }

  q.addEventListener('input', () => { state.q = q.value.trim().slice(0, 80); apply() })
  q.addEventListener('focus', suggestions)
  q.addEventListener('blur', () => { jump.hidden = true })
  q.addEventListener('keydown', (e) => { if (e.key === 'Escape') jump.hidden = true })
  jump.addEventListener('mousedown', (e) => e.preventDefault()) // a tap on a suggestion must not take the focus (and so the list) away before it lands
  typeSel.addEventListener('change', () => { state.t = typeSel.value; apply() })
  sort.addEventListener('change', () => { state.sort = sort.value; apply() })
  max.addEventListener('input', () => { const v = Number(max.value); state.max = v >= hi ? null : v; apply() })
  clear.addEventListener('click', () => { state.q = ''; state.t = ''; state.sort = ''; state.max = null; facets.clear(); fill(); apply() })
  toggle.addEventListener('click', () => sheet(panel.hasAttribute('hidden')))
  done.addEventListener('click', () => sheet(false))
  scrim.addEventListener('click', () => sheet(false))
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) sheet(false) })
  window.addEventListener('fd:kind', (e) => {
    const k = (e as CustomEvent<{ kind: string }>).detail.kind
    if (k !== '' && !typeLabels.has(k)) return
    state.t = k; fill(); apply()
  })
  window.addEventListener('fd:market', (e) => { market = (e as CustomEvent<{ market: string }>).detail.market; bounds(); fill(); apply() })

  bounds(); fill(); apply()
}
