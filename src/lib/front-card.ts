import type { Picker, PickVariant } from './art-picker'

// The front card: the card the art carousel stops on when the shop opens. GMC sends the everyday card (the shop's headline) and, when one is due, a promo
// card with its times. The shop swaps them itself at the exact minute. Pure, so it is easy to check.

export interface FrontWords { heading: string, text: string, button_text: string, button_url: string | null }
export interface EverydayCard extends FrontWords { play: boolean }
export interface PromoCard extends FrontWords { image_url: string | null, darkness: number, starts_at: string | null, ends_at: string | null }
// force is sent for a signed preview link: show the promo whatever its times.
export interface Front { everyday: EverydayCard | null, promo: PromoCard | null, force?: boolean }

export interface ShownCard extends FrontWords { kind: 'everyday' | 'promo', play: boolean, image: string | null, darkness: number }

const due = (p: PromoCard, now: number): boolean => (p.starts_at === null || Date.parse(p.starts_at) <= now) && (p.ends_at === null || Date.parse(p.ends_at) > now)

// The card to show, or none. Someone who arrives on a filtered link (Bikes, or a search) goes straight to the art.
export function frontFor(front: Front | undefined, now: number, filtered: boolean): ShownCard | null {
  if (!front) return null
  const promo = front.promo
  if (promo && front.force) return { ...words(promo), kind: 'promo', play: false, image: promo.image_url, darkness: promo.darkness }
  if (filtered) return null
  if (promo && due(promo, now)) return { ...words(promo), kind: 'promo', play: false, image: promo.image_url, darkness: promo.darkness }
  return front.everyday ? { ...words(front.everyday), kind: 'everyday', play: front.everyday.play && front.everyday.heading.split('\n').length === 3, image: null, darkness: EVERYDAY_DARK } : null
}
const EVERYDAY_DARK = 66
const words = (c: FrontWords): FrontWords => ({ heading: c.heading, text: c.text, button_text: c.button_text, button_url: c.button_url })

// How big the headline is, as a share of the card's width: as big as its longest line allows.
export const headingSize = (heading: string): number => Math.min(19, Math.round((206 / Math.max(...heading.split('\n').map(l => l.length), 1)) * 10) / 10)

export interface Show { arts: string[], things: PickVariant[] }
const WALL = /wood|canvas|alloy|metal/
// The pictures the show plays: four artworks, then the last of them on something to wear, a mug and a wall print. Null when no artwork comes on enough things.
export function showOf(picker: Picker): Show | null {
  const things = (vs: PickVariant[]): PickVariant[] => {
    const wear = vs.find(v => !/mug/.test(v.type) && !WALL.test(v.type)), mug = vs.find(v => /mug/.test(v.type)), wall = vs.find(v => WALL.test(v.type))
    return [wear, mug, wall].filter((v): v is PickVariant => !!v)
  }
  const star = picker.arts.find(a => things(a.variants).length === 3)
  if (!star || picker.arts.length < 4) return null
  return { arts: [...picker.arts.filter(a => a !== star).slice(0, 3).map(a => a.art), star.art], things: things(star.variants) }
}
