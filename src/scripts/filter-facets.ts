// The picture strips of the shop filter (src/components/ShopFilter.astro): one for each top level branch of the collection tree (src/lib/facets.ts).
// A strip shows the branches one level down from where you are, each with its first art and how many products it would give. Choosing one goes down into it. The trail above the strip goes back up.

export interface FNode { path: string, name: string, parent: string | null, cover: string | null }
export interface FFacet { path: string, name: string, nodes: FNode[] }
export type Count = (facet: string, path: string) => number
export interface Pill { label: string, title: string, drop: () => void }

export interface Facets {
  selected(over?: { root: string, path: string }): string[]
  restore(paths: string[]): void
  pick(path: string): void
  clear(): void
  render(count: Count): void
  pills(): Pill[]
  suggest(q: string): { path: string, name: string, where: string }[]
  namesFor(places: string[]): string[]
}

const SHOW_FIND = 8 // a strip with more choices than this gets a box to find one by name

export function createFacets(host: HTMLElement, data: FFacet[], changed: () => void): Facets {
  const byPath = new Map<string, FNode>()
  const facetOf = new Map<string, FFacet>()
  for (const f of data) for (const n of f.nodes) { byPath.set(n.path, n); facetOf.set(n.path, f) }
  const sel = new Map<string, string>(data.map(f => [f.path, '']))
  const key = new Map<string, string>()
  const parts = new Map<string, { trail: HTMLElement, strip: HTMLElement, find: HTMLInputElement }>()
  host.querySelectorAll<HTMLElement>('[data-facet]').forEach((g) => {
    const trail = g.querySelector<HTMLElement>('[data-trail]')
    const strip = g.querySelector<HTMLElement>('[data-strip]')
    const find = g.querySelector<HTMLInputElement>('[data-tfind]')
    if (trail && strip && find) parts.set(g.dataset.facet ?? '', { trail, strip, find })
  })

  const choose = (root: string, path: string): void => { sel.set(root, path); changed() }
  const chain = (path: string): FNode[] => {
    const out: FNode[] = []
    for (let n = byPath.get(path); n; n = n.parent ? byPath.get(n.parent) : undefined) out.unshift(n)
    return out
  }
  const up = (n: FNode): string => (n.parent && byPath.has(n.parent) ? n.parent : '')

  function crumb(label: string, path: string, current: boolean, root: string): HTMLButtonElement {
    const b = document.createElement('button')
    b.type = 'button'; b.textContent = label
    if (current) b.setAttribute('aria-current', 'true')
    b.addEventListener('click', () => choose(root, path))
    return b
  }

  function tile(n: FNode, pressed: boolean, root: string): HTMLButtonElement {
    const b = document.createElement('button')
    b.type = 'button'; b.className = 'tile'; b.dataset.p = n.path; b.dataset.name = n.name.toLowerCase()
    b.setAttribute('aria-pressed', String(pressed))
    const pic = document.createElement('span'); pic.className = 't-pic'
    if (n.cover) { const img = document.createElement('img'); img.src = n.cover; img.alt = ''; img.width = 76; img.height = 76; img.loading = 'lazy'; img.draggable = false; pic.append(img) }
    const name = document.createElement('span'); name.className = 't-name'; name.textContent = n.name
    const num = document.createElement('span'); num.className = 't-n'
    b.append(pic, name, num)
    b.addEventListener('click', () => choose(root, pressed ? up(n) : n.path))
    return b
  }

  function render(count: Count): void {
    for (const f of data) {
      const p = parts.get(f.path)
      if (!p) continue
      const s = sel.get(f.path) ?? ''
      const cur = s ? byPath.get(s) : undefined
      if (key.get(f.path) !== s) {
        key.set(f.path, s)
        p.trail.replaceChildren(crumb(f.name, '', s === '', f.path), ...chain(s).map(n => crumb(n.name, n.path, n.path === s, f.path)))
        let kids = f.nodes.filter(n => n.parent === (s || f.path))
        let level = cur?.name ?? f.name // the branch the strip is a list of
        if (cur && kids.length === 0) { kids = f.nodes.filter(n => n.parent === cur.parent); level = byPath.get(up(cur))?.name ?? f.name } // at the bottom: show the branches beside it
        p.strip.replaceChildren(...kids.map(n => tile(n, n.path === s, f.path)))
        p.strip.scrollLeft = 0
        p.find.value = ''
        p.find.hidden = kids.length <= SHOW_FIND
        p.find.placeholder = `Find in ${level}`
        p.find.oninput = () => narrow(p)
      }
      p.strip.querySelectorAll<HTMLButtonElement>('.tile').forEach((t) => {
        const path = t.dataset.p ?? ''
        const n = count(f.path, path)
        const num = t.querySelector<HTMLElement>('.t-n')
        if (num) num.textContent = String(n)
        t.disabled = n === 0 && path !== s
      })
      narrow(p)
    }
  }
  const narrow = (p: { strip: HTMLElement, find: HTMLInputElement }): void => {
    const w = p.find.hidden ? '' : p.find.value.trim().toLowerCase()
    p.strip.querySelectorAll<HTMLElement>('.tile').forEach((t) => { t.hidden = w !== '' && !(t.dataset.name ?? '').includes(w) })
  }

  return {
    selected(over) {
      return data.map(f => (over && over.root === f.path ? over.path : (sel.get(f.path) ?? ''))).filter(Boolean)
    },
    restore(paths) {
      for (const p of paths) { const f = facetOf.get(p); if (f) sel.set(f.path, p) }
    },
    pick(path) {
      const f = facetOf.get(path)
      if (f) choose(f.path, path)
    },
    clear() { for (const f of data) sel.set(f.path, '') },
    render,
    pills() {
      return data.flatMap((f) => {
        const n = byPath.get(sel.get(f.path) ?? '')
        return n ? [{ label: n.name, title: `${f.name}: ${chain(n.path).map(c => c.name).join(', ')}`, drop: () => choose(f.path, '') }] : []
      })
    },
    suggest(q) {
      const w = q.trim().toLowerCase()
      if (w.length < 2) return []
      const hits = [...byPath.values()].filter(n => n.name.toLowerCase().includes(w))
      hits.sort((a, b) => Number(!a.name.toLowerCase().startsWith(w)) - Number(!b.name.toLowerCase().startsWith(w)))
      return hits.slice(0, 6).map(n => ({ path: n.path, name: n.name, where: [facetOf.get(n.path)?.name ?? '', ...chain(n.path).slice(0, -1).map(c => c.name)].filter(Boolean).join(', ') }))
    },
    namesFor(places) {
      const out = new Set<string>()
      for (const pl of places) {
        const seg = pl.split('/')
        for (let i = 2; i <= seg.length; i++) { const n = byPath.get(seg.slice(0, i).join('/')); if (n) out.add(n.name) }
      }
      return [...out]
    },
  }
}
