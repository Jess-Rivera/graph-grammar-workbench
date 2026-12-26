// ============================================================================
// Map layers: extra things a Generate script draws under its map, each with a
// name the Generate tab lists as a checkbox. A script sends one with
//
//   showLayer('gap field', { kind: 'heat', points: [{ gx, gy, value }], cell: 0.5 })
//   showLayer('cell borders', { kind: 'lines', lines: [{ from: { gx, gy }, to: { gx, gy } }] })
//   showLayer('cells', { kind: 'polygons', shapes: [{ points: [{ gx, gy }, …], value }], alpha: 0.45 })
//
// Positions are map units (gx right, gy up), any number, not just whole ones.
// This file checks what a script sends and holds the colour scale. No React.
// ============================================================================

export interface MapPoint {
  gx: number
  gy: number
}

export interface HeatLayer {
  name: string
  kind: 'heat'
  points: Array<MapPoint & { value: number }>
  /** Draw each point as a square this many map units wide. Without it, each point is a dot. */
  cell?: number
}

export interface LinesLayer {
  name: string
  kind: 'lines'
  lines: Array<{ from: MapPoint; to: MapPoint }>
  /** Any CSS colour. */
  color?: string
  /** Line width in screen pixels. */
  width?: number
}

export interface PolygonsLayer {
  name: string
  kind: 'polygons'
  /** A shape with a value is filled from the heat scale; one with a colour uses that colour. */
  shapes: Array<{ points: MapPoint[]; value?: number; color?: string }>
  /** Outline colour. No outline when left out. */
  stroke?: string
  /** How opaque the fills are, from 0 (see-through) to 1 (solid). 1 when left out. Outlines stay solid. */
  alpha?: number
}

export type MapLayer = HeatLayer | LinesLayer | PolygonsLayer

/** A heat value's colour: green at the lowest value, through yellow, to red at the highest. */
export function heatColor(v: number, lo: number, hi: number): string {
  const t = hi > lo ? (v - lo) / (hi - lo) : 0
  return `hsl(${Math.round(120 * (1 - t))}, 70%, 55%)`
}

/** The lowest and highest of some values. */
export function valueRange(values: Iterable<number>): { lo: number; hi: number } {
  let lo = Infinity
  let hi = -Infinity
  for (const v of values) {
    lo = Math.min(lo, v)
    hi = Math.max(hi, v)
  }
  return { lo, hi }
}

type Raw = Record<string, unknown>

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isObj = (v: unknown): v is Raw => !!v && typeof v === 'object'

function point(v: unknown, where: string): MapPoint {
  if (!isObj(v) || !isNum(v.gx) || !isNum(v.gy)) throw new TypeError(`${where} needs numbers gx and gy`)
  return { gx: v.gx, gy: v.gy }
}

function list(v: unknown, where: string): unknown[] {
  if (!Array.isArray(v)) throw new TypeError(`${where} must be an array`)
  return v
}

/** Heat points from an array of { gx, gy, value }, or a Map or object of 'gx,gy' to number. */
function heatPoints(v: unknown, where: string): HeatLayer['points'] {
  if (Array.isArray(v)) {
    return v.map((p, i) => {
      const at = point(p, `${where}[${i}]`)
      const value = (p as Raw).value
      if (!isNum(value)) throw new TypeError(`${where}[${i}] needs a number value`)
      return { ...at, value }
    })
  }
  if (!isObj(v)) throw new TypeError(`${where} must be an array of { gx, gy, value } or a Map of "gx,gy" to numbers`)
  const pairs = v instanceof Map ? [...v] : Object.entries(v)
  const out: HeatLayer['points'] = []
  for (const [key, value] of pairs) {
    const [gx, gy] = String(key).split(',').map(Number)
    if (isNum(value) && isNum(gx) && isNum(gy)) out.push({ gx, gy, value })
  }
  return out
}

/**
 * Check what a script passed to showLayer and copy it, so a later change to the script's
 * arrays does not show. Throws a TypeError that names the bad part.
 */
export function toLayer(name: unknown, data: unknown): MapLayer {
  if (typeof name !== 'string' || name === '') throw new TypeError('showLayer needs a name as its first argument')
  const where = `showLayer('${name}')`
  if (!isObj(data)) throw new TypeError(`${where} needs an object with a kind: 'heat', 'lines' or 'polygons'`)
  const colour = (v: unknown, field: string) => {
    if (v !== undefined && typeof v !== 'string') throw new TypeError(`${where}: ${field} must be a CSS colour string`)
    return v
  }
  switch (data.kind) {
    case 'heat': {
      if (data.cell !== undefined && !(isNum(data.cell) && data.cell > 0))
        throw new TypeError(`${where}: cell must be a number above 0`)
      return { name, kind: 'heat', points: heatPoints(data.points, `${where} points`), cell: data.cell }
    }
    case 'lines': {
      if (data.width !== undefined && !(isNum(data.width) && data.width > 0))
        throw new TypeError(`${where}: width must be a number above 0`)
      const lines = list(data.lines, `${where} lines`).map((l, i) => {
        if (!isObj(l)) throw new TypeError(`${where} lines[${i}] needs from and to`)
        return { from: point(l.from, `${where} lines[${i}].from`), to: point(l.to, `${where} lines[${i}].to`) }
      })
      return { name, kind: 'lines', lines, color: colour(data.color, 'color'), width: data.width }
    }
    case 'polygons': {
      const shapes = list(data.shapes, `${where} shapes`).map((s, i) => {
        if (!isObj(s)) throw new TypeError(`${where} shapes[${i}] needs points`)
        const points = list(s.points, `${where} shapes[${i}].points`).map((p, j) =>
          point(p, `${where} shapes[${i}].points[${j}]`),
        )
        if (s.value !== undefined && !isNum(s.value))
          throw new TypeError(`${where} shapes[${i}].value must be a number`)
        return { points, value: s.value, color: colour(s.color, `shapes[${i}].color`) }
      })
      if (data.alpha !== undefined && !(isNum(data.alpha) && data.alpha >= 0 && data.alpha <= 1))
        throw new TypeError(`${where}: alpha must be a number from 0 to 1`)
      return { name, kind: 'polygons', shapes, stroke: colour(data.stroke, 'stroke'), alpha: data.alpha }
    }
    default:
      throw new TypeError(`${where}: kind must be 'heat', 'lines' or 'polygons'`)
  }
}
