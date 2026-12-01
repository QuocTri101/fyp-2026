namespace OrderApi.Domain.Entities
{
    /// <summary>One booking. What was booked is in <see cref="Items"/>, one row per service.</summary>
    public class Order
    {
        public int Id { get; set; }
        public int ClientId { get; set; }
        public DateTime OrderDate { get; set; } = DateTime.UtcNow;
        public string? PickupCode { get; set; }
        public OrderStatus Status { get; set; } = OrderStatus.Confirmed;
        public DateTime? RedeemedAt { get; set; }
        public int? TechnicianId { get; set; }

        public List<OrderItem> Items { get; set; } = [];
    }
}
