// Deterministic colour assignment for node labels so the same symbol always
// renders the same colour across the host graph and the rule editors.

const PALETTE = [
  '#4dabf7',
  '#69db7c',
  '#ffd43b',
  '#ff8787',
  '#b197fc',
  '#3bc9db',
  '#ffa94d',
  '#f783ac',
  '#a9e34b',
  '#63e6be',
  '#74c0fc',
  '#ffe066',
  '#ff6b6b',
  '#9775fa',
  '#38d9a9',
  '#e599f7',
  '#ffc078',
  '#8ce99a',
  '#66d9e8',
  '#fcc2d7',
]

const cache = new Map<string, string>()

function hash(str: string): number {
  let h = 2166136261
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return h >>> 0
}

/**
 * The colour for a node label. A user-supplied `overrides` map (label → hex)
 * wins, so labels that happen to hash to the same palette swatch can be told
 * apart by hand; otherwise the colour is the deterministic hash of the label.
 */
export function labelColor(label: string, overrides?: Record<string, string> | null): string {
  const ov = overrides?.[label]
  if (ov) return ov
  if (!label || label === '*') return '#868e96' // wildcard grey
  let c = cache.get(label)
  if (!c) {
    c = PALETTE[hash(label) % PALETTE.length]
    cache.set(label, c)
  }
  return c
}

/** Whether a string is a `#rgb` / `#rrggbb` hex colour (what a colour input and
 *  the palette both produce). Used to validate overrides from JSON / pickers. */
export function isHexColor(s: unknown): s is string {
  return typeof s === 'string' && /^#[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(s)
}

/** A darker variant for strokes/text. */
export function darken(hex: string, amount = 0.35): string {
  const n = parseInt(hex.slice(1), 16)
  let r = (n >> 16) & 255
  let g = (n >> 8) & 255
  let b = n & 255
  r = Math.round(r * (1 - amount))
  g = Math.round(g * (1 - amount))
  b = Math.round(b * (1 - amount))
  return `#${((r << 16) | (g << 8) | b).toString(16).padStart(6, '0')}`
}

/** Readable text colour (black/white) for a given background. */
export function textOn(hex: string): string {
  const n = parseInt(hex.slice(1), 16)
  const r = (n >> 16) & 255
  const g = (n >> 8) & 255
  const b = n & 255
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  return lum > 0.6 ? '#1a1d23' : '#ffffff'
}

/** Read a hex colour typed by hand: `#1F51FF`, `1f51ff`, `#f80` (the `#` is
 *  optional, 3 or 6 digits). Returns the lower-case `#rrggbb`, or null. */
export function parseHex(s: string): string | null {
  const m = /^#?([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.exec(s.trim())
  if (!m) return null
  const h = m[1].length === 3 ? [...m[1]].map((c) => c + c).join('') : m[1]
  return '#' + h.toLowerCase()
}

/** A colour as hue 0-360, saturation 0-1 and value (brightness) 0-1. */
export interface Hsv {
  h: number
  s: number
  v: number
}

export function hexToHsv(hex: string): Hsv {
  const p = parseHex(hex) ?? '#000000'
  const r = parseInt(p.slice(1, 3), 16) / 255
  const g = parseInt(p.slice(3, 5), 16) / 255
  const b = parseInt(p.slice(5, 7), 16) / 255
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  let h = 0
  if (d > 0) {
    if (max === r) h = ((g - b) / d) % 6
    else if (max === g) h = (b - r) / d + 2
    else h = (r - g) / d + 4
    h = (h * 60 + 360) % 360
  }
  return { h, s: max === 0 ? 0 : d / max, v: max }
}

export function hsvToHex({ h, s, v }: Hsv): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1))
  }
  const to = (x: number) =>
    Math.round(x * 255)
      .toString(16)
      .padStart(2, '0')
  return '#' + to(f(5)) + to(f(3)) + to(f(1))
}
