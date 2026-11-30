// The shop sells in Vietnamese dong, so prices show as "150.000 VND" with no decimals.
// To use another currency, create frontend/.env with, for example, VITE_CURRENCY=USD.
const CURRENCY = (import.meta.env.VITE_CURRENCY as string | undefined) ?? 'VND'
export const PRICE_UNIT = 1000

export function formatPrice(value: number): string {
  if (CURRENCY) {
    return value.toLocaleString(undefined, { style: 'currency', currency: CURRENCY })
  }
  return value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })
}

export function formatDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '-'
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

/** #0007 style order number. */
export function formatOrderNo(id: number): string {
  return `#${String(id).padStart(4, '0')}`
}

/** "Tri Quoc" -> "TQ", "tester" -> "T" */
export function initials(text: string): string {
  const parts = text.trim().split(/\s+/).filter(Boolean)
  const letters = parts.length > 1 ? parts[0][0] + parts[parts.length - 1][0] : (parts[0] ?? '?')[0]
  return letters.toUpperCase()
}

/** ABCD1234 -> ABCD-1234, easier to read out loud. */
export function formatPickupCode(code: string): string {
  return code.length === 8 ? `${code.slice(0, 4)}-${code.slice(4)}` : code
}

/** What a person or scanner might type: any case, spaces, dashes. */
export function normalizeCode(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9]/g, '').toUpperCase()
}
