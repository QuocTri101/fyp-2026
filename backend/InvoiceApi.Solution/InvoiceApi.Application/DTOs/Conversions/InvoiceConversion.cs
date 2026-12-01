using InvoiceApi.Domain.Entities;

namespace InvoiceApi.Application.DTOs.Conversions
{
    public static class InvoiceConversion
    {
        public static InvoiceDTO ToDTO(Invoice i) => new(
            i.Id,
            i.InvoiceNumber,
            i.OrderId,
            i.UserId,
            i.CustomerName,
            i.CustomerEmail,
            i.CustomerAddress,
            i.Lines.OrderBy(l => l.Id)
                   .Select(l => new InvoiceLineDTO(l.ProductId, l.ServiceName, l.UnitPrice, l.Quantity, l.LineTotal))
                   .ToList(),
            i.Subtotal,
            i.TaxRate,
            i.TaxAmount,
            i.Total,
            i.IssuedAt,
            i.Status.ToString(),
            i.PickupCode,
            i.PaidAt,
            i.PaymentMethod);

        public static IEnumerable<InvoiceDTO> ToDTOs(IEnumerable<Invoice> invoices) =>
            invoices.Select(ToDTO);
    }
}
