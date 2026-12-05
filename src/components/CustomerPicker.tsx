import { useMemo, useState, type KeyboardEvent } from 'react'
import { Check, ChevronDown, UserPlus } from 'lucide-react'
import { useData } from '../data/context'
import { useToast } from './feedback/context'
import { formatPhone } from '../lib/format'
import { toUserMessage } from '../lib/errors'
import { matchesQuery } from '../lib/search'
import { cn, emptyToNull } from '../lib/utils'
import { LIMITS } from '../lib/limits'
import { Button } from './ui/Button'
import { Input } from './ui/Field'
import { Avatar, SearchInput } from './ui/misc'
import { inputClass } from './ui/styles'

/**
 * Selector de cliente con búsqueda y alta rápida
 * (permite crear un cliente sin salir del formulario).
 */
export function CustomerPicker({
  id,
  value,
  onChange,
  invalid,
  describedBy,
}: {
  id?: string
  value: string
  onChange: (customerId: string) => void
  invalid?: boolean
  describedBy?: string
}) {
  const { snapshot, actions } = useData()
  const toast = useToast()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [creating, setCreating] = useState(false)
  const [newName, setNewName] = useState('')
  const [newPhone, setNewPhone] = useState('')
  const [nameError, setNameError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const selected = snapshot.customers.find((c) => c.id === value)
  const results = useMemo(
    () =>
      snapshot.customers
        .filter((c) => matchesQuery(query, [c.name, c.phone, c.whatsapp]))
        .sort((a, b) => a.name.localeCompare(b.name, 'es')),
    [snapshot.customers, query],
  )

  const startCreate = () => {
    setCreating(true)
    setNewName(query.trim())
    setNameError(null)
  }

  const saveCustomer = async () => {
    if (!newName.trim()) {
      setNameError('Escribe el nombre del cliente.')
      return
    }
    setSaving(true)
    try {
      const phone = emptyToNull(newPhone)
      const customer = await actions.saveCustomer({
        name: newName.trim(),
        phone,
        whatsapp: phone,
        address: null,
        meeting_point: null,
        notes: null,
      })
      onChange(customer.id)
      toast.success(`Cliente “${customer.name}” creado`)
      setCreating(false)
      setOpen(false)
      setQuery('')
      setNewName('')
      setNewPhone('')
    } catch (error) {
      toast.error(toUserMessage(error))
    } finally {
      setSaving(false)
    }
  }

  const onEnter = (event: KeyboardEvent) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      void saveCustomer()
    }
  }

  return (
    <div className="space-y-2">
      <button
        id={id}
        type="button"
        onClick={() => {
          setOpen((o) => !o)
          setCreating(false)
        }}
        aria-expanded={open}
        aria-invalid={invalid || undefined}
        aria-describedby={describedBy}
        className={cn(inputClass, 'flex items-center gap-3 text-left')}
      >
        {selected ? (
          <>
            <Avatar name={selected.name} size="sm" />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{selected.name}</span>
              {(selected.whatsapp || selected.phone) && (
                <span className="block truncate text-xs text-zinc-500">
                  {formatPhone(selected.whatsapp || selected.phone)}
                </span>
              )}
            </span>
          </>
        ) : (
          <span className="flex-1 text-zinc-400">Selecciona o crea un cliente</span>
        )}
        <ChevronDown className={cn('size-4 text-zinc-400 transition-transform', open && 'rotate-180')} aria-hidden />
      </button>

      {open && (
        <div className="animate-pop-in rounded-2xl border border-zinc-200 bg-white p-3 shadow-lg shadow-zinc-900/5">
          {creating ? (
            <div className="space-y-3">
              <p className="text-sm font-semibold text-zinc-900">Nuevo cliente</p>
              <div className="space-y-1.5">
                <label htmlFor="quick-customer-name" className="text-xs font-medium text-zinc-600">
                  Nombre <span className="text-brand-600">*</span>
                </label>
                <Input
                  id="quick-customer-name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  onKeyDown={onEnter}
                  placeholder="Ej. María López"
                  maxLength={LIMITS.name}
                  autoComplete="off"
                  aria-invalid={nameError ? true : undefined}
                  autoFocus
                />
                {nameError && <p className="text-xs font-medium text-rose-600">{nameError}</p>}
              </div>
              <div className="space-y-1.5">
                <label htmlFor="quick-customer-phone" className="text-xs font-medium text-zinc-600">
                  WhatsApp / teléfono
                </label>
                <Input
                  id="quick-customer-phone"
                  type="tel"
                  inputMode="tel"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  onKeyDown={onEnter}
                  placeholder="10 dígitos"
                  maxLength={LIMITS.phone}
                  autoComplete="off"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button size="sm" variant="ghost" onClick={() => setCreating(false)} disabled={saving}>
                  Cancelar
                </Button>
                <Button size="sm" onClick={() => void saveCustomer()} loading={saving}>
                  Guardar cliente
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <SearchInput value={query} onChange={setQuery} placeholder="Buscar cliente…" />
              <button
                type="button"
                onClick={startCreate}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left text-sm font-medium text-brand-700 hover:bg-brand-50"
              >
                <span className="grid size-8 place-items-center rounded-full bg-brand-100">
                  <UserPlus className="size-4" aria-hidden />
                </span>
                {query.trim() ? `Crear cliente “${query.trim()}”` : 'Crear cliente nuevo'}
              </button>
              <ul className="max-h-56 overflow-y-auto overscroll-contain" role="listbox" aria-label="Clientes">
                {results.map((c) => (
                  <li key={c.id}>
                    <button
                      type="button"
                      role="option"
                      aria-selected={c.id === value}
                      onClick={() => {
                        onChange(c.id)
                        setOpen(false)
                        setQuery('')
                      }}
                      className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-zinc-50"
                    >
                      <Avatar name={c.name} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-zinc-900">{c.name}</span>
                        {(c.whatsapp || c.phone) && (
                          <span className="block truncate text-xs text-zinc-500">{formatPhone(c.whatsapp || c.phone)}</span>
                        )}
                      </span>
                      {c.id === value && <Check className="size-4 text-brand-600" aria-hidden />}
                    </button>
                  </li>
                ))}
                {results.length === 0 && (
                  <li className="px-2 py-3 text-center text-sm text-zinc-500">No hay clientes con ese nombre.</li>
                )}
              </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
