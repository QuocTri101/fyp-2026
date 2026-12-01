import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import type { OrderInput, OrderItem } from '../../api/orders'
import type { Service } from '../../api/services'
import Alert from '../../components/Alert'
import Button from '../../components/Button'
import { formatPercent, formatPrice } from '../../lib/format'
import { toServiceMap } from '../../lib/orders'
import { useTaxRate } from '../invoices/useTaxRate'
import ServiceThumb from '../services/ServiceThumb'

const MAX_ITEMS = 30
const MAX_QUANTITY = 100

interface Row {
  key: number
  productId: string // '' until a service is chosen
  quantity: string
}

interface OrderFormProps {
  services: Service[]
  /** The services already on the order (when editing) or the one picked on the Services page. */
  initialItems?: OrderItem[]
  /** True when changing an existing order: its current quantities stay allowed even if stock has dropped. */
  editing?: boolean
  submitLabel: string
  onSubmit: (input: OrderInput) => Promise<void>
  onCancel: () => void
}

/** A booking can hold several services. Each row is one service and how many of it. */
export default function OrderForm({ services, initialItems, editing = false, submitLabel, onSubmit, onCancel }: OrderFormProps) {
  const nextKey = useRef(0)
  const newRow = (productId = '', quantity = '1'): Row => ({ key: nextKey.current++, productId, quantity })

  const [rows, setRows] = useState<Row[]>(() =>
    initialItems && initialItems.length > 0
      ? initialItems.map((i) => newRow(String(i.productId), String(i.quantity)))
      : [newRow()],
  )
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const taxRate = useTaxRate()

  const byId = toServiceMap(services)
  const priorQuantity = new Map((editing ? (initialItems ?? []) : []).map((i) => [i.productId, i.quantity]))

  const update = (key: number, change: Partial<Row>) =>
    setRows((current) => current.map((r) => (r.key === key ? { ...r, ...change } : r)))
  const remove = (key: number) => setRows((current) => current.filter((r) => r.key !== key))

  // Money for the rows that are filled in correctly. The server adds it up again when it matters.
  const lines = rows.flatMap((r) => {
    const service = byId.get(Number(r.productId))
    const qty = Number(r.quantity)
    return service && Number.isInteger(qty) && qty > 0 ? [{ row: r, service, qty }] : []
  })
  const subtotal = lines.reduce((sum, l) => sum + l.service.price * l.qty, 0)
  const tax = taxRate === null ? null : Math.round(subtotal * taxRate)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)

    const filled = rows.filter((r) => r.productId !== '')
    if (filled.length === 0) return setError('Choose at least one service.')

    // The same service in two rows becomes one row with the quantities added.
    const merged = new Map<number, number>()
    for (const r of filled) {
      const service = byId.get(Number(r.productId))
      const qty = Number(r.quantity)
      if (!service) return setError('One of the chosen services no longer exists. Pick it again.')
      if (!Number.isInteger(qty) || qty < 1 || qty > MAX_QUANTITY)
        return setError(`The quantity of ${service.name} must be a whole number from 1 to ${MAX_QUANTITY}.`)
      merged.set(service.id, (merged.get(service.id) ?? 0) + qty)
    }
    for (const [productId, qty] of merged) {
      const service = byId.get(productId)!
      // A service already on this order keeps its quantity even if the stock has dropped since.
      if (qty > service.quantity && qty > (priorQuantity.get(productId) ?? 0))
        return setError(`Only ${service.quantity} available for ${service.name}.`)
    }

    setBusy(true)
    try {
      await onSubmit({ items: [...merged].map(([productId, quantity]) => ({ productId, quantity })) })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the order.')
      setBusy(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {error && <Alert kind="error">{error}</Alert>}

      <ul className="space-y-3">
        {rows.map((r, index) => {
          const service = byId.get(Number(r.productId))
          const qty = Number(r.quantity)
          const lineTotal = service && Number.isInteger(qty) && qty > 0 ? service.price * qty : null
          return (
            <li key={r.key} className="rounded-lg border border-line p-3">
              <div className="flex items-start gap-3">
                <ServiceThumb service={service} name={service?.name ?? '?'} />
                <div className="grid min-w-0 flex-1 gap-3 sm:grid-cols-[1fr_6rem]">
                  <div>
                    <label htmlFor={`service-${r.key}`} className="mb-1 block text-xs font-semibold text-steel">
                      Service {rows.length > 1 ? index + 1 : ''}
                    </label>
                    <select
                      id={`service-${r.key}`}
                      value={r.productId}
                      onChange={(e) => update(r.key, { productId: e.target.value })}
                      className="w-full rounded-md border border-line bg-white px-3 py-2.5 text-sm"
                    >
                      <option value="">Choose a service</option>
                      {services.map((s) => (
                        <option
                          key={s.id}
                          value={s.id}
                          // A service picked in another row is not offered again.
                          disabled={rows.some((other) => other.key !== r.key && other.productId === String(s.id))}
                        >
                          {s.name} - {formatPrice(s.price)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label htmlFor={`qty-${r.key}`} className="mb-1 block text-xs font-semibold text-steel">
                      Quantity
                    </label>
                    <input
                      id={`qty-${r.key}`}
                      type="number"
                      min="1"
                      max={MAX_QUANTITY}
                      step="1"
                      value={r.quantity}
                      onChange={(e) => update(r.key, { quantity: e.target.value })}
                      className="w-full rounded-md border border-line bg-white px-3 py-2.5 text-sm tabular-nums"
                    />
                  </div>
                </div>
              </div>
              <div className="mt-2 flex items-center justify-between gap-3 pl-[3.25rem] text-sm">
                <span className="font-semibold tabular-nums">{lineTotal === null ? '-' : formatPrice(lineTotal)}</span>
                {rows.length > 1 && (
                  <button
                    type="button"
                    onClick={() => remove(r.key)}
                    className="rounded px-1 text-bad underline-offset-2 hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      {rows.length < MAX_ITEMS && (
        <Button variant="secondary" onClick={() => setRows((current) => [...current, newRow()])}>
          Add another service
        </Button>
      )}

      <dl className="space-y-1.5 rounded-lg bg-chrome px-4 py-3 text-sm">
        <div className="flex justify-between">
          <dt className="text-steel">Subtotal</dt>
          <dd className="tabular-nums">{formatPrice(subtotal)}</dd>
        </div>
        {tax !== null && taxRate !== null && (
          <div className="flex justify-between">
            <dt className="text-steel">VAT {formatPercent(taxRate)}</dt>
            <dd className="tabular-nums">{formatPrice(tax)}</dd>
          </div>
        )}
        <div className="flex items-baseline justify-between border-t border-line pt-2">
          <dt className="font-semibold">Total to pay</dt>
          <dd className="font-display text-3xl font-semibold tabular-nums">{formatPrice(subtotal + (tax ?? 0))}</dd>
        </div>
      </dl>

      <div className="flex justify-end gap-3 pt-2">
        <Button variant="secondary" onClick={onCancel} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving...' : submitLabel}
        </Button>
      </div>
    </form>
  )
}
