using System.ComponentModel.DataAnnotations;

namespace OrderApi.Application.DTOs
{
    /// <summary>One service on an order.</summary>
    public record OrderItemDTO(
        [Required, Range(1, int.MaxValue)] int ProductId,
        [Required, Range(1, 100)] int Quantity
    );

    public record OrderDTO(
        int Id,
        [Required, Range(1, int.MaxValue)] int ClientId,
        DateTime OrderDate,
        [Required, MinLength(1), MaxLength(30)] List<OrderItemDTO> Items,
        string? PickupCode = null,
        string? Status = null,
        DateTime? RedeemedAt = null,
        int? TechnicianId = null
    );

    /// <summary>What POST api/orders answers: the usual flag and message, plus the new order's id.</summary>
    public record OrderPlacedDTO(bool Flag, string Message, int OrderId);
}
