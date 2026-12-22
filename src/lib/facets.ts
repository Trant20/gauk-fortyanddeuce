import type { Listing } from './catalogue'

// The filters the home page offers for the collection tree. Each top level branch GMC has (By Ride, Collections, and any added later) is one filter of its own, named after the branch.
// Inside it, every branch that some product is filed under or below is a choice. Pure, so it is easy to check.

export interface FacetNode { path: string, name: string, parent: string | null }
export interface Facet { path: string, name: string, nodes: FacetNode[] }

const under = (place: string, path: string): boolean => place === path || place.startsWith(path + '/')

export function buildFacets(listing: Listing): Facet[] {
  const tree = listing.tree ?? []
  const placed = listing.products.flatMap(p => p.places ?? [])
  const out: Facet[] = []
  for (const root of tree.filter(n => n.parent === null)) {
    const nodes = tree
      .filter(n => n.path.startsWith(root.path + '/') && placed.some(p => under(p, n.path)))
      .map(n => ({ path: n.path, name: n.name, parent: n.parent }))
    if (nodes.length > 0) out.push({ path: root.path, name: root.name, nodes })
  }
  return out
}
