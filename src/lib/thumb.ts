// Where a tile that a picture fills holds that picture. GMC sends it for a room picture (wall art), whose board hangs to one side of the room and would be cut off by the
// middle. Every other picture is held by its middle, so nothing is set.
export interface ThumbAt { x: number, y: number }

const pct = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 100
export const thumbPosition = (at: ThumbAt | null | undefined): string => (at && pct(at.x) && pct(at.y) ? `${at.x}% ${at.y}%` : '')
export const thumbStyle = (at: ThumbAt | null | undefined): string | undefined => { const p = thumbPosition(at); return p === '' ? undefined : `object-position:${p}` }
