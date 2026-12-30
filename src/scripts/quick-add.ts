import type { Options } from '../lib/catalogue'
import type { Market } from '../lib/markets'
import { landing, needsChoice, offered, onlyVariant, pictureFor, sizeAvailable, startChoice, type Choice } from '../lib/quick-add'

// The quick add to cart on the middle tile of the art carousel (src/components/ArtPicker.astro) and on each product card below it (src/components/ProductCard.astro). A product with nothing to choose goes straight in the cart.
// One with colours or sizes opens a small panel on the tile. Adding uses the same cart as the product page (the fd:add event).

interface Quick { market: Market, markets: { market: Market, currency: string }[] }
interface Price { price_minor: number }

let data: Quick | null = null
try { data = JSON.parse(document.getElementById('pick-quick')?.textContent ?? 'null') as Quick | null } catch { data = null }
if (data) start(data)

function start(q: Quick): void {
  let market = q.market
  let sheet: HTMLElement | null = null
  const currency = (): string => q.markets.find(m => m.market === market)?.currency ?? ''
  const mid = (): HTMLElement | null => document.querySelector<HTMLElement>('.slide.is-mid')
  const slugOf = (s: HTMLElement | null): string => s?.dataset.slug ?? (s?.querySelector<HTMLElement>('.scene:not([hidden])')?.dataset.href ?? '').split('/').pop() ?? ''
  // A product's choices are asked for once, when its cart button is first reached or tapped, and kept.
  const known = new Map<string, Promise<Options | null>>()
  function optionsFor(slug: string): Promise<Options | null> {
    let p = known.get(slug)
    if (!p) {
      p = fetch(`/api/quick/${encodeURIComponent(slug)}`)
        .then(r => (r.ok ? (r.json() as Promise<{ data: Options | null }>) : null))
        .then(j => j?.data ?? null)
        .catch(() => null)
      known.set(slug, p)
      void p.then((o) => { if (o === null) known.delete(slug) })
    }
    return p
  }
  const sellsHere = (prices: string | undefined): boolean => {
    try { return !!(JSON.parse(prices ?? '{}') as Record<string, Price | undefined>)[market] } catch { return false }
  }

  // On a card the panel opens below the card, and the card's own price is the one that shows what you are choosing (restored when the panel closes).
  let restore: (() => void) | null = null
  function close(): void { restore?.(); restore = null; sheet?.remove(); sheet = null }

  // Choosing a colour turns the tile's picture to that colour, and BUY NOW lands the product page on the same colour.
  function show(s: HTMLElement, o: Options, colour: string): void {
    const img = s.querySelector<HTMLImageElement>('.scene:not([hidden]), .card .pic img')
    const url = pictureFor(o, colour)
    if (img && url && img.getAttribute('src') !== url) {
      const next = new Image()
      next.onload = () => { if (img.isConnected) img.src = url }
      next.src = url
    }
    const go = s.querySelector<HTMLAnchorElement>('.slide-go, a.card')
    if (go) { const u = new URL(go.href, location.href); u.searchParams.set('colour', colour); go.href = u.pathname + u.search }
  }

  // The cart button shows on the middle tile only when there is something buyable in the shopper's market.
  function sync(): void {
    close()
    document.querySelectorAll<HTMLElement>('.slide-add').forEach((b) => { b.hidden = true })
    const s = mid()
    const b = s?.querySelector<HTMLElement>('.slide-add')
    const scene = s?.querySelector<HTMLElement>('.scene:not([hidden])')
    if (b && scene && scene.dataset.nocart === undefined && sellsHere(scene.dataset.pvFrom)) { b.hidden = false; void optionsFor(slugOf(s)) }
    // Every card that is sold in this market shows its cart button.
    document.querySelectorAll<HTMLElement>('.card-wrap').forEach((w) => {
      const cb = w.querySelector<HTMLElement>('.card-add')
      if (cb) cb.hidden = !sellsHere(w.querySelector<HTMLElement>('.from')?.dataset.from)
    })
  }

  function add(variantId: string, slug: string): void {
    window.dispatchEvent(new CustomEvent('fd:add', { detail: { variant_id: variantId, quantity: 1, slug } }))
    close()
  }

  // On a phone the cards stack: a card held at the top has the next card slide over its bottom, which is where its options open. So when they open, the page moves back
  // until the card sits where it naturally lies. The next card is then below the options, and nothing covers them. A card further down the page only moves up if its options
  // run off the screen.
  function reveal(card: HTMLElement): void {
    const style = getComputedStyle(card)
    if (style.position !== 'sticky') return
    const hold = parseFloat(style.top) || 0
    const bar = document.querySelector<HTMLElement>('.tabbar')?.getBoundingClientRect().height ?? 0
    const kept = card.style.position
    card.style.position = 'static' // sticky offsets are ignored, so this is where the card lies in the page
    const natural = card.getBoundingClientRect()
    card.style.position = kept
    const room = window.innerHeight - bar - 8
    const by = natural.top < hold ? natural.top - hold : Math.min(Math.max(natural.bottom - room, 0), natural.top - hold)
    if (Math.abs(by) < 2) return
    window.scrollBy({ top: by, behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  }

  function open(s: HTMLElement, o: Options): void {
    close()
    const x = offered(o, market)
    const c: Choice = startChoice(o, market)
    const card = s.classList.contains('card-wrap')
    const fromEl = card ? s.querySelector<HTMLElement>('.card .from') : null
    if (fromEl) {
      fromEl.dataset.orig ??= fromEl.textContent ?? ''
      fromEl.classList.add('is-pricing')
      restore = () => { if (fromEl.dataset.orig !== undefined) { fromEl.textContent = fromEl.dataset.orig; delete fromEl.dataset.orig } fromEl.classList.remove('is-pricing', 'is-set') }
    }
    const el = document.createElement('div')
    el.className = 'slide-sheet'
    el.setAttribute('role', 'dialog')
    el.setAttribute('aria-label', 'Choose options')
    const row = (label: string): HTMLElement => { const r = document.createElement('div'); r.className = 'sheet-row'; r.setAttribute('role', 'group'); r.setAttribute('aria-label', label); return r }
    const chip = (text: string): HTMLButtonElement => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.textContent = text; return b }
    const closeBtn = document.createElement('button'); closeBtn.type = 'button'; closeBtn.className = 'sheet-x'; closeBtn.setAttribute('aria-label', 'Close'); closeBtn.textContent = '\u00d7'
    closeBtn.addEventListener('click', close)
    const colourRow = row('Colour'); const sizeRow = row('Size')
    const price = document.createElement('span'); price.className = 'sheet-price'
    const go = document.createElement('button'); go.type = 'button'; go.className = 'sheet-add'

    function render(): void {
      show(s, o, c.colour)
      colourRow.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.colour === c.colour)))
      sizeRow.querySelectorAll<HTMLButtonElement>('button').forEach((b) => {
        const sz = b.dataset.size ?? ''
        b.hidden = !sizeAvailable(o, market, c.colour, sz)
        b.setAttribute('aria-pressed', String(sz === c.size))
      })
      if (c.size !== null && !sizeAvailable(o, market, c.colour, c.size)) c.size = null
      const view = landing(o, market, currency(), c)
      const waiting = c.size === null && o.sizes.length > 1
      if (fromEl) { fromEl.textContent = view.text; fromEl.classList.toggle('is-set', !waiting) } else { price.textContent = view.text; price.classList.toggle('is-wait', waiting) }
      go.textContent = c.size === null && o.sizes.length > 1 ? 'PICK YOUR SIZE' : 'ADD TO CART'
    }
    if (x.colours.length > 1) for (const k of x.colours) { const b = chip(k.label); b.dataset.colour = k.key; b.addEventListener('click', () => { c.colour = k.key; render() }); colourRow.append(b) }
    if (o.sizes.length > 1) for (const z of x.sizes) { const b = chip(z); b.dataset.size = z; b.addEventListener('click', () => { c.size = z; render() }); sizeRow.append(b) }
    go.addEventListener('click', () => {
      const id = landing(o, market, currency(), c).variantId
      if (!id) { sizeRow.classList.add('nudge'); window.setTimeout(() => sizeRow.classList.remove('nudge'), 600); return }
      add(id, slugOf(s))
    })
    const foot = document.createElement('div'); foot.className = 'sheet-foot'; foot.append(...(card ? [go] : [price, go]))
    el.append(closeBtn)
    if (x.colours.length > 1) el.append(colourRow)
    if (o.sizes.length > 1) el.append(sizeRow)
    el.append(foot)
    s.append(el)
    sheet = el
    render()
    if (card) reveal(s)
    ;(el.querySelector('button.chip') as HTMLElement | null)?.focus({ preventScroll: true })
  }

  // Reaching for the button starts the ask, so the answer is usually there by the tap.
  const warm = (e: Event): void => { const s = (e.target as HTMLElement).closest<HTMLElement>('.slide-add, .card-add')?.closest<HTMLElement>('.slide, .card-wrap'); if (s) void optionsFor(slugOf(s)) }
  document.addEventListener('pointerover', warm)
  document.addEventListener('touchstart', warm, { passive: true })
  document.addEventListener('focusin', warm)

  document.addEventListener('click', async (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('.slide-add, .card-add')
    if (!b || b.getAttribute('aria-busy') === 'true') return
    const s = b.closest<HTMLElement>('.slide, .card-wrap')
    if (!s) return
    const slug = slugOf(s)
    b.setAttribute('aria-busy', 'true')
    const o = await optionsFor(slug)
    b.removeAttribute('aria-busy')
    // If the choices could not be fetched, the product page does the job.
    if (!o) { location.href = `/products/${encodeURIComponent(slug)}`; return }
    if (!needsChoice(o, market)) { const id = onlyVariant(o, market); if (id) add(id, slug); else location.href = `/products/${encodeURIComponent(slug)}`; return }
    open(s, o)
  })
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && sheet) close() })
  window.addEventListener('fd:pickchange', sync)
  sync()
  window.addEventListener('fd:market', (e) => { market = (e as CustomEvent<{ market: Market }>).detail.market
    // The shop rewrites every card price for the new market itself, so a price kept for restoring is out of date.
    document.querySelectorAll<HTMLElement>('.card .from').forEach((f) => { delete f.dataset.orig })
    sync()
  })
}
