import type { Service } from '../../api/services'
import Modal from '../../components/Modal'
import { formatOrderNo } from '../../lib/format'
import CheckoutPanel from './CheckoutPanel'

interface CheckoutDialogProps {
  /** The order to pay. The dialog is open while this is set. */
  orderId: number | null
  services: Service[]
  onClose: () => void
  /** The order is closed and its invoice is paid. */
  onPaid: (message: string) => void
}

/** The same checkout as the Counter page, as a pop-up for the Jobs, Orders and Invoices pages. */
export default function CheckoutDialog({ orderId, services, onClose, onPaid }: CheckoutDialogProps) {
  return (
    <Modal open={orderId !== null} title={orderId === null ? '' : `Take payment: ${formatOrderNo(orderId)}`} onClose={onClose}>
      {orderId !== null && (
        <CheckoutPanel
          orderId={orderId}
          services={services}
          onPaid={(message) => {
            onClose()
            onPaid(message)
          }}
        />
      )}
    </Modal>
  )
}
