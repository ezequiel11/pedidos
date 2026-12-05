import { useState, type FormEvent } from 'react'
import type { CustomerInput } from '../../types'
import { useData } from '../../data/context'
import { useToast } from '../../components/feedback/context'
import { Button } from '../../components/ui/Button'
import { Field, Input, Textarea } from '../../components/ui/Field'
import { Sheet } from '../../components/ui/Sheet'
import { toUserMessage } from '../../lib/errors'
import { LIMITS } from '../../lib/limits'
import { normalizeWhatsAppNumber } from '../../lib/format'
import { emptyToNull } from '../../lib/utils'

export function CustomerForm({ customerId, onClose }: { customerId?: string; onClose: () => void }) {
  const { derived, actions } = useData()
  const toast = useToast()
  const existing = customerId ? derived.customersById.get(customerId) : undefined

  const [name, setName] = useState(existing?.name ?? '')
  const [phone, setPhone] = useState(existing?.phone ?? '')
  const [whatsapp, setWhatsapp] = useState(existing?.whatsapp ?? '')
  const [sameAsPhone, setSameAsPhone] = useState(!existing || !existing.whatsapp || existing.whatsapp === existing.phone)
  const [address, setAddress] = useState(existing?.address ?? '')
  const [meetingPoint, setMeetingPoint] = useState(existing?.meeting_point ?? '')
  const [notes, setNotes] = useState(existing?.notes ?? '')
  const [errors, setErrors] = useState<{ name?: string; whatsapp?: string }>({})
  const [saving, setSaving] = useState(false)

  const effectiveWhatsapp = sameAsPhone ? phone : whatsapp

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    const e: typeof errors = {}
    if (!name.trim()) e.name = 'Escribe el nombre del cliente.'
    if (effectiveWhatsapp.trim() && !normalizeWhatsAppNumber(effectiveWhatsapp)) {
      e.whatsapp = 'Revisa el número: usa 10 dígitos (o con lada internacional).'
    }
    setErrors(e)
    if (Object.keys(e).length) return

    const input: CustomerInput = {
      name: name.trim(),
      phone: emptyToNull(phone),
      whatsapp: emptyToNull(effectiveWhatsapp),
      address: emptyToNull(address),
      meeting_point: emptyToNull(meetingPoint),
      notes: emptyToNull(notes),
    }
    setSaving(true)
    try {
      await actions.saveCustomer(input, existing?.id)
      toast.success(existing ? 'Cliente actualizado' : 'Cliente agregado')
      onClose()
    } catch (error) {
      toast.error(toUserMessage(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet
      title={existing ? 'Editar cliente' : 'Nuevo cliente'}
      onClose={onClose}
      footer={
        <div className="flex gap-2">
          <Button variant="secondary" block onClick={onClose} disabled={saving}>
            Cancelar
          </Button>
          <Button type="submit" form="customer-form" block loading={saving}>
            {existing ? 'Guardar cambios' : 'Guardar cliente'}
          </Button>
        </div>
      }
    >
      <form id="customer-form" onSubmit={(e) => void submit(e)} className="space-y-5" noValidate>
        <Field label="Nombre" required error={errors.name}>
          {(id, d) => (
            <Input
              id={id}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. María Fernanda López"
              maxLength={LIMITS.name}
              aria-invalid={errors.name ? true : undefined}
              aria-describedby={d}
              autoComplete="off"
            />
          )}
        </Field>
        <Field label="Teléfono">
          {(id) => (
            <Input
              id={id}
              type="tel"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="10 dígitos"
              maxLength={LIMITS.phone}
              autoComplete="off"
            />
          )}
        </Field>
        <div className="space-y-3">
          <label className="flex items-center gap-2.5 text-sm text-zinc-700">
            <input
              type="checkbox"
              checked={sameAsPhone}
              onChange={(e) => setSameAsPhone(e.target.checked)}
              className="size-4 rounded border-zinc-300 accent-zinc-900"
            />
            El WhatsApp es el mismo número
          </label>
          {sameAsPhone ? (
            errors.whatsapp && <p className="text-xs font-medium text-rose-600">{errors.whatsapp}</p>
          ) : (
            <Field label="WhatsApp" error={errors.whatsapp}>
              {(id, d) => (
                <Input
                  id={id}
                  type="tel"
                  inputMode="tel"
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(e.target.value)}
                  placeholder="10 dígitos"
                  maxLength={LIMITS.phone}
                  aria-invalid={errors.whatsapp ? true : undefined}
                  aria-describedby={d}
                  autoComplete="off"
                />
              )}
            </Field>
          )}
        </div>
        <Field label="Dirección de entrega">
          {(id) => (
            <Textarea
              id={id}
              rows={2}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Calle, número, colonia, municipio"
              maxLength={LIMITS.address}
            />
          )}
        </Field>
        <Field label="Punto de encuentro preferido" hint="Se usará como lugar sugerido al programar entregas.">
          {(id, d) => (
            <Input
              id={id}
              value={meetingPoint}
              onChange={(e) => setMeetingPoint(e.target.value)}
              placeholder="Ej. Plaza Galerías, entrada principal"
              maxLength={LIMITS.meetingPoint}
              aria-describedby={d}
              autoComplete="off"
            />
          )}
        </Field>
        <Field label="Notas">
          {(id) => (
            <Textarea id={id} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Preferencias, horarios, tallas habituales…" maxLength={LIMITS.notes} />
          )}
        </Field>
      </form>
    </Sheet>
  )
}
