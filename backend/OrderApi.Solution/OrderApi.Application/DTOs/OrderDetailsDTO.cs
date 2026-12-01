using System.ComponentModel.DataAnnotations;

namespace OrderApi.Application.DTOs
{
    public record OrderLineDetailsDTO(int ProductId, string ProductName, int Quantity, decimal UnitPrice, decimal LineTotal);

    public record OrderDetailsDTO(
        [Required] int OrderId,
        [Required] int Client,
        [Required] string Name,
        [Required, EmailAddress] string Email,
        [Required] string Address,
        [Required] string PhoneNumber,
        [Required] List<OrderLineDetailsDTO> Lines,
        [Required, DataType(DataType.Currency)] decimal TotalPrice,
        [Required] DateTime OrderDate
    );
}
