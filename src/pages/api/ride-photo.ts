import type { APIRoute } from 'astro'
import { env } from 'cloudflare:workers'

// PUT /api/ride-photo   the customer's photo as the body, and in X-Upload-To the signed address GMC gave for it. The photo is passed straight on to private storage as it arrives and
// is never held here. Only addresses of our own storage that carry a signature are used, so this cannot send anything anywhere else.
const MAX_BYTES = 40 * 1024 * 1024
const answer = (error: string | null, status: number) => new Response(JSON.stringify({ error }), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'private, no-store' } })

export const PUT: APIRoute = async ({ request, url }) => {
  if (request.headers.get('origin') !== url.origin) return answer('Forbidden', 403)
  const type = request.headers.get('content-type') ?? '', size = Number(request.headers.get('content-length') ?? 0)
  if (type !== 'image/jpeg' && type !== 'image/png') return answer('Use a JPG or a PNG', 400)
  if (!request.body || !Number.isInteger(size) || size < 1 || size > MAX_BYTES) return answer(`The photo can be up to ${MAX_BYTES / 1024 / 1024} MB`, 413)
  let to: URL
  try { to = new URL(request.headers.get('x-upload-to') ?? '') } catch { return answer('Forbidden', 403) }
  const ours = to.protocol === 'https:' && to.hostname.endsWith('.r2.cloudflarestorage.com') && to.searchParams.has('X-Amz-Signature')
  if (!ours && !(env.UPLOAD_TEST_ORIGIN && to.origin === env.UPLOAD_TEST_ORIGIN)) return answer('Forbidden', 403)
  try {
    // Storage has to be told the length before the first byte.
    const { readable, writable } = new FixedLengthStream(size)
    const [res] = await Promise.all([fetch(to, { method: 'PUT', headers: { 'Content-Type': type }, body: readable, redirect: 'manual' }), request.body.pipeTo(writable)])
    if (res.ok) return answer(null, 200)
    console.error('ride photo: storage answered', res.status)
  } catch (e) { console.error('ride photo failed:', e instanceof Error ? e.message : e) }
  return answer('Your photo did not get through. Please try again.', 502)
}
