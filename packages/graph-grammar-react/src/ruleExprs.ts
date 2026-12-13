import type { Offset, PatternGraph, PropBound, PropExpr, Rule } from 'graph-grammar'
import { exprNames, exprProblems, isExprRef, isGapRef, isGlobalRef, patternRefs, renameInExpr } from 'graph-grammar'

// ============================================================================
// Every expression in a rule, wherever it sits, with what it can reach. Used
// for the rule-list warning chip, for renaming a global or a node name, and
// for listing which globals a rule reads.
// ============================================================================

export interface ExprSite {
  src: string
  set: (src: string) => void
  /** The pattern whose node names it reads: the LHS, or a NAC. */
  pattern: PatternGraph
  /** Whether `this` stands for a node there. */
  allowThis: boolean
  /** Only globals are in reach (max apps, path bounds and other plain offsets). */
  globalsOnly: boolean
}

function offsetSite(o: Offset | undefined, pattern: PatternGraph, out: ExprSite[]) {
  if (o !== undefined && isExprRef(o))
    out.push({ src: o.expr, set: (v) => (o.expr = v), pattern, allowThis: false, globalsOnly: true })
}

function boundSites(b: PropBound, pattern: PatternGraph, out: ExprSite[]) {
  if (typeof b === 'number') return
  if (isGapRef(b)) {
    offsetSite(b.mul, pattern, out)
    offsetSite(b.plus, pattern, out)
  }
  offsetSite((b as { add?: Offset }).add, pattern, out)
}

function propExprSites(e: PropExpr, pattern: PatternGraph, allowThis: boolean, out: ExprSite[]) {
  if (e.kind === 'expr') out.push({ src: e.src, set: (v) => (e.src = v), pattern, allowThis, globalsOnly: false })
  if (e.kind === 'global') offsetSite(e.add, pattern, out)
  if (e.kind === 'randInt' || e.kind === 'randFloat') {
    boundSites(e.min, pattern, out)
    boundSites(e.max, pattern, out)
  }
}

function patternSites(p: PatternGraph, out: ExprSite[]) {
  for (const item of [...p.nodes, ...p.edges]) {
    for (const pred of item.predicates ?? []) {
      const v = pred.value
      if (isExprRef(v))
        out.push({ src: v.expr, set: (s) => (v.expr = s), pattern: p, allowThis: true, globalsOnly: false })
      else if (isGlobalRef(v)) offsetSite(v.add, p, out)
    }
  }
  for (const e of p.edges) {
    offsetSite(e.path?.min, p, out)
    offsetSite(e.path?.max, p, out)
  }
  for (const r of p.relations ?? []) offsetSite(r.value, p, out)
  const conds = p.conditions ?? []
  conds.forEach((c, i) =>
    out.push({ src: c, set: (v) => (conds[i] = v), pattern: p, allowThis: false, globalsOnly: false }),
  )
}

export function ruleExprSites(rule: Rule): ExprSite[] {
  const out: ExprSite[] = []
  patternSites(rule.lhs, out)
  for (const nac of rule.nac ?? []) patternSites(nac, out)
  for (const n of rule.rhs.nodes)
    for (const e of Object.values(n.setProps ?? {})) propExprSites(e, rule.lhs, !!n.mapFrom, out)
  for (const ed of rule.rhs.edges)
    for (const e of Object.values(ed.setProps ?? {})) propExprSites(e, rule.lhs, false, out)
  for (const e of Object.values(rule.setGlobals ?? {})) propExprSites(e, rule.lhs, false, out)
  offsetSite(rule.maxApplications, rule.lhs, out)
  return out
}

/**
 * Problems in every expression of a rule, one line each. With `globals` null,
 * unknown global names are not reported (the global chip already does).
 */
export function ruleExprProblems(rule: Rule, globals: string[] | null): string[] {
  return ruleExprSites(rule).flatMap((s) =>
    s.src.trim() === ''
      ? []
      : exprProblems(s.src, {
          globals: globals ?? exprNames(s.src).globals,
          refs: s.globalsOnly ? [] : patternRefs(s.pattern).keys(),
          allowThis: s.allowThis,
        }),
  )
}

/** Rename a global inside every expression of a rule. */
export function renameGlobalInExprs(rule: Rule, from: string, to: string): void {
  for (const s of ruleExprSites(rule)) s.set(renameInExpr(s.src, 'global', from, to))
}

/** Rename a node name inside the expressions that read `pattern`. */
export function renameRefInExprs(rule: Rule, pattern: PatternGraph, from: string, to: string): void {
  for (const s of ruleExprSites(rule)) if (s.pattern === pattern) s.set(renameInExpr(s.src, 'ref', from, to))
}
