import type { ExprRef, GapRef, GlobalRef, GlobalVar, Offset, PropValue, Props } from './types.ts'
import { evalExprSrc } from './expr.ts'

// ============================================================================
// Grammar globals at run time.
//
// A grammar declares its globals (name, start value, writable flag). Each run
// copies the start values into a GlobalState, so a run never changes the saved
// grammar and every reset or seed starts from the same values. Matching reads
// `values`; only a rule's `setGlobals` writes, and only to names in `writable`.
// ============================================================================

export interface GlobalState {
  values: Props
  writable: ReadonlySet<string>
}

/** Fresh run state from the grammar's declared globals. */
export function initGlobals(declared: GlobalVar[] | undefined): GlobalState {
  const values: Props = {}
  const writable = new Set<string>()
  for (const g of declared ?? []) {
    values[g.name] = g.value
    if (g.writable) writable.add(g.name)
  }
  return { values, writable }
}

/** A copy whose values can change without touching `state` (planner branches). */
export function cloneGlobals(state: GlobalState): GlobalState {
  return { values: { ...state.values }, writable: state.writable }
}

export function isGlobalRef(x: unknown): x is GlobalRef {
  return typeof x === 'object' && x !== null && !Array.isArray(x) && typeof (x as GlobalRef).global === 'string'
}

export function isExprRef(x: unknown): x is ExprRef {
  return typeof x === 'object' && x !== null && !Array.isArray(x) && typeof (x as ExprRef).expr === 'string'
}

/** The global an offset names, if it is a plain global reference. */
export function offsetGlobal(add: Offset | undefined): string | undefined {
  return add !== undefined && typeof add === 'object' && 'global' in add ? add.global : undefined
}

export function isGapRef(x: unknown): x is GapRef {
  return typeof x === 'object' && x !== null && !Array.isArray(x) && typeof (x as GapRef).gap === 'object'
}

/**
 * The number an offset stands for: itself, or the value of the global it names
 * (0 when there is no offset). Undefined when that global is missing or not a
 * number.
 */
export function resolveOffset(add: Offset | undefined, values: Props | undefined): number | undefined {
  if (add === undefined) return 0
  if (typeof add === 'number') return add
  const v = isExprRef(add) ? evalExprSrc(add.expr, { globals: values, props: () => undefined }) : values?.[add.global]
  return typeof v === 'number' && Number.isFinite(v) ? v : undefined
}

/**
 * The value a global reference stands for: the global's value, plus `add` when
 * it is a number. Undefined when the global does not exist, or when it is a
 * number and its offset names a missing or non-numeric global.
 */
export function readGlobal(ref: GlobalRef, values: Props | undefined): PropValue | undefined {
  if (!values || !(ref.global in values)) return undefined
  const v = values[ref.global]
  if (typeof v !== 'number') return v
  const off = resolveOffset(ref.add, values)
  return off === undefined ? undefined : v + off
}
