import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Camera, ExternalLink, ImagePlus, Minus, Plus, Trash2 } from 'lucide-react'
import type { ProductInput, ProductStatus } from '../../types'
import { useData, type ImageChange } from '../../data/context'
import { useToast } from '../../components/feedback/context'
import { CustomerPicker } from '../../components/CustomerPicker'
import { ProductThumb } from '../../components/ProductThumb'
import { Button } from '../../components/ui/Button'
import { Field, Input, MoneyInput, Select, Textarea } from '../../components/ui/Field'
import { Sheet } from '../../components/ui/Sheet'
import { Spinner } from '../../components/ui/misc'
import { CATEGORIES, PRODUCT_STATUSES, PRODUCT_STATUS_META, SIZE_SUGGESTIONS } from '../../lib/constants'
import { productFinancials } from '../../lib/calc'
import { toUserMessage } from '../../lib/errors'
import { LIMITS } from '../../lib/limits'
import { formatDate, formatMoney, formatPercent, parseAmount, todayISO } from '../../lib/format'
import { prepareImage } from '../../lib/image'
import { cn, emptyToNull, isSafeHttpUrl } from '../../lib/utils'

interface FormState {
  name: string
  customerId: string
  orderId: string
  category: string
  size: string
  color: string
  quantity: string
  unitCost: string
  unitPrice: string
  orderDate: string
  status: ProductStatus
  sheinUrl: string
  notes: string
}

type Errors = Partial<Record<keyof FormState, string>>

const amountText = (n: number | undefined) => (n === undefined || n === null ? '' : String(n))

function normalizeUrl(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) return ''
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`
}

export function ProductForm({
  productId,
  defaults,
  onClose,
}: {
  productId?: string
  defaults?: Partial<ProductInput>
  onClose: () => void
}) {
  const { snapshot, derived, actions, api } = useData()
  const toast = useToast()
  const existing = productId ? derived.productsById.get(productId) : undefined
  const isEdit = Boolean(existing)

  const initial = useMemo<FormState>(() => {
    const src = existing ?? defaults ?? {}
    const orderId = src.order_id ?? ''
    const order = orderId ? derived.ordersById.get(orderId) : undefined
    return {
      name: src.name ?? '',
      customerId: src.customer_id ?? '',
      orderId,
      category: src.category ?? '',
      size: src.size ?? '',
      color: src.color ?? '',
      quantity: String(src.quantity ?? 1),
      unitCost: amountText(src.unit_cost),
      unitPrice: amountText(src.unit_price),
      orderDate: src.order_date ?? order?.purchase_date ?? todayISO(),
      status: src.status ?? (orderId ? 'ordered' : 'pending_purchase'),
      sheinUrl: src.shein_url ?? '',
      notes: src.notes ?? '',
    }
    // Solo al abrir el formulario.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const [form, setForm] = useState<FormState>(initial)
  const [errors, setErrors] = useState<Errors>({})
  const [image, setImage] = useState<ImageChange>({ type: 'keep' })
  const [preview, setPreview] = useState<string | null>(null)
  const [processingImage, setProcessingImage] = useState(false)
  const [saving, setSaving] = useState<false | 'close' | 'another'>(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const nameRef = useRef<HTMLInputElement>(null)

  // Libera la vista previa local al cambiarla o al cerrar.
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview)
    }
  }, [preview])

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((f) => ({ ...f, [key]: value }))
    if (errors[key]) setErrors((e) => ({ ...e, [key]: undefined }))
  }

  const orders = useMemo(
    () => [...snapshot.orders].sort((a, b) => (a.purchase_date < b.purchase_date ? 1 : -1)),
    [snapshot.orders],
  )

  const qty = Number.parseInt(form.quantity, 10)
  const cost = parseAmount(form.unitCost)
  const price = parseAmount(form.unitPrice)
  const totals = productFinancials({
    quantity: Number.isFinite(qty) && qty > 0 ? qty : 0,
    unit_cost: Number.isFinite(cost) ? cost : 0,
    unit_price: Number.isFinite(price) ? price : 0,
  })

  const hasImage = image.type === 'replace' || (image.type === 'keep' && Boolean(existing?.image_path))

  const pickImage = async (file: File | undefined) => {
    if (!file) return
    setProcessingImage(true)
    try {
      const blob = await prepareImage(file, api.mode === 'demo' ? 720 : 1280, api.mode === 'demo' ? 0.75 : 0.82)
      setImage({ type: 'replace', blob })
      setPreview(URL.createObjectURL(blob))
    } catch (error) {
      toast.error(toUserMessage(error, 'No pudimos procesar la imagen.'))
    } finally {
      setProcessingImage(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  const removeImage = () => {
    setImage({ type: 'remove' })
    setPreview(null)
  }

  const validate = (): Errors => {
    const e: Errors = {}
    if (!form.name.trim()) e.name = 'Escribe el nombre del producto.'
    if (!form.customerId) e.customerId = 'Selecciona o crea un cliente.'
    if (!Number.isInteger(qty) || qty < 1) e.quantity = 'La cantidad debe ser 1 o más.'
    else if (qty > LIMITS.quantity) e.quantity = `La cantidad máxima es ${LIMITS.quantity}.`
    if (form.unitCost.trim() && (!Number.isFinite(cost) || cost < 0)) e.unitCost = 'Escribe un costo válido.'
    else if (cost > LIMITS.amount) e.unitCost = 'El costo es demasiado alto.'
    if (form.unitPrice.trim() && (!Number.isFinite(price) || price < 0)) e.unitPrice = 'Escribe un precio válido.'
    else if (price > LIMITS.amount) e.unitPrice = 'El precio es demasiado alto.'
    if (!form.orderDate) e.orderDate = 'Elige la fecha del pedido.'
    const url = normalizeUrl(form.sheinUrl)
    if (url && !isSafeHttpUrl(url)) e.sheinUrl = 'El enlace no es válido.'
    return e
  }

  const submit = async (mode: 'close' | 'another', event?: FormEvent) => {
    event?.preventDefault()
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length > 0) {
      toast.error('Revisa los campos marcados.')
      return
    }
    const input: ProductInput = {
      name: form.name.trim(),
      customer_id: form.customerId,
      order_id: form.orderId || null,
      image_path: existing?.image_path ?? null,
      shein_url: emptyToNull(normalizeUrl(form.sheinUrl)),
      category: emptyToNull(form.category),
      size: emptyToNull(form.size),
      color: emptyToNull(form.color),
      quantity: qty,
      unit_cost: Number.isFinite(cost) ? cost : 0,
      unit_price: Number.isFinite(price) ? price : 0,
      order_date: form.orderDate,
      status: form.status,
      notes: emptyToNull(form.notes),
    }
    setSaving(mode)
    try {
      await actions.saveProduct(input, existing?.id, image)
      if (mode === 'another') {
        toast.success(`“${input.name}” guardado. Agrega el siguiente.`)
        setForm((f) => ({
          ...f,
          name: '',
          size: '',
          color: '',
          quantity: '1',
          unitCost: '',
          unitPrice: '',
          sheinUrl: '',
          notes: '',
        }))
        setImage({ type: 'keep' })
        setPreview(null)
        nameRef.current?.focus()
      } else {
        toast.success(isEdit ? 'Producto actualizado' : 'Producto agregado')
        onClose()
      }
    } catch (error) {
      toast.error(toUserMessage(error))
    } finally {
      setSaving(false)
    }
  }

  const onOrderChange = (orderId: string) => {
    const order = orderId ? derived.ordersById.get(orderId) : undefined
    setForm((f) => ({
      ...f,
      orderId,
      status: orderId && f.status === 'pending_purchase' ? 'ordered' : f.status,
      orderDate: !isEdit && order ? order.purchase_date : f.orderDate,
    }))
  }

  return (
    <Sheet
      title={isEdit ? 'Editar producto' : 'Nuevo producto'}
      description={isEdit ? existing?.name : 'Registra lo que compraste para tu cliente.'}
      onClose={onClose}
      footer={
        <div className="flex flex-col gap-2 sm:flex-row-reverse">
          <Button type="submit" form="product-form" block loading={saving === 'close'} disabled={Boolean(saving) || processingImage}>
            {isEdit ? 'Guardar cambios' : 'Guardar producto'}
          </Button>
          {!isEdit && (
            <Button
              variant="secondary"
              block
              loading={saving === 'another'}
              disabled={Boolean(saving) || processingImage}
              onClick={() => void submit('another')}
            >
              Guardar y agregar otro
            </Button>
          )}
        </div>
      }
    >
      <form id="product-form" onSubmit={(e) => void submit('close', e)} className="space-y-5" noValidate>
        {/* Foto */}
        <div className="flex items-center gap-4">
          <div className="relative">
            <ProductThumb
              product={{
                name: form.name || 'Producto',
                category: form.category || null,
                image_path: image.type === 'keep' ? (existing?.image_path ?? null) : null,
              }}
              previewUrl={preview}
              size="lg"
              className="size-24"
            />
            {processingImage && (
              <div className="absolute inset-0 grid place-items-center rounded-2xl bg-white/70">
                <Spinner />
              </div>
            )}
          </div>
          <div className="flex flex-1 flex-col gap-2">
            <p className="text-sm font-medium text-zinc-700">Foto del producto</p>
            <div className="flex flex-wrap gap-2">
              <Button
                size="sm"
                variant="secondary"
                icon={hasImage ? <Camera className="size-4" /> : <ImagePlus className="size-4" />}
                onClick={() => fileRef.current?.click()}
                disabled={processingImage}
              >
                {hasImage ? 'Cambiar foto' : 'Agregar foto'}
              </Button>
              {hasImage && (
                <Button size="sm" variant="danger-soft" icon={<Trash2 className="size-4" />} onClick={removeImage}>
                  Quitar
                </Button>
              )}
            </div>
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              className="hidden"
              aria-label="Elegir foto del producto"
              onChange={(e) => void pickImage(e.target.files?.[0])}
            />
          </div>
        </div>

        <Field label="Nombre del producto" required error={errors.name}>
          {(id, d) => (
            <Input
              ref={nameRef}
              id={id}
              value={form.name}
              onChange={(e) => set('name', e.target.value)}
              placeholder="Ej. Vestido midi floral"
              maxLength={LIMITS.name}
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={d}
              autoComplete="off"
            />
          )}
        </Field>

        <Field label="Cliente" required error={errors.customerId}>
          {(id, d) => (
            <CustomerPicker
              id={id}
              value={form.customerId}
              onChange={(v) => set('customerId', v)}
              invalid={Boolean(errors.customerId)}
              describedBy={d}
            />
          )}
        </Field>

        <Field label="Pedido de SHEIN" hint="Puedes dejarlo sin pedido si aún no lo compras.">
          {(id, d) => (
            <Select id={id} value={form.orderId} onChange={(e) => onOrderChange(e.target.value)} aria-describedby={d}>
              <option value="">Sin pedido todavía</option>
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.order_number} · {formatDate(o.purchase_date)}
                  {o.shein_reference ? ` · ${o.shein_reference}` : ''}
                </option>
              ))}
            </Select>
          )}
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Categoría" className="col-span-2 sm:col-span-1">
            {(id) => (
              <Select id={id} value={form.category} onChange={(e) => set('category', e.target.value)}>
                <option value="">Sin categoría</option>
                {CATEGORIES.map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Color" className="col-span-2 sm:col-span-1">
            {(id) => (
              <Input id={id} value={form.color} onChange={(e) => set('color', e.target.value)} placeholder="Ej. Negro" maxLength={LIMITS.color} autoComplete="off" />
            )}
          </Field>
        </div>

        <Field label="Talla">
          {(id) => (
            <div className="space-y-2">
              <Input id={id} value={form.size} onChange={(e) => set('size', e.target.value)} placeholder="Ej. M, 24.5, 6 años" maxLength={LIMITS.size} autoComplete="off" />
              <div className="flex flex-wrap gap-1.5">
                {SIZE_SUGGESTIONS.map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => set('size', s)}
                    className={cn(
                      'rounded-full px-3 py-1 text-xs font-medium ring-1 transition-colors ring-inset',
                      form.size === s ? 'bg-zinc-900 text-white ring-zinc-900' : 'bg-white text-zinc-600 ring-zinc-200 hover:bg-zinc-50',
                    )}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
        </Field>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Field label="Cantidad" required error={errors.quantity} className="col-span-2 sm:col-span-1">
            {(id, d) => (
              <div className="flex items-center gap-2">
                <Button
                  variant="secondary"
                  size="icon"
                  aria-label="Restar uno"
                  onClick={() => set('quantity', String(Math.max(1, (Number.isFinite(qty) ? qty : 1) - 1)))}
                >
                  <Minus className="size-4" />
                </Button>
                <Input
                  id={id}
                  inputMode="numeric"
                  value={form.quantity}
                  onChange={(e) => set('quantity', e.target.value.replace(/\D/g, ''))}
                  className="text-center tabular-nums"
                  aria-invalid={errors.quantity ? true : undefined}
                  aria-describedby={d}
                />
                <Button
                  variant="secondary"
                  size="icon"
                  aria-label="Sumar uno"
                  onClick={() => set('quantity', String((Number.isFinite(qty) ? qty : 0) + 1))}
                >
                  <Plus className="size-4" />
                </Button>
              </div>
            )}
          </Field>
          <Field label="Costo por pieza" error={errors.unitCost}>
            {(id, d) => (
              <MoneyInput
                id={id}
                value={form.unitCost}
                onChange={(e) => set('unitCost', e.target.value)}
                placeholder="0.00"
                aria-invalid={errors.unitCost ? true : undefined}
                aria-describedby={d}
              />
            )}
          </Field>
          <Field label="Precio de venta" error={errors.unitPrice}>
            {(id, d) => (
              <MoneyInput
                id={id}
                value={form.unitPrice}
                onChange={(e) => set('unitPrice', e.target.value)}
                placeholder="0.00"
                aria-invalid={errors.unitPrice ? true : undefined}
                aria-describedby={d}
              />
            )}
          </Field>
        </div>

        {/* Cálculo automático */}
        <div className="grid grid-cols-3 gap-2 rounded-2xl bg-zinc-900 p-4 text-white" aria-live="polite">
          <div>
            <div className="text-xs text-zinc-400">Costo total</div>
            <div className="text-sm font-semibold tabular-nums">{formatMoney(totals.totalCost)}</div>
          </div>
          <div>
            <div className="text-xs text-zinc-400">Venta total</div>
            <div className="text-sm font-semibold tabular-nums">{formatMoney(totals.totalPrice)}</div>
          </div>
          <div>
            <div className="text-xs text-zinc-400">Ganancia</div>
            <div className={cn('text-sm font-semibold tabular-nums', totals.profit >= 0 ? 'text-emerald-300' : 'text-rose-300')}>
              {formatMoney(totals.profit)}
            </div>
            {totals.totalPrice > 0 && <div className="text-[11px] text-zinc-400">{formatPercent(totals.margin)} margen</div>}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Estado del producto">
            {(id) => (
              <Select id={id} value={form.status} onChange={(e) => set('status', e.target.value as ProductStatus)}>
                {PRODUCT_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {PRODUCT_STATUS_META[s].label}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <Field label="Fecha de pedido" required error={errors.orderDate}>
            {(id, d) => (
              <Input
                id={id}
                type="date"
                value={form.orderDate}
                onChange={(e) => set('orderDate', e.target.value)}
                aria-invalid={errors.orderDate ? true : undefined}
                aria-describedby={d}
              />
            )}
          </Field>
        </div>

        <Field label="Enlace del producto en SHEIN (opcional)" error={errors.sheinUrl}>
          {(id, d) => (
            <div className="flex gap-2">
              <Input
                id={id}
                type="url"
                inputMode="url"
                value={form.sheinUrl}
                onChange={(e) => set('sheinUrl', e.target.value)}
                placeholder="https://www.shein.com.mx/…"
                maxLength={LIMITS.url}
                aria-invalid={errors.sheinUrl ? true : undefined}
                aria-describedby={d}
                autoComplete="off"
              />
              {isSafeHttpUrl(normalizeUrl(form.sheinUrl)) && (
                <a
                  href={normalizeUrl(form.sheinUrl)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="grid size-11 shrink-0 place-items-center rounded-xl text-zinc-500 ring-1 ring-zinc-200 ring-inset hover:bg-zinc-50"
                  aria-label="Abrir enlace"
                >
                  <ExternalLink className="size-4" />
                </a>
              )}
            </div>
          )}
        </Field>

        <Field label="Notas">
          {(id) => (
            <Textarea id={id} value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Detalles, cambios, recordatorios…" maxLength={LIMITS.notes} />
          )}
        </Field>
      </form>
    </Sheet>
  )
}
