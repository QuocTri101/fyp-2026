using InvoiceApi.Domain.Entities;
using SharedLibrary.Responses;

namespace InvoiceApi.Application.Services
{
    public interface IInvoiceService
    {
        // Reads the order, its services and its customer through the gateway, then stores the invoice.
        Task<Response> CreateFromOrderAsync(int orderId, int callerId, bool isAdmin, string? authorization);

        // The invoice an order would get, without saving it. The counter shows this as the bill.
        Task<(Invoice? Invoice, string? Error)> PreviewAsync(int orderId, int callerId, bool isAdmin, string? authorization);

        // Admin: take the payment. Makes the invoice if needed, closes the order and marks the invoice paid.
        Task<Response> PayOrderAsync(int orderId, string method, string? authorization);

        // Invoice:TaxRate as a fraction (0.10 = 10%). The booking page uses it to show the VAT.
        decimal GetTaxRate();
    }
}