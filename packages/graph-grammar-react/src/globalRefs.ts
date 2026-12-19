import type { GlobalVar, Offset, PatternGraph, PropBound, PropExpr, PropPredicate, Rule } from 'graph-grammar'
import { exprNames, isGapRef, isGlobalRef, offsetGlobal } from 'graph-grammar'
import { renameGlobalInExprs, ruleExprSites } from './ruleExprs.ts'
import { renameGlobalInTexts } from './ruleText.ts'

// ============================================================================
// Where a rule uses grammar globals, for the editor: the rule-list warning chip
// (a missing or protected global) and renaming a global across every rule.
// ============================================================================

/** Every predicate in a pattern: on its nodes and on its edges. */
function patternPredicates(pattern: PatternGraph): PropPredicate[] {
  return [...pattern.nodes, ...pattern.edges].flatMap((item) => item.predicates ?? [])
}

/** Every predicate in the rule's LHS and NACs. */
function rulePredicates(rule: Rule): PropPredicate[] {
  return [rule.lhs, ...(rule.nac ?? [])].flatMap(patternPredicates)
}

/** Every Set-properties and Set-globals expression in the rule. */
function ruleExpressions(rule: Rule): PropExpr[] {
  const fromRhs = [...rule.rhs.nodes, ...rule.rhs.edges].flatMap((item) => Object.values(item.setProps ?? {}))
  return [...fromRhs, ...Object.values(rule.setGlobals ?? {})]
}

/** The global an offset reads, if any. */
function offsetGlobals(add: Offset | undefined): string[] {
  const g = offsetGlobal(add)
  return g === undefined ? [] : [g]
}

/** The globals a bound reads: the bound's own global, its offset's, and a gap's scale and add. */
function boundGlobals(bound: PropBound): string[] {
  if (typeof bound === 'number') return []
  return [
    ...(isGlobalRef(bound) ? [bound.global] : []),
    ...(isGapRef(bound) ? [...offsetGlobals(bound.mul), ...offsetGlobals(bound.plus)] : []),
    ...offsetGlobals(bound.add),
  ]
}

/** The global names an expression reads. */
function expressionReads(expr: PropExpr): string[] {
  if (expr.kind === 'global') return [expr.name, ...offsetGlobals(expr.add)]
  if (expr.kind === 'randInt' || expr.kind === 'randFloat')
    return [...boundGlobals(expr.min), ...boundGlobals(expr.max)]
  return []
}

/** The global names a rule reads (predicates, expressions, its max-apps cap). */
export function globalsReadBy(rule: Rule): string[] {
  const fromPredicates = rulePredicates(rule).flatMap((p) =>
    isGlobalRef(p.value) ? [p.value.global, ...offsetGlobals(p.value.add)] : [],
  )
  const fromRelations = [rule.lhs, ...(rule.nac ?? [])].flatMap((p) =>
    (p.relations ?? []).flatMap((r) => offsetGlobals(r.value)),
  )
  return [
    ...new Set([
      ...fromPredicates,
      ...fromRelations,
      ...ruleExpressions(rule).flatMap(expressionReads),
      ...offsetGlobals(rule.maxApplications),
      ...(rule.lhs.edges ?? []).flatMap((e) => [...offsetGlobals(e.path?.min), ...offsetGlobals(e.path?.max)]),
      ...ruleExprSites(rule).flatMap((s) => exprNames(s.src).globals),
    ]),
  ]
}

/**
 * What is wrong with a rule's use of globals, as short lines for a tooltip.
 * Empty when nothing is wrong.
 */
export function globalProblems(rule: Rule, globals: GlobalVar[] | undefined): string[] {
  const byName = new Map((globals ?? []).map((g) => [g.name, g]))
  const problems: string[] = []
  for (const name of globalsReadBy(rule)) if (!byName.has(name)) problems.push(`reads missing global “${name}”`)
  for (const name of Object.keys(rule.setGlobals ?? {})) {
    const declared = byName.get(name)
    if (!declared) problems.push(`writes missing global “${name}”`)
    else if (!declared.writable) problems.push(`writes protected global “${name}” (the write is skipped)`)
  }
  return problems
}

function renameInOffset(add: Offset | undefined, from: string, to: string): void {
  if (add !== undefined && typeof add === 'object' && 'global' in add && add.global === from) add.global = to
}

function renameInBound(bound: PropBound, from: string, to: string): void {
  if (typeof bound === 'number') return
  if (isGlobalRef(bound) && bound.global === from) bound.global = to
  if (isGapRef(bound)) {
    renameInOffset(bound.mul, from, to)
    renameInOffset(bound.plus, from, to)
  }
  renameInOffset(bound.add, from, to)
}

function renameInExpression(expr: PropExpr, from: string, to: string): void {
  if (expr.kind === 'global') {
    if (expr.name === from) expr.name = to
    renameInOffset(expr.add, from, to)
  }
  if (expr.kind === 'randInt' || expr.kind === 'randFloat') {
    renameInBound(expr.min, from, to)
    renameInBound(expr.max, from, to)
  }
}

/** Point every reference to global `from` in the rule at `to` instead. */
export function renameGlobalInRule(rule: Rule, from: string, to: string): void {
  for (const p of rulePredicates(rule)) if (isGlobalRef(p.value)) renameInBound(p.value, from, to)
  for (const expr of ruleExpressions(rule)) renameInExpression(expr, from, to)
  for (const p of [rule.lhs, ...(rule.nac ?? [])]) for (const r of p.relations ?? []) renameInOffset(r.value, from, to)
  renameInOffset(rule.maxApplications, from, to)
  for (const p of [rule.lhs, ...(rule.nac ?? [])])
    for (const e of p.edges) {
      renameInOffset(e.path?.min, from, to)
      renameInOffset(e.path?.max, from, to)
    }
  renameGlobalInExprs(rule, from, to)
  renameGlobalInTexts(rule, from, to)
  if (rule.setGlobals && from in rule.setGlobals) {
    rule.setGlobals[to] = rule.setGlobals[from]
    delete rule.setGlobals[from]
  }
}
