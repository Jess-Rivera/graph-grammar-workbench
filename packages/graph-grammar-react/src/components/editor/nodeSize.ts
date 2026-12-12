import { R } from './model.ts'
import { pillDistance, pillReach as reach } from '../../pill.ts'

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

/** True when the point (relative to the centre) is inside the body, grown by `pad`. */
export function insidePill(dx: number, dy: number, halfWidth: number, pad = 0): boolean {
  return pillDistance(dx, dy, halfWidth, R) <= pad
}

/** Distance from the centre to the body edge along the unit direction (ux, uy). */
export function pillReach(ux: number, uy: number, halfWidth: number): number {
  return reach(ux, uy, halfWidth, R)
}
