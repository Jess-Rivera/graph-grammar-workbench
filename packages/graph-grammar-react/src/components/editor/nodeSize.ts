import { R } from './model.ts'

// A node body is a circle of radius R when its text fits, else a pill
// (stadium) of height 2R, just wide enough for the text.

const TEXT_PAD = 8 // space between the text and the body edge, each side
const widthCache = new Map<string, number>()
let measureCtx: CanvasRenderingContext2D | null | undefined

function textWidth(text: string): number {
  const cached = widthCache.get(text)
  if (cached !== undefined) return cached
  if (measureCtx === undefined)
    measureCtx = typeof document !== 'undefined' ? document.createElement('canvas').getContext('2d') : null
  let width = text.length * 7.5
  if (measureCtx) {
    measureCtx.font = '600 13px ui-sans-serif, system-ui, sans-serif' // matches .node-text
    width = measureCtx.measureText(text).width
  }
  widthCache.set(text, width)
  return width
}

/** Half the body width for this text: R for a circle, more for a pill. */
export function nodeHalfWidth(text: string): number {
  return Math.max(R, textWidth(text) / 2 + TEXT_PAD)
}

/** Signed distance from a point (relative to the node centre) to the body edge. */
function pillDistance(dx: number, dy: number, halfWidth: number): number {
  return Math.hypot(Math.max(0, Math.abs(dx) - (halfWidth - R)), dy) - R
}

/** True when the point (relative to the centre) is inside the body, grown by `pad`. */
export function insidePill(dx: number, dy: number, halfWidth: number, pad = 0): boolean {
  return pillDistance(dx, dy, halfWidth) <= pad
}

/** Distance from the centre to the body edge along the unit direction (ux, uy). */
export function pillReach(ux: number, uy: number, halfWidth: number): number {
  let inside = 0
  let outside = halfWidth + R
  for (let i = 0; i < 20; i++) {
    const mid = (inside + outside) / 2
    if (pillDistance(ux * mid, uy * mid, halfWidth) < 0) inside = mid
    else outside = mid
  }
  return inside
}
