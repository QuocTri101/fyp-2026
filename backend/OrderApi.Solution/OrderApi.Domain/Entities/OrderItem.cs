namespace OrderApi.Domain.Entities
{
    /// <summary>One service on an order, for example "Tire change x 4".</summary>
    public class OrderItem
    {
        public int Id { get; set; }
        public int OrderId { get; set; }
        public int ProductId { get; set; }
        public int Quantity { get; set; }
    }
}
