import type { GNode, Graph, Props } from 'graph-grammar'
import { RNG, cloneGraph } from 'graph-grammar'
import { makeScriptHelpers, type IdPrefix } from './scriptHelpers.ts'
import { toLayer, type MapLayer } from './mapLayers.ts'

// ============================================================================
// Populate: run a user's JavaScript over a copy of a generated graph.
//
// The script is a module that exports `populate({ graph, globals, rng, helpers })`.
// It gets a fresh copy of the imported base graph on every Run, the base run's
// global values (read-only globals stay read-only), a RNG seeded with the
// grammar's seed, and the shared helpers (scriptHelpers.ts) made around that
// graph and RNG. A generate script also gets showLayer and showHeat
// (mapLayers.ts) to draw extra layers under its map.
//
// This file holds the parts with no React in them: loading and running the
// script, catching its console output and errors, and the run summary.
// ============================================================================

/** The script text, plus when it was last saved (ms since epoch) if known. */
export interface PopulateSource {
  source: string
  savedAt?: number
}

/** How the Populate or Generate tab reads its script and where it sends a finished run. */
export interface PopulateIO {
  /** Read the script. `file` names one of files() when there is a choice. Null when there is none. */
  load(file?: string): Promise<PopulateSource | null>
  /** The script files the tab can pick from, when it has a choice (the Generate tab). */
  files?(): Promise<string[]>
  /** Called with the result of each run that finished without an error. */
  save?(result: Graph & { globals: Props; seed?: number; file?: string }): void
}

/** One stack frame inside the script. */
export interface Frame {
  fn: string
  line: number
  col: number
}

/** A piece of a log line. A part with `nodeId` is a node the user can click. */
export interface LogPart {
  text: string
  nodeId?: string
}

export interface GraphDiff {
  propsChanged: number
  labelsChanged: number
  nodesAdded: number
  nodesRemoved: number
  linksAdded: number
  linksRemoved: number
  globalsChanged: number
}

export type LogLevel = 'log' | 'warn' | 'error'

export type ConsoleEntry =
  | { kind: 'run'; at: number; savedAt?: number }
  | { kind: 'log'; level: LogLevel; line?: number; parts: LogPart[] }
  | { kind: 'error'; message: string; line?: number; col?: number; code?: string; frames: Frame[] }
  | { kind: 'summary'; ms: number; diff: GraphDiff }

export interface PopulateInput {
  source: PopulateSource
  base: Graph
  globals: Props
  writable: ReadonlySet<string>
  seed: number
}

export interface PopulateResult {
  entries: ConsoleEntry[]
  /** The populated graph, or null when the run failed. */
  graph: Graph | null
  globals: Props
  /** The layers the script sent with showLayer() or showHeat(), in the order sent. Generate only. */
  layers?: MapLayer[]
}

/** Longest text a logged value prints before it is cut. */
const MAX_LOG_CHARS = 2000
/** Most nodes a logged array prints as links. */
const MAX_LOG_NODES = 50
/** Most problems a broken graph lists. */
const MAX_PROBLEMS = 5

/**
 * The globals object the script sees. Reads give the value. A write to a
 * writable global changes it; a write to a read-only or unknown global throws,
 * as does removing one.
 */
export function globalsView(values: Props, writable: ReadonlySet<string>): Record<string, unknown> {
  return new Proxy(values, {
    set(target, key, value) {
      const name = String(key)
      if (!(name in target)) throw new TypeError(`No global named “${name}”`)
      if (!writable.has(name)) throw new TypeError(`Global “${name}” is read-only`)
      ;(target as Record<string, unknown>)[name] = value
      return true
    },
    deleteProperty(_target, key) {
      throw new TypeError(`Globals cannot be removed (“${String(key)}”)`)
    },
    defineProperty(_target, key) {
      throw new TypeError(`Globals cannot be defined (“${String(key)}”)`)
    },
  })
}

/** The frames of a stack trace that point into the script at `url`. */
export function stackFrames(stack: string | undefined, url: string): Frame[] {
  if (!stack) return []
  const frames: Frame[] = []
  for (const raw of stack.split('\n')) {
    const at = raw.indexOf(url)
    if (at < 0) continue
    const pos = /^:(\d+):(\d+)/.exec(raw.slice(at + url.length))
    if (pos) frames.push({ fn: frameName(raw.slice(0, at)), line: Number(pos[1]), col: Number(pos[2]) })
  }
  return frames
}

/** The function name in the text before a frame's location (Chrome or Firefox form). */
function frameName(head: string): string {
  const h = head.trim()
  const chrome = /^at\s+(?:async\s+)?(.+?)\s*\($/.exec(h)
  if (chrome) return chrome[1]
  const firefox = /^(.*)@$/.exec(h)
  return firefox?.[1] ? (firefox[1].split('/').pop() ?? '') : ''
}

function isNode(v: unknown): v is GNode {
  if (!v || typeof v !== 'object') return false
  const n = v as GNode
  return typeof n.id === 'string' && typeof n.label === 'string' && typeof n.props === 'object' && n.props !== null
}

/** How a node reads in the console: its label and grid cell, else its label and id tail. */
export function nodeText(n: GNode): string {
  const { gx, gy } = n.props
  return typeof gx === 'number' && typeof gy === 'number'
    ? `${n.label} (${gx}, ${gy})`
    : `${n.label} #${n.id.slice(-4)}`
}

function valueText(v: unknown): string {
  if (typeof v === 'string') return v
  if (v === undefined) return 'undefined'
  if (typeof v === 'function') return `[function ${v.name || 'anonymous'}]`
  if (v instanceof Error) return `${v.name}: ${v.message}`
  try {
    const s = JSON.stringify(v)
    if (s === undefined) return String(v)
    return s.length > MAX_LOG_CHARS ? s.slice(0, MAX_LOG_CHARS) + '…' : s
  } catch {
    return String(v)
  }
}

/** Turn console.log arguments into parts. Nodes, and arrays of nodes, become links. */
export function describeArgs(args: unknown[]): LogPart[] {
  const parts: LogPart[] = []
  args.forEach((arg, i) => {
    if (i > 0) parts.push({ text: ' ' })
    if (isNode(arg)) {
      parts.push({ text: nodeText(arg), nodeId: arg.id })
    } else if (Array.isArray(arg) && arg.length > 0 && arg.every(isNode)) {
      parts.push({ text: '[' })
      arg.slice(0, MAX_LOG_NODES).forEach((n, j) => {
        if (j > 0) parts.push({ text: ', ' })
        parts.push({ text: nodeText(n), nodeId: n.id })
      })
      if (arg.length > MAX_LOG_NODES) parts.push({ text: `, … ${arg.length - MAX_LOG_NODES} more` })
      parts.push({ text: ']' })
    } else {
      parts.push({ text: valueText(arg) })
    }
  })
  return parts
}

const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)

function countChanged(before: Record<string, unknown>, after: Record<string, unknown>): number {
  let n = 0
  for (const k of new Set([...Object.keys(before), ...Object.keys(after)])) if (!same(before[k], after[k])) n++
  return n
}

/** What a run changed, counted by id. */
export function diffGraphs(base: Graph, result: Graph, baseGlobals: Props, globals: Props): GraphDiff {
  const nodesBefore = new Map(base.nodes.map((n) => [n.id, n]))
  const linksBefore = new Map(base.edges.map((e) => [e.id, e]))
  const diff: GraphDiff = {
    propsChanged: 0,
    labelsChanged: 0,
    nodesAdded: 0,
    nodesRemoved: 0,
    linksAdded: 0,
    linksRemoved: 0,
    globalsChanged: countChanged(baseGlobals, globals),
  }
  for (const n of result.nodes) {
    const b = nodesBefore.get(n.id)
    if (!b) {
      diff.nodesAdded++
      continue
    }
    if (b.label !== n.label) diff.labelsChanged++
    diff.propsChanged += countChanged(b.props, n.props)
  }
  for (const e of result.edges) {
    const b = linksBefore.get(e.id)
    if (!b) diff.linksAdded++
    else if (b.label !== e.label) diff.labelsChanged++
  }
  const nodesAfter = new Set(result.nodes.map((n) => n.id))
  const linksAfter = new Set(result.edges.map((e) => e.id))
  diff.nodesRemoved = base.nodes.filter((n) => !nodesAfter.has(n.id)).length
  diff.linksRemoved = base.edges.filter((e) => !linksAfter.has(e.id)).length
  return diff
}

/** Problems that would break the canvas: bad or repeated ids, links to missing nodes. */
export function graphProblems(g: Graph): string[] {
  const problems: string[] = []
  if (!Array.isArray(g?.nodes) || !Array.isArray(g?.edges)) return ['graph.nodes and graph.edges must be arrays']
  const nodeIds = new Set<string>()
  for (const n of g.nodes) {
    if (!n || typeof n.id !== 'string') problems.push('a node has no string id')
    else if (nodeIds.has(n.id)) problems.push(`two nodes share the id “${n.id}”`)
    else nodeIds.add(n.id)
    if (n && (typeof n.label !== 'string' || !n.props || typeof n.props !== 'object'))
      problems.push(`node “${n.id}” needs a string label and a props object`)
  }
  const linkIds = new Set<string>()
  for (const e of g.edges) {
    if (!e || typeof e.id !== 'string') problems.push('a link has no string id')
    else if (linkIds.has(e.id)) problems.push(`two links share the id “${e.id}”`)
    else linkIds.add(e.id)
    if (e && (!nodeIds.has(e.source) || !nodeIds.has(e.target)))
      problems.push(`link “${e.id}” points at a node that is not in the graph`)
  }
  return problems.slice(0, MAX_PROBLEMS)
}

function errorEntry(e: unknown, url: string, lines: string[]): ConsoleEntry {
  const err = e instanceof Error ? e : new Error(String(e))
  const frames = stackFrames(err.stack, url)
  const top = frames[0]
  return {
    kind: 'error',
    message: `${err.name}: ${err.message}`,
    line: top?.line,
    col: top?.col,
    code: top ? lines[top.line - 1]?.trim() : undefined,
    frames,
  }
}

const LEVELS = ['log', 'info', 'warn', 'error'] as const

/**
 * While a run is going, copy the script's console calls into `entries` (they
 * still reach the browser console). Calls that do not come from the script
 * pass through untouched. Returns the function that puts the console back.
 */
function captureConsole(url: string, entries: ConsoleEntry[]): () => void {
  const originals = LEVELS.map((level) => console[level])
  LEVELS.forEach((level, i) => {
    console[level] = (...args: unknown[]) => {
      originals[i].apply(console, args)
      const line = stackFrames(new Error().stack, url)[0]?.line
      if (line === undefined) return
      entries.push({ kind: 'log', level: level === 'info' ? 'log' : level, line, parts: describeArgs(args) })
    }
  })
  return () => LEVELS.forEach((level, i) => (console[level] = originals[i]))
}

/** What one run hands to the script, and which function it calls. */
interface ScriptRun extends PopulateInput {
  /** The script's file name, for messages. */
  file: string
  /** The function the script must export. */
  fn: string
  /** The id prefixes for the nodes and links the script adds. */
  idPrefix: IdPrefix
  /** Hand the script showLayer(name, data) and showHeat(values) to draw map layers. */
  layers?: boolean
}

/**
 * Run a script once on a fresh copy of the base graph. The base is never
 * changed. On an error, or when the script leaves the graph broken, the result
 * has no graph and the entries end with the error.
 */
async function runScript(input: ScriptRun): Promise<PopulateResult> {
  const entries: ConsoleEntry[] = [{ kind: 'run', at: Date.now(), savedAt: input.source.savedAt }]
  const graph = cloneGraph(input.base)
  const values: Props = { ...input.globals }
  const lines = input.source.source.split(/\r?\n/)
  const url = URL.createObjectURL(new Blob([input.source.source], { type: 'text/javascript' }))
  const failed = (e: unknown): PopulateResult => {
    entries.push(errorEntry(e, url, lines))
    return { entries, graph: null, globals: input.globals }
  }
  const restoreConsole = captureConsole(url, entries)
  const rng = new RNG(input.seed)
  const helpers = makeScriptHelpers(graph, rng, input.idPrefix)
  // A layer sent again under the same name replaces the earlier one in its place.
  const layers: MapLayer[] = []
  const showLayer = (name: unknown, data: unknown) => {
    const layer = toLayer(name, data)
    const i = layers.findIndex((l) => l.name === layer.name)
    if (i >= 0) layers[i] = layer
    else layers.push(layer)
  }
  /** The older one-field form: a Map or object of 'gx,gy' to number, shown as the layer 'heat'. */
  const showHeat = (values: unknown) => showLayer('heat', { kind: 'heat', points: values })
  const extras = input.layers ? { showLayer, showHeat } : {}
  const t0 = performance.now()
  try {
    const mod = await import(/* @vite-ignore */ url)
    if (typeof mod[input.fn] !== 'function') {
      throw new Error(`${input.file} must export a function named ${input.fn}`)
    }
    await mod[input.fn]({ graph, globals: globalsView(values, input.writable), rng, helpers, ...extras })
  } catch (e) {
    return failed(e)
  } finally {
    restoreConsole()
    URL.revokeObjectURL(url)
  }
  const problems = graphProblems(graph)
  if (problems.length > 0) return failed(new Error(`The script left the graph broken: ${problems.join('; ')}`))
  entries.push({
    kind: 'summary',
    ms: performance.now() - t0,
    diff: diffGraphs(input.base, graph, input.globals, values),
  })
  return { entries, graph, globals: values, layers: input.layers ? layers : undefined }
}

/** Run populate.js over a copy of an imported graph. */
export function runPopulate(input: PopulateInput): Promise<PopulateResult> {
  return runScript({ ...input, file: 'populate.js', fn: 'populate', idPrefix: { node: 'pn', link: 'pe' } })
}

/** Run a generate script on an empty graph. It has no globals: its settings live in the script. */
export function runGenerate(source: PopulateSource, seed: number, file = 'generate.js'): Promise<PopulateResult> {
  const base: Graph = { nodes: [], edges: [] }
  return runScript({
    source,
    base,
    globals: {},
    writable: new Set(),
    seed,
    file,
    fn: 'generate',
    idPrefix: { node: 'gn', link: 'ge' },
    layers: true,
  })
}
