using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace OrderApi.Infrastructure.Data.Migrations
{
    /// <inheritdoc />
    public partial class AddOrderItems : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "OrderItems",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("SqlServer:Identity", "1, 1"),
                    OrderId = table.Column<int>(type: "int", nullable: false),
                    ProductId = table.Column<int>(type: "int", nullable: false),
                    Quantity = table.Column<int>(type: "int", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_OrderItems", x => x.Id);
                    table.ForeignKey(
                        name: "FK_OrderItems_Orders_OrderId",
                        column: x => x.OrderId,
                        principalTable: "Orders",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_OrderItems_OrderId",
                table: "OrderItems",
                column: "OrderId");

            // Every existing order becomes an order with one item.
            migrationBuilder.Sql(
                "INSERT INTO OrderItems (OrderId, ProductId, Quantity) " +
                "SELECT Id, ProductId, PurchaseQuantity FROM Orders");

            // Orders.ProductId was a foreign key to Products. It has to go before the column can.
            migrationBuilder.DropForeignKey(name: "FK_Orders_Products", table: "Orders");
            migrationBuilder.Sql(
                "IF EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_Orders_ProductId' " +
                "AND object_id = OBJECT_ID('Orders')) DROP INDEX IX_Orders_ProductId ON Orders");

            migrationBuilder.DropColumn(name: "ProductId", table: "Orders");
            migrationBuilder.DropColumn(name: "PurchaseQuantity", table: "Orders");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(name: "ProductId", table: "Orders", type: "int", nullable: false, defaultValue: 0);
            migrationBuilder.AddColumn<int>(name: "PurchaseQuantity", table: "Orders", type: "int", nullable: false, defaultValue: 0);

            // Going back keeps only the first item of each order.
            migrationBuilder.Sql(
                "UPDATE o SET o.ProductId = i.ProductId, o.PurchaseQuantity = i.Quantity " +
                "FROM Orders o CROSS APPLY (SELECT TOP 1 ProductId, Quantity FROM OrderItems " +
                "WHERE OrderId = o.Id ORDER BY Id) i");

            migrationBuilder.DropTable(name: "OrderItems");
        }
    }
}