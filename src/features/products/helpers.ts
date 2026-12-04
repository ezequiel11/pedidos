import type { Product, ProductStatus } from '../../types'
import { useData } from '../../data/context'
import { useToast } from '../../components/feedback/context'
import { PRODUCT_STATUS_META } from '../../lib/constants'
import { toUserMessage } from '../../lib/errors'

export function useProductStatusChange() {
  const { actions } = useData()
  const toast = useToast()
  return async (product: Product, status: ProductStatus) => {
    if (status === product.status) return
    try {
      await actions.setProductsStatus([product.id], status)
      toast.success(`“${product.name}” ahora está: ${PRODUCT_STATUS_META[status].label}`)
    } catch (error) {
      toast.error(toUserMessage(error))
    }
  }
}

export function productVariant(p: Pick<Product, 'size' | 'color' | 'quantity'>): string {
  return [p.size, p.color, p.quantity > 1 ? `${p.quantity} pzs` : null].filter(Boolean).join(' · ')
}
