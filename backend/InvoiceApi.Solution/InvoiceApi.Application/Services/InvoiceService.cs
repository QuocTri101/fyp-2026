using SharedLibrary.Responses;
using InvoiceApi.Application.DTOs.Remote;
using InvoiceApi.Application.Interfaces;
using InvoiceApi.Domain.Entities;
using Microsoft.Extensions.Configuration;
using System.Globalization;
using System.Net.Http.Headers;
using System.Net.Http.Json;

namespace InvoiceApi.Application.Services
{
    public class InvoiceService(IInvoice invoices, HttpClient httpClient, IConfiguration config) : IInvoiceService
    {
        public static readonly string[] PaymentMethods = ["Cash", "Transfer", "Card"];

        public async Task<Response> CreateFromOrderAsync(int orderId, int callerId, bool isAdmin, string? authorization)
        {
            // One invoice per order.
            var existing = await invoices.GetByAsync(i => i.OrderId == orderId);
            if (existing is not null)
                return new Response(false, $"Order #{orderId} already has invoice {existing.InvoiceNumber}.");

            var (invoice, error) = await BuildAsync(orderId, callerId, isAdmin, authorization);
            if (invoice is null)
                return new Response(false, error ?? "The invoice could not be made.");

            return await invoices.CreateAsync(invoice);
        }

        public async Task<(Invoice? Invoice, string? Error)> PreviewAsync(
            int orderId, int callerId, bool isAdmin, string? authorization)
        {
            // An order that already has an invoice shows that invoice, so the bill never disagrees with it.
            var existing = await invoices.GetByAsync(i => i.OrderId == orderId);
            if (existing is not null)
                return (existing, null);

            var (invoice, error) = await BuildAsync(orderId, callerId, isAdmin, authorization);
            if (invoice is not null)
                invoice.InvoiceNumber = "Not issued yet";
            return (invoice, error);
        }

        public async Task<Response> PayOrderAsync(int orderId, string method, string? authorization)
        {
            var chosen = PaymentMethods.FirstOrDefault(m => m.Equals(method?.Trim(), StringComparison.OrdinalIgnoreCase));
            if (chosen is null)
                return new Response(false, "Choose how the customer paid: Cash, Transfer or Card.");

            var order = await GetAsync<RemoteOrder>($"/api/orders/{orderId}", authorization);
            if (order is null)
                return new Response(false, $"Order #{orderId} was not found.");

            // Only a finished job can be paid. An order that is already closed is allowed through,
            // so a half-finished payment can be completed by trying again.
            if (order.Status is "Confirmed")
                return new Response(false, $"Order #{orderId} has not been started yet.");
            if (order.Status is "InProgress")
                return new Response(false, $"Order #{orderId} is still in service. The technician has to mark it finished first.");

            // 1. The invoice must exist before the order is closed, so no paid order is left without one.
            var invoice = await invoices.GetByAsync(i => i.OrderId == orderId);
            if (invoice is null)
            {
                var (built, error) = await BuildAsync(orderId, 0, true, authorization);
                if (built is null)
                    return new Response(false, error ?? "The invoice could not be made.");
                var created = await invoices.CreateAsync(built);
                if (!created.Flag)
                    return created;
                invoice = await invoices.GetByAsync(i => i.OrderId == orderId);
                if (invoice is null)
                    return new Response(false, "The invoice could not be made.");
            }
            if (invoice.Status == InvoiceStatus.Void)
                return new Response(false, $"Invoice {invoice.InvoiceNumber} is void. Set it back to Issued first.");

            // 2. Close the order (Awaiting payment -> Paid).
            if (order.Status != "Redeemed")
            {
                var (closed, message) = await PostAsync($"/api/orders/{orderId}/pay", authorization);
                if (!closed)
                    return new Response(false, message);
            }

            // 3. Mark the invoice paid. It is read again so the change is tracked and saved.
            var tracked = await invoices.FindByIdAsync(invoice.Id);
            if (tracked is null)
                return new Response(false, "The order is closed, but its invoice could not be found.");
            if (tracked.Status != InvoiceStatus.Paid)
            {
                tracked.Status = InvoiceStatus.Paid;
                tracked.PaidAt = DateTime.UtcNow;
            }
            tracked.PaymentMethod ??= chosen;
            var saved = await invoices.UpdateAsync(tracked);
            if (!saved.Flag)
                return new Response(false, "The order is closed, but its invoice could not be marked as paid. Try again.");

            return new Response(true, $"Order #{orderId} is paid and closed. Invoice {tracked.InvoiceNumber} is marked as paid ({chosen}).");
        }

        /// <summary>Reads the order, its services and its customer, and builds the invoice without saving it.</summary>
        private async Task<(Invoice? Invoice, string? Error)> BuildAsync(
            int orderId, int callerId, bool isAdmin, string? authorization)
        {
            var order = await GetAsync<RemoteOrder>($"/api/orders/{orderId}", authorization);
            if (order is null)
                return (null, $"Order #{orderId} was not found.");

            if (!isAdmin && order.ClientId != callerId)
                return (null, "You can only create invoices for your own orders.");

            if (order.Items is null || order.Items.Count == 0)
                return (null, $"Order #{orderId} has no services.");

            var customer = await GetAsync<RemoteUser>($"/api/auth/{order.ClientId}", authorization);
            if (customer is null)
                return (null, "The customer of this order could not be loaded.");

            var lines = new List<InvoiceLine>();
            foreach (var item in order.Items)
            {
                var product = await GetAsync<RemoteProduct>($"/api/products/{item.ProductId}", authorization);
                if (product is null)
                    return (null, $"A service of order #{orderId} no longer exists.");
                lines.Add(new InvoiceLine
                {
                    ProductId = product.Id,
                    ServiceName = product.Name,
                    UnitPrice = product.Price,
                    Quantity = item.Quantity,
                    LineTotal = product.Price * item.Quantity
                });
            }

            var taxRate = GetTaxRate();
            var subtotal = lines.Sum(l => l.LineTotal);
            // Dong has no decimals, so the tax is rounded to a whole number.
            var tax = Math.Round(subtotal * taxRate, 0, MidpointRounding.AwayFromZero);

            var invoice = new Invoice
            {
                OrderId = order.Id,
                UserId = order.ClientId,
                CustomerName = customer.Name,
                CustomerEmail = customer.Email,
                CustomerAddress = customer.Address,
                Lines = lines,
                Subtotal = subtotal,
                TaxRate = taxRate,
                TaxAmount = tax,
                Total = subtotal + tax,
                PickupCode = order.PickupCode,
            };
            return (invoice, null);
        }

        /// <summary>GET through the gateway with the caller's token. Null if it fails for any reason.</summary>
        private async Task<T?> GetAsync<T>(string path, string? authorization) where T : class
        {
            using var request = new HttpRequestMessage(HttpMethod.Get, path);
            if (AuthenticationHeaderValue.TryParse(authorization, out var header))
                request.Headers.Authorization = header;

            using var response = await httpClient.SendAsync(request);
            if (!response.IsSuccessStatusCode)
                return null;
            return await response.Content.ReadFromJsonAsync<T>();
        }

        /// <summary>POST (no body) through the gateway with the caller's token. Gives back the other API's message.</summary>
        private async Task<(bool Ok, string Message)> PostAsync(string path, string? authorization)
        {
            using var request = new HttpRequestMessage(HttpMethod.Post, path);
            if (AuthenticationHeaderValue.TryParse(authorization, out var header))
                request.Headers.Authorization = header;

            using var response = await httpClient.SendAsync(request);
            string? message = null;
            try
            {
                message = (await response.Content.ReadFromJsonAsync<Response>())?.Message;
            }
            catch
            {
                // The body was not a { flag, message } object. The status code is still enough.
            }
            return (response.IsSuccessStatusCode,
                message ?? (response.IsSuccessStatusCode ? "Done." : "The order could not be closed."));
        }

        /// <summary>Invoice:TaxRate in appsettings, as a fraction (0.10 = 10%). Defaults to 10%.</summary>
        public decimal GetTaxRate() =>
            decimal.TryParse(config["Invoice:TaxRate"], NumberStyles.Number, CultureInfo.InvariantCulture, out var rate)
                ? rate
                : 0.10m;
    }
}
