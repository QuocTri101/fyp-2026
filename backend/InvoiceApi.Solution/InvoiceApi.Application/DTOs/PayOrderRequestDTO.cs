using System.ComponentModel.DataAnnotations;

namespace InvoiceApi.Application.DTOs
{
    /// <param name="Method">Cash, Transfer or Card: how the customer paid at the counter.</param>
    public record PayOrderRequestDTO([Required] string Method);

    /// <param name="TaxRate">A fraction: 0.10 means 10%.</param>
    public record TaxRateDTO(decimal TaxRate);
}
