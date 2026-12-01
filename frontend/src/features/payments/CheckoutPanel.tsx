import { useEffect, useState } from 'react'
import { invoicesApi, PAYMENT_METHODS } from '../../api/invoices'
import type { Invoice, PaymentMethod } from '../../api/invoices'
import Alert from '../../components/Alert'
import Button from '../../components/Button'
import { formatMoneyInput, formatPercent, formatPrice, parseMoney } from '../../lib/format'
import { toServiceMap } from '../../lib/orders'
import type { Service } from '../../api/services'
import ServiceThumb from '../services/ServiceThumb'

const METHOD_LABEL: Record<PaymentMethod, string> = {
  Cash: 'Cash',
  Transfer: 'Bank transfer',
  Card: 'Card',
}

/** Notes the customer is likely to hand over. */
const QUICK_AMOUNTS = [50_000, 100_000, 200_000, 500_000, 1_000_000, 2_000_000, 5_000_000]

interface CheckoutPanelProps {
  orderId: number
  services: Service[]
  /** Called with the server's message once the order is closed and the invoice is paid. */
  onPaid: (message: string) => void
}

/**
 * The bill and the "Take payment" button. Taking payment closes the order and marks its invoice
 * paid in one step, so nobody has to type a QR code again.
 */
export default function CheckoutPanel({ orderId, services, onPaid }: CheckoutPanelProps) {
  const [bill, setBill] = useState<Invoice | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [method, setMethod] = useState<PaymentMethod>('Cash')
  const [received, setReceived] = useState(0)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    setBill(null)
    setLoadError(null)
    invoicesApi.preview(orderId).then(
      (invoice) => {
        if (alive) setBill(invoice)
      },
      (err) => {
        if (alive) setLoadError(err instanceof Error ? err.message : 'Could not load the bill.')
      },
    )
    return () => {
      alive = false
    }
  }, [orderId])

  if (loadError) return <Alert kind="error">{loadError}</Alert>
  if (!bill) return <div className="h-48 animate-pulse rounded-lg bg-chrome" aria-label="Loading the bill" />

  const byId = toServiceMap(services)
  const total = bill.total
  // Leaving the box empty means the customer paid the exact amount.
  const enough = method !== 'Cash' || received === 0 || received >= total
  const change = method === 'Cash' && received > total ? received - total : 0

  async function handlePay() {
    setBusy(true)
    setError(null)
    try {
      onPaid(await invoicesApi.payOrder(orderId, method))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not take the payment.')
      setBusy(false)
    }
  }

  return (
    <div className="space-y-4">
      <ul className="divide-y divide-line rounded-lg border border-line">
        {bill.lines.map((line) => (
          <li key={`${line.productId}-${line.serviceName}`} className="flex items-center gap-3 px-3 py-2.5">
            <ServiceThumb service={line.productId === null ? undefined : byId.get(line.productId)} name={line.serviceName} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-semibold">{line.serviceName}</p>
              <p className="text-sm text-steel">
                {line.quantity} x {formatPrice(line.unitPrice)}
              </p>
            </div>
            <p className="font-semibold tabular-nums">{formatPrice(line.lineTotal)}</p>
          </li>
        ))}
      </ul>

      <dl className="space-y-1.5 rounded-lg bg-chrome px-4 py-3 text-sm">
        <div className="flex justify-between">
          <dt className="text-steel">Subtotal</dt>
          <dd className="tabular-nums">{formatPrice(bill.subtotal)}</dd>
        </div>
        <div className="flex justify-between">
          <dt className="text-steel">VAT {formatPercent(bill.taxRate)}</dt>
          <dd className="tabular-nums">{formatPrice(bill.taxAmount)}</dd>
        </div>
        <div className="flex items-baseline justify-between border-t border-line pt-2">
          <dt className="font-semibold">Total to pay</dt>
          <dd className="font-display text-4xl font-semibold tabular-nums">{formatPrice(total)}</dd>
        </div>
      </dl>

      <fieldset>
        <legend className="mb-1.5 text-sm font-semibold">How did the customer pay?</legend>
        <div className="grid grid-cols-3 gap-2" role="radiogroup">
          {PAYMENT_METHODS.map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={method === m}
              onClick={() => setMethod(m)}
              className={`rounded-md border px-3 py-2.5 text-sm font-semibold ${
                method === m ? 'border-ink bg-ink text-white' : 'border-line bg-white hover:border-ink'
              }`}
            >
              {METHOD_LABEL[m]}
            </button>
          ))}
        </div>
      </fieldset>

      {method === 'Cash' && (
        <div>
          <label htmlFor="received" className="mb-1.5 block text-sm font-semibold">
            Cash received (optional)
          </label>
          <div className="flex items-center gap-2">
            <input
              id="received"
              inputMode="numeric"
              autoComplete="off"
              value={formatMoneyInput(received)}
              onChange={(e) => setReceived(parseMoney(e.target.value))}
              placeholder="Leave empty if it is the exact amount"
              className="w-full rounded-md border border-line bg-white px-3 py-2.5 text-sm tabular-nums"
            />
            <span className="text-sm text-steel">VND</span>
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" onClick={() => setReceived(total)}>
              Exact
            </Button>
            {QUICK_AMOUNTS.map((amount) => (
              <Button key={amount} variant="secondary" size="sm" onClick={() => setReceived(amount)}>
                {amount.toLocaleString('vi-VN')}
              </Button>
            ))}
          </div>
          {received > 0 && (
            <p className={`mt-2 text-sm font-semibold ${enough ? 'text-ok' : 'text-bad'}`}>
              {enough
                ? change > 0
                  ? `Give back ${formatPrice(change)}`
                  : 'Exact amount, no change'
                : `Short by ${formatPrice(total - received)}`}
            </p>
          )}
        </div>
      )}

      {error && <Alert kind="error">{error}</Alert>}

      <Button className="w-full" disabled={busy || !enough} onClick={handlePay}>
        {busy ? 'Working...' : `Take payment of ${formatPrice(total)}`}
      </Button>
      <p className="text-center text-xs text-steel">
        This closes the order and marks the invoice as paid.
      </p>
    </div>
  )
}
