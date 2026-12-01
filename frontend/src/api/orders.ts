import { createCacheBuster } from './cache'
import { ApiError, http } from './http'
import type { ApiResponse } from './types'

/** One service on an order, for example "Tire change x 4". */
export interface OrderItem {
  productId: number
  quantity: number
}

/**
 * One booking. What was booked is in `items`, one row per service.
 */
export interface Order {
  id: number
  clientId: number
  orderDate: string
  items: OrderItem[]
  /** The text inside the customer's QR code. Set by the server. */
  pickupCode: string | null
  status: OrderStatus
  redeemedAt: string | null
  /** The user who started the job. Null until a technician scans the QR code. */
  technicianId: number | null
}

/**
 * Confirmed: booked online. InProgress: a technician scanned the QR code and is working.
 * Done: work finished, the customer has to pay. Redeemed: an admin took the payment.
 */
export type OrderStatus = 'Confirmed' | 'InProgress' | 'Done' | 'Redeemed'

/** What the user chooses. The id, client and date are filled in by this module. */
export interface OrderInput {
  items: OrderItem[]
}

const BASE = '/api/orders'
const cache = createCacheBuster()

async function expectSuccess(request: Promise<ApiResponse>): Promise<string> {
  const res = await request
  if (!res.flag) throw new ApiError(400, res.message)
  cache.bust()
  return res.message
}

/** OrderApi answers 404 when nothing matches. For the UI that is just an empty list. */
async function getList(path: string): Promise<Order[]> {
  try {
    return await http.get<Order[]>(path, cache.headers())
  } catch (err) {
    if (err instanceof ApiError && err.status === 404) return []
    throw err
  }
}

export const ordersApi = {
  /** Every order (admin view). */
  listAll: () => getList(BASE),

  /** One customer's orders. */
  listForClient: (clientId: number) => getList(`${BASE}/client/${clientId}`),

  /** Staff: what does this QR code belong to? Null when no order has it. */
  async findByCode(code: string): Promise<Order | null> {
    try {
      return await http.get<Order>(`${BASE}/code/${encodeURIComponent(code)}`, cache.headers())
    } catch (err) {
      if (err instanceof ApiError && (err.status === 404 || err.status === 400)) return null
      throw err
    }
  },

  /** Technician: the customer arrived, start the job. Works once per code. */
  start: (code: string) => expectSuccess(http.post<ApiResponse>(`${BASE}/start`, { code })),

  /** Technician: the work is finished. Only the technician who started the job may do it. */
  finish: (orderId: number) => expectSuccess(http.post<ApiResponse>(`${BASE}/${orderId}/finish`)),

  /**
   * Places the booking. Gives back the server's message and the new order's id, so the
   * QR code can be shown straight away.
   */
  async create(clientId: number, input: OrderInput): Promise<{ message: string; orderId: number | null }> {
    const res = await http.post<ApiResponse & { orderId?: number }>(BASE, {
      id: 0,
      clientId,
      orderDate: new Date().toISOString(),
      items: input.items,
    })
    if (!res.flag) throw new ApiError(400, res.message)
    cache.bust()
    return { message: res.message, orderId: res.orderId ?? null }
  },

  /** Replaces the list of services. Only a booking that has not started can be changed. */
  update: (order: Order, input: OrderInput) =>
    expectSuccess(http.put<ApiResponse>(BASE, { ...order, items: input.items })),

  remove: (order: Order) => expectSuccess(http.delete<ApiResponse>(`${BASE}/${order.id}`)),
}
