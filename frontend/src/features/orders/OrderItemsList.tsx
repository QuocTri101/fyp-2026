import type { Order } from '../../api/orders'
import { formatPrice } from '../../lib/format'
import { itemName, itemTotal } from '../../lib/orders'
import type { ServiceMap } from '../../lib/orders'
import ServiceThumb from '../services/ServiceThumb'

interface OrderItemsListProps {
  order: Order
  byId: ServiceMap
  /** Show the price of each row too. */
  showPrices?: boolean
}

/** The services on an order, one row each, with their pictures. */
export default function OrderItemsList({ order, byId, showPrices = false }: OrderItemsListProps) {
  return (
    <ul className="space-y-2">
      {order.items.map((item) => (
        <li key={item.productId} className="flex items-center gap-3">
          <ServiceThumb service={byId.get(item.productId)} name={itemName(item, byId)} />
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold">{itemName(item, byId)}</p>
            <p className="text-sm text-steel">Quantity {item.quantity}</p>
          </div>
          {showPrices && <p className="font-semibold tabular-nums">{formatPrice(itemTotal(item, byId))}</p>}
        </li>
      ))}
    </ul>
  )
}
