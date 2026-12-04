/** Minúsculas y sin acentos, para buscar "maria" y encontrar "María". */
export function normalizeText(value: string | null | undefined): string {
  return (value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

/** Verdadero si todas las palabras de la búsqueda aparecen en alguno de los campos. */
export function matchesQuery(query: string, fields: Array<string | number | null | undefined>): boolean {
  const tokens = normalizeText(query).split(/\s+/).filter(Boolean)
  if (tokens.length === 0) return true
  const haystack = normalizeText(fields.filter((f) => f !== null && f !== undefined).join(' '))
  const digits = haystack.replace(/\D/g, '')
  return tokens.every((t) => haystack.includes(t) || (/^\d{3,}$/.test(t) && digits.includes(t)))
}
