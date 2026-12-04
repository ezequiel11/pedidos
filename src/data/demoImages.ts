// Ilustraciones SVG para los productos de ejemplo (sin descargar imágenes externas).

export type Silhouette =
  | 'top'
  | 'dress'
  | 'pants'
  | 'skirt'
  | 'sneaker'
  | 'boot'
  | 'bag'
  | 'earrings'
  | 'glasses'
  | 'box'
  | 'phone'
  | 'beanie'
  | 'swimsuit'
  | 'hoodie'
  | 'brushes'
  | 'collar'

const SHAPES: Record<Silhouette, string> = {
  top: '<path d="M42 26 52 22q8 8 16 0l10 4 18 14-8 14-8-5v47q-20 4-40 0V49l-8 5-8-14z"/>',
  dress:
    '<path d="M48 16h6q6 8 12 0h6l-2 22q6 8 4 14l18 46q-32 8-64 0l18-46q-2-6 4-14z"/><path d="M47 52q13 4 26 0" fill="none"/>',
  pants: '<path d="M38 18h44l4 84H66l-6-56-6 56H34z"/><path d="M38 27h44" fill="none"/>',
  skirt:
    '<path d="M42 26h36l16 68q-34 8-68 0z"/><path d="M52 36 46 94M60 36v62M68 36l6 58" fill="none" opacity=".45"/>',
  sneaker:
    '<path d="M14 76q0-16 12-18l20-4q8 10 20 8l18 4q18 4 20 16v6H14z"/><path d="M14 82h90" fill="none" stroke="#fff" stroke-width="4"/><path d="M52 60l6 6M60 58l6 6" fill="none"/>',
  boot: '<path d="M44 16h26v54q0 6 8 8l18 4q8 2 8 10v6H44z"/><path d="M44 90h60" fill="none" opacity=".5"/>',
  bag: '<path d="M42 48q0-26 18-26t18 26" fill="none" stroke-width="5"/><path d="M26 48h68l-6 52q-28 4-56 0z"/><rect x="54" y="60" width="12" height="8" rx="2" fill="#fff" opacity=".8"/>',
  earrings:
    '<path d="M44 26q0-8 6-8M72 26q0-8 6-8" fill="none"/><path d="M46 32c-10 16-10 28 0 34 10-6 10-18 0-34z"/><path d="M74 32c-10 16-10 28 0 34 10-6 10-18 0-34z"/><circle cx="46" cy="30" r="3"/><circle cx="74" cy="30" r="3"/>',
  glasses:
    '<path d="M14 52q0-6 8-6h28q4 0 4 6l-2 12q-2 12-16 12-16 0-20-12z"/><path d="M106 52q0-6-8-6H70q-4 0-4 6l2 12q2 12 16 12 16 0 20-12z"/><path d="M54 52q6-6 12 0" fill="none"/>',
  box: '<path d="M24 44 60 28l36 16v40l-36 16-36-16z"/><path d="M24 44l36 16 36-16M60 60v40" fill="none" opacity=".6"/>',
  phone:
    '<rect x="38" y="16" width="44" height="88" rx="10"/><rect x="44" y="22" width="16" height="18" rx="4" fill="#fff" opacity=".7"/>',
  beanie:
    '<path d="M26 80q0-46 34-48 34 2 34 48z"/><rect x="22" y="76" width="76" height="18" rx="6"/><circle cx="60" cy="26" r="9"/>',
  swimsuit: '<path d="M44 18h6q10 22 20 0h6l2 38q-6 14 4 40-16-4-22 4-6-8-22-4 10-26 4-40z"/>',
  hoodie:
    '<path d="M44 24q16-14 32 0l20 10 8 54-12 2-8-40v48H36V50l-8 40-12-2 8-54z"/><path d="M50 24q10 12 20 0" fill="none"/>',
  brushes:
    '<rect x="36" y="52" width="9" height="50" rx="3"/><path d="M34 52q6-34 13 0z"/><rect x="56" y="46" width="9" height="56" rx="3"/><path d="M54 46q6-30 13 0z"/><rect x="76" y="56" width="9" height="46" rx="3"/><path d="M74 56q6-26 13 0z"/>',
  collar:
    '<circle cx="60" cy="56" r="30" fill="none" stroke-width="12"/><rect x="50" y="78" width="20" height="14" rx="3"/><circle cx="60" cy="100" r="7"/>',
}

function hexToRgb(hex: string): [number, number, number] {
  const h = hex.replace('#', '')
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h
  const n = parseInt(full, 16)
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255]
}

function mix(hex: string, target: [number, number, number], amount: number): string {
  const [r, g, b] = hexToRgb(hex)
  const m = (a: number, t: number) => Math.round(a + (t - a) * amount)
  return `rgb(${m(r, target[0])},${m(g, target[1])},${m(b, target[2])})`
}

export function demoProductImage(kind: Silhouette, color: string): string {
  const bgFrom = mix(color, [255, 255, 255], 0.88)
  const bgTo = mix(color, [244, 244, 245], 0.72)
  const stroke = mix(color, [24, 24, 27], 0.45)
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bgFrom}"/><stop offset="1" stop-color="${bgTo}"/></linearGradient></defs>` +
    `<rect width="120" height="120" fill="url(#g)"/>` +
    `<ellipse cx="60" cy="108" rx="34" ry="4" fill="#000" opacity=".06"/>` +
    `<g fill="${color}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round">${SHAPES[kind]}</g>` +
    `</svg>`
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
}

/** Ruta especial que el modo demo convierte en ilustración: "demo-seed:<silueta>:<color>". */
export function seedImagePath(kind: Silhouette, color: string): string {
  return `demo-seed:${kind}:${color}`
}

export function resolveSeedImage(path: string): string | null {
  const m = /^demo-seed:([a-z]+):(#[0-9a-fA-F]{3,6})$/.exec(path)
  if (!m || !(m[1] in SHAPES)) return null
  return demoProductImage(m[1] as Silhouette, m[2])
}
