import type { Offset, PropBound, PropExpr, Rule } from 'graph-grammar'
import { isExprRef, isGapRef, isGlobalRef } from 'graph-grammar'

// ============================================================================
// Plain-text forms of Set-property expressions, for the one-line summary in
// the inspector (the full editor is the popup). Nodes read as "Label·ab12",
// the label plus the last four characters of the node id, the same as the
// node dropdowns, so two nodes with one label stay apart.
// ============================================================================

const GLOBAL_MARK = '◆'
const MINUS = '−'
const TIMES = '×'
const DOT = '·'

type LhsNodes = Rule['lhs']['nodes']

/** "Label·ab12" for an LHS node id, or "?" when the id is not in the pattern. */
export function nodeName(id: string, lhs: LhsNodes): string {
  const n = lhs.find((x) => x.id === id)
  return n ? `${n.label || '?'}${DOT}${id.slice(-4)}` : '?'
}

/** An offset as text: a number or a global. */
function offsetText(o: Offset): string {
  if (typeof o === 'number') return String(o)
  return isExprRef(o) ? `(${o.expr})` : `${GLOBAL_MARK}${o.global}`
}

/** " + o" (or " − o" for a negative number); empty when there is no offset. */
function plusText(o: Offset | undefined): string {
  if (o === undefined || o === 0) return ''
  if (typeof o === 'number' && o < 0) return ` ${MINUS} ${-o}`
  return ` + ${offsetText(o)}`
}

/** A randInt / randFloat bound as text. */
export function boundText(b: PropBound, lhs: LhsNodes): string {
  if (typeof b === 'number') return String(b)
  if (isGlobalRef(b)) return `${GLOBAL_MARK}${b.global}${plusText(b.add)}`
  if (isGapRef(b)) {
    const side = (s: { from: string; key: string }) => `${nodeName(s.from, lhs)}.${s.key || '?'}`
    let t = `|${side(b.gap.a)} ${MINUS} ${side(b.gap.b)}|`
    const padded = plusText(b.add)
    const scaled = b.mul !== undefined && b.mul !== 1
    if (padded) t = scaled ? `(${t}${padded})` : `${t}${padded}`
    if (scaled) t += ` ${TIMES} ${offsetText(b.mul!)}`
    return t + plusText(b.plus)
  }
  return `${nodeName(b.from, lhs)}.${b.key || '?'}${plusText(b.add)}`
}

/** A whole Set-property expression as one line of text. */
export function exprText(expr: PropExpr, lhs: LhsNodes): string {
  switch (expr.kind) {
    case 'literal':
      return typeof expr.value === 'string' ? JSON.stringify(expr.value) : String(expr.value)
    case 'global':
      return `${GLOBAL_MARK}${expr.name}${plusText(expr.add)}`
    case 'copy':
      return `copy ${nodeName(expr.from, lhs)}.${expr.key || '?'}`
    case 'increment':
      return `${nodeName(expr.from, lhs)}.${expr.key || '?'}${plusText(expr.by)}`
    case 'randInt':
    case 'randFloat':
      return `${expr.kind}(${boundText(expr.min, lhs)}, ${boundText(expr.max, lhs)})`
    case 'counter':
      return 'counter'
    case 'expr':
      return expr.src.trim() === '' ? '(empty expression)' : expr.src
    default:
      return '?'
  }
}
