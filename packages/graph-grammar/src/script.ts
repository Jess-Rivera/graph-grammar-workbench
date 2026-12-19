import { exprNames, isParseError, parseExpr, type Ast, type ParseError } from './expr.ts'

// ============================================================================
// Rule text: the two boxes under the rule canvas.
//
// The left box (`PatternGraph.checks`) holds checks, one per line; every line
// must be true for the match. The right box (`Rule.script`) holds changes:
//
//   before:
//     gap = abs(branchDead1.rootPos - branchDead2.rootPos)
//   on:
//     corridorTip1.corridorLeft = randInt(gap + 1, gap * 2)
//     nPath1.npathBranchCount++
//     pathLen = randInt(pathMin, pathMax)
//     remove branchDead1.branchDeadJoined
//     grid(gridCols, gridRows, "Cell")
//     grid(-mapWidth, mapWidth, -mapHeight, mapHeight, "Cell")
//
// `before:` lines only name values, read from the map as it was before the
// rule changed anything. `on:` lines run top to bottom after the rule's nodes
// and links are in place; each line sees the lines above it. Lines before any
// section header count as `on:`. `//` starts a comment.
// ============================================================================

export interface TextLine {
  /** 1-based line number in the box. */
  line: number
  /** The line without its comment, trimmed. */
  text: string
}

/** The lines of a box that hold something, comments removed. */
export function codeLines(text: string | undefined): TextLine[] {
  const out: TextLine[] = []
  ;(text ?? '').split(/\r?\n/).forEach((raw, i) => {
    const t = stripComment(raw).trim()
    if (t) out.push({ line: i + 1, text: t })
  })
  return out
}

function stripComment(line: string): string {
  let quote: string | null = null
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (quote) {
      if (c === quote) quote = null
    } else if (c === '"' || c === "'") quote = c
    else if (c === '/' && line[i + 1] === '/') return line.slice(0, i)
  }
  return line
}

export interface LineError {
  line: number
  error: string
}

// ----------------------------------------------------------------------------
// Left box: checks.
// ----------------------------------------------------------------------------

export interface CheckLine extends TextLine {
  ast: Ast | ParseError
}

export function parseChecks(text: string | undefined): CheckLine[] {
  return codeLines(text).map((l) => ({ ...l, ast: parseExpr(l.text) }))
}

/** The expression sources of a box's valid check lines. */
export function checkSources(text: string | undefined): string[] {
  return parseChecks(text)
    .filter((c) => !isParseError(c.ast))
    .map((c) => c.text)
}

// ----------------------------------------------------------------------------
// Right box: before / on.
// ----------------------------------------------------------------------------

/** Where an `on:` line writes: a node's prop, or a bare name (a global). */
export type Target = { kind: 'prop'; ref: string; key: string } | { kind: 'name'; name: string }

export type AssignOp = '=' | '+=' | '-=' | '*=' | '/='

export type Stmt =
  | { kind: 'set'; line: number; target: Target; op: AssignOp; src: string; ast: Ast }
  | { kind: 'step'; line: number; target: Target; op: '++' | '--' }
  | { kind: 'remove'; line: number; target: Target }
  /** `priority = N`: from the next step on, only rules at priority N or lower are tried. */
  | { kind: 'jump'; line: number; src: string; ast: Ast }
  /** `a.* = b.*`: every prop of b copied onto a (same names are overwritten). */
  | { kind: 'copy'; line: number; ref: string; from: string }
  /**
   * `grid(cols, rows, "Label")`: gx 0..cols-1 and gy 0..rows-1. `grid(xFrom, xTo, yFrom, yTo, "Label")`
   * (`range`): gx xFrom..xTo and gy yFrom..yTo, both ends included, so negative points work.
   * Each new node is linked to its cardinal neighbours.
   */
  | { kind: 'grid'; line: number; srcs: string[]; args: Ast[]; range: boolean; label: string }

export interface Local {
  line: number
  name: string
  src: string
  ast: Ast
}

export interface Script {
  before: Local[]
  on: Stmt[]
  errors: LineError[]
}

const TARGET = String.raw`([A-Za-z_][A-Za-z0-9_]*)(?:\s*\.\s*([A-Za-z_][A-Za-z0-9_]*))?`
const ASSIGN = new RegExp(String.raw`^${TARGET}\s*(\+=|-=|\*=|\/=|=(?!=))\s*(.*)$`)
const STEP = new RegExp(String.raw`^${TARGET}\s*(\+\+|--)$`)
const REMOVE = new RegExp(String.raw`^remove\s+${TARGET}$`)
const COPY = /^([A-Za-z_][A-Za-z0-9_]*)\s*\.\s*\*\s*=(?!=)\s*([A-Za-z_][A-Za-z0-9_]*)\s*\.\s*\*$/
const JUMP = /^priority\s*=(?!=)\s*(.*)$/
const GRID = /^grid\s*\((.*)\)$/
/** The label of grid nodes when the grid(...) line names none. */
export const GRID_DEFAULT_LABEL = 'Cell'
const HEADER = /^(before|on)\s*:$/i

const scriptCache = new Map<string, Script>()

function toTarget(a: string, b: string | undefined): Target {
  return b ? { kind: 'prop', ref: a, key: b } : { kind: 'name', name: a }
}

/**
 * Split `a = b = expr` at its plain `=` signs (not ==, !=, <=, >=, +=, -=, *=, /=,
 * and not inside quotes or brackets). Returns the pieces, or null with no chain.
 */
function splitChain(t: string): string[] | null {
  const parts: string[] = []
  let quote: string | null = null
  let depth = 0
  let from = 0
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (quote) {
      if (c === quote) quote = null
    } else if (c === '"' || c === "'") quote = c
    else if (c === '(' || c === '[') depth++
    else if (c === ')' || c === ']') depth--
    else if (c === '=' && depth === 0 && t[i + 1] !== '=' && !'=!<>+-*/'.includes(t[i - 1] ?? '')) {
      parts.push(t.slice(from, i).trim())
      from = i + 1
    }
  }
  parts.push(t.slice(from).trim())
  return parts.length > 2 ? parts : null
}

/** Split the inside of `grid(...)` at its top-level commas (not inside quotes or brackets). */
function splitArgs(t: string): string[] {
  const parts: string[] = []
  let quote: string | null = null
  let depth = 0
  let from = 0
  for (let i = 0; i < t.length; i++) {
    const c = t[i]
    if (quote) {
      if (c === quote) quote = null
    } else if (c === '"' || c === "'") quote = c
    else if (c === '(' || c === '[') depth++
    else if (c === ')' || c === ']') depth--
    else if (c === ',' && depth === 0) {
      parts.push(t.slice(from, i).trim())
      from = i + 1
    }
  }
  parts.push(t.slice(from).trim())
  return parts
}

/** `grid(cols, rows)` or `grid(cols, rows, "Label")`, from the text inside the brackets. */
function parseGrid(line: number, inner: string): Stmt | ParseError {
  const parts = splitArgs(inner)
  if (parts.length < 2 || parts.length > 5 || parts.some((p) => p === ''))
    return {
      error: 'grid needs grid(cols, rows, "Label") or grid(xFrom, xTo, yFrom, yTo, "Label"); the label is optional',
      pos: 0,
    }
  let label = GRID_DEFAULT_LABEL
  if (parts.length % 2 === 1) {
    const quoted = /^(["'])(.+)\1$/.exec(parts[parts.length - 1])
    if (!quoted) return { error: 'the grid label is a quoted name, for example "Cell"', pos: 0 }
    label = quoted[2]
    parts.pop()
  }
  const args: Ast[] = []
  for (const p of parts) {
    const ast = parseExpr(p)
    if (isParseError(ast)) return ast
    args.push(ast)
  }
  return { kind: 'grid', line, srcs: parts, args, range: parts.length === 4, label }
}

/** `a = b = c` becomes `b = c` then `a = b`, so every target gets the one value. */
function expandChain(t: string): string[] {
  const parts = splitChain(t)
  if (!parts) return [t]
  const targets = parts.slice(0, -1)
  const word = new RegExp(`^${TARGET}$`)
  if (!targets.every((x) => word.test(x))) return [t]
  const out = [`${targets[targets.length - 1]} = ${parts[parts.length - 1]}`]
  for (let i = targets.length - 2; i >= 0; i--) out.push(`${targets[i]} = ${targets[i + 1]}`)
  return out
}

/** Parse a rule's change box (cached by text). */
export function parseScript(text: string | undefined): Script {
  const key = text ?? ''
  const hit = scriptCache.get(key)
  if (hit) return hit
  const script: Script = { before: [], on: [], errors: [] }
  let section: 'before' | 'on' = 'on'
  const lines = codeLines(key).flatMap((l) => expandChain(l.text).map((text) => ({ line: l.line, text })))
  for (const { line, text: t } of lines) {
    const header = HEADER.exec(t)
    if (header) {
      section = header[1].toLowerCase() as 'before' | 'on'
      continue
    }
    if (section === 'before') {
      const m = ASSIGN.exec(t)
      if (!m || m[2] || m[3] !== '=') {
        script.errors.push({ line, error: 'a before: line names a value: name = expression' })
        continue
      }
      const ast = parseExpr(m[4])
      if (isParseError(ast)) script.errors.push({ line, error: ast.error })
      else script.before.push({ line, name: m[1], src: m[4], ast })
      continue
    }
    const gm = GRID.exec(t)
    if (gm) {
      const grid = parseGrid(line, gm[1])
      if (isParseError(grid)) script.errors.push({ line, error: grid.error })
      else script.on.push(grid)
      continue
    }
    const jm = JUMP.exec(t)
    if (jm) {
      const ast = jm[1].trim() === '' ? { error: 'nothing after “priority =”', pos: 0 } : parseExpr(jm[1])
      if (isParseError(ast)) script.errors.push({ line, error: ast.error })
      else script.on.push({ kind: 'jump', line, src: jm[1], ast })
      continue
    }
    const cp = COPY.exec(t)
    if (cp) {
      script.on.push({ kind: 'copy', line, ref: cp[1], from: cp[2] })
      continue
    }
    const rm = REMOVE.exec(t)
    if (rm) {
      script.on.push({ kind: 'remove', line, target: toTarget(rm[1], rm[2]) })
      continue
    }
    const st = STEP.exec(t)
    if (st) {
      script.on.push({ kind: 'step', line, target: toTarget(st[1], st[2]), op: st[3] as '++' | '--' })
      continue
    }
    const m = ASSIGN.exec(t)
    if (!m) {
      script.errors.push({
        line,
        error: 'an on: line changes something: node.key = expression, node.key++, or remove node.key',
      })
      continue
    }
    if (m[4].trim() === '') {
      script.errors.push({ line, error: `nothing after “${m[3]}”` })
      continue
    }
    const ast = parseExpr(m[4])
    if (isParseError(ast)) script.errors.push({ line, error: ast.error })
    else script.on.push({ kind: 'set', line, target: toTarget(m[1], m[2]), op: m[3] as AssignOp, src: m[4], ast })
  }
  if (scriptCache.size > 500) scriptCache.clear()
  scriptCache.set(key, script)
  return script
}

/** What a change box names, for warnings and renames. */
export interface ScriptNames {
  /** Globals read by expressions (bare names that are not before: names). */
  reads: string[]
  /** Globals written by on: lines. */
  writes: string[]
  /** Names made in before:. */
  locals: string[]
  /** Node names used anywhere. */
  refs: string[]
}

export function scriptNames(text: string | undefined): ScriptNames {
  const s = parseScript(text)
  const locals = s.before.map((b) => b.name)
  const reads = new Set<string>()
  const writes = new Set<string>()
  const refs = new Set<string>()
  const readSrc = (src: string) => {
    const n = exprNames(src)
    n.globals.forEach((g) => !locals.includes(g) && reads.add(g))
    n.refs.forEach((r) => refs.add(r))
  }
  s.before.forEach((b) => readSrc(b.src))
  for (const st of s.on) {
    if (st.kind === 'jump') {
      readSrc(st.src)
      continue
    }
    if (st.kind === 'grid') {
      st.srcs.forEach(readSrc)
      continue
    }
    if (st.kind === 'copy') {
      refs.add(st.ref)
      refs.add(st.from)
      continue
    }
    if (st.target.kind === 'prop') refs.add(st.target.ref)
    else writes.add(st.target.name)
    if (st.kind === 'set') readSrc(st.src)
    if (st.kind === 'step' && st.target.kind === 'name') reads.add(st.target.name)
  }
  return { reads: [...reads], writes: [...writes], locals, refs: [...refs] }
}
