import type { PatternGraph, PropValue, Props } from './types.ts'
import type { RNG } from './util.ts'

// ============================================================================
// Expressions: small arithmetic over the matched nodes' props and the grammar
// globals. Used by Set properties / Set globals (`{ kind: 'expr' }`), by
// predicate values and offsets (`{ expr }`), and by pattern conditions.
//
// Deliberately not a programming language: no variables, loops or if/else, and
// nothing reads beyond the matched nodes except `dist`, which counts steps.
//
//   numbers, "strings", true, false
//   pathLen              a global (a leading ◆ is allowed: ◆pathLen)
//   tip.corridorLeft     prop of the pattern node named `tip`
//   this.corridorLeft    prop of the node the expression belongs to
//   + - * / %            arithmetic (a missing value or /0 gives null)
//   < <= > >= == !=      comparison (false when either side is missing)
//   and or not, && || !  logic
//   abs sign floor ceil round min max clamp exists randInt randFloat dist degree
//
// A pattern node is named by its `ref`, or else by its label when that label
// is a plain word and unique in the pattern.
// ============================================================================

export type Ast =
  | { t: 'lit'; v: PropValue }
  | { t: 'name'; name: string }
  | { t: 'prop'; ref: string; key: string }
  | { t: 'un'; op: '-' | '!'; a: Ast }
  | { t: 'bin'; op: string; a: Ast; b: Ast }
  | { t: 'call'; fn: string; args: Ast[] }
  | { t: 'in'; a: Ast; list: Ast[] }

export interface ParseError {
  error: string
  /** Character offset of the problem. */
  pos: number
}

type Tok =
  | { k: 'num'; v: number; p: number }
  | { k: 'str'; v: string; p: number }
  | { k: 'id'; v: string; p: number }
  | { k: 'op'; v: string; p: number }
  | { k: 'end'; p: number }

const OPS = ['<=', '>=', '==', '!=', '&&', '||', '+', '-', '*', '/', '%', '<', '>', '!', '(', ')', ',', '.', '=']

/**
 * Split text into tokens. `//` starts a comment to the end of the line.
 * `lenient` skips characters it does not know instead of failing (used to
 * rename names inside whole rule texts, which also hold `:` and `++`).
 */
function tokenize(src: string, lenient = false): Tok[] | ParseError {
  const out: Tok[] = []
  let i = 0
  while (i < src.length) {
    const c = src[i]
    if (/\s/.test(c) || c === '◆') {
      i++
      continue
    }
    if (c === '/' && src[i + 1] === '/') {
      const end = src.indexOf('\n', i)
      i = end < 0 ? src.length : end
      continue
    }
    if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      const m = /^[0-9]*\.?[0-9]+(?:[eE][-+]?[0-9]+)?|^[0-9]+\.?/.exec(src.slice(i))!
      out.push({ k: 'num', v: Number(m[0]), p: i })
      i += m[0].length
      continue
    }
    if (/[A-Za-z_]/.test(c)) {
      const m = /^[A-Za-z_][A-Za-z0-9_]*/.exec(src.slice(i))!
      out.push({ k: 'id', v: m[0], p: i })
      i += m[0].length
      continue
    }
    if (c === '"' || c === "'") {
      const end = src.indexOf(c, i + 1)
      if (end < 0) {
        if (lenient) break
        return { error: 'unclosed quote', pos: i }
      }
      out.push({ k: 'str', v: src.slice(i + 1, end), p: i })
      i = end + 1
      continue
    }
    const op = OPS.find((o) => src.startsWith(o, i))
    if (!op) {
      if (lenient) {
        i++
        continue
      }
      return { error: `unexpected “${c}”`, pos: i }
    }
    out.push({ k: 'op', v: op === '=' ? '==' : op, p: i })
    i += op.length
  }
  out.push({ k: 'end', p: src.length })
  return out
}

/** Precedence of the comparison operators, which chain. */
const COMPARE = 4

const BINARY: Record<string, number> = {
  '||': 1,
  or: 1,
  '&&': 2,
  and: 2,
  '==': 4,
  '!=': 4,
  '<': 4,
  '<=': 4,
  '>': 4,
  '>=': 4,
  '+': 5,
  '-': 5,
  '*': 6,
  '/': 6,
  '%': 6,
}

export const EXPR_FUNCTIONS: Record<string, { args: [number, number]; help: string }> = {
  abs: { args: [1, 1], help: 'abs(x): x without its sign' },
  sign: { args: [1, 1], help: 'sign(x): -1 below 0, 0 at 0, 1 above 0' },
  floor: { args: [1, 1], help: 'floor(x): round down' },
  ceil: { args: [1, 1], help: 'ceil(x): round up' },
  round: { args: [1, 1], help: 'round(x): nearest whole number' },
  min: { args: [1, 99], help: 'min(a, b, ...): the smallest' },
  max: { args: [1, 99], help: 'max(a, b, ...): the largest' },
  clamp: { args: [3, 3], help: 'clamp(x, lo, hi): x kept between lo and hi' },
  exists: { args: [1, 1], help: 'exists(node.key): true when the prop is set' },
  randInt: { args: [2, 2], help: 'randInt(lo, hi): a random whole number, both ends included' },
  randFloat: { args: [2, 2], help: 'randFloat(lo, hi): a random number in the range' },
  counter: { args: [0, 0], help: 'counter(): the run counter, 1, 2, 3 and so on, one per use' },
  contains: { args: [2, 2], help: 'contains(text, part): true when the text includes the part' },
  matches: { args: [2, 2], help: 'matches(text, "pattern"): true when the text matches a regular expression' },
  degree: {
    args: [1, 1],
    help: 'degree(a): how many links a matched node has in the map',
  },
  dist: {
    args: [2, 3],
    help: 'dist(a, b) or dist(a, b, "Label"): fewest steps between two matched nodes (through nodes with that label)',
  },
}

const parseCache = new Map<string, Ast | ParseError>()

export function isParseError(x: unknown): x is ParseError {
  return typeof x === 'object' && x !== null && typeof (x as ParseError).error === 'string'
}

/** Parse an expression (cached by source text). */
export function parseExpr(src: string): Ast | ParseError {
  const hit = parseCache.get(src)
  if (hit) return hit
  const result = parseUncached(src)
  if (parseCache.size > 2000) parseCache.clear()
  parseCache.set(src, result)
  return result
}

class SyntaxProblem extends Error {
  pos: number
  constructor(message: string, pos: number) {
    super(message)
    this.pos = pos
  }
}

function parseUncached(src: string): Ast | ParseError {
  const toks = tokenize(src)
  if (isParseError(toks)) return toks
  let i = 0
  const peek = () => toks[i]
  const fail = (error: string, t: Tok = peek()): never => {
    throw new SyntaxProblem(error, t.p)
  }
  const isOp = (t: Tok, v: string) => t.k === 'op' && t.v === v
  const expect = (v: string) => {
    if (!isOp(peek(), v)) fail(`expected “${v}”`)
    i++
  }
  const binOp = (t: Tok): string | null => {
    if (t.k === 'op' && t.v in BINARY) return t.v
    if (t.k === 'id' && (t.v === 'and' || t.v === 'or')) return t.v === 'and' ? '&&' : '||'
    return null
  }

  function primary(): Ast {
    const t = peek()
    if (t.k === 'num') {
      i++
      return { t: 'lit', v: t.v }
    }
    if (t.k === 'str') {
      i++
      return { t: 'lit', v: t.v }
    }
    if (isOp(t, '(')) {
      i++
      const e = expr(0)
      expect(')')
      return e
    }
    if (isOp(t, '-') || isOp(t, '!') || (t.k === 'id' && t.v === 'not')) {
      i++
      // `-` binds tightest; `not` takes a whole comparison: not a < b is not (a < b).
      if (isOp(t, '-')) return { t: 'un', op: '-', a: unaryOperand() }
      return { t: 'un', op: '!', a: expr(BINARY['&&']) }
    }
    if (t.k === 'id') {
      i++
      if (t.v === 'true' || t.v === 'false') return { t: 'lit', v: t.v === 'true' }
      if (t.v === 'null') return { t: 'lit', v: null }
      if (isOp(peek(), '(')) {
        i++
        const info = EXPR_FUNCTIONS[t.v]
        if (!info) fail(`unknown function “${t.v}”`, t)
        const args: Ast[] = []
        if (!isOp(peek(), ')')) {
          args.push(expr(0))
          while (isOp(peek(), ',')) {
            i++
            args.push(expr(0))
          }
        }
        expect(')')
        if (args.length < info.args[0] || args.length > info.args[1]) fail(`wrong number of values for ${t.v}`, t)
        return { t: 'call', fn: t.v, args }
      }
      if (isOp(peek(), '.')) {
        i++
        const key = peek()
        if (key.k === 'id' || key.k === 'str') {
          i++
          return { t: 'prop', ref: t.v, key: key.v }
        }
        fail('expected a prop name after “.”')
      }
      return { t: 'name', name: t.v }
    }
    if (t.k === 'end') return fail('expression ends too early')
    return fail(`unexpected “${t.v}”`)
  }

  // Unary binds tighter than any binary operator.
  function unaryOperand(): Ast {
    return primary()
  }

  const isCompare = (op: string) => BINARY[op] === COMPARE

  /** `x in (a, b, c)`, after x has been read. */
  function inList(a: Ast): Ast {
    i++ // 'in'
    expect('(')
    const list: Ast[] = [expr(0)]
    while (isOp(peek(), ',')) {
      i++
      list.push(expr(0))
    }
    expect(')')
    return { t: 'in', a, list }
  }

  function expr(minPrec: number): Ast {
    let left = primary()
    // the last comparison in a chain, so `1 < x <= 4` reads as 1 < x and x <= 4
    let lastCompare: Ast | null = null
    for (;;) {
      if (peek().k === 'id' && (peek() as { v: string }).v === 'in' && minPrec < COMPARE) {
        left = inList(left)
        continue
      }
      const op = binOp(peek())
      if (!op) break
      const prec = BINARY[op]
      if (prec <= minPrec) break
      i++
      const right = expr(prec)
      if (isCompare(op) && lastCompare) {
        const link: Ast = { t: 'bin', op, a: (lastCompare as { b: Ast }).b, b: right }
        left = { t: 'bin', op: '&&', a: left, b: link }
        lastCompare = link
      } else {
        left = { t: 'bin', op, a: left, b: right }
        lastCompare = isCompare(op) ? left : null
      }
    }
    return left
  }

  try {
    if (src.trim() === '') return { error: 'empty expression', pos: 0 }
    const ast = expr(0)
    if (peek().k !== 'end') fail(`unexpected “${(peek() as { v: unknown }).v}”`)
    return ast
  } catch (e) {
    if (e instanceof SyntaxProblem) return { error: e.message, pos: e.pos }
    throw e
  }
}

/** What an expression names: globals, node refs (incl. `this`), and the props it reads. */
export interface ExprNames {
  globals: string[]
  refs: string[]
}

export function exprNames(src: string): ExprNames {
  const ast = parseExpr(src)
  const globals = new Set<string>()
  const refs = new Set<string>()
  const walk = (a: Ast) => {
    switch (a.t) {
      case 'name':
        globals.add(a.name)
        break
      case 'prop':
        refs.add(a.ref)
        break
      case 'un':
        walk(a.a)
        break
      case 'bin':
        walk(a.a)
        walk(a.b)
        break
      case 'in':
        walk(a.a)
        a.list.forEach(walk)
        break
      case 'call':
        if (a.fn in REF_ARGS) {
          const n = REF_ARGS[a.fn]
          a.args.slice(0, n).forEach((x) => (x.t === 'name' ? refs.add(x.name) : walk(x)))
          a.args.slice(n).forEach(walk)
        } else a.args.forEach(walk)
        break
    }
  }
  if (!isParseError(ast)) walk(ast)
  return { globals: [...globals], refs: [...refs] }
}

/**
 * Rename a global or a node ref inside expression text, keeping everything
 * else as typed. `kind` picks which: a global is a bare word, a ref is the word
 * before a dot (or a dist argument).
 */
export function renameInExpr(src: string, kind: 'global' | 'ref', from: string, to: string): string {
  const toks = tokenize(src, true)
  if (isParseError(toks)) return src
  let out = ''
  let last = 0
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]
    if (t.k !== 'id' || t.v !== from) continue
    const next = toks[i + 1]
    const prev = toks[i - 1]
    const isCall = next?.k === 'op' && next.v === '('
    const isKey = prev?.k === 'op' && prev.v === '.'
    const isRef = next?.k === 'op' && next.v === '.'
    if (isCall || isKey) continue
    // dist(a, b) and degree(a): those arguments are refs, not globals.
    const inDist = refArgAt(toks, i)
    const matches = kind === 'ref' ? isRef || inDist : !isRef && !inDist
    if (!matches) continue
    out += src.slice(last, t.p) + to
    last = t.p + from.length
  }
  return out + src.slice(last)
}

/** Functions whose first arguments name nodes: how many. */
const REF_ARGS: Record<string, number> = { dist: 2, degree: 1 }

function refArgAt(toks: Tok[], i: number): boolean {
  // Walk back to the call this token sits in, counting commas at depth 0.
  let depth = 0
  let commas = 0
  for (let j = i - 1; j >= 0; j--) {
    const t = toks[j]
    if (t.k !== 'op') continue
    if (t.v === ')') depth++
    else if (t.v === '(') {
      if (depth === 0) {
        const fn = toks[j - 1]
        return fn?.k === 'id' && commas < (REF_ARGS[fn.v] ?? 0) && isLoneArg(toks, i)
      }
      depth--
    } else if (t.v === ',' && depth === 0) commas++
  }
  return false
}

function isLoneArg(toks: Tok[], i: number): boolean {
  const prev = toks[i - 1]
  const next = toks[i + 1]
  const sep = (t: Tok | undefined) => t?.k === 'op' && (t.v === '(' || t.v === ',' || t.v === ')')
  return sep(prev) && sep(next)
}

// ----------------------------------------------------------------------------
// Evaluation.
// ----------------------------------------------------------------------------

export interface ExprScope {
  globals?: Props
  /** Names made in a rule's `before:` section; they hide a global of the same name. */
  locals?: Props
  /** The run counter, for counter(). */
  counter?: () => number
  /** Props of a named node (`this` included), or undefined when it is not bound. */
  props(ref: string): Props | undefined
  /** Host id of a named node, for dist. */
  hostId?(ref: string): string | undefined
  /** Fewest steps between two host nodes (through `via`-labelled nodes), or null. */
  dist?(a: string, b: string, via?: string): number | null
  /** How many links a host node has. */
  degree?(id: string): number
  rng?: RNG
}

const num = (v: PropValue): v is number => typeof v === 'number' && Number.isFinite(v)

export function truthy(v: PropValue): boolean {
  if (v === null || v === false) return false
  if (typeof v === 'number') return v !== 0 && !Number.isNaN(v)
  if (typeof v === 'string') return v !== ''
  return true
}

/** Evaluate an expression. A parse error, missing prop or missing global gives null. */
export function evalExprSrc(src: string, scope: ExprScope): PropValue {
  const ast = parseExpr(src)
  if (isParseError(ast)) return null
  return evalAst(ast, scope)
}

export function evalAst(a: Ast, s: ExprScope): PropValue {
  switch (a.t) {
    case 'lit':
      return a.v
    case 'name': {
      const v = s.locals && a.name in s.locals ? s.locals[a.name] : s.globals?.[a.name]
      return v === undefined ? null : v
    }
    case 'prop': {
      const v = s.props(a.ref)?.[a.key]
      return v === undefined ? null : v
    }
    case 'un': {
      const v = evalAst(a.a, s)
      if (a.op === '!') return !truthy(v)
      return num(v) ? -v : null
    }
    case 'bin':
      return evalBinary(a.op, a.a, a.b, s)
    case 'call':
      return evalCall(a.fn, a.args, s)
    case 'in': {
      const v = evalAst(a.a, s)
      return a.list.some((x) => evalAst(x, s) === v)
    }
  }
}

function evalBinary(op: string, aa: Ast, bb: Ast, s: ExprScope): PropValue {
  if (op === '&&') return truthy(evalAst(aa, s)) && truthy(evalAst(bb, s))
  if (op === '||') return truthy(evalAst(aa, s)) || truthy(evalAst(bb, s))
  const a = evalAst(aa, s)
  const b = evalAst(bb, s)
  switch (op) {
    case '==':
      return a === b
    case '!=':
      return a !== b
    case '<':
      return num(a) && num(b) && a < b
    case '<=':
      return num(a) && num(b) && a <= b
    case '>':
      return num(a) && num(b) && a > b
    case '>=':
      return num(a) && num(b) && a >= b
    case '+':
      if (num(a) && num(b)) return a + b
      if ((typeof a === 'string' || num(a)) && (typeof b === 'string' || num(b))) return String(a) + String(b)
      return null
  }
  if (!num(a) || !num(b)) return null
  switch (op) {
    case '-':
      return a - b
    case '*':
      return a * b
    case '/':
      return b === 0 ? null : a / b
    case '%':
      return b === 0 ? null : a % b
  }
  return null
}

function evalCall(fn: string, args: Ast[], s: ExprScope): PropValue {
  if (fn === 'counter') return s.counter ? s.counter() : null
  if (fn === 'contains' || fn === 'matches') {
    const text = evalAst(args[0], s)
    const part = evalAst(args[1], s)
    if (typeof text !== 'string' || typeof part !== 'string') return false
    if (fn === 'contains') return text.includes(part)
    try {
      return new RegExp(part).test(text)
    } catch {
      return false
    }
  }
  if (fn === 'exists') {
    const v = evalAst(args[0], s)
    return v !== null
  }
  if (fn === 'degree') {
    const id = args[0].t === 'name' ? s.hostId?.(args[0].name) : undefined
    return id && s.degree ? s.degree(id) : null
  }
  if (fn === 'dist') {
    const host = (x: Ast) => (x.t === 'name' ? s.hostId?.(x.name) : undefined)
    const a = host(args[0])
    const b = host(args[1])
    const via = args[2] ? evalAst(args[2], s) : undefined
    if (!a || !b || !s.dist) return null
    return s.dist(a, b, typeof via === 'string' && via !== '' ? via : undefined)
  }
  const v = args.map((x) => evalAst(x, s))
  if (!v.every(num)) return null
  const n = v as number[]
  switch (fn) {
    case 'abs':
      return Math.abs(n[0])
    case 'sign':
      return n[0] > 0 ? 1 : n[0] < 0 ? -1 : 0
    case 'floor':
      return Math.floor(n[0])
    case 'ceil':
      return Math.ceil(n[0])
    case 'round':
      return Math.round(n[0])
    case 'min':
      return Math.min(...n)
    case 'max':
      return Math.max(...n)
    case 'clamp':
      return Math.min(Math.max(n[0], n[1]), n[2])
    case 'randInt': {
      if (!s.rng) return null
      const lo = Math.ceil(Math.min(n[0], n[1]))
      const hi = Math.floor(Math.max(n[0], n[1]))
      return hi < lo ? lo : s.rng.int(lo, hi)
    }
    case 'randFloat':
      return s.rng ? s.rng.float(Math.min(n[0], n[1]), Math.max(n[0], n[1])) : null
  }
  return null
}

// ----------------------------------------------------------------------------
// Pattern node names.
// ----------------------------------------------------------------------------

const WORD = /^[A-Za-z_][A-Za-z0-9_]*$/
const RESERVED = new Set(['this', 'true', 'false', 'null', 'and', 'or', 'not'])

export function isValidRef(name: string): boolean {
  return WORD.test(name) && !RESERVED.has(name) && !(name in EXPR_FUNCTIONS)
}

/**
 * The name each pattern node answers to in expressions: its `ref`, or its
 * label when the label is a plain word used by no other node in the pattern.
 * Returns name → pattern node id.
 */
export function patternRefs(pattern: PatternGraph): Map<string, string> {
  const out = new Map<string, string>()
  const labelUses = new Map<string, number>()
  for (const n of pattern.nodes) labelUses.set(n.label, (labelUses.get(n.label) ?? 0) + 1)
  for (const n of pattern.nodes) if (n.ref && isValidRef(n.ref)) out.set(n.ref, n.id)
  for (const n of pattern.nodes) {
    if (n.ref) continue
    if (isValidRef(n.label) && labelUses.get(n.label) === 1 && !out.has(n.label)) out.set(n.label, n.id)
  }
  return out
}

/** The name a pattern node answers to, or undefined when it has none. */
export function refOf(pattern: PatternGraph, nodeId: string): string | undefined {
  for (const [name, id] of patternRefs(pattern)) if (id === nodeId) return name
  return undefined
}

/** Problems in one expression for the editor: parse errors, unknown names. Empty when fine. */
export function exprProblems(
  src: string,
  known: { globals: Iterable<string>; refs: Iterable<string>; allowThis: boolean },
): string[] {
  const ast = parseExpr(src)
  if (isParseError(ast)) return [`“${src}”: ${ast.error}`]
  const names = exprNames(src)
  const globals = new Set(known.globals)
  const refs = new Set(known.refs)
  const out: string[] = []
  for (const g of names.globals) {
    if (g === 'this') out.push(`“${src}”: use this.key, not this alone`)
    else if (!globals.has(g)) out.push(`“${src}”: no global or node named “${g}”`)
  }
  for (const r of names.refs) {
    if (r === 'this') {
      if (!known.allowThis) out.push(`“${src}”: “this” has no node here`)
    } else if (!refs.has(r)) out.push(`“${src}”: no node named “${r}” in the pattern`)
  }
  return out
}
