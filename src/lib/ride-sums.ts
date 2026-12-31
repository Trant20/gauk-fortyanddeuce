// The sums behind the crop box and the sizes on "Print your own ride". The same as lib/rides/spec.ts in GMC, which decides. Pure, no browser access.
export type Tone = 'natural' | 'mono' | 'contrast'
export type Finish = 'plain' | 'frame' | 'name'
export interface Look { tone: Tone, finish: Finish, name: string, year: string, x: number, y: number, zoom: number, size: number | null, drop: number | null, side: number }
export const START: Look = { tone: 'natural', finish: 'plain', name: '', year: '', x: 50, y: 50, zoom: 1, size: null, drop: null, side: 50 }

// The shape of the photo inside the finished picture: a frame goes round it and a name goes under it.
export function photoSize(finish: Finish, w: number, h: number): { w: number, h: number } {
  const s = Math.min(w, h)
  return finish === 'frame' ? { w: w - s * 0.12, h: h - s * 0.12 } : finish === 'name' ? { w, h: h - s * 0.19 } : { w, h }
}
export function cropOf(photoW: number, photoH: number, ratio: number, l: Pick<Look, 'x' | 'y' | 'zoom'>): { x: number, y: number, w: number, h: number } {
  const wide = photoW / photoH > ratio, w = (wide ? photoH * ratio : photoW) / l.zoom, h = (wide ? photoH : photoW / ratio) / l.zoom
  return { x: ((photoW - w) * l.x) / 100, y: ((photoH - h) * l.y) / 100, w, h }
}
export const freeRatio = (photoW: number, photoH: number): number => Math.min(2, Math.max(0.5, photoW / photoH))
// The widest (percent) a picture of this shape can be on an area of that shape.
export const widest = (areaRatio: number, ratio: number): number => Math.min(100, (100 * ratio) / areaRatio)
export const dpiOf = (photoW: number, photoH: number, l: Look, w: number, h: number): number => { const b = photoSize(l.finish, w, h); return cropOf(photoW, photoH, b.w / b.h, l).w / (b.w / 25.4) }
