namespace InvoiceApi.Application.DTOs
{
    public record InvoiceLineDTO(
        int? ProductId,
        string ServiceName,
        decimal UnitPrice,
        int Quantity,
        decimal LineTotal
    );

    public record InvoiceDTO(
        int Id,
        string InvoiceNumber,
        int OrderId,
        int UserId,
        string CustomerName,
        string CustomerEmail,
        string CustomerAddress,
        List<InvoiceLineDTO> Lines,
        decimal Subtotal,
        decimal TaxRate,
        decimal TaxAmount,
        decimal Total,
        DateTime IssuedAt,
        string Status,
        string? PickupCode,
        DateTime? PaidAt,
        string? PaymentMethod
    );
}
