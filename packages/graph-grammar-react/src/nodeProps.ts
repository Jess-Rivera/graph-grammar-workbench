import type { Ast, Grammar, Rule } from 'graph-grammar'
import { isParseError, parseChecks, parseScript } from 'graph-grammar'
import { ruleNames } from './ruleText.ts'

/** Every `node.key` an expression reads, as [node name, key]. */
function propsIn(a: Ast, out: [string, string][]): void {
  switch (a.t) {
    case 'prop':
      out.push([a.ref, a.key])
      break
    case 'un':
      propsIn(a.a, out)
      break
    case 'bin':
      propsIn(a.a, out)
      propsIn(a.b, out)
      break
    case 'in':
      propsIn(a.a, out)
      a.list.forEach((x) => propsIn(x, out))
      break
    case 'call':
      a.args.forEach((x) => propsIn(x, out))
      break
  }
}

/**
 * Property names used on nodes with this label, across every rule: read in
 * Checks, read or changed in the changes box, set by an RHS node, or tested by
 * a predicate. Names only, sorted.
 */
export function propsForLabel(grammar: Grammar, label: string, seen = new Set<string>()): string[] {
  // a wildcard copy (a.* = b.*) brings in b's names; `seen` stops copies that loop back
  if (seen.has(label)) return []
  seen.add(label)
  const keys = new Set<string>()
  for (const rule of grammar.rules) collect(rule, label, keys, grammar, seen)
  return [...keys].sort((a, b) => a.localeCompare(b))
}

function collect(rule: Rule, label: string, keys: Set<string>, grammar: Grammar, seen: Set<string>): void {
  // node name -> labels it can have in this rule (a kept node may change label)
  const labels = new Map<string, Set<string>>()
  for (const n of ruleNames(rule)) {
    const set = labels.get(n.name) ?? new Set<string>()
    set.add(n.label)
    if (n.fate?.kept && n.fate.becomes) set.add(n.fate.becomes)
    labels.set(n.name, set)
  }
  const add = (ref: string, key: string) => {
    if (labels.get(ref)?.has(label)) keys.add(key)
  }

  const fromAst = (ast: Ast) => {
    const found: [string, string][] = []
    propsIn(ast, found)
    for (const [r, k] of found) add(r, k)
  }
  for (const text of [rule.lhs.checks, ...(rule.nac ?? []).map((p) => p.checks)])
    for (const c of parseChecks(text)) if (!isParseError(c.ast)) fromAst(c.ast)

  const s = parseScript(rule.script)
  for (const b of s.before) fromAst(b.ast)
  for (const st of s.on) {
    if (st.kind === 'jump') {
      fromAst(st.ast)
      continue
    }
    if (st.kind === 'grid') {
      if (st.label === label) ['gx', 'gy'].forEach((k) => keys.add(k))
      fromAst(st.cols)
      fromAst(st.rows)
      continue
    }
    if (st.kind === 'copy') {
      if (labels.get(st.ref)?.has(label))
        for (const from of labels.get(st.from) ?? []) propsForLabel(grammar, from, seen).forEach((k) => keys.add(k))
      continue
    }
    if (st.target.kind === 'prop') add(st.target.ref, st.target.key)
    if (st.kind === 'set') fromAst(st.ast)
  }

  // older panels, until they are converted to text
  for (const p of [rule.lhs, ...(rule.nac ?? [])])
    for (const n of p.nodes) if (n.label === label) for (const pr of n.predicates ?? []) if (pr.key) keys.add(pr.key)
  for (const rn of rule.rhs.nodes) {
    const own = rn.mapFrom ? rule.lhs.nodes.find((n) => n.id === rn.mapFrom)?.label : undefined
    if (rn.label === label || own === label) for (const k of Object.keys(rn.setProps ?? {})) keys.add(k)
  }
}
