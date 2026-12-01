using Microsoft.EntityFrameworkCore;
using OrderApi.Application.Interfaces;
using OrderApi.Domain.Codes;
using OrderApi.Domain.Entities;
using OrderApi.Infrastructure.Data;
using SharedLibrary.Logs;
using SharedLibrary.Responses;
using System.Linq.Expressions;

namespace OrderApi.Infrastructure.Repositories
{
    public class OrderRepository(OrderDbContext context) : IOrder
    {
        public async Task<Response> CreateAsync(Order entity)
        {
            try
            {
                if (entity.Items.Count == 0)
                    return new Response(false, "Add at least one service to the order");

                entity.OrderDate = DateTime.UtcNow;
                entity.Status = OrderStatus.Confirmed;
                entity.RedeemedAt = null;
                entity.TechnicianId = null;
                entity.PickupCode = await NewUniqueCodeAsync();

                // The items are saved with the order in one go. After this, entity.Id is filled in.
                var order = context.Orders.Add(entity).Entity;
                await context.SaveChangesAsync();
                return order.Id > 0 ? new Response(true, "Order placed successfully") :
                    new Response(false, "Error could occured while placing order");
            }
            catch (Exception ex)
            {
                // Log origin exception
                LogException.LogExceptions(ex);

                //Display scary free message to client
                return new Response(false, "Error could occur while placing order");
            }
        }

        public async Task<Response> DeleteAsync(Order entity)
        {
            try
            {
                var order = await FindByIdAsync(entity.Id);
                if (order is null)
                    return new Response(false, $"Order {entity.Id} is not found");
                if (order.Status != OrderStatus.Confirmed)
                    return new Response(false, $"This order is already {Describe(order.Status)} and cannot be cancelled");

                context.Orders.Remove(order);   // its items go with it
                await context.SaveChangesAsync();
                return new Response(true, "Order deleted successfully");
            }
            catch (DbUpdateException ex)
            {
                // A foreign key (for example the order's invoice) still points at this order.
                LogException.LogExceptions(ex);
                return new Response(false, "This order cannot be cancelled because other records, such as an invoice, depend on it");
            }
            catch (Exception ex)
            {
                // Log origin exception
                LogException.LogExceptions(ex);

                //Display scary free message to client
                return new Response(false, "Error could occur while deleting order");
            }
        }

        public async Task<Order> FindByIdAsync(int id)
        {
            try
            {
                var order = await context.Orders.Include(o => o.Items).FirstOrDefaultAsync(o => o.Id == id);
                return order is not null ? order : null!;
            }
            catch (Exception ex)
            {
                // Log origin exception
                LogException.LogExceptions(ex);

                //Display scary free message to client
                throw new Exception("Error occured while retrieving order");
            }
        }
        public async Task<IEnumerable<Order>> GetAllAsync()
        {
            try
            {
                var orders = await context.Orders.Include(o => o.Items).AsNoTracking().ToListAsync();
                return orders is not null ? orders : null!;
            }
            catch (Exception ex)
            {
                // Log origin exception
                LogException.LogExceptions(ex);

                //Display scary free message to client
                throw new Exception("Error occured while retrieving orders");
            }
        }
        public async Task<Order> GetByAsync(Expression<Func<Order, bool>> predicate)
        {
            try
            {
                var order = await context.Orders.Include(o => o.Items).Where(predicate).FirstOrDefaultAsync();
                return order is not null ? order : null!;
            }
            catch (Exception ex)
            {
                // Log origin exception
                LogException.LogExceptions(ex);

                //Display scary free message to client
                throw new Exception("Error occurred while retrieving order");
            }
        }
        public async Task<IEnumerable<Order>> GetOrdersAsync(Expression<Func<Order, bool>> predicate)
        {
            try
            {
                var orders = await context.Orders.Include(o => o.Items).Where(predicate).ToListAsync();
                return orders is not null ? orders : null!;
            }
            catch (Exception ex)
            {
                // Log origin exception
                LogException.LogExceptions(ex);

                //Display scary free message to client
                throw new Exception("Error occurred while retrieving orders");
            }
        }
        public async Task<Response> UpdateAsync(Order entity)
        {
            try
            {
                var order = await FindByIdAsync(entity.Id);
                if (order is null)
                    return new Response(false, "Order is not found");
                if (order.Status != OrderStatus.Confirmed)
                    return new Response(false, $"This order is already {Describe(order.Status)} and cannot be changed");
                if (entity.Items.Count == 0)
                    return new Response(false, "Add at least one service to the order");

                // Change only what a customer may edit: the list of services. The code, status and
                // owner stay as they are (the DTO does not carry them).
                var old = order.Items.ToList();
                order.Items.Clear();
                context.OrderItems.RemoveRange(old);
                foreach (var item in entity.Items)
                    order.Items.Add(new OrderItem { ProductId = item.ProductId, Quantity = item.Quantity });

                // Orders placed before QR codes existed get their code the first time they are saved.
                order.PickupCode ??= await NewUniqueCodeAsync();
                await context.SaveChangesAsync();
                return new Response(true, "Order updated successfully");
            }
            catch (Exception ex)
            {
                // Log origin exception
                LogException.LogExceptions(ex);

                //Display scary free message to client
                return new Response(false, "Error could occured while updating order");
            }
        }
        // The job starts when a technician scans the customer's QR code.
        public Task<Response> StartAsync(string code, int technicianId) =>
            MoveAsync(code, OrderStatus.Confirmed, OrderStatus.InProgress, technicianId, "Service started");

        // The technician who started the job finishes it (an admin may finish any job).
        public async Task<Response> FinishAsync(int orderId, int callerId, bool isAdmin)
        {
            try
            {
                var changed = await context.Orders
                    .Where(o => o.Id == orderId && o.Status == OrderStatus.InProgress
                                && (isAdmin || o.TechnicianId == callerId))
                    .ExecuteUpdateAsync(s => s.SetProperty(o => o.Status, OrderStatus.Done));
                if (changed == 1)
                    return new Response(true, "Service finished. The customer can pay now");

                var existing = await context.Orders.AsNoTracking().FirstOrDefaultAsync(o => o.Id == orderId);
                if (existing is null)
                    return new Response(false, "Order is not found");
                if (existing.Status == OrderStatus.InProgress)
                    return new Response(false, "Only the technician who started this job can finish it");
                return new Response(false, $"This order is {Describe(existing.Status)}, so it cannot be finished");
            }
            catch (Exception ex)
            {
                LogException.LogExceptions(ex);
                return new Response(false, "Error occured while finishing the order");
            }
        }
        // The admin takes the payment and closes the order. Only a finished job can be redeemed.
        public Task<Response> RedeemAsync(string code) =>
            MoveAsync(code, OrderStatus.Done, OrderStatus.Redeemed, null, "Payment taken, order closed");

        // The same, but found by order number. This is what the "Take payment" buttons use.
        public async Task<Response> PayAsync(int orderId)
        {
            try
            {
                var now = DateTime.UtcNow;
                var changed = await context.Orders
                    .Where(o => o.Id == orderId && o.Status == OrderStatus.Done)
                    .ExecuteUpdateAsync(s => s
                        .SetProperty(o => o.Status, OrderStatus.Redeemed)
                        .SetProperty(o => o.RedeemedAt, now));
                if (changed == 1)
                    return new Response(true, "Payment taken, order closed");

                var existing = await context.Orders.AsNoTracking().FirstOrDefaultAsync(o => o.Id == orderId);
                return existing is null
                    ? new Response(false, "Order is not found")
                    : new Response(false, $"This order is {Describe(existing.Status)}, so it cannot be paid now");
            }
            catch (Exception ex)
            {
                LogException.LogExceptions(ex);
                return new Response(false, "Error occured while closing the order");
            }
        }

        // One atomic UPDATE ... WHERE Status = <from>. If two people scan the same code at the same
        // moment only one of them changes a row, so a step can never happen twice.
        private async Task<Response> MoveAsync(
            string code, OrderStatus from, OrderStatus to, int? technicianId, string success)
        {
            try
            {
                code = PickupCode.Normalize(code);
                if (code.Length != PickupCode.Length)
                    return new Response(false, "This is not a valid pickup code");
                var now = DateTime.UtcNow;
                var waiting = context.Orders.Where(o => o.PickupCode == code && o.Status == from);
                var changed = to switch
                {
                    OrderStatus.InProgress => await waiting.ExecuteUpdateAsync(s => s
                        .SetProperty(o => o.Status, OrderStatus.InProgress)
                        .SetProperty(o => o.TechnicianId, technicianId)),
                    OrderStatus.Redeemed => await waiting.ExecuteUpdateAsync(s => s
                        .SetProperty(o => o.Status, OrderStatus.Redeemed)
                        .SetProperty(o => o.RedeemedAt, now)),
                    _ => 0
                };
                if (changed == 1)
                    return new Response(true, success);

                // Nothing changed: either the code does not exist or the order is at another step.
                var existing = await context.Orders.AsNoTracking().FirstOrDefaultAsync(o => o.PickupCode == code);
                return existing is null
                    ? new Response(false, "No order has this code")
                    : new Response(false, $"This order is {Describe(existing.Status)}, so it cannot move to {Describe(to)}");

            }
            catch (Exception ex)
            {
                LogException.LogExceptions(ex);
                return new Response(false, "Error occured while updating the order");
            }
        }
        private static string Describe(OrderStatus status) => status switch
        {
            OrderStatus.Confirmed => "booked",
            OrderStatus.InProgress => "in progress",
            OrderStatus.Done => "finished and waiting for payment",
            _ => "paid and closed"
        };
        //Random code that no other order has. A clash is very unlikely, so a few tries is plenty.
        private async Task<string> NewUniqueCodeAsync()
        {
            for (var attempt = 0; attempt < 5; attempt++)
            {
                var code = PickupCode.Generate();
                if (!await context.Orders.AnyAsync(o => o.PickupCode == code))
                    return code;
            }
            throw new InvalidOperationException("Could not generate a unique pickup code.");
        }

    }
}
