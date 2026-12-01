import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ordersApi } from '../api/orders'
import type { Order } from '../api/orders'
import { servicesApi } from '../api/services'
import type { Service } from '../api/services'
import Alert from '../components/Alert'
import Barcode from '../components/Barcode'
import Button from '../components/Button'
import PageHeader from '../components/PageHeader'
import StatusBadge from '../components/StatusBadge'
import OrderItemsList from '../features/orders/OrderItemsList'
import CheckoutPanel from '../features/payments/CheckoutPanel'
import { useServices } from '../features/services/useServices'
import { formatDateTime, formatOrderNo, formatPickupCode, formatPrice, normalizeCode } from '../lib/format'
import { orderTotal, toServiceMap } from '../lib/orders'
import type { ServiceMap } from '../lib/orders'

type Result = { kind: 'order'; order: Order } | { kind: 'service'; service: Service }

const REFRESH_MS = 30_000

/**
 * The checkout counter. A USB scanner types the code and presses Enter, exactly like a keyboard,
 * so a focused text box is all it needs. Customers who are done also show up in the queue below,
 * so the code does not have to be typed at all.
 */
export default function CounterPage() {
  const { services } = useServices()
  const byId = useMemo(() => toServiceMap(services), [services])
  const inputRef = useRef<HTMLInputElement>(null)

  const [code, setCode] = useState('')
  const [result, setResult] = useState<Result | null>(null)
  const [queue, setQueue] = useState<Order[]>([])
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const loadQueue = useCallback(async () => {
    try {
      const all = await ordersApi.listAll()
      setQueue(all.filter((o) => o.status === 'Done').sort((a, b) => a.orderDate.localeCompare(b.orderDate)))
    } catch {
      // The queue is a convenience. Scanning still works without it.
    }
  }, [])

  useEffect(() => {
    void loadQueue()
    const timer = window.setInterval(() => void loadQueue(), REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [loadQueue])

  async function lookup(raw: string) {
    const clean = normalizeCode(raw)
    if (!clean) return
    setBusy(true)
    setError(null)
    setNotice(null)
    setResult(null)
    try {
      // A pickup code has 8 characters; a product barcode has 8 to 14 digits.
      // An 8-digit code could be either, so orders are tried first.
      if (clean.length === 8) {
        const order = await ordersApi.findByCode(clean)
        if (order) return setResult({ kind: 'order', order })
      }
      if (/^\d{8,14}$/.test(clean)) {
        const service = await servicesApi.findByBarcode(clean)
        if (service) return setResult({ kind: 'service', service })
      }
      setError(`Nothing matches "${raw.trim()}". Check the code and scan again.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not look up this code.')
    } finally {
      setBusy(false)
      inputRef.current?.select() // the next scan replaces this one
    }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    void lookup(code)
  }

  // The payment went through: show the order as paid and drop it from the queue.
  async function handlePaid(order: Order, message: string) {
    setNotice(message)
    setError(null)
    try {
      const fresh = order.pickupCode ? await ordersApi.findByCode(order.pickupCode) : null
      setResult({ kind: 'order', order: fresh ?? { ...order, status: 'Redeemed' } })
    } finally {
      await loadQueue()
      inputRef.current?.focus()
    }
  }

  function openFromQueue(order: Order) {
    setError(null)
    setNotice(null)
    setResult({ kind: 'order', order })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <>
      <PageHeader
        title="Counter"
        description="Take payment for finished jobs. Scan a customer's QR code, or pick them from the queue. Scan a product barcode to look it up."
      />

      <form onSubmit={handleSubmit} className="max-w-xl">
        <label htmlFor="scan" className="mb-1.5 block text-sm font-semibold">
          Scan or type a code
        </label>
        <div className="flex gap-3">
          <input
            id="scan"
            ref={inputRef}
            autoFocus
            autoComplete="off"
            spellCheck={false}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="7K4M-9QX2 or 2000000000015"
            className="w-full rounded-md border border-line bg-white px-4 py-3 font-display text-2xl tracking-wide"
          />
          <Button type="submit" disabled={busy || !code.trim()}>
            {busy ? 'Looking...' : 'Look up'}
          </Button>
        </div>
      </form>

      <div className="mt-6 max-w-xl space-y-4">
        {notice && <Alert kind="success" onDismiss={() => setNotice(null)}>{notice}</Alert>}
        {error && <Alert kind="error">{error}</Alert>}

        {result?.kind === 'order' && (
          <OrderResult
            order={result.order}
            byId={byId}
            services={services}
            onPaid={(message) => handlePaid(result.order, message)}
          />
        )}
        {result?.kind === 'service' && <ServiceResult service={result.service} />}
      </div>

      <section className="mt-10" aria-label="Waiting for payment">
        <h2 className="mb-3 font-display text-2xl">
          Waiting for payment <span className="text-steel">({queue.length})</span>
        </h2>
        {queue.length === 0 ? (
          <p className="max-w-xl rounded-xl border border-dashed border-line p-5 text-sm text-steel">
            No finished job is waiting. Jobs appear here as soon as a technician marks them finished.
          </p>
        ) : (
          <ul className="grid gap-3 md:grid-cols-2">
            {queue.map((o) => (
              <li key={o.id} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-white p-4">
                <div className="min-w-0">
                  <p>
                    <span className="plate">{formatOrderNo(o.id)}</span>
                    <span className="ml-2 text-sm text-steel">Customer #{o.clientId}</span>
                  </p>
                  <p className="mt-1 font-semibold tabular-nums">{formatPrice(orderTotal(o, byId))} <span className="text-xs font-normal text-steel">before VAT</span></p>
                </div>
                <Button size="sm" onClick={() => openFromQueue(o)}>
                  Checkout
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}

function OrderResult({
  order,
  byId,
  services,
  onPaid,
}: {
  order: Order
  byId: ServiceMap
  services: Service[]
  onPaid: (message: string) => void
}) {
  const redeemed = order.status === 'Redeemed'

  return (
    <section className="overflow-hidden rounded-xl border border-line bg-white" aria-label="Order found">
      <div className={`h-1.5 ${redeemed ? 'bg-ok' : 'hazard'}`} aria-hidden />
      <div className="space-y-4 p-5">
        <div className="flex items-center justify-between gap-3">
          <span className="plate">{formatOrderNo(order.id)}</span>
          <StatusBadge status={order.status} />
        </div>

        {order.status !== 'Done' && <OrderItemsList order={order} byId={byId} showPrices />}

        <dl className="grid grid-cols-2 gap-3 text-sm">
          <div>
            <dt className="text-steel">Customer</dt>
            <dd className="font-semibold tabular-nums">#{order.clientId}</dd>
          </div>
          <div>
            <dt className="text-steel">Ordered</dt>
            <dd className="font-semibold">{formatDateTime(order.orderDate)}</dd>
          </div>
          {order.pickupCode && (
            <div>
              <dt className="text-steel">Code</dt>
              <dd className="font-semibold tracking-widest">{formatPickupCode(order.pickupCode)}</dd>
            </div>
          )}
          {redeemed && order.redeemedAt && (
            <div>
              <dt className="text-steel">Paid</dt>
              <dd className="font-semibold">{formatDateTime(order.redeemedAt)}</dd>
            </div>
          )}
        </dl>

        {order.status === 'Confirmed' && (
          <p className="rounded-lg bg-chrome px-4 py-3 text-sm">
            The service has not started. A technician scans this code on the Jobs page when the customer arrives.
          </p>
        )}
        {order.status === 'InProgress' && (
          <p className="rounded-lg bg-chrome px-4 py-3 text-sm">
            A technician (#{order.technicianId}) is still working on this job. Take payment when it is finished.
          </p>
        )}
        {order.status === 'Done' && <CheckoutPanel orderId={order.id} services={services} onPaid={onPaid} />}
        {redeemed && (
          <p className="rounded-lg bg-bad/5 px-4 py-3 text-sm font-semibold text-bad">
            This order is already paid and closed. Do not hand over the service again.
          </p>
        )}
      </div>
    </section>
  )
}

function ServiceResult({ service }: { service: Service }) {
  return (
    <section className="rounded-xl border border-line bg-white p-5" aria-label="Product found">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="font-display text-3xl font-semibold leading-tight">{service.name}</p>
          <p className="mt-1 font-display text-2xl font-semibold tabular-nums">{formatPrice(service.price)}</p>
          <p className={`text-sm ${service.quantity <= 0 ? 'text-bad' : 'text-steel'}`}>
            {service.quantity <= 0 ? 'Fully booked' : `${service.quantity} available`}
          </p>
        </div>
        {service.barcode && <Barcode code={service.barcode} className="w-44" />}
      </div>
    </section>
  )
}
