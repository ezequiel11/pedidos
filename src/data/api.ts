import type { Delivery, DeliveryInput, Snapshot, TableInput, TableName, TableRow } from '../types'

/**
 * Contrato de acceso a datos. Existen dos implementaciones:
 * - `createSupabaseApi`: datos reales en Supabase (Postgres + Storage + Realtime).
 * - `createDemoApi`: datos de ejemplo en este navegador (modo demostración).
 *
 * Las operaciones que tocan varias tablas (entregas) son atómicas: o se guarda
 * todo o no se guarda nada. El reparto de pagos lo hace la base de datos en la
 * misma transacción que el pago.
 */
export interface DataApi {
  readonly mode: 'demo' | 'supabase'
  loadAll(): Promise<Snapshot>
  insert<T extends TableName>(table: T, values: TableInput[T]): Promise<TableRow[T]>
  update<T extends TableName>(table: T, id: string, patch: Partial<TableInput[T]>): Promise<TableRow[T]>
  updateMany<T extends TableName>(table: T, ids: string[], patch: Partial<TableInput[T]>): Promise<TableRow[T][]>
  remove(table: TableName, id: string): Promise<void>
  /**
   * Crea o edita una entrega junto con sus productos:
   * - lo "Recibido" que se agrega pasa a "Listo para entrega";
   * - si la entrega tiene fecha real, sus productos quedan "Entregado".
   */
  saveDelivery(input: DeliveryInput, productIds: string[], id?: string): Promise<Delivery>
  /** Marca una entrega como realizada (fecha) o la deshace (null), actualizando sus productos. */
  setDeliveryDelivered(id: string, date: string | null): Promise<Delivery>
  /** Sube una foto y regresa su ruta (privada) en el almacenamiento. */
  uploadImage(image: Blob): Promise<string>
  /** Regresa URLs temporales para mostrar fotos privadas. */
  signImageUrls(paths: string[]): Promise<Record<string, string>>
  removeImages(paths: string[]): Promise<void>
  /** Escucha cambios hechos desde otros dispositivos. Regresa la función para dejar de escuchar. */
  subscribe(onChange: () => void): () => void
  /** Solo en demo: vuelve a cargar los datos de ejemplo. */
  resetDemo?(): Promise<void>
}

/** Tablas que se cargan al iniciar (en este orden). */
export const SNAPSHOT_TABLES: Array<keyof Snapshot> = [
  'customers',
  'orders',
  'products',
  'payments',
  'deliveries',
  'delivery_items',
]
