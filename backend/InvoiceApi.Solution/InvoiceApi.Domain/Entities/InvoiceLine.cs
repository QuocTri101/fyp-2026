namespace InvoiceApi.Domain.Entities
{
    // One service on an invoice. Name and price are copied, so the invoice stays the same
    // if the catalog changes later.
    public class InvoiceLine
    {
        public int Id { get; set; }
        public int InvoiceId { get; set; }
        //Null on invoices made before an invoice could have several lines.
        public int? ProductId { get; set; }
        public string ServiceName { get; set; } = string.Empty;
        public decimal UnitPrice { get; set; }
        public int Quantity { get; set; }
        public decimal LineTotal { get; set; }
    }
}
