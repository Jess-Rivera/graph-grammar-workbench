import type {
  Offset,
  PatternGraph,
  PatternNode,
  PatternRelation,
  PropBound,
  PropExpr,
  PropPredicate,
  PropValue,
  RhsNode,
  Rule,
} from 'graph-grammar'
import {
  EXPR_FUNCTIONS,
  exprNames,
  isExprRef,
  isGapRef,
  isGlobalRef,
  isParseError,
  isValidRef,
  parseChecks,
  parseScript,
  patternRefs,
  renameInExpr,
  scriptNames,
} from 'graph-grammar'

// ============================================================================
// Rule text for the editor: automatic node names, turning a rule's older
// panels (predicates, relations, conditions, Set properties, Set globals) into
// the two boxes, and checking the boxes as you type.
// ============================================================================

// ----------------------------------------------------------------------------
// Names.
// ----------------------------------------------------------------------------

/** The word a label gives its nodes' names: `Corridor Transition` → `CorridorTransition`, `*` → `any`. */
export function baseName(label: string): string {
  if (label === '*' || label.trim() === '') return 'any'
  let b = label.replace(/[^A-Za-z0-9_]/g, '')
  if (!b) b = 'node'
  if (/^[0-9]/.test(b)) b = 'n' + b
  if (!isValidRef(b + '1')) b += '_'
  return b
}

type Named = (PatternNode | RhsNode) & { ref?: string; refAuto?: boolean }

/** Every node that carries its own name: LHS, NACs, and RHS nodes the rule creates. */
function namedNodes(rule: Rule): Named[] {
  return [...rule.lhs.nodes, ...rule.rhs.nodes.filter((n) => !n.mapFrom), ...(rule.nac ?? []).flatMap((p) => p.nodes)]
}

/** Rename a node name in every text box of the rule. */
export function renameRefInTexts(rule: Rule, from: string, to: string): void {
  if (rule.lhs.checks) rule.lhs.checks = renameInExpr(rule.lhs.checks, 'ref', from, to)
  if (rule.script) rule.script = renameInExpr(rule.script, 'ref', from, to)
  for (const p of rule.nac ?? []) if (p.checks) p.checks = renameInExpr(p.checks, 'ref', from, to)
}

/** Rename a global (or a before: name) in every text box of the rule. */
export function renameGlobalInTexts(rule: Rule, from: string, to: string): void {
  if (rule.lhs.checks) rule.lhs.checks = renameInExpr(rule.lhs.checks, 'global', from, to)
  if (rule.script) rule.script = renameInExpr(rule.script, 'global', from, to)
  for (const p of rule.nac ?? []) if (p.checks) p.checks = renameInExpr(p.checks, 'global', from, to)
}

/**
 * Give every node a name: label + a number, never reused within the rule. A
 * name the editor gave follows a label change (and the text follows it); a
 * name you typed stays. Kept RHS nodes use their LHS node's name. Returns
 * whether anything changed.
 */
export function ensureNames(rule: Rule): boolean {
  let changed = false
  const seq: Record<string, number> = { ...(rule.refSeq ?? {}) }
  const taken = new Set<string>()
  for (const n of namedNodes(rule)) {
    if (!n.ref) continue
    taken.add(n.ref)
    const m = /^(.*?)(\d+)$/.exec(n.ref)
    if (m && (seq[m[1]] ?? 0) < Number(m[2])) seq[m[1]] = Number(m[2])
  }
  const next = (base: string) => {
    let k = (seq[base] ?? 0) + 1
    while (taken.has(base + k)) k++
    seq[base] = k
    taken.add(base + k)
    return base + k
  }
  for (const rn of rule.rhs.nodes) {
    if (rn.mapFrom && (rn.ref || rn.refAuto !== undefined)) {
      delete rn.ref
      delete rn.refAuto
      changed = true
    }
  }
  for (const n of namedNodes(rule)) {
    const want = baseName(n.label)
    if (!n.ref) {
      n.ref = next(want)
      n.refAuto = true
      changed = true
      continue
    }
    if (!n.refAuto) continue
    const m = /^(.*?)(\d+)$/.exec(n.ref)
    if (m && m[1] === want) continue
    const old = n.ref
    taken.delete(old)
    n.ref = next(want)
    renameRefInTexts(rule, old, n.ref)
    changed = true
  }
  if (changed || JSON.stringify(seq) !== JSON.stringify(rule.refSeq ?? {})) {
    rule.refSeq = seq
    changed = true
  }
  return changed
}

/** One node name, for the names line and autocomplete. */
export interface NameInfo {
  name: string
  /** Where the node is: matched by the LHS, created by the RHS, or in a NAC. */
  where: 'lhs' | 'new' | 'nac'
  label: string
  /** For a matched node: kept (with the label it becomes, when different) or deleted. */
  fate?: { kept: true; becomes?: string } | { kept: false }
  /** For a NAC node: which NAC (0-based). */
  nac?: number
}

export function ruleNames(rule: Rule): NameInfo[] {
  const out: NameInfo[] = []
  for (const n of rule.lhs.nodes) {
    if (!n.ref) continue
    const kept = rule.rhs.nodes.find((r) => r.mapFrom === n.id)
    const becomes = kept && kept.label && kept.label !== '*' && kept.label !== n.label ? kept.label : undefined
    out.push({ name: n.ref, where: 'lhs', label: n.label, fate: kept ? { kept: true, becomes } : { kept: false } })
  }
  for (const n of rule.rhs.nodes) if (!n.mapFrom && n.ref) out.push({ name: n.ref, where: 'new', label: n.label })
  ;(rule.nac ?? []).forEach((p, i) => {
    for (const n of p.nodes) if (n.ref) out.push({ name: n.ref, where: 'nac', label: n.label, nac: i })
  })
  return out
}

/** The name a node shows on the canvas: its own, or for a kept RHS node, its LHS node's. */
export function displayName(rule: Rule, node: PatternNode | RhsNode): string | undefined {
  const rn = node as RhsNode
  if (rn.mapFrom) return rule.lhs.nodes.find((n) => n.id === rn.mapFrom)?.ref
  return node.ref
}

// ----------------------------------------------------------------------------
// Turning the older panels into text.
// ----------------------------------------------------------------------------

const lit = (v: PropValue): string => (typeof v === 'string' ? JSON.stringify(v) : String(v))

/** `node.key`, quoting a key that is not one plain word. */
function propText(ref: string, key: string): string {
  return /^[A-Za-z_][A-Za-z0-9_]*$/.test(key) ? `${ref}.${key}` : `${ref}.${JSON.stringify(key)}`
}

function offsetText(o: Offset | undefined): string | null {
  if (o === undefined) return null
  if (typeof o === 'number') return o === 0 ? null : String(o)
  return isExprRef(o) ? `(${o.expr})` : o.global
}

function plus(base: string, o: Offset | undefined): string {
  const t = offsetText(o)
  if (t === null) return base
  if (/^-\d/.test(t)) return `${base} - ${t.slice(1)}`
  return `${base} + ${t}`
}

/** Replace `this` in an expression with a node's name. */
function thisAs(src: string, ref: string): string {
  return renameInExpr(src, 'ref', 'this', ref)
}

function predicateText(ref: string, p: PropPredicate): string {
  const left = propText(ref, p.key)
  const v = p.value
  const value = (): string => {
    if (v === undefined) return '""'
    if (isExprRef(v)) return `(${thisAs(v.expr, ref)})`
    if (isGlobalRef(v)) return plus(v.global, v.add)
    if (Array.isArray(v)) return `(${v.map(lit).join(', ')})`
    return lit(v)
  }
  switch (p.op) {
    case 'exists':
      return `exists(${left})`
    case 'absent':
      return `not exists(${left})`
    case 'eq':
      return `${left} == ${value()}`
    case 'neq':
      return `${left} != ${value()}`
    case 'gt':
      return `${left} > ${value()}`
    case 'gte':
      return `${left} >= ${value()}`
    case 'lt':
      return `${left} < ${value()}`
    case 'lte':
      return `${left} <= ${value()}`
    case 'contains':
      return `contains(${left}, ${value()})`
    case 'regex':
      return `matches(${left}, ${value()})`
    case 'in':
      return Array.isArray(v) && v.length === 0 ? 'false' : `${left} in ${Array.isArray(v) ? value() : `(${value()})`}`
  }
}

function relationText(pat: PatternGraph, r: PatternRelation): string | null {
  const ref = (id: string) => pat.nodes.find((n) => n.id === id)?.ref
  const a = ref(r.a)
  const b = ref(r.b)
  if (!a || !b) return null // an orphan: it never did anything
  const A = propText(a, r.aKey)
  const B = propText(b, r.bKey)
  const v = offsetText(r.value) ?? '0'
  switch (r.op) {
    case 'within':
      return `abs(${A} - ${B}) <= ${v}`
    case 'beyond':
      return `abs(${A} - ${B}) > ${v}`
    case 'eq':
      return r.value === undefined ? `${A} == ${B}` : `${A} == ${plus(B, r.value)}`
    case 'neq':
      return r.value === undefined ? `${A} != ${B}` : `${A} != ${plus(B, r.value)}`
    case 'lt':
      return `${A} < ${plus(B, r.value)}`
    case 'lte':
      return `${A} <= ${plus(B, r.value)}`
    case 'gt':
      return `${A} > ${plus(B, r.value)}`
    case 'gte':
      return `${A} >= ${plus(B, r.value)}`
  }
}

function boundText(b: PropBound, refOf: (id: string) => string): string {
  if (typeof b === 'number') return String(b)
  if (isGlobalRef(b)) return plus(b.global, b.add)
  if (isGapRef(b)) {
    const side = (s: { from: string; key: string }) => propText(refOf(s.from), s.key)
    let t = `abs(${side(b.gap.a)} - ${side(b.gap.b)})`
    t = plus(t, b.add)
    const mul = offsetText(b.mul)
    if (mul !== null && mul !== '1') t = `${t === `abs(${side(b.gap.a)} - ${side(b.gap.b)})` ? t : `(${t})`} * ${mul}`
    return plus(t, b.plus)
  }
  return plus(propText(refOf(b.from), b.key), b.add)
}

/** One Set-property expression as the right side of `target = ...`, or a full line for an increment. */
function writeText(
  target: string,
  e: PropExpr,
  refOf: (id: string) => string,
  self: string | undefined,
  selfLhsId: string | undefined,
): string {
  switch (e.kind) {
    case 'literal':
      return `${target} = ${e.value === undefined ? '""' : lit(e.value)}`
    case 'copy':
      return `${target} = ${propText(refOf(e.from), e.key)}`
    case 'increment': {
      if (e.from === selfLhsId && target.endsWith(`.${e.key}`)) {
        if (e.by === 1) return `${target}++`
        if (e.by === -1) return `${target}--`
        return e.by < 0 ? `${target} -= ${-e.by}` : `${target} += ${e.by}`
      }
      const src = propText(refOf(e.from), e.key)
      return `${target} = ${e.by < 0 ? `${src} - ${-e.by}` : `${src} + ${e.by}`}`
    }
    case 'randInt':
    case 'randFloat':
      return `${target} = ${e.kind}(${boundText(e.min, refOf)}, ${boundText(e.max, refOf)})`
    case 'counter':
      return `${target} = counter()`
    case 'global':
      return `${target} = ${plus(e.name, e.add)}`
    case 'expr':
      return `${target} = ${self ? thisAs(e.src, self) : e.src}`
  }
}

interface Write {
  /** `ref.key` or a global name. */
  target: string
  line: string
  /** The kept node it belongs to, `new` for a created node, `global` for a Set global. */
  group: string
  /** It read every value from before the rule (an expression, or a Set global). */
  snapshot: boolean
}

/**
 * The on: lines run in order. The old panels did not: Set globals and
 * expressions read every value from before the rule, and a node's Set
 * properties read its own values from before, but a later node saw an earlier
 * kept node's new values. Where a line would now see a change the old panels
 * did not, it reads the value in before: instead, so the result stays the same.
 */
function hoist(writes: Write[]): { before: string[]; on: string[] } {
  const before: string[] = []
  const made = new Map<string, string>()
  const on: string[] = []
  const written = new Map<string, string>() // target → group that wrote it
  for (const w of writes) {
    let line = w.line
    const eq = line.indexOf(' = ')
    if (eq >= 0) {
      let rhs = line.slice(eq + 3)
      for (const [t, group] of written) {
        const sawItLive = !w.snapshot && w.group !== 'global' && group !== w.group
        if (sawItLive) continue
        const dot = t.indexOf('.')
        const pattern =
          dot >= 0
            ? new RegExp(String.raw`\b${t.slice(0, dot)}\s*\.\s*${t.slice(dot + 1)}\b`, 'g')
            : new RegExp(String.raw`(?<![.\w])${t}\b(?!\s*[.(])`, 'g')
        if (!pattern.test(rhs)) continue
        let name = made.get(t)
        if (!name) {
          name = 'old_' + t.replace('.', '_')
          made.set(t, name)
          before.push(`  ${name} = ${t}`)
        }
        rhs = rhs.replace(pattern, name)
      }
      line = line.slice(0, eq + 3) + rhs
    }
    on.push(`  ${line}`)
    written.set(w.target, w.group)
  }
  return { before, on }
}

function joinText(existing: string | undefined, lines: string[]): string | undefined {
  if (!lines.length) return existing
  const head = existing?.trim() ? existing.replace(/\s+$/, '') + '\n' : ''
  return head + lines.join('\n')
}

/** Turn one pattern's exact degrees, predicates, relations and conditions into check lines. */
function convertPattern(p: PatternGraph): boolean {
  const lines: string[] = []
  let moved = false
  for (const n of p.nodes) {
    if (n.exactDegree != null && n.ref) {
      lines.push(`degree(${n.ref}) == ${n.exactDegree}`)
      moved = true
    }
    if (n.exactDegree === null || (n.exactDegree != null && n.ref)) delete n.exactDegree
    if (!n.predicates?.length || !n.ref) continue
    for (const pred of n.predicates) if (pred.key || pred.op === 'exists') lines.push(predicateText(n.ref, pred))
    delete n.predicates
  }
  for (const r of p.relations ?? []) {
    const t = relationText(p, r)
    if (t) lines.push(t)
  }
  for (const c of p.conditions ?? []) if (c.trim()) lines.push(c.trim())
  const had = moved || lines.length > 0 || !!p.relations || !!p.conditions
  delete p.relations
  delete p.conditions
  if (lines.length) p.checks = joinText(p.checks, lines)
  return had
}

/**
 * Move a rule's older panels into its two boxes (and each NAC's box): exact
 * degrees, node predicates, relations and conditions become check lines; node Set
 * properties and Set globals become on: lines. Link predicates and link Set
 * properties stay where they are. Call after ensureNames. Returns whether
 * anything moved.
 */
export function convertRuleToText(rule: Rule): boolean {
  let changed = convertPattern(rule.lhs)
  for (const nac of rule.nac ?? []) changed = convertPattern(nac) || changed

  const refOf = (id: string) => rule.lhs.nodes.find((n) => n.id === id)?.ref ?? 'missing'
  const writes: Write[] = []
  const kept = rule.rhs.nodes.filter((n) => n.mapFrom)
  const fresh = rule.rhs.nodes.filter((n) => !n.mapFrom)
  for (const n of [...kept, ...fresh]) {
    if (!n.setProps || !Object.keys(n.setProps).length) {
      if (n.setProps) delete n.setProps
      continue
    }
    const self = n.mapFrom ? refOf(n.mapFrom) : n.ref
    if (!self) continue
    const group = n.mapFrom ? `kept:${n.mapFrom}` : 'new'
    for (const [key, e] of Object.entries(n.setProps)) {
      const target = propText(self, key)
      const line = writeText(target, e, refOf, n.mapFrom ? self : undefined, n.mapFrom ?? undefined)
      writes.push({ target, line, group, snapshot: e.kind === 'expr' })
    }
    delete n.setProps
  }
  for (const [name, e] of Object.entries(rule.setGlobals ?? {})) {
    writes.push({
      target: name,
      line: writeText(name, e, refOf, undefined, undefined),
      group: 'global',
      snapshot: true,
    })
  }
  if (rule.setGlobals) delete rule.setGlobals
  if (writes.length) {
    const { before, on } = hoist(writes)
    const lines = [...(before.length ? ['before:', ...before] : []), 'on:', ...on]
    rule.script = joinText(rule.script, lines)
    changed = true
  }
  return changed
}

// ----------------------------------------------------------------------------
// Checking the boxes.
// ----------------------------------------------------------------------------

export interface TextProblem {
  line: number
  message: string
}

export interface RuleTextProblems {
  lhs: TextProblem[]
  rhs: TextProblem[]
  nac: TextProblem[][]
}

const FUNCTIONS = new Set(Object.keys(EXPR_FUNCTIONS))

/** Unknown names in one expression, given what is in reach. */
function namesProblems(
  src: string,
  reach: { refs: Set<string>; globals: Set<string>; locals?: Set<string>; notYet?: Set<string> },
): string[] {
  const out: string[] = []
  const n = exprNames(src)
  for (const r of n.refs) {
    if (r === 'this') out.push('use the node’s name instead of “this”')
    else if (reach.notYet?.has(r)) out.push(`${r} is made by this rule, so it does not exist yet here`)
    else if (!reach.refs.has(r)) out.push(`no node named ${r}`)
  }
  for (const g of n.globals) {
    if (reach.locals?.has(g) || reach.globals.has(g)) continue
    if (reach.refs.has(g)) out.push(`${g} is a node: write ${g}.key`)
    else if (FUNCTIONS.has(g)) out.push(`${g} is a function: write ${g}(...)`)
    else out.push(`no global or node named ${g}`)
  }
  return out
}

function checksProblems(text: string | undefined, refs: Set<string>, globals: Set<string>): TextProblem[] {
  const out: TextProblem[] = []
  for (const c of parseChecks(text)) {
    if (isParseError(c.ast)) out.push({ line: c.line, message: c.ast.error })
    else for (const m of namesProblems(c.text, { refs, globals })) out.push({ line: c.line, message: m })
  }
  return out
}

/** Every problem in the rule's boxes, by box and line. */
export function ruleTextProblems(rule: Rule, globals: { name: string; writable: boolean }[]): RuleTextProblems {
  const g = new Set(globals.map((x) => x.name))
  const writable = new Set(globals.filter((x) => x.writable).map((x) => x.name))
  const lhsRefs = new Set(patternRefs(rule.lhs).keys())
  const newRefs = new Set(rule.rhs.nodes.filter((n) => !n.mapFrom && n.ref).map((n) => n.ref!))
  const deleted = new Set(
    rule.lhs.nodes.filter((n) => n.ref && !rule.rhs.nodes.some((r) => r.mapFrom === n.id)).map((n) => n.ref!),
  )

  const rhs: TextProblem[] = []
  const s = parseScript(rule.script)
  for (const e of s.errors) rhs.push({ line: e.line, message: e.error })
  const locals = new Set<string>()
  for (const b of s.before) {
    for (const m of namesProblems(b.src, { refs: lhsRefs, globals: g, locals, notYet: newRefs }))
      rhs.push({ line: b.line, message: m })
    if (g.has(b.name)) rhs.push({ line: b.line, message: `${b.name} is already a global; pick another name` })
    else if (lhsRefs.has(b.name) || newRefs.has(b.name))
      rhs.push({ line: b.line, message: `${b.name} is already a node; pick another name` })
    locals.add(b.name)
  }
  const allRefs = new Set([...lhsRefs, ...newRefs])
  for (const st of s.on) {
    if (st.kind === 'set')
      for (const m of namesProblems(st.src, { refs: allRefs, globals: g, locals }))
        rhs.push({ line: st.line, message: m })
    if (st.kind === 'jump') {
      for (const m of namesProblems(st.src, { refs: allRefs, globals: g, locals }))
        rhs.push({ line: st.line, message: m })
      continue
    }
    if (st.kind === 'grid') {
      for (const src of [st.colsSrc, st.rowsSrc])
        for (const m of namesProblems(src, { refs: allRefs, globals: g, locals }))
          rhs.push({ line: st.line, message: m })
      continue
    }
    if (st.kind === 'copy') {
      for (const r of [st.ref, st.from]) if (!allRefs.has(r)) rhs.push({ line: st.line, message: `no node named ${r}` })
      if (deleted.has(st.ref))
        rhs.push({ line: st.line, message: `${st.ref} is deleted by this rule, so this change is lost` })
      continue
    }
    const t = st.target
    if (t.kind === 'prop') {
      if (!allRefs.has(t.ref)) rhs.push({ line: st.line, message: `no node named ${t.ref}` })
      else if (deleted.has(t.ref))
        rhs.push({ line: st.line, message: `${t.ref} is deleted by this rule, so this change is lost` })
    } else if (locals.has(t.name)) {
      // changing a before: value is fine
    } else if (allRefs.has(t.name)) {
      rhs.push({ line: st.line, message: `${t.name} is a node: write ${t.name}.key` })
    } else if (!g.has(t.name)) {
      rhs.push({ line: st.line, message: `no global named ${t.name}` })
    } else if (!writable.has(t.name)) {
      rhs.push({ line: st.line, message: `${t.name} is protected: tick “writable” in Globals to change it` })
    }
  }

  return {
    lhs: checksProblems(rule.lhs.checks, lhsRefs, g),
    rhs: rhs.sort((a, b) => a.line - b.line),
    nac: (rule.nac ?? []).map((p) => checksProblems(p.checks, new Set(patternRefs(p).keys()), g)),
  }
}

/** All problems in a rule's boxes as short lines, for the rule-list chip. */
export function ruleTextProblemLines(rule: Rule, globals: { name: string; writable: boolean }[]): string[] {
  const p = ruleTextProblems(rule, globals)
  return [
    ...p.lhs.map((x) => `checks line ${x.line}: ${x.message}`),
    ...p.rhs.map((x) => `changes line ${x.line}: ${x.message}`),
    ...p.nac.flatMap((list, i) => list.map((x) => `NAC ${i + 1} line ${x.line}: ${x.message}`)),
  ]
}

/** Globals a rule's boxes read and write, for the global chip and the rename. */
export function textGlobals(rule: Rule): { reads: string[]; writes: string[] } {
  const reads = new Set<string>()
  for (const text of [rule.lhs.checks, ...(rule.nac ?? []).map((p) => p.checks)])
    for (const c of parseChecks(text)) if (!isParseError(c.ast)) exprNames(c.text).globals.forEach((x) => reads.add(x))
  const s = scriptNames(rule.script)
  s.reads.forEach((x) => reads.add(x))
  const refs = new Set(ruleNames(rule).map((n) => n.name))
  const notNode = (x: string) => !refs.has(x) && !FUNCTIONS.has(x)
  return { reads: [...reads].filter(notNode), writes: s.writes.filter((x) => notNode(x) && !s.locals.includes(x)) }
}
