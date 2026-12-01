using SharedLibrary.Responses;
using InvoiceApi.Application.DTOs;
using InvoiceApi.Application.DTOs.Conversions;
using InvoiceApi.Application.Interfaces;
using InvoiceApi.Application.Services;
using InvoiceApi.Domain.Entities;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using System.Security.Claims;

namespace InvoiceApi.Presentation.Controllers
{
    /// <summary>
    /// Admins see and manage every invoice. Everyone else sees only their own (matched on the
    /// user id inside the JWT, never on a value sent by the client).
    /// </summary>
    [Route("api/[controller]")]
    [ApiController]
    [Authorize]
    public class InvoicesController(
        IInvoice invoices,
        IInvoiceService invoiceService,
        IInvoicePdfGenerator pdf) : ControllerBase
    {
        private int CallerId => int.TryParse(
            User.FindFirstValue(ClaimTypes.NameIdentifier)
                ?? User.FindFirstValue("nameid")
                ?? User.FindFirstValue("sub"),
            out var id) ? id : 0;

        private bool IsAdmin => User.IsInRole("Admin");

        private bool CanAccess(Invoice invoice) => IsAdmin || invoice.UserId == CallerId;

        private const string NoUserId = "Your token has no user id. Please log in again.";

        [HttpGet]
        public async Task<ActionResult<IEnumerable<InvoiceDTO>>> GetInvoices()
        {
            if (!IsAdmin && CallerId == 0) return BadRequest(new Response(false, NoUserId));

            var list = IsAdmin
                ? await invoices.GetAllAsync()
                : await invoices.GetInvoicesAsync(i => i.UserId == CallerId);
            return Ok(InvoiceConversion.ToDTOs(list));
        }

        // The VAT rate, so the booking page can show it before an invoice exists.
        [HttpGet("tax-rate")]
        public ActionResult<TaxRateDTO> GetTaxRate() => Ok(new TaxRateDTO(invoiceService.GetTaxRate()));

        // Admin: the bill for an order (its invoice if it has one, otherwise the one it would get).
        [HttpGet("preview/{orderId:int}")]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult<InvoiceDTO>> Preview(int orderId)
        {
            var (invoice, error) = await invoiceService.PreviewAsync(
                orderId, CallerId, IsAdmin, Request.Headers.Authorization.ToString());
            return invoice is null
                ? NotFound(new Response(false, error ?? "The bill could not be made."))
                : Ok(InvoiceConversion.ToDTO(invoice));
        }

        [HttpGet("{id:int}")]
        public async Task<ActionResult<InvoiceDTO>> GetInvoice(int id)
        {
            var invoice = await invoices.FindByIdAsync(id);
            if (invoice is null) return NotFound();
            if (!CanAccess(invoice)) return Forbid();
            return Ok(InvoiceConversion.ToDTO(invoice));
        }

        [HttpGet("{id:int}/pdf")]
        public async Task<IActionResult> GetInvoicePdf(int id)
        {
            var invoice = await invoices.FindByIdAsync(id);
            if (invoice is null) return NotFound();
            if (!CanAccess(invoice)) return Forbid();
            return File(pdf.Generate(invoice), "application/pdf", $"{invoice.InvoiceNumber}.pdf");
        }

        [HttpPost("from-order/{orderId:int}")]
        public async Task<ActionResult<Response>> CreateFromOrder(int orderId)
        {
            if (!IsAdmin && CallerId == 0) return BadRequest(new Response(false, NoUserId));

            var response = await invoiceService.CreateFromOrderAsync(
                orderId, CallerId, IsAdmin, Request.Headers.Authorization.ToString());
            return response.Flag ? Ok(response) : BadRequest(response);
        }

        // Admin: the customer paid. Makes the invoice if the order has none, closes the order
        // (Awaiting payment -> Paid) and marks the invoice paid, all in one call.
        [HttpPost("pay-order/{orderId:int}")]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult<Response>> PayOrder(int orderId, PayOrderRequestDTO request)
        {
            var response = await invoiceService.PayOrderAsync(
                orderId, request.Method, Request.Headers.Authorization.ToString());
            return response.Flag ? Ok(response) : BadRequest(response);
        }

        [HttpPut("{id:int}/status")]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult<Response>> UpdateStatus(int id, UpdateInvoiceStatusDTO dto)
        {
            if (!Enum.TryParse<InvoiceStatus>(dto.Status, ignoreCase: true, out var status))
                return BadRequest(new Response(false, "Status must be Issued, Paid or Void."));

            // Paid goes through "pay-order", which closes the order as well. Setting it here would
            // leave the order at "Awaiting payment".
            if (status == InvoiceStatus.Paid)
                return BadRequest(new Response(false, "Take the payment from the Counter or the Invoices page, so the order is closed too."));

            var invoice = await invoices.FindByIdAsync(id);
            if (invoice is null) return NotFound();

            invoice.Status = status;
            var response = await invoices.UpdateAsync(invoice);
            return response.Flag ? Ok(response) : BadRequest(response);
        }

        [HttpDelete("{id:int}")]
        [Authorize(Roles = "Admin")]
        public async Task<ActionResult<Response>> DeleteInvoice(int id)
        {
            var invoice = await invoices.FindByIdAsync(id);
            if (invoice is null) return NotFound();

            var response = await invoices.DeleteAsync(invoice);
            return response.Flag ? Ok(response) : BadRequest(response);
        }
    }
}
