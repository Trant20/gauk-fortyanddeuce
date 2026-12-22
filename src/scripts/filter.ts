import { money } from '../lib/format'

// Search and filter for the All products cards on the home page (src/components/ShopFilter.astro). Everything happens on the cards already there.
// The choice is kept in the address (?q=, c=, t=, sort=, max=) so a filtered view can be shared. Sorting uses the grid's order, which also keeps the stacked cards in the right order.
// The art ring above (scripts/picker.ts) follows the Collection and Product choices: they are kept on the bar (data-c, data-t) and announced as fd:filter. Choosing a product
// in the ring's row comes back as fd:kind and sets the Product choice, so the two never disagree.

interface Price { price_minor: number, currency: string }
interface Info { el: HTMLElement, title: string, type: string, places: string[], prices: Record<string, Price>, at: number }
interface State { q: string, c: string, t: string, sort: string, max: number | null }

const root = document.querySelector<HTMLElement>('[data-shopbar]')
if (root) start(root)

function start(root: HTMLElement): void {
  const q = root.querySelector<HTMLInputElement>('[data-q]')
  const toggle = root.querySelector<HTMLButtonElement>('[data-toggle]')
  const panel = root.querySelector<HTMLElement>('[data-panel]')
  const sort = root.querySelector<HTMLSelectElement>('[data-sort]')
  const max = root.querySelector<HTMLInputElement>('[data-max]')
  const maxOut = root.querySelector<HTMLOutputElement>('[data-maxout]')
  const priceGroup = root.querySelector<HTMLElement>('[data-price-group]')
  const clear = root.querySelector<HTMLButtonElement>('[data-clear]')
  const status = root.querySelector<HTMLElement>('[data-status]')
  const active = root.querySelector<HTMLElement>('[data-active]')
  const grid = document.querySelector<HTMLElement>('.pick-below .grid')
  if (!q || !toggle || !panel || !sort || !max || !maxOut || !priceGroup || !clear || !status || !active || !grid) return

  let market = root.dataset.market ?? ''
  const labels = new Map<string, string>()
  root.querySelectorAll<HTMLElement>('[data-group] button').forEach((b) => { const g = b.parentElement?.dataset.group; if (g && b.dataset.v) labels.set(`${g}:${b.dataset.v}`, b.textContent ?? '') })

  const cards: Info[] = [...grid.querySelectorAll<HTMLElement>('.card-wrap')].map((el, at) => {
    let prices: Record<string, Price> = {}
    try { prices = JSON.parse(el.querySelector<HTMLElement>('.from')?.dataset.from ?? '{}') as Record<string, Price> } catch { prices = {} }
    const places = (el.dataset.places ?? '').split(' ').filter(Boolean)
    const named = [...labels].filter(([k, v]) => k.startsWith('c:') && places.some(p => p === k.slice(2) || p.startsWith(k.slice(2) + '/')) && v).map(([, v]) => v)
    return { el, title: `${el.dataset.title ?? ''} ${labels.get(`t:${el.dataset.type ?? ''}`) ?? ''} ${named.join(' ')}`.toLowerCase(), type: el.dataset.type ?? '', places, prices, at }
  })
  const priceOf = (c: Info): number | null => (c.prices[market] ?? c.prices.US ?? Object.values(c.prices)[0])?.price_minor ?? null
  const currencyOf = (): string => (cards.map(c => c.prices[market] ?? c.prices.US ?? Object.values(c.prices)[0]).find(Boolean)?.currency ?? '')

  const state: State = { q: '', c: '', t: '', sort: '', max: null }
  let sent = '|' // the collection and product last announced to the ring
  const params = new URLSearchParams(location.search)
  state.q = (params.get('q') ?? '').slice(0, 80)
  state.c = labels.has(`c:${params.get('c') ?? ''}`) ? (params.get('c') as string) : ''
  state.t = labels.has(`t:${params.get('t') ?? ''}`) ? (params.get('t') as string) : ''
  state.sort = ['low', 'high', 'az'].includes(params.get('sort') ?? '') ? (params.get('sort') as string) : ''
  const askedMax = Number(params.get('max'))
  state.max = Number.isFinite(askedMax) && askedMax > 0 ? Math.round(askedMax) : null

  // The price slider runs from the cheapest to the dearest product, in whole currency units.
  let lo = 0
  let hi = 0
  function bounds(): void {
    const ps = cards.map(priceOf).filter((n): n is number => n !== null)
    lo = ps.length ? Math.floor(Math.min(...ps) / 100) : 0
    hi = ps.length ? Math.ceil(Math.max(...ps) / 100) : 0
    priceGroup!.hidden = hi - lo < 2
    max!.min = String(lo); max!.max = String(hi)
  }

  const set = (group: string, v: string): void => root.querySelectorAll<HTMLButtonElement>(`[data-group="${group}"] button`).forEach(b => b.setAttribute('aria-pressed', String((b.dataset.v ?? '') === v)))

  function apply(): void {
    const words = state.q.toLowerCase().split(/\s+/).filter(Boolean)
    const limit = state.max !== null ? state.max * 100 : null
    let shown = 0
    for (const c of cards) {
      const p = priceOf(c)
      const ok = words.every(w => c.title.includes(w))
        && (state.c === '' || c.places.some(x => x === state.c || x.startsWith(state.c + '/')))
        && (state.t === '' || c.type === state.t)
        && (limit === null || p === null || p <= limit)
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
    const n = [state.q !== '', state.c !== '', state.t !== '', state.sort !== '', state.max !== null].filter(Boolean).length
    const filters = n - (state.q !== '' ? 1 : 0)
    active.hidden = filters === 0
    active.textContent = String(filters)
    clear.hidden = n === 0
    status.textContent = n === 0 ? '' : shown === 0 ? 'No products match. Try fewer filters.' : `${shown} of ${cards.length} products`
    status.classList.toggle('is-empty', shown === 0 && n > 0)
    maxOut.textContent = state.max !== null ? money(state.max * 100, currencyOf()) + ' or less' : 'Any'
    const next = new URLSearchParams()
    if (state.q) next.set('q', state.q)
    if (state.c) next.set('c', state.c)
    if (state.t) next.set('t', state.t)
    if (state.sort) next.set('sort', state.sort)
    if (state.max !== null) next.set('max', String(state.max))
    const qs = next.toString()
    history.replaceState(null, '', location.pathname + (qs ? `?${qs}` : '') + location.hash)
    if (`${state.c}|${state.t}` !== sent) {
      sent = `${state.c}|${state.t}`
      root.dataset.c = state.c; root.dataset.t = state.t
      window.dispatchEvent(new CustomEvent('fd:filter', { detail: { c: state.c, t: state.t } }))
    }
  }

  function fill(): void {
    q!.value = state.q
    set('c', state.c); set('t', state.t)
    sort!.value = state.sort
    max!.value = String(state.max !== null ? Math.min(Math.max(state.max, lo), hi) : hi)
  }

  q.addEventListener('input', () => { state.q = q.value.trim().slice(0, 80); apply() })
  root.querySelectorAll<HTMLButtonElement>('[data-group] button').forEach((b) => b.addEventListener('click', () => {
    const g = b.parentElement?.dataset.group
    if (g === 'c') state.c = b.dataset.v ?? ''
    if (g === 't') state.t = b.dataset.v ?? ''
    if (g) set(g, b.dataset.v ?? '')
    apply()
  }))
  sort.addEventListener('change', () => { state.sort = sort.value; apply() })
  max.addEventListener('input', () => { const v = Number(max.value); state.max = v >= hi ? null : v; apply() })
  clear.addEventListener('click', () => { state.q = ''; state.c = ''; state.t = ''; state.sort = ''; state.max = null; fill(); apply() })
  toggle.addEventListener('click', () => { const open = panel.hidden; panel.hidden = !open; toggle.setAttribute('aria-expanded', String(open)) })
  window.addEventListener('fd:kind', (e) => {
    const k = (e as CustomEvent<{ kind: string }>).detail.kind
    if (k !== '' && !labels.has(`t:${k}`)) return
    state.t = k; fill(); apply()
  })
  window.addEventListener('fd:market', (e) => { market = (e as CustomEvent<{ market: string }>).detail.market; bounds(); fill(); apply() })

  bounds(); fill(); apply()
  if (state.c !== '' || state.t !== '' || state.sort !== '' || state.max !== null) { panel.hidden = false; toggle.setAttribute('aria-expanded', 'true') }
}
