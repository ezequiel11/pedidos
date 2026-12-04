import { createElement } from 'react'
import type { Product } from '../types'
import { useImageUrl } from '../data/context'
import { categoryIcon } from '../lib/constants'
import { cn } from '../lib/utils'

const SIZES = {
  xs: 'size-8 rounded-lg',
  sm: 'size-11 rounded-xl',
  md: 'size-14 rounded-xl',
  lg: 'size-20 rounded-2xl',
  xl: 'aspect-square w-full rounded-2xl',
} as const

const ICON_SIZES = { xs: 'size-4', sm: 'size-5', md: 'size-6', lg: 'size-8', xl: 'size-14' } as const

export function ProductThumb({
  product,
  size = 'md',
  previewUrl,
  className,
}: {
  product: Pick<Product, 'image_path' | 'category' | 'name'>
  size?: keyof typeof SIZES
  /** Vista previa local (foto recién elegida). */
  previewUrl?: string | null
  className?: string
}) {
  const { url, loading } = useImageUrl(previewUrl ? null : product.image_path)
  const src = previewUrl ?? url

  return (
    <div
      className={cn(
        'relative shrink-0 overflow-hidden bg-zinc-100 ring-1 ring-zinc-200/70 ring-inset',
        SIZES[size],
        loading && 'animate-pulse',
        className,
      )}
    >
      {src ? (
        <img src={src} alt={product.name} loading="lazy" decoding="async" className="size-full object-cover" />
      ) : (
        !loading && (
          <div className="grid size-full place-items-center bg-gradient-to-br from-brand-50 to-zinc-100 text-brand-400">
            {createElement(categoryIcon(product.category), { className: ICON_SIZES[size], 'aria-hidden': true })}
          </div>
        )
      )}
    </div>
  )
}
