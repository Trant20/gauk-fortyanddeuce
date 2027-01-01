// Counting visitors, our own way. The same file is in every GAUK site, and only GMC decides what is counted (lib/visits there).
// The page talks to this site only: /g.js is the small script that notices what a visitor does, /g is where it reports, and this passes it on to GMC.
// Two cookies, neither readable by the page: who (the same browser next time) and the visit (until half an hour of nothing). /g/off turns it off on every site.
//
// Changing this file: change it in every site, so they all behave the same.

const GMC = 'https://gauk-mission-control.vercel.app'
const WHO = 'g_who', VISIT = 'g_visit', OFF = 'g_off'
const YEAR = 60 * 60 * 24 * 365, HALF_HOUR = 60 * 30
const MAX_BODY = 24_000
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
// Turning counting off goes round every site, one hop each, because a browser only lets a site change its own cookies. It ends where the button is.
const ROUND = ['gaukmotorbuzz.com', 'fortyanddeuce.com', 'gaukantiques.com', 'gaukinsurance.com', 'gaukreceipts.com', 'wealthnessblog.com', 'gaukauth.com']
const END = 'https://gaukauth.com/privacy'

interface Site {
  /** The site's real address. Anywhere else (a test copy) nothing is counted. */
  host: string
  /** The cookie that holds a member's sign-in, when this site has one */
  token?: string
}
declare const HTMLRewriter: undefined | (new () => { on(sel: string, h: { element(e: { append(html: string, o: { html: boolean }): void }): void }): { transform(r: Response): Response } })

const cookiesOf = (req: Request): Record<string, string> => Object.fromEntries((req.headers.get('cookie') ?? '').split(/; */).filter(Boolean).map(c => { const i = c.indexOf('='); return [c.slice(0, i), c.slice(i + 1)] }))
const cookie = (name: string, value: string, age: number): string => `${name}=${value}; Path=/; Max-Age=${age}; HttpOnly; Secure; SameSite=Lax`
const known = (v: string | undefined): string | null => (v && UUID.test(v) ? v : null)
const plain = (body: BodyInit | null, status: number, headers: Record<string, string> = {}): Response => new Response(body, { status, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', ...headers } })

/** Goes round everything a site answers. Returns what the site would have, with the counting added to its pages. */
export async function countVisits(req: Request, site: Site, next: () => Promise<Response>): Promise<Response> {
  const url = new URL(req.url)
  if (url.hostname !== site.host) return next()
  if (url.pathname === '/g.js' && req.method === 'GET') return script(site)
  if (url.pathname === '/g' && req.method === 'POST') return report(req, site)
  if ((url.pathname === '/g/off' || url.pathname === '/g/on') && req.method === 'GET') return turn(url, site)
  const res = await next()
  try { return page(req, url, res) } catch (e) { console.error('visits:', e instanceof Error ? e.message : String(e)); return res }
}

// The script, kept for five minutes. When GMC cannot be reached the page gets an empty one and carries on.
async function script(site: Site): Promise<Response> {
  const headers = { 'Content-Type': 'text/javascript; charset=utf-8' }
  try {
    const res = await fetch(`${GMC}/api/public/visits/script?site=${site.host}`, { signal: AbortSignal.timeout(4000), cf: { cacheTtl: 300, cacheEverything: true } } as RequestInit)
    if (!res.ok) throw new Error(`GMC answered ${res.status}`)
    return plain(await res.text(), 200, { ...headers, 'Cache-Control': 'public, max-age=300, stale-while-revalidate=86400' })
  } catch (e) {
    console.error('visits script:', e instanceof Error ? e.message : String(e))
    return plain('', 200, { ...headers, 'Cache-Control': 'public, max-age=30' })
  }
}

function page(req: Request, url: URL, res: Response): Response {
  // A page opened through MotorBuzz's offline helper does not say it is a page, so only what comes back is looked at
  const wanted = req.method === 'GET' && (res.headers.get('content-type') ?? '').includes('text/html')
  const jar = cookiesOf(req)
  if (!wanted || jar[OFF] || typeof HTMLRewriter === 'undefined' || !res.body) return res
  const out = new HTMLRewriter().on('head', { element(e) { e.append('<script src="/g.js" async></script>', { html: true }) } }).transform(new Response(res.body, res))
  // Someone who came by a link from another of our sites starts here as the same person. A browser already known here keeps its own code, and GMC joins the two.
  const across = url.searchParams.get('_g')?.split('.')[0]
  if (!known(jar[WHO])) out.headers.append('Set-Cookie', cookie(WHO, crypto.randomUUID(), YEAR))
  if (!known(jar[VISIT]) || (across && !known(jar[WHO]))) out.headers.append('Set-Cookie', cookie(VISIT, crypto.randomUUID(), HALF_HOUR))
  return out
}

async function report(req: Request, site: Site): Promise<Response> {
  const jar = cookiesOf(req), who = known(jar[WHO]), visit = known(jar[VISIT]) ?? crypto.randomUUID()
  const origin = req.headers.get('origin')
  // Only this site's own pages, and only a browser that keeps cookies
  if (jar[OFF] || !who || (origin && origin.replace(/^https?:\/\//, '') !== site.host)) return plain(null, 204)
  let sent: Record<string, unknown>
  try {
    const text = await req.text()
    if (text.length > MAX_BODY) return plain(null, 413)
    sent = JSON.parse(text) as Record<string, unknown>
  } catch { return plain(null, 400) }
  const token = site.token ? jar[site.token] : undefined
  try {
    const res = await fetch(`${GMC}/api/public/visits`, {
      method: 'POST', signal: AbortSignal.timeout(8000),
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify({
        ref: sent.ref, q: sent.q, from: sent.from, items: sent.items, site: site.host, visitor: who, session: visit,
        country: req.headers.get('cf-ipcountry'), ua: req.headers.get('user-agent'), ip: req.headers.get('cf-connecting-ip'),
      }),
    })
    if (!res.ok) console.error(`visits: GMC answered ${res.status}`)
  } catch (e) { console.error('visits:', e instanceof Error ? e.message : String(e)) }
  return plain(JSON.stringify({ v: who }), 200, { 'Content-Type': 'application/json', 'Set-Cookie': cookie(VISIT, visit, HALF_HOUR) })
}

function turn(url: URL, site: Site): Response {
  const off = url.pathname === '/g/off', after = ROUND[ROUND.indexOf(site.host) + 1]
  const res = plain(null, 302, { Location: after ? `https://${after}${url.pathname}` : `${END}?counting=${off ? 'off' : 'on'}`, 'Referrer-Policy': 'no-referrer' })
  res.headers.append('Set-Cookie', cookie(OFF, off ? '1' : '', off ? YEAR : 0))
  if (off) for (const name of [WHO, VISIT]) res.headers.append('Set-Cookie', cookie(name, '', 0))
  return res
}
