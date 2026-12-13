import type { GlobalVar, PatternGraph, PropBound, PropExpr, PropPredicate, Rule } from 'graph-grammar'
import { isGlobalRef } from 'graph-grammar'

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

function boundGlobal(bound: PropBound): string | null {
  return isGlobalRef(bound) ? bound.global : null
}

/** The global names an expression reads. */
function expressionReads(expr: PropExpr): string[] {
  if (expr.kind === 'global') return [expr.name]
  if (expr.kind === 'randInt' || expr.kind === 'randFloat') {
    return [boundGlobal(expr.min), boundGlobal(expr.max)].filter((name): name is string => name !== null)
  }
  return []
}

/** The global names a rule reads (predicates and expressions). */
export function globalsReadBy(rule: Rule): string[] {
  const fromPredicates = rulePredicates(rule)
    .map((p) => (isGlobalRef(p.value) ? p.value.global : null))
    .filter((name): name is string => name !== null)
  return [...new Set([...fromPredicates, ...ruleExpressions(rule).flatMap(expressionReads)])]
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

function renameInBound(bound: PropBound, from: string, to: string): void {
  if (isGlobalRef(bound) && bound.global === from) bound.global = to
}

function renameInExpression(expr: PropExpr, from: string, to: string): void {
  if (expr.kind === 'global' && expr.name === from) expr.name = to
  if (expr.kind === 'randInt' || expr.kind === 'randFloat') {
    renameInBound(expr.min, from, to)
    renameInBound(expr.max, from, to)
  }
}

/** Point every reference to global `from` in the rule at `to` instead. */
export function renameGlobalInRule(rule: Rule, from: string, to: string): void {
  for (const p of rulePredicates(rule)) if (isGlobalRef(p.value) && p.value.global === from) p.value.global = to
  for (const expr of ruleExpressions(rule)) renameInExpression(expr, from, to)
  if (rule.setGlobals && from in rule.setGlobals) {
    rule.setGlobals[to] = rule.setGlobals[from]
    delete rule.setGlobals[from]
  }
}
