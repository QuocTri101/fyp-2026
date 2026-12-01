using OrderApi.Domain.Entities;

namespace OrderApi.Application.DTOs.Conversions
{
    public static class OrderConversion
    {
        public static Order ToEntity(OrderDTO order) => new()
        {
            Id = order.Id,
            ClientId = order.ClientId,
            OrderDate = order.OrderDate,
            Items = MergeItems(order.Items)
        };

        /// <summary>Two rows for the same service become one row with the quantities added.</summary>
        public static List<OrderItem> MergeItems(IEnumerable<OrderItemDTO> items) =>
            items.GroupBy(i => i.ProductId)
                 .Select(g => new OrderItem { ProductId = g.Key, Quantity = g.Sum(i => i.Quantity) })
                 .ToList();

        private static OrderDTO ToDto(Order o) => new(
            o.Id,
            o.ClientId,
            o.OrderDate,
            o.Items.OrderBy(i => i.Id).Select(i => new OrderItemDTO(i.ProductId, i.Quantity)).ToList(),
            o.PickupCode,
            o.Status.ToString(),
            o.RedeemedAt,
            o.TechnicianId);

        public static (OrderDTO?, IEnumerable<OrderDTO>?) FromEntity(Order? order, IEnumerable<Order>? orders)
        {
            //return single
            if (order is not null || orders is null)
                return (ToDto(order!), null);

            //return list
            return (null, orders.Select(ToDto).ToList());
        }
    }
}
