namespace NotificationApi.Application.DTOs.Remote
{
    // Shapes of what the other services return through the gateway.
    // Only the fields the emails need are listed; extra JSON properties are ignored.

    // GET /api/orders/{id} (OrderApi)
    public record RemoteOrderItem(int ProductId, int Quantity);

    public record RemoteOrder(int Id, int ClientId, DateTime OrderDate, List<RemoteOrderItem> Items,
                              string? PickupCode = null);

    // GET /api/products/{id} (ProductApi)
    public record RemoteProduct(int Id, string Name, int Quantity, decimal Price);

    // GET /api/auth/{id} (AuthApi)
    public record RemoteUser(int Id, string Name, string PhoneNumber, string Address, string Email, string Role);

    // GET /api/invoices/{id} (InvoiceApi)
    public record RemoteInvoice(int Id, string InvoiceNumber, int OrderId, int UserId, decimal Total, DateTime IssuedAt);
}
