import { env } from 'cloudflare:workers'

// The shop's one public address (SITE_URL in wrangler.jsonc), and whether it is open to search engines (INDEXABLE).
export const SITE = new URL(env.SITE_URL ?? 'https://fortyanddeuce.com').origin
const HOST = new URL(SITE).host
export const OPEN = env.INDEXABLE === 'true'

// Only the public address is ever shown to search engines: copies of the shop on other addresses would compete with it.
export const indexableAt = (url: URL): boolean => OPEN && url.host === HOST
// www. and the address the shop was built on send people to the public one, once it is open.
export const elsewhere = (url: URL): boolean => OPEN && (url.host === `www.${HOST}` || url.host === `shop.${HOST}`)
