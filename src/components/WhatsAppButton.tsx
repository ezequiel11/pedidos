import { MessageCircle } from 'lucide-react'
import { whatsappUrl } from '../lib/whatsapp'
import { blockLabelClass, buttonClass, type ButtonSize } from './ui/styles'

/** Abre WhatsApp con un mensaje prellenado. Se desactiva si el cliente no tiene número. */
export function WhatsAppButton({
  phone,
  message,
  label = 'WhatsApp',
  size = 'md',
  block,
  iconOnly,
  className,
}: {
  phone: string | null | undefined
  message: string
  label?: string
  size?: ButtonSize
  block?: boolean
  iconOnly?: boolean
  className?: string
}) {
  const url = whatsappUrl(phone, message)
  const classes = buttonClass(
    'whatsapp',
    iconOnly ? (size === 'sm' || size === 'icon-sm' ? 'icon-sm' : 'icon') : size,
    className,
    block,
  )
  const text = iconOnly ? null : block ? <span className={blockLabelClass}>{label}</span> : label
  if (!url) {
    return (
      <button type="button" className={classes} disabled title="El cliente no tiene número de WhatsApp registrado">
        <MessageCircle className="size-4" aria-hidden />
        {text}
      </button>
    )
  }
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={classes}
      aria-label={iconOnly ? label : undefined}
      title={iconOnly ? label : undefined}
      onClick={(e) => e.stopPropagation()}
    >
      <MessageCircle className="size-4" aria-hidden />
      {text}
    </a>
  )
}
