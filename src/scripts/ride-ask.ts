// Asking GMC for what Make your own and Word art need. A picture's token only ever goes in the body, never in an address.

const GMC = document.body.dataset.gmc ?? '', SHOP = document.body.dataset.shop ?? ''
export const ready = GMC !== '' && SHOP !== ''

const address = (step: string): string => `${GMC}/api/public/shop/rides${step}?shop=${encodeURIComponent(SHOP)}`
// It is JSON, but sent as plain text: a browser asks GMC for leave before every call that says it is JSON, which is a second trip there and back each time something is changed.
export const post = (step: string, body: object, signal?: AbortSignal): Promise<Response> => fetch(address(step), { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify(body), signal })
export async function ask<T>(step: string, body: object, signal?: AbortSignal): Promise<{ data: T } | { error: string, status: number }> {
  try {
    const res = await post(step, body, signal), out = (await res.json().catch(() => null)) as { data?: T | null, error?: string | null } | null
    return res.ok && out?.data ? { data: out.data } : { error: out?.error ?? 'Something went wrong. Please try again.', status: res.status }
  } catch { return { error: 'That did not go through. Check your connection and try again.', status: 0 } }
}

// What a page needs of its own markup. A missing piece is a mistake of ours, so it says which.
export const $ = <T extends Element = HTMLElement>(sel: string): T => { const f = document.querySelector<T>(sel); if (!f) throw new Error(`the page is missing ${sel}`); return f }
export const all = (sel: string): HTMLElement[] => Array.from(document.querySelectorAll<HTMLElement>(sel))
export function press(sel: string, key: string, value: string): void { for (const b of all(sel)) b.setAttribute('aria-pressed', String(b.dataset[key] === value)) }
export function pick(label: string, on: boolean, act: () => void): HTMLButtonElement {
  const b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.setAttribute('aria-pressed', String(on)); b.addEventListener('click', act); return b
}
export function swatch(fill: string, name: string, on: boolean, act: () => void): HTMLButtonElement {
  const b = pick('', on, act); b.className = 'make-swatch'; b.style.background = fill; b.setAttribute('aria-label', name); b.title = name; return b
}
