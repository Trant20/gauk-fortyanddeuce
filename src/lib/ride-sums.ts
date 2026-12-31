// The sums behind "Make your own": where the picture sits, how sharp it prints and what fits. The same as lib/rides/spec.ts and lib/shop-placement-drag.ts in GMC, which decide.
// Everything is in the print's own millimetres. Pure, no browser access.
export type Tone = 'natural' | 'mono' | 'contrast'
export type Finish = 'plain' | 'frame' | 'name'   // name: a line of words under the picture, from before words could be designed. It is not offered any more
export type Fit = 'all' | 'fill' | 'free'
// Words as GMC designs them (lib/rides/words/parse.ts there). z, x and y are where they sit over a picture: their share of the width, and their middle in percent.
export interface Say { text: string, big: string, style: string, font: number, v: number, ink: string, accent: string, worn: boolean, z: number, x: number, y: number }
export interface Look { tone: Tone, finish: Finish, name: string, year: string, bg: string, fit: Fit, z: number, cx: number, cy: number, say: Say | null }
export interface Box { x: number, y: number, w: number, h: number }
export const START: Look = { tone: 'natural', finish: 'plain', name: '', year: '', bg: '#ffffff', fit: 'all', z: 1, cx: 50, cy: 50, say: null }
const Z_WALL = [0.2, 6] as const, Z_PLACED = [0.1, 1] as const
const SNAP = 1.5   // percent of the print: how close to the middle or an edge a picture has to get before it jumps to it
const clamp = (n: number, lo: number, hi: number): number => Math.min(Math.max(n, lo), Math.max(lo, hi))

// The part of the finished picture the photo is in: a frame goes round it and words go under it.
export function photoBox(finish: Finish, w: number, h: number): Box {
  const s = Math.min(w, h)
  return finish === 'frame' ? { x: s * 0.06, y: s * 0.06, w: w - s * 0.12, h: h - s * 0.12 } : { x: 0, y: 0, w, h: finish === 'name' ? h - s * 0.19 : h }
}
export function placedRatio(photoRatio: number, finish: Finish): number {
  const r = clamp(photoRatio, 0.25, 4)
  if (finish === 'frame') { const m = (0.06 * Math.min(r, 1)) / 0.88; return (r + 2 * m) / (1 + 2 * m) }
  return finish === 'name' ? r / (1 + 0.19 * Math.min(r, 1 / 0.81)) : r
}

// What can be dragged: on a wall print the photo, in the whole print; on anything else the finished picture, in the print area. ratio is its shape and usual where it starts.
export interface Stage { wall: boolean, w: number, h: number, ratio: number, usual: { w: number, top: number | null } }
const inner = (s: Stage, l: Look): Box => (s.wall ? photoBox(l.finish, s.w, s.h) : { x: 0, y: 0, w: s.w, h: s.h })
const whole = (b: Box, ratio: number): number => Math.min(b.w, b.h * ratio)

export function rectOf(s: Stage, l: Look): Box {
  const b = inner(s, l)
  if (s.wall) {
    const w = l.fit === 'fill' ? Math.max(b.w, b.h * s.ratio) : whole(b, s.ratio) * (l.fit === 'free' ? l.z : 1), h = w / s.ratio
    return { x: b.x + (b.w * l.cx) / 100 - w / 2, y: b.y + (b.h * l.cy) / 100 - h / 2, w, h }
  }
  const most = whole(b, s.ratio), w = l.fit === 'fill' ? most : clamp(l.fit === 'free' ? l.z * s.w : (s.usual.w / 100) * s.w, Math.min(Z_PLACED[0] * s.w, most), most), h = w / s.ratio
  const mid = l.fit === 'free' ? { x: (l.cx / 100) * s.w, y: (l.cy / 100) * s.h } : { x: s.w / 2, y: l.fit === 'all' && s.usual.top !== null ? (s.usual.top / 100) * s.h + h / 2 : s.h / 2 }
  return { x: clamp(mid.x - w / 2, 0, s.w - w), y: clamp(mid.y - h / 2, 0, s.h - h), w, h }
}

// A picture dragged or sized to r, written down as a look. It is kept where it may be, and jumps to the middle or an edge when it is close to one.
export function lookFrom(s: Stage, l: Look, r: Box, snap = true): Look {
  const b = inner(s, l), whole1 = s.wall ? whole(b, s.ratio) : s.w, z = s.wall ? Z_WALL : Z_PLACED, most = s.wall ? z[1] : Math.min(z[1], whole(b, s.ratio) / s.w)
  const w = clamp(r.w / whole1, z[0], most) * whole1, h = w / s.ratio
  const line = (mid: number, size: number, from: number, long: number): number => {
    const near = (long * SNAP) / 100
    let m = mid
    if (snap) {
      if (Math.abs(m - (from + long / 2)) < near) m = from + long / 2
      else if (Math.abs(m - size / 2 - from) < near) m = from + size / 2
      else if (Math.abs(m + size / 2 - from - long) < near) m = from + long - size / 2
    }
    return s.wall ? clamp(m, from, from + long) : clamp(m, from + size / 2, from + long - size / 2)
  }
  const x = line(r.x + r.w / 2, w, b.x, b.w), y = line(r.y + r.h / 2, h, b.y, b.h), round = (n: number, p: number) => Math.round(n * p) / p
  return { ...l, fit: 'free', z: round(w / whole1, 10000), cx: round(((x - b.x) / b.w) * 100, 100), cy: round(((y - b.y) / b.h) * 100, 100) }
}
// One corner pulled by dx and dy. The opposite corner stays where it is.
export function pulled(r: Box, corner: string, dx: number, dy: number): Box {
  const east = corner.includes('e'), south = corner.includes('s'), ratio = r.w / r.h
  const w = Math.max(r.w * 0.02, r.w + ((east ? dx : -dx) + (south ? dy : -dy) * ratio) / 2), h = w / ratio
  return { x: east ? r.x : r.x + r.w - w, y: south ? r.y : r.y + r.h - h, w, h }
}
// Bigger or smaller round its own middle.
export const scaled = (r: Box, by: number): Box => ({ x: r.x + (r.w * (1 - by)) / 2, y: r.y + (r.h * (1 - by)) / 2, w: r.w * by, h: r.h * by })

export interface Checks { dpi: number, cut: number, gap: boolean }
// dpi: photo pixels for each printed inch. cut: how much of the photo is off the print, in percent. gap: the background shows somewhere.
export function checksOf(s: Stage, l: Look, photoW: number): Checks {
  const r = rectOf(s, l), b = inner(s, l), wide = s.wall ? r.w : photoBox(l.finish, r.w, r.h).w
  if (!s.wall) return { dpi: photoW / (wide / 25.4), cut: 0, gap: false }
  const vw = Math.max(0, Math.min(b.x + b.w, r.x + r.w) - Math.max(b.x, r.x)), vh = Math.max(0, Math.min(b.y + b.h, r.y + r.h) - Math.max(b.y, r.y)), tiny = Math.min(b.w, b.h) * 0.002
  return { dpi: photoW / (wide / 25.4), cut: Math.round(100 - (100 * vw * vh) / (r.w * r.h)), gap: r.x > b.x + tiny || r.y > b.y + tiny || r.x + r.w < b.x + b.w - tiny || r.y + r.h < b.y + b.h - tiny }
}

// Words over a picture: always whole, and always on the print. ratio is their shape.
export function sayRect(w: number, h: number, ratio: number, s: Pick<Say, 'z' | 'x' | 'y'>): Box {
  const W = Math.min(s.z * w, w, h * ratio), H = W / ratio
  return { x: clamp((w * s.x) / 100 - W / 2, 0, w - W), y: clamp((h * s.y) / 100 - H / 2, 0, h - H), w: W, h: H }
}
export function sayFrom(w: number, h: number, ratio: number, s: Say, r: Box, snap = true): Say {
  const W = clamp(r.w, w * 0.1, Math.min(w, h * ratio)), H = W / ratio, near = (n: number, to: number, long: number): number => (snap && Math.abs(n - to) < (long * SNAP) / 100 ? to : n), round = (n: number, p: number) => Math.round(n * p) / p
  const x = clamp(near(r.x + r.w / 2, w / 2, w), W / 2, w - W / 2), y = clamp(near(r.y + r.h / 2, h / 2, h), H / 2, h - H / 2)
  return { ...s, z: round(W / w, 10000), x: round((x / w) * 100, 10000), y: round((y / h) * 100, 10000) }
}
