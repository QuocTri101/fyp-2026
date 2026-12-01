import type { Order, OrderItem } from '../api/orders'
import type { Service } from '../api/services'

export type ServiceMap = Map<number, Service>

export function toServiceMap(services: Service[]): ServiceMap {
  return new Map(services.map((s) => [s.id, s]))
}

export function itemName(item: OrderItem, byId: ServiceMap): string {
  return byId.get(item.productId)?.name ?? `Service ${item.productId}`
}

/** Price of one row at today's catalog price. */
export function itemTotal(item: OrderItem, byId: ServiceMap): number {
  return (byId.get(item.productId)?.price ?? 0) * item.quantity
}

/** Before VAT. */
export function orderTotal(order: Order, byId: ServiceMap): number {
  return order.items.reduce((sum, item) => sum + itemTotal(item, byId), 0)
}

/** "Car wash", or "Car wash + 2 more" when there are several services. */
export function orderTitle(order: Order, byId: ServiceMap): string {
  const [first, ...rest] = order.items
  if (!first) return 'Empty order'
  const name = itemName(first, byId)
  return rest.length === 0 ? name : `${name} + ${rest.length} more`
}

/** "Car wash x 1, Tire change x 4" */
export function orderLines(order: Order, byId: ServiceMap): string {
  return order.items.map((i) => `${itemName(i, byId)} x ${i.quantity}`).join(', ')
}
