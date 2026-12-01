namespace InvoiceApi.Domain.Entities
{
    
    public class Invoice
    {
        public int Id { get; set; }
        public string InvoiceNumber { get; set; } = string.Empty;

        public int OrderId { get; set; }
        public int UserId { get; set; }

        public string CustomerName { get; set; } = string.Empty;
        public string CustomerEmail { get; set; } = string.Empty;
        public string CustomerAddress { get; set; } = string.Empty;

        public string ServiceName { get; set; } = string.Empty;
        public decimal UnitPrice { get; set; }
        public int Quantity { get; set; }

        public decimal Subtotal { get; set; }
        public decimal TaxRate { get; set; }
        public decimal TaxAmount { get; set; }
        public decimal Total { get; set; }

        public DateTime IssuedAt { get; set; } = DateTime.UtcNow;
        public InvoiceStatus Status { get; set; } = InvoiceStatus.Issued;
        public string? PickupCode { get; set; }

        /// <summary>When the admin took the payment. Null while the invoice is not paid.</summary>
        public DateTime? PaidAt { get; set; }
        /// <summary>Cash, Transfer or Card. Null while the invoice is not paid.</summary>
        public string? PaymentMethod { get; set; }

        /// <summary>One row per service, copied from the order when the invoice is made.</summary>
        public List<InvoiceLine> Lines { get; set; } = [];
    }
}
