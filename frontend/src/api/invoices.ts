import { createCacheBuster } from './cache'
import { ApiError, http } from './http'
import type { ApiResponse } from './types'

export type InvoiceStatus = 'Issued' | 'Paid' | 'Void'

/** How the customer paid at the counter. */
export type PaymentMethod = 'Cash' | 'Transfer' | 'Card'
export const PAYMENT_METHODS: PaymentMethod[] = ['Cash', 'Transfer', 'Card']

/** One service on an invoice. The name and price are copies, so they never change afterwards. */
export interface InvoiceLine {
  /** Null on invoices made before an invoice could have several lines. */
  productId: number | null
  serviceName: string
  unitPrice: number
  quantity: number
  lineTotal: number
}

export interface Invoice {
  id: number
  invoiceNumber: string
  orderId: number
  userId: number
  customerName: string
  customerEmail: string
  customerAddress: string
  lines: InvoiceLine[]
  subtotal: number
  /** A fraction: 0.1 means 10%. */
  taxRate: number
  taxAmount: number
  total: number
  issuedAt: string
  status: InvoiceStatus
  /** Copied from the order when the invoice was made. Null for orders from before QR codes. */
  pickupCode: string | null
  paidAt: string | null
  paymentMethod: PaymentMethod | null
}

const BASE = '/api/invoices'
const cache = createCacheBuster()

let taxRateRequest: Promise<number> | null = null

export const invoicesApi = {
  /** Admins get every invoice, everyone else only their own. */
  async list(): Promise<Invoice[]> {
    try {
      return await http.get<Invoice[]>(BASE, cache.headers())
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) return []
      throw err
    }
  },

  /** The VAT rate as a fraction (0.1 = 10%). Asked once, then remembered. */
  taxRate(): Promise<number> {
    taxRateRequest ??= http.get<{ taxRate: number }>(`${BASE}/tax-rate`).then(
      (r) => r.taxRate,
      (err) => {
        taxRateRequest = null // try again next time
        throw err
      },
    )
    return taxRateRequest
  },

  /** Admin: the bill for an order. If the order has an invoice this is that invoice, otherwise the one it would get. */
  preview: (orderId: number) => http.get<Invoice>(`${BASE}/preview/${orderId}`),

  /** One invoice per order. The API refuses a second one and says so in the message. */
  async createFromOrder(orderId: number): Promise<string> {
    const res = await http.post<ApiResponse>(`${BASE}/from-order/${orderId}`)
    if (!res.flag) throw new ApiError(400, res.message)
    cache.bust()
    return res.message
  },

  /**
   * Admin: take the payment. One call makes the invoice if there is none, closes the order
   * (Awaiting payment -> Paid) and marks the invoice paid. Only a finished job can be paid.
   */
  async payOrder(orderId: number, method: PaymentMethod): Promise<string> {
    const res = await http.post<ApiResponse>(`${BASE}/pay-order/${orderId}`, { method })
    if (!res.flag) throw new ApiError(400, res.message)
    cache.bust()
    return res.message
  },

  /** Admin: Issued or Void. (Paid goes through payOrder, so the order is closed as well.) */
  async setStatus(invoiceId: number, status: Exclude<InvoiceStatus, 'Paid'>): Promise<string> {
    const res = await http.put<ApiResponse>(`${BASE}/${invoiceId}/status`, { status })
    if (!res.flag) throw new ApiError(400, res.message)
    cache.bust()
    return res.message
  },

  /** Downloads the PDF through the browser's normal save flow. */
  async downloadPdf(invoice: Invoice): Promise<void> {
    const blob = await http.getBlob(`${BASE}/${invoice.id}/pdf`)
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${invoice.invoiceNumber}.pdf`
    link.click()
    URL.revokeObjectURL(url)
  },
}
