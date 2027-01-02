import type { Box } from '../lib/ride-sums'
import type { WordDesign } from '../lib/rides'
import { LINE_MAX, dropLine, joinUp, removeLine, resetLine, setLine, splitLine, touched, type ArtDraft, type ArtLine } from '../lib/word-edit'
import { $, all, ask, pick, ready, swatch } from './ride-ask'
import { maker, readSetup, type Piece, type Setup } from './maker'
import { tell } from './track'

// Word art (src/pages/word-art.astro): a saying in every design, then one of them with every line of it open to change. Putting it on things is in maker.ts.

interface Place extends Box { fonts: number[] }   // in percent of the picture. fonts: which of the design's lettering this line can have
interface Shown { art: ArtDraft, label: string, ratio: number, small: number, wide: number, places: Place[], picture: string }
const TYPING = 600, LATER = 1500, CHANGING = 70, STEPS = 100, ONE_GO = 900, SHADE = 3   // milliseconds: changes of the same kind this close together are undone in one go. SHADE is in percent of the picture

function start(setup: Setup): void {
  const startBox = $('[data-start]'), work = $('[data-work]'), table = $('[data-table]'), layer = $('[data-layer]')
  const first = $<HTMLInputElement>('[data-first]'), startError = $('[data-start-error]'), wordsError = $('[data-words-error]')
  const linesBox = $('[data-lines]'), lineBox = $('[data-line]'), undo = $<HTMLButtonElement>('[data-undo]'), redo = $<HTMLButtonElement>('[data-redo]')
  const sample = first.placeholder

  let token = '', art: ArtDraft | null = null, shown: Shown | null = null, home: ArtDraft | null = null, line: number | null = null
  let steps: ArtDraft[] = [], at = -1, last = { kind: '', when: 0 }
  let drag: { dx: number, dy: number, by: number } | null = null
  const designOf = (key: string): WordDesign => setup.designs.find(d => d.key === key) ?? setup.designs[0]
  const groundOf = (a: ArtDraft, dark: boolean): string => (designOf(a.design).palettes[a.palette] ?? designOf(a.design).palettes[0]).bg[dark ? 'dark' : 'light']
  const placeOf = (i: number | null): Place | null => (i !== null && shown && art && shown.places.length === art.lines.length ? shown.places[i] ?? null : null)
  const piece = (d: Shown): Piece => ({ width: 0, ratio: d.ratio, small: d.small, clear: true, edge: null, light: 128 })

  // ---- picking up a line of it
  // The line that is being moved, cut out of the picture so that it moves under the finger. It is drawn properly once it is let go.
  const loose = document.createElement('i'); loose.className = 'words-loose'; loose.hidden = true; layer.append(loose)
  const boxNow = (): Box | null => {
    const p = placeOf(line)
    if (!p || !shown) return null
    const d = drag ?? { dx: 0, dy: 0, by: 1 }
    return { x: p.x + d.dx - (p.w * (d.by - 1)) / 2, y: p.y + d.dy * shown.ratio - (p.h * (d.by - 1)) / 2, w: p.w * d.by, h: p.h * d.by }
  }
  function float(): void {
    const b = boxNow(), p = placeOf(line), on = drag !== null && b !== null && p !== null && shown !== null
    loose.hidden = !on; table.classList.toggle('is-parting', on)
    if (!on || !b || !p || !shown) return
    // A little more than the letters is cut out, so their shade comes too.
    const x = Math.max(0, p.x - SHADE), y = Math.max(0, p.y - SHADE), w = Math.min(100, p.x + p.w + SHADE) - x, h = Math.min(100, p.y + p.h + SHADE) - y, k = b.w / p.w
    Object.assign(loose.style, { left: `${b.x - (p.x - x) * k}%`, top: `${b.y - (p.y - y) * k}%`, width: `${w * k}%`, height: `${h * k}%`, backgroundImage: `url(${shown.picture})`, backgroundSize: `${10000 / w}% ${10000 / h}%`, backgroundPosition: `${w > 99.9 ? 0 : (100 * x) / (100 - w)}% ${h > 99.9 ? 0 : (100 * y) / (100 - h)}%` })
  }
  const m = maker(setup, {
    key: 'fd_words', first: 'worn', more: () => art, say: () => art,
    backs: () => (art ? [{ fill: groundOf(art, true), name: 'Dark, to go with it' }, { fill: groundOf(art, false), name: 'Light, to go with it' }] : []),
    ground: () => { void redraw(0); void strip(0) },
    part: {
      down(x, y) {
        if (drag) return line !== null   // the last move is still being drawn
        const hit = (shown?.places ?? []).map((p, i) => ({ p, i })).filter(({ p }) => x > p.x - 1 && x < p.x + p.w + 1 && y > p.y - 1 && y < p.y + p.h + 1).sort((a, b) => a.p.w * a.p.h - b.p.w * b.p.h)[0]
        choose(hit && placeOf(hit.i) ? hit.i : null)
        return line !== null
      },
      move(dx, dy, by) { if (drag || Math.hypot(dx, dy) > 0.6 || by !== 1 || document.activeElement?.matches('[data-grip]') && !table.classList.contains('is-held')) { drag = { dx, dy, by }; float() } },
      up() {
        const p = placeOf(line)
        if (!drag || !p || !shown || !art || line === null) { drag = null; float(); return }
        const held = table.classList.contains('is-held'), moved = dropLine(art, line, p, shown.wide, drag.dx, drag.dy, held).art
        commit(drag.by === 1 ? moved : setLine(art, line, { size: Math.max(0.4, Math.min(1.8, Math.round(art.lines[line].size * drag.by * 100) / 100)) }), 'move')
      },
      box: boxNow, off: () => choose(null),
    },
  })

  // ---- drawing it
  let wait: number | undefined, ctl: AbortController | null = null
  async function redraw(after = CHANGING): Promise<void> {
    window.clearTimeout(wait); ctl?.abort()
    const mine = ctl = new AbortController()
    await new Promise<void>((go) => { wait = window.setTimeout(go, after) })
    if (mine.signal.aborted || !art) return
    table.classList.add('is-thinking')
    const r = await ask<{ designs: Shown[] }>('/art', { art, dark: m.dark() }, mine.signal)
    if (mine.signal.aborted) return
    table.classList.remove('is-thinking')
    wordsError.textContent = 'error' in r ? r.error : ''
    // What is picked up stays picked up through a change, as long as it is still there.
    if (!('error' in r)) { shown = r.data.designs[0]; drag = null; m.swap(piece(shown), shown.picture) } else drag = null
    float(); m.part(boxNow() !== null); lineControls()
  }
  // Changes it, and remembers how it was. kind groups changes that belong together, like one pull of a slider.
  function commit(a: ArtDraft, kind = ''): void {
    const was = art, now = performance.now(), more = kind !== '' && kind !== 'move' && kind === last.kind && now - last.when < ONE_GO && at > 0
    steps = [...steps.slice(0, more ? at : at + 1), a].slice(-STEPS); at = steps.length - 1; last = { kind, when: now }
    set(a, was)
  }
  function set(a: ArtDraft, was: ArtDraft | null): void {
    art = a
    if (line !== null && line >= a.lines.length) line = null
    // A background that came with the last colours goes when they do. One they chose stays.
    if (was && (m.back() === groundOf(was, true) || m.back() === groundOf(was, false))) m.ground(groundOf(a, m.back() === groundOf(was, true)))
    controls(); m.keep(); void redraw()
    if (was && was.text !== a.text) void strip(LATER)
  }

  // ---- the controls
  function choose(i: number | null): void { if (line === i) return; line = i; lineControls(); m.lay() }
  function lineControls(): void {
    for (const e of linesBox.querySelectorAll('input')) e.classList.toggle('is-on', Number(e.dataset.at) === line)
    const l = art && line !== null ? art.lines[line] : undefined
    lineBox.hidden = !l
    if (!l || !art || line === null) return
    const i = line, d = designOf(art.design), tones = d.palettes[art.palette][m.dark() ? 'dark' : 'light'], fonts = placeOf(i)?.fonts ?? [], to = (p: Partial<ArtLine>, kind = ''): void => { if (art) commit(setLine(art, i, p), kind) }
    $('[data-fonts-box]').hidden = fonts.length < 2
    $('[data-fonts]').replaceChildren(...fonts.map(k => pick(d.fonts[k], l.font === k, () => to({ font: l.font === k ? -1 : k }))))
    $('[data-inks]').replaceChildren(...[tones.main, tones.second, tones.third].map((c, k) => swatch(c, `Colour ${k + 1}`, l.colour === k, () => to({ colour: l.colour === k ? -1 : k }))))
    for (const s of all('[data-slide]') as HTMLInputElement[]) if (document.activeElement !== s) s.value = String(l[s.dataset.slide as 'size' | 'space' | 'bend'])
    $<HTMLButtonElement>('[data-line-back]').disabled = !touched(l); $<HTMLButtonElement>('[data-line-off]').disabled = art.lines.length < 2
  }
  function controls(): void {
    if (!art) return
    const a = art, d = designOf(a.design), typing = linesBox.querySelectorAll('input')
    // The boxes are kept while there are as many as there are lines, so the one being typed in does not lose its cursor.
    if (typing.length !== a.lines.length) linesBox.replaceChildren(...a.lines.map((_, i) => box(i)))
    linesBox.querySelectorAll('input').forEach((e, i) => { if (e.value !== a.lines[i].t) e.value = a.lines[i].t })
    $('[data-sets]').replaceChildren(...d.palettes.map((p, k) => {
      const t = p[m.dark() ? 'dark' : 'light'], b = pick('', a.palette === k, () => { if (art) commit({ ...art, palette: k }) })
      b.className = 'words-set'; b.setAttribute('aria-label', p.name); b.title = p.name
      b.append(...[...new Set([t.main, t.second, t.shade])].map((c) => { const e = document.createElement('i'); e.style.background = c; return e }))
      return b
    }))
    const flip = (label: string | null, key: 'shade' | 'extra' | 'worn'): HTMLButtonElement[] => (label ? [pick(label, a[key], () => { if (art) commit({ ...art, [key]: !art[key] }) })] : [])
    $('[data-switches]').replaceChildren(...flip(d.shade, 'shade'), ...flip(d.extra, 'extra'), ...flip('Worn in', 'worn'))
    undo.disabled = at < 1; redo.disabled = at >= steps.length - 1
    for (const b of all('[data-strip] button')) b.setAttribute('aria-pressed', String(b.dataset.design === a.design))
    lineControls()
  }
  function box(i: number): HTMLInputElement {
    const e = document.createElement('input')
    e.type = 'text'; e.maxLength = LINE_MAX; e.dataset.at = String(i); e.autocomplete = 'off'; e.enterKeyHint = 'enter'; e.setAttribute('aria-label', `Line ${i + 1}`)
    e.addEventListener('focus', () => { choose(i); m.part(true) })
    e.addEventListener('input', () => { if (art) commit(setLine(art, i, { t: e.value }), `line ${i}`) })
    e.addEventListener('keydown', (k) => {
      const c = e.selectionStart ?? 0
      if (!art || (k.key !== 'Enter' && !(k.key === 'Backspace' && c === 0 && e.selectionEnd === 0))) return
      const join = k.key === 'Backspace', to = join ? joinUp(art, i) : splitLine(art, i, c), cursor = join && i > 0 ? art.lines[i - 1].t.trim().length + 1 : 0
      if (!join) k.preventDefault()
      if (!to) return
      k.preventDefault(); line = join ? i - 1 : i + 1; commit(to)
      const next = linesBox.querySelectorAll('input')[line]; next?.focus(); next?.setSelectionRange(cursor, cursor)
    })
    return e
  }
  for (const s of all('[data-slide]') as HTMLInputElement[]) s.addEventListener('input', () => { if (art && line !== null) commit(setLine(art, line, { [s.dataset.slide as string]: Number(s.value) }), `${s.dataset.slide} ${line}`) })
  $('[data-line-back]').addEventListener('click', () => { if (art && line !== null) commit(resetLine(art, line)) })
  $('[data-line-off]').addEventListener('click', () => { const a = art && line !== null ? removeLine(art, line) : null; if (a) { line = null; commit(a) } })
  const go = (by: number): void => { const a = steps[at + by]; if (!a) return; const was = art; at += by; last = { kind: '', when: 0 }; set(a, was) }
  undo.addEventListener('click', () => go(-1)); redo.addEventListener('click', () => go(1))
  $('[data-put-back]').addEventListener('click', () => { if (home) { line = null; commit(home) } })

  // ---- the saying in every design: big on the way in, and as a strip beside the one being worked on
  const everyOne = (text: string, dark: boolean, signal?: AbortSignal) => ask<{ designs: Shown[] }>('/arts', { text, dark }, signal)
  let typing: number | undefined, wall: AbortController | null = null, made: { text: string, designs: Shown[] } | null = null
  const wallCard = (key: string): HTMLElement | null => startBox.querySelector(`[data-design="${key}"]`)
  async function fillWall(): Promise<Shown[] | null> {
    const text = first.value.trim() || sample
    if (made?.text === text) return made.designs
    wall?.abort(); const mine = wall = new AbortController(), box = $('[data-wall]')
    box.classList.add('is-thinking')
    const r = await everyOne(text, true, mine.signal)
    if (mine.signal.aborted) return null
    box.classList.remove('is-thinking'); startError.textContent = 'error' in r ? r.error : ''
    if ('error' in r) return null
    made = { text, designs: r.data.designs }
    for (const d of made.designs) { const i = wallCard(d.art.design)?.querySelector('img'); if (i) { i.src = d.picture; i.alt = `${d.art.text}, ${d.label}` } }
    return made.designs
  }
  first.addEventListener('input', () => { window.clearTimeout(typing); typing = window.setTimeout(() => { void fillWall() }, TYPING) })
  first.addEventListener('keydown', (e) => { if (e.key === 'Enter') { window.clearTimeout(typing); void fillWall(); first.blur() } })
  let opening = false
  for (const b of all('[data-wall] [data-design]')) b.addEventListener('click', async () => {
    if (opening) return
    opening = true; window.clearTimeout(typing); b.classList.add('is-opening')
    const d = (await fillWall())?.find(x => x.art.design === b.dataset.design)
    if (d) await use(d)
    opening = false; b.classList.remove('is-opening')
  })

  let stripCtl: AbortController | null = null
  async function strip(after: number): Promise<void> {
    stripCtl?.abort(); const mine = stripCtl = new AbortController()
    await new Promise((done) => { window.setTimeout(done, after) })
    if (mine.signal.aborted || !art || art.text === '') return
    const dark = m.dark(), r = await everyOne(art.text, dark, mine.signal)
    if (mine.signal.aborted || 'error' in r || !art) return
    $('[data-strip]').replaceChildren(...r.data.designs.map((d) => {
      const b = document.createElement('button'), i = document.createElement('img'), s = document.createElement('span')
      b.type = 'button'; b.className = 'words-card'; b.dataset.design = d.art.design; b.style.setProperty('--ground', groundOf(d.art, dark)); b.setAttribute('aria-pressed', String(d.art.design === art?.design)); i.src = d.picture; i.alt = ''; s.append(i); b.append(s, d.label)
      b.addEventListener('click', () => { line = null; home = d.art; commit(d.art) })
      return b
    }))
  }

  // ---- in and out
  async function use(d: Shown): Promise<void> {
    if (!token) { const r = await ask<{ token: string }>('', { words: true }); if ('error' in r) { startError.textContent = r.error; return } token = r.data.token; tell('words_picked', d.art.design) }
    art = home = d.art; steps = [d.art]; at = 0; line = null; shown = d; drag = null
    m.ground(groundOf(d.art, true)); enter(null)
  }
  function enter(was: ReturnType<typeof m.kept>): void {
    if (!shown) return
    startBox.hidden = true; work.hidden = false; controls()
    m.show(token, piece(shown), shown.picture, was); window.scrollTo({ top: 0 })
  }
  $('[data-again]').addEventListener('click', () => { m.forget(); ctl?.abort(); stripCtl?.abort(); art = null; line = null; work.hidden = true; startBox.hidden = false; window.scrollTo({ top: 0 }); first.focus({ preventScroll: true }) })

  // Back again on the same phone or computer: as it was left.
  const was = m.kept(), old = was?.more as ArtDraft | null | undefined
  if (was && old && old.v === 2) void (async () => {
    const r = await ask<{ designs: Shown[] }>('/art', { art: old, dark: true })
    if ('error' in r) { if (r.status === 400) m.forget(); return }
    const there = await ask('/ready', { token: was.token })
    if ('error' in there && there.status !== 404) return
    if ('error' in there) { const n = await ask<{ token: string }>('', { words: true }); if ('error' in n) return; token = n.data.token } else token = was.token
    if (opening || first.value !== '') return
    art = r.data.designs[0].art; home = art; steps = [art]; at = 0; shown = r.data.designs[0]; enter(was)
  })()
}

const setup = readSetup()
if (setup && ready && document.querySelector('[data-first]')) start(setup)
