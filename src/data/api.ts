import type { Snapshot, TableInput, TableName, TableRow } from '../types'

/**
 * Contrato de acceso a datos. Existen dos implementaciones:
 * - `createSupabaseApi`: datos reales en Supabase (Postgres + Storage + Realtime).
 * - `createDemoApi`: datos de ejemplo en este navegador (modo demostración).
 */
export interface DataApi {
  readonly mode: 'demo' | 'supabase'
  loadAll(): Promise<Snapshot>
  insert<T extends TableName>(table: T, values: TableInput[T]): Promise<TableRow[T]>
  update<T extends TableName>(table: T, id: string, patch: Partial<TableInput[T]>): Promise<TableRow[T]>
  updateMany<T extends TableName>(table: T, ids: string[], patch: Partial<TableInput[T]>): Promise<TableRow[T][]>
  remove(table: TableName, id: string): Promise<void>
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

export const TABLES: TableName[] = ['customers', 'orders', 'products', 'payments', 'deliveries']
