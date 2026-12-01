using InvoiceApi.Domain.Entities;
using Microsoft.EntityFrameworkCore;

namespace InvoiceApi.Infrastructure.Data
{
    public class InvoiceDbContext(DbContextOptions<InvoiceDbContext> options) : DbContext(options)
    {
        public DbSet<Invoice> Invoices { get; set; }
        public DbSet<InvoiceLine> InvoiceLines { get; set; }

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            modelBuilder.Entity<Invoice>(e =>
            {
                e.Property(i => i.InvoiceNumber).HasMaxLength(50).IsRequired();
                e.HasIndex(i => i.InvoiceNumber).IsUnique();
                e.HasIndex(i => i.OrderId).IsUnique();   // one invoice per order
                e.HasIndex(i => i.UserId);

                e.Property(i => i.Status).HasConversion<string>().HasMaxLength(20);

                e.Property(i => i.Subtotal).HasPrecision(18, 2);
                e.Property(i => i.TaxAmount).HasPrecision(18, 2);
                e.Property(i => i.Total).HasPrecision(18, 2);
                e.Property(i => i.TaxRate).HasPrecision(5, 4);
                e.Property(i => i.PickupCode).HasMaxLength(12);
                e.Property(i => i.PaymentMethod).HasMaxLength(20);

                // Deleting an invoice deletes its lines with it.
                e.HasMany(i => i.Lines).WithOne().HasForeignKey(l => l.InvoiceId).OnDelete(DeleteBehavior.Cascade);
            });

            modelBuilder.Entity<InvoiceLine>(e =>
            {
                e.Property(l => l.ServiceName).HasMaxLength(200).IsRequired();
                e.Property(l => l.UnitPrice).HasPrecision(18, 2);
                e.Property(l => l.LineTotal).HasPrecision(18, 2);
            });
        }
    }
}
