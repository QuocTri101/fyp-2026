using OrderApi.Application.DTOs;
using OrderApi.Application.DTOs.Conversions;
using OrderApi.Application.Interfaces;
using Polly;
using Polly.Registry;
using System.Net.Http.Json;
namespace OrderApi.Application.Services
{
    public class OrderService(IOrder orderInterface, HttpClient httpClient,
        ResiliencePipelineProvider<string> resiliencePipeline) : IOrderService
    {
        //Get Product
        public async Task<ProductDTO> GetProduct(int productId)
        {
            //Call Product Api using Http Client
            //Redirect this call to the API gateway, not response to outsider
            var getProduct = await httpClient.GetAsync($"/api/products/{productId}");
            if (!getProduct.IsSuccessStatusCode)
                return null!;
            var product = await getProduct.Content.ReadFromJsonAsync<ProductDTO>();
            return product!;
        }

        //Get User
        public async Task<AppUserDTO> GetUser(int userId)
        {
            //Call User Api using Http Client
            //Redirect this call to the API gateway, not response to outsider
            var getUser = await httpClient.GetAsync($"/api/auth/{userId}");
            if (!getUser.IsSuccessStatusCode)
                return null!;
            var product = await getUser.Content.ReadFromJsonAsync<AppUserDTO>();
            return product!;
        }
        //Get Order Details
        public async Task<OrderDetailsDTO> GetOrderDetails(int orderId)
        {
            //Prepare Order
            var order = await orderInterface.FindByIdAsync(orderId);
            if (order is null || order!.Id <= 0)
                return null!;
            //Get Retry pipeline
            var retryPipeline = resiliencePipeline.GetPipeline("my-retry-pipeline");

            //Prepare Client
            var appUserDTO = await retryPipeline.ExecuteAsync(async token => await GetUser(order.ClientId));
            if (appUserDTO is null)
                return null!;

            //Prepare one line per service on the order
            var lines = new List<OrderLineDetailsDTO>();
            foreach (var item in order.Items)
            {
                var productDTO = await retryPipeline.ExecuteAsync(async token => await GetProduct(item.ProductId));
                if (productDTO is null)
                    continue;
                lines.Add(new OrderLineDetailsDTO(
                    productDTO.Id, productDTO.Name, item.Quantity, productDTO.Price, productDTO.Price * item.Quantity));
            }

            //Populate Order Details
            return new OrderDetailsDTO(
                order.Id,
                appUserDTO.Id,
                appUserDTO.Name,
                appUserDTO.Email,
                appUserDTO.Address,
                appUserDTO.PhoneNumber,
                lines,
                lines.Sum(l => l.LineTotal),
                order.OrderDate
            );
        }

        //Get Order Detail by Id
        public async Task<IEnumerable<OrderDTO>> GetOrdersByClientId(int clientId)
        {
            //Get all Client Orders
            var orders = await orderInterface.GetOrdersAsync(o => o.ClientId == clientId);
            if (!orders.Any())
                return null!;
            //Convert to DTO
            var (_, _orders) = OrderConversion.FromEntity(null, orders);
            return _orders!;
        }
    }
}
