/**
 * The shop sells in Vietnamese dong, so prices show as "150.000 VND" with no decimals.
 * To use another currency, create frontend/.env with, for example, VITE_CURRENCY=USD.
 */
const CURRENCY = (import.meta.env.VITE_CURRENCY as string | undefined) ?? 'VND'

/** The admin types prices in thousands: 150 means 150.000 VND (the smallest note is 1.000). */
export const PRICE_UNIT = 1000

export function formatPrice(value: number): string {
  return value.toLocaleString('vi-VN', { style: 'currency', currency: CURRENCY, currencyDisplay: 'code' })
}

export function formatDateTime(iso: string): string {
  // The server stores UTC but sends no "Z", so tell the browser it is UTC
  const hasZone = /[zZ]|[+-]\d{2}:?\d{2}$/.test(iso)
  const date = new Date(hasZone ? iso : iso + 'Z')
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

/** 0.1 -> "10%" */
export function formatPercent(fraction: number): string {
  return `${Math.round(fraction * 1000) / 10}%`
}

/** Digits only: what is left of "1.250.000 VND" after typing. */
export function parseMoney(raw: string): number {
  const digits = raw.replace(/\D/g, '')
  return digits ? Number(digits) : 0
}

/** 1250000 -> "1.250.000" (for a money text box). Empty for 0. */
export function formatMoneyInput(value: number): string {
  return value > 0 ? value.toLocaleString('vi-VN') : ''
}
