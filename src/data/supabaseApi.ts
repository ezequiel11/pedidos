// Implementación real: Supabase (Postgres con RLS + Storage privado + Realtime).

import type { SupabaseClient } from '@supabase/supabase-js'
import type { Delivery, DeliveryInput, Snapshot, TableInput, TableName, TableRow } from '../types'
import { STORAGE_BUCKET } from '../lib/constants'
import { AppError } from '../lib/errors'
import { uid } from '../lib/utils'
import { SNAPSHOT_TABLES, type DataApi } from './api'

const PAGE_SIZE = 1000
const SIGNED_URL_TTL_SECONDS = 60 * 60
const IN_FILTER_CHUNK = 100

type Row = Record<string, unknown>

type SnapshotRow<T extends keyof Snapshot> = Snapshot[T][number]

/** Postgres regresa numeric/time en formatos que normalizamos para la app. */
function normalize<T extends keyof Snapshot>(table: T, raw: Row): SnapshotRow<T> {
  const row: Row = { ...raw }
  delete row.owner_id
  switch (table) {
    case 'orders':
      row.shipping_cost = Number(row.shipping_cost ?? 0)
      break
    case 'products':
      row.quantity = Number(row.quantity ?? 1)
      row.unit_cost = Number(row.unit_cost ?? 0)
      row.unit_price = Number(row.unit_price ?? 0)
      break
    case 'payments':
      row.amount = Number(row.amount ?? 0)
      break
    case 'deliveries':
      row.scheduled_time = typeof row.scheduled_time === 'string' ? row.scheduled_time.slice(0, 5) : null
      break
  }
  return row as unknown as SnapshotRow<T>
}

/** Nunca enviamos columnas administradas por la base de datos. */
function clean(values: Row): Row {
  const copy: Row = { ...values }
  delete copy.id
  delete copy.owner_id
  delete copy.created_at
  delete copy.updated_at
  return copy
}

export function createSupabaseApi(client: SupabaseClient): DataApi {
  async function fetchAll<T extends keyof Snapshot>(table: T): Promise<SnapshotRow<T>[]> {
    const result: SnapshotRow<T>[] = []
    for (let from = 0; ; from += PAGE_SIZE) {
      const { data, error } = await client
        .from(table)
        .select('*')
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .range(from, from + PAGE_SIZE - 1)
      if (error) throw error
      const page = (data ?? []) as Row[]
      result.push(...page.map((r) => normalize(table, r)))
      if (page.length < PAGE_SIZE) break
    }
    return result
  }

  async function currentUserId(): Promise<string> {
    const { data } = await client.auth.getSession()
    const id = data.session?.user.id
    if (!id) throw new AppError('Tu sesión expiró. Vuelve a iniciar sesión.')
    return id
  }

  return {
    mode: 'supabase',

    async loadAll() {
      const lists = await Promise.all(SNAPSHOT_TABLES.map((t) => fetchAll(t)))
      return Object.fromEntries(SNAPSHOT_TABLES.map((t, i) => [t, lists[i]])) as unknown as Snapshot
    },

    async insert<T extends TableName>(table: T, values: TableInput[T]) {
      const { data, error } = await client
        .from(table)
        .insert(clean(values as unknown as Row))
        .select('*')
        .single()
      if (error) throw error
      return normalize(table, data as Row) as TableRow[T]
    },

    async update<T extends TableName>(table: T, id: string, patch: Partial<TableInput[T]>) {
      const { data, error } = await client
        .from(table)
        .update(clean(patch as Row))
        .eq('id', id)
        .select('*')
        .maybeSingle()
      if (error) throw error
      if (!data) throw new AppError('El registro ya no existe o no tienes permiso para editarlo.')
      return normalize(table, data as Row) as TableRow[T]
    },

    async updateMany<T extends TableName>(table: T, ids: string[], patch: Partial<TableInput[T]>) {
      const updated: TableRow[T][] = []
      for (let i = 0; i < ids.length; i += IN_FILTER_CHUNK) {
        const chunk = ids.slice(i, i + IN_FILTER_CHUNK)
        const { data, error } = await client
          .from(table)
          .update(clean(patch as Row))
          .in('id', chunk)
          .select('*')
        if (error) throw error
        updated.push(...((data ?? []) as Row[]).map((r) => normalize(table, r) as TableRow[T]))
      }
      return updated
    },

    async remove(table: TableName, id: string) {
      const { error } = await client.from(table).delete().eq('id', id)
      if (error) throw error
    },

    async saveDelivery(input: DeliveryInput, productIds: string[], id?: string): Promise<Delivery> {
      // Función de Postgres: guarda la entrega, sus productos y sus estados en una sola transacción.
      const { data, error } = await client.rpc('save_delivery', {
        p_delivery_id: id ?? null,
        p_customer_id: input.customer_id,
        p_location: input.location,
        p_scheduled_date: input.scheduled_date,
        p_scheduled_time: input.scheduled_time,
        p_delivered_date: input.delivered_date,
        p_notes: input.notes,
        p_product_ids: productIds,
      })
      if (error) throw error
      return normalize('deliveries', data as Row)
    },

    async setDeliveryDelivered(id: string, date: string | null): Promise<Delivery> {
      const { data, error } = await client.rpc('set_delivery_delivered', {
        p_delivery_id: id,
        p_delivered_date: date,
      })
      if (error) throw error
      return normalize('deliveries', data as Row)
    },

    async uploadImage(image: Blob) {
      const userId = await currentUserId()
      const path = `${userId}/${uid()}.jpg`
      const { error } = await client.storage.from(STORAGE_BUCKET).upload(path, image, {
        contentType: image.type || 'image/jpeg',
        cacheControl: '3600',
        upsert: false,
      })
      if (error) throw error
      return path
    },

    async signImageUrls(paths: string[]) {
      if (paths.length === 0) return {}
      const { data, error } = await client.storage.from(STORAGE_BUCKET).createSignedUrls(paths, SIGNED_URL_TTL_SECONDS)
      if (error) throw error
      const result: Record<string, string> = {}
      for (const item of data ?? []) {
        if (item.path && item.signedUrl) result[item.path] = item.signedUrl
      }
      return result
    },

    async removeImages(paths: string[]) {
      const valid = paths.filter(Boolean)
      if (valid.length === 0) return
      const { error } = await client.storage.from(STORAGE_BUCKET).remove(valid)
      if (error) throw error
    },

    subscribe(onChange: () => void) {
      const channel = client
        .channel(`pedidos-cambios-${uid()}`)
        .on('postgres_changes', { event: '*', schema: 'public' }, () => onChange())
        .subscribe()
      return () => {
        void client.removeChannel(channel)
      }
    },
  }
}
