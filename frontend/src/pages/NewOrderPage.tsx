import { useNavigate, useSearchParams } from 'react-router-dom'
import { notificationsApi } from '../api/notifications'
import { ordersApi } from '../api/orders'
import type { OrderInput } from '../api/orders'
import Alert from '../components/Alert'
import PageHeader from '../components/PageHeader'
import { useAuth } from '../features/auth/AuthContext'
import OrderForm from '../features/orders/OrderForm'
import { useServices } from '../features/services/useServices'

export default function NewOrderPage() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { services, loading, error } = useServices()
  const preselected = Number(params.get('service')) || 0

  async function handleSubmit(input: OrderInput) {
    if (user?.id == null) throw new Error('Your session has no user id. Please log out and log in again.')
    const { orderId } = await ordersApi.create(user.id, input)

    // The order is placed. Emailing the QR code is a bonus, so a failure here must not look like
    // a failed order.
    let notice = 'Booking placed. Show the QR code below when you arrive.'
    if (orderId !== null) {
      try {
        notice = `Booking placed. ${await notificationsApi.sendOrderConfirmation(orderId)}`
      } catch {
        notice = 'Booking placed. The confirmation email could not be sent, but the QR code is below.'
      }
    }
    // My orders opens the QR code of the new booking, so the customer has it in hand at once.
    navigate('/orders', { state: { notice, openCode: orderId } })
  }

  return (
    <>
      <PageHeader
        title="Book services"
        description="Add one or more services. You get a QR code to show when you arrive, and you pay at the counter after the work is done."
      />
      <div className="max-w-2xl rounded-xl border border-line bg-white p-6">
        {error && <Alert kind="error">{error}</Alert>}
        {loading ? (
          <div className="h-48 animate-pulse rounded bg-chrome" />
        ) : (
          <OrderForm
            services={services}
            initialItems={preselected ? [{ productId: preselected, quantity: 1 }] : undefined}
            submitLabel="Place booking"
            onSubmit={handleSubmit}
            onCancel={() => navigate(-1)}
          />
        )}
      </div>
    </>
  )
}
