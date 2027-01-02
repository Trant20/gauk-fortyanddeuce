// Changing a piece of word art, one thing at a time. Pure, no browser access. GMC has the same file as lib/wordart/edit.ts, so both builders behave the same.

export interface ArtLine { t: string, size: number, font: number, colour: number, space: number, bend: number, x: number, y: number }
export interface ArtDraft { v: 2, text: string, design: string, palette: number, lines: ArtLine[], shade: boolean, extra: boolean, worn: boolean }
export const LINES_MAX = 6, LINE_MAX = 40
const UNTOUCHED = { size: 1, font: -1, colour: -1, space: 0, bend: 0, x: 0, y: 0 }
const same = (a: ArtDraft, lines: ArtLine[]): ArtDraft => ({ ...a, lines, text: lines.map((l) => l.t.trim()).filter(Boolean).join(' ') })

export const setLine = (a: ArtDraft, i: number, to: Partial<ArtLine>): ArtDraft => same(a, a.lines.map((l, k) => (k === i ? { ...l, ...to } : l)))
export const resetLine = (a: ArtDraft, i: number): ArtDraft => setLine(a, i, UNTOUCHED)
export const touched = (l: ArtLine): boolean => (Object.keys(UNTOUCHED) as (keyof typeof UNTOUCHED)[]).some((k) => l[k] !== UNTOUCHED[k])
// Breaks a line in two where the cursor is. Nothing happens at either end of it, or when there are as many lines as there can be.
export function splitLine(a: ArtDraft, i: number, at: number): ArtDraft | null {
  const l = a.lines[i], one = l.t.slice(0, at).trim(), two = l.t.slice(at).trim()
  return one === '' || two === '' || a.lines.length >= LINES_MAX ? null : same(a, a.lines.flatMap((x, k) => (k === i ? [{ ...x, t: one }, { ...UNTOUCHED, t: two }] : [x])))
}
// Puts a line on the end of the one above it.
export function joinUp(a: ArtDraft, i: number): ArtDraft | null {
  if (i < 1 || `${a.lines[i - 1].t} ${a.lines[i].t}`.length > LINE_MAX) return null
  return same(a, a.lines.flatMap((x, k) => (k === i ? [] : k === i - 1 ? [{ ...x, t: `${x.t.trim()} ${a.lines[i].t.trim()}`.trim() }] : [x])))
}
export const removeLine = (a: ArtDraft, i: number): ArtDraft | null => (a.lines.length < 2 ? null : same(a, a.lines.filter((_, k) => k !== i)))

// Where a dragged line comes to rest, in percent of the picture's width. It jumps back to where the design would put it, and to the middle, when it is close to either.
// place is where it was when it was picked up, and wide how many of the design's own widths the picture is across.
const NEAR = 1.6
export function dropLine(a: ArtDraft, i: number, place: { x: number, w: number }, wide: number, dx: number, dy: number, snap = true): { art: ArtDraft, mid: boolean } {
  const l = a.lines[i], clamp = (n: number): number => Math.round(Math.max(-60, Math.min(60, n)) * 100) / 100
  let x = l.x + dx * wide, y = l.y + dy * wide, mid = false
  if (snap) {
    const off = place.x + place.w / 2 + dx - 50
    if (Math.abs(x) < NEAR) x = 0
    else if (Math.abs(off) < NEAR) { x -= off * wide; mid = true }
    if (Math.abs(y) < NEAR) y = 0
  }
  return { art: setLine(a, i, { x: clamp(x), y: clamp(y) }), mid }
}
