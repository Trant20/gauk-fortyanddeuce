import type { Listing } from './catalogue'
import type { Picker } from './art-picker'

// The filters the home page offers for the collection tree. Each top level branch GMC has (By Ride, Collections, and any added later) is one filter of its own, named after the branch.
// Inside it, every branch that some product is filed under or below is a choice, with a picture of the first art in it. Pure, so it is easy to check.

export interface FacetNode { path: string, name: string, parent: string | null, cover: string | null }
export interface Facet { path: string, name: string, nodes: FacetNode[] }

const under = (place: string, path: string): boolean => place === path || place.startsWith(path + '/')

export function buildFacets(listing: Listing, picker: Picker | null): Facet[] {
  const tree = listing.tree ?? []
  const placed = listing.products.flatMap(p => p.places ?? [])
  const coverOf = (path: string): string | null => picker?.arts.find(a => a.places.some(p => under(p, path)))?.art ?? null
  const out: Facet[] = []
  for (const root of tree.filter(n => n.parent === null)) {
    const nodes = tree
      .filter(n => n.path.startsWith(root.path + '/') && placed.some(p => under(p, n.path)))
      .map(n => ({ path: n.path, name: n.name, parent: n.parent, cover: coverOf(n.path) }))
    if (nodes.length > 0) out.push({ path: root.path, name: root.name, nodes })
  }
  return out
}
