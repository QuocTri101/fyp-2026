import { useEffect, useState } from 'react'
import { invoicesApi } from '../../api/invoices'

/** The VAT rate as a fraction (0.1 = 10%), or null until it is known (or if it could not be loaded). */
export function useTaxRate(): number | null {
  const [rate, setRate] = useState<number | null>(null)

  useEffect(() => {
    let alive = true
    invoicesApi.taxRate().then(
      (r) => {
        if (alive) setRate(r)
      },
      () => {
        // The VAT line is a nicety. Without it the form still works.
      },
    )
    return () => {
      alive = false
    }
  }, [])

  return rate
}
