// Money and delivery wording, shared by the server and the browser.

export function money(minor: number, currency: string): string {
  return new Intl.NumberFormat('en', { style: 'currency', currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: minor % 100 === 0 ? 0 : 2 }).format(minor / 100)
}

export function deliveryText(min: number | null, max: number | null): string {
  if (min && max && min !== max) return `${min} to ${max} days`
  const n = max ?? min
  return n ? `about ${n} days` : ''
}

export const cmToInches = (cm: number): number => Math.round((cm / 2.54) * 10) / 10
