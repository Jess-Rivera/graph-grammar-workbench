import type { Rule, Match, PropExpr, PropBound, PropValue, Props, GEdge, EmbeddingRule } from './types.ts'
import { GraphIndex, LabelBucket, makeNode, makeEdge } from './graph.ts'
import { RNG } from './util.ts'
import { isGapRef, isGlobalRef, readGlobal, resolveOffset, type GlobalState } from './globals.ts'
import { evalAst, evalExprSrc, patternRefs, type ExprScope } from './expr.ts'
import { parseScript, type Script, type Stmt } from './script.ts'
import { hostDist } from './match.ts'

// ============================================================================
// Rewriting (the "double pushout"-flavoured rewrite step, simplified).
//
// Given a host GraphIndex, a Rule, and a Match, produce the rewritten graph
// in place on the index. We follow these phases:
//   1. Resolve which LHS nodes are *preserved* (referenced by a RHS node via
//      mapFrom) versus *deleted*.
//   2. Compute RHS-node -> host-node resolution (preserved → existing host
//      node, created → fresh node).
//   3. Collect dangling edges of deleted LHS-matched nodes and apply embedding.
//   4. Delete matched edges/nodes that are not preserved.
//   5. Relabel / apply property mutations to preserved nodes.
//   6. Create new RHS nodes and edges.
// ============================================================================

export interface RewriteContext {
  rng: RNG
  /** global counter for the `counter` PropExpr. */
  counter: { value: number }
  /** Grammar globals for this run. Absent: global reads give null, writes are skipped. */
  globals?: GlobalState
  /** Set by a `priority = N` line: the engine takes it as the new priority ceiling after the rule. */
  jumpTo?: number
}

/** A random-range bound as a number, or null when its prop or global is missing or not a number. */
function resolveBound(
  bound: PropBound,
  ctx: RewriteContext,
  host: GraphIndex,
  nodeMap: Record<string, string>,
): number | null {
  if (typeof bound === 'number') return bound
  if (isGlobalRef(bound)) {
    const v = readGlobal(bound, ctx.globals?.values)
    return typeof v === 'number' ? v : null
  }
  if (isGapRef(bound)) {
    const prop = (side: { from: string; key: string }) => {
      const hid = nodeMap[side.from]
      const v = hid ? host.nodes.get(hid)?.props[side.key] : undefined
      return typeof v === 'number' ? v : undefined
    }
    const a = prop(bound.gap.a)
    const b = prop(bound.gap.b)
    // (|a − b| + add) × mul + plus. mul defaults to 1, add and plus to 0; a
    // missing global in any of them gives null.
    const g = ctx.globals?.values
    const add = resolveOffset(bound.add, g)
    const mul = bound.mul === undefined ? 1 : resolveOffset(bound.mul, g)
    const plus = resolveOffset(bound.plus, g)
    if (a === undefined || b === undefined || add === undefined || mul === undefined || plus === undefined) return null
    return (Math.abs(a - b) + add) * mul + plus
  }
  const hid = nodeMap[bound.from]
  const v = hid ? host.nodes.get(hid)?.props[bound.key] : undefined
  const off = resolveOffset(bound.add, ctx.globals?.values)
  return typeof v === 'number' && off !== undefined ? v + off : null
}

/**
 * What expressions in one rule application read: the matched nodes' props as
 * they were before the rule fired, by expression name.
 */
interface ExprEnv {
  refs: Map<string, string>
  before: Map<string, Props>
}

function makeEnv(rule: Rule, host: GraphIndex, nodeMap: Record<string, string>): ExprEnv {
  const before = new Map<string, Props>()
  for (const [lhsId, hid] of Object.entries(nodeMap)) {
    const n = host.nodes.get(hid)
    if (n) before.set(lhsId, { ...n.props })
  }
  return { refs: patternRefs(rule.lhs), before }
}

function evalExpr(
  expr: PropExpr,
  ctx: RewriteContext,
  host: GraphIndex,
  nodeMap: Record<string, string>,
  env?: ExprEnv,
  self?: string | null,
): PropValue {
  switch (expr.kind) {
    case 'expr': {
      if (!env) return null
      const lhsIdOf = (ref: string) => (ref === 'this' ? (self ?? undefined) : env.refs.get(ref))
      return evalExprSrc(expr.src, {
        globals: ctx.globals?.values,
        props: (ref) => {
          const id = lhsIdOf(ref)
          return id ? env.before.get(id) : undefined
        },
        hostId: (ref) => {
          const id = lhsIdOf(ref)
          return id ? nodeMap[id] : undefined
        },
        dist: (a, b, via) => hostDist(host, a, b, { via }),
        degree: (id) => host.degree(id),
        rng: ctx.rng,
      })
    }
    case 'literal':
      return expr.value
    case 'copy': {
      const hid = nodeMap[expr.from]
      const n = hid ? host.nodes.get(hid) : undefined
      return n ? (n.props[expr.key] ?? null) : null
    }
    case 'increment': {
      const hid = nodeMap[expr.from]
      const n = hid ? host.nodes.get(hid) : undefined
      const base = n && typeof n.props[expr.key] === 'number' ? (n.props[expr.key] as number) : 0
      return base + expr.by
    }
    case 'randInt':
    case 'randFloat': {
      const min = resolveBound(expr.min, ctx, host, nodeMap)
      const max = resolveBound(expr.max, ctx, host, nodeMap)
      if (min === null || max === null) return null
      // A computed range can come out inverted; then the result is the min.
      const hi = Math.max(min, max)
      return expr.kind === 'randInt' ? ctx.rng.int(min, hi) : ctx.rng.float(min, hi)
    }
    case 'counter':
      return ++ctx.counter.value
    case 'global':
      return readGlobal({ global: expr.name, add: expr.add }, ctx.globals?.values) ?? null
    default:
      return null
  }
}

function applySetProps(
  base: Props,
  setProps: Record<string, PropExpr> | undefined,
  ctx: RewriteContext,
  host: GraphIndex,
  nodeMap: Record<string, string>,
  env?: ExprEnv,
  self?: string | null,
): Props {
  if (!setProps) return base
  const out: Props = { ...base }
  for (const [k, expr] of Object.entries(setProps)) {
    out[k] = evalExpr(expr, ctx, host, nodeMap, env, self)
  }
  return out
}

export interface ApplyResult {
  createdNodes: string[]
  createdEdges: string[]
  deletedNodes: string[]
  deletedEdges: string[]
}

/**
 * Apply `rule` at `match` to `host` (mutating the index). Returns the set of
 * changed element ids for highlighting/animation.
 */
export function applyRule(host: GraphIndex, rule: Rule, match: Match, ctx: RewriteContext): ApplyResult {
  const nodeMap = match.nodeMap // LHS node id -> host node id
  const created: string[] = []
  const createdEdges: string[] = []
  const deletedNodes: string[] = []
  const deletedEdges: string[] = []
  // Global writes read the host before any change, and land at the end, so
  // every expression in this rule sees the globals as they were when it fired.
  const env = makeEnv(rule, host, nodeMap)
  // The change box's before: lines read the map as it is now, before any change.
  const script = rule.script ? startScript(rule, ctx, host, nodeMap, env) : null
  const globalWrites = computeGlobalWrites(rule, ctx, host, nodeMap, env)

  // 1. Which LHS nodes are preserved?
  const preservedLhs = new Set<string>()
  for (const rn of rule.rhs.nodes) if (rn.mapFrom) preservedLhs.add(rn.mapFrom)

  const matchedHostNodes = new Set(Object.values(nodeMap))

  // 2. RHS node -> host node resolution. Build it before edge work.
  const rhsToHost = new Map<string, string>()

  // Preserved nodes first (relabel + props).
  for (const rn of rule.rhs.nodes) {
    if (rn.mapFrom && nodeMap[rn.mapFrom]) {
      const hid = nodeMap[rn.mapFrom]
      const hn = host.nodes.get(hid)
      if (hn) {
        // relabel if RHS gives a concrete (non-empty) label different from host
        if (rn.label && rn.label !== '*' && rn.label !== hn.label) {
          // label change requires reindexing in byLabel
          host.byLabel.get(hn.label)?.delete(hid)
          hn.label = rn.label
          let bucket = host.byLabel.get(hn.label)
          if (!bucket) host.byLabel.set(hn.label, (bucket = new LabelBucket()))
          bucket.add(hid)
        }
        hn.props = applySetProps(hn.props, rn.setProps, ctx, host, nodeMap, env, rn.mapFrom)
        rhsToHost.set(rn.id, hid)
      }
    }
  }

  // 3. Dangling edges of soon-to-be-deleted nodes → embedding.
  const lhsDeleted: string[] = []
  for (const [lhsId, hid] of Object.entries(nodeMap)) {
    if (!preservedLhs.has(lhsId)) lhsDeleted.push(hid)
  }

  // matched host edge ids (so we don't treat them as "external" dangling edges)
  const matchedHostEdgeIds = new Set(Object.values(match.edgeMap))

  // Collect dangling edges grouped by which LHS node caused them.
  interface Dangling {
    edge: GEdge
    lhsNodeId: string
    externalNodeId: string
    danglingIsSource: boolean // is the deleted node the source side?
  }
  const danglings: Dangling[] = []
  const lhsByHost = new Map<string, string>()
  for (const [lhsId, hid] of Object.entries(nodeMap)) lhsByHost.set(hid, lhsId)

  for (const lhsId of Object.keys(nodeMap)) {
    if (preservedLhs.has(lhsId)) continue
    const hid = nodeMap[lhsId]
    for (const e of host.incidentEdges(hid)) {
      if (matchedHostEdgeIds.has(e.id)) continue // internal to match, handled by delete
      const otherId = e.source === hid ? e.target : e.source
      // If the other endpoint is also a deleted matched node, this edge simply dies.
      if (matchedHostNodes.has(otherId) && !preservedLhs.has(lhsByHost.get(otherId) ?? '')) {
        continue
      }
      danglings.push({
        edge: e,
        lhsNodeId: lhsId,
        externalNodeId: otherId,
        danglingIsSource: e.source === hid,
      })
    }
  }

  // 6a. Create new RHS nodes (those without a mapFrom). Seed their layout near
  //     the centroid of the match so a renderer has a sensible starting point
  //     (positions are optional layout metadata; physics is the renderer's job).
  let cx = 0
  let cy = 0
  let cn = 0
  for (const hid of matchedHostNodes) {
    const hn = host.nodes.get(hid)
    if (hn && hn.x != null && hn.y != null) {
      cx += hn.x
      cy += hn.y
      cn++
    }
  }
  if (cn) {
    cx /= cn
    cy /= cn
  }

  for (const rn of rule.rhs.nodes) {
    if (rn.mapFrom && nodeMap[rn.mapFrom]) continue // preserved, already done
    const props = applySetProps(rn.props ?? {}, rn.setProps, ctx, host, nodeMap, env)
    const jitter = () => (ctx.rng.next() - 0.5) * 40
    const node = makeNode(
      rn.label && rn.label !== '*' ? rn.label : 'node',
      props,
      cn ? cx + jitter() : (rn.x ?? jitter()),
      cn ? cy + jitter() : (rn.y ?? jitter()),
    )
    host.addNode(node)
    rhsToHost.set(rn.id, node.id)
    created.push(node.id)
  }

  // 4. Delete matched edges that are not preserved by RHS.
  const preservedHostEdges = new Set<string>()
  for (const re of rule.rhs.edges) {
    if (re.mapFrom && match.edgeMap[re.mapFrom]) {
      preservedHostEdges.add(match.edgeMap[re.mapFrom])
    }
  }
  for (const hostEdgeId of Object.values(match.edgeMap)) {
    if (!preservedHostEdges.has(hostEdgeId)) {
      if (host.edges.has(hostEdgeId)) {
        host.removeEdge(hostEdgeId)
        deletedEdges.push(hostEdgeId)
      }
    }
  }

  // 5/3. Apply embedding for dangling edges, then delete the LHS-deleted nodes.
  // A deleted node may have SEVERAL embedding rules: a label-filtered rule
  // governs its own edge-label class, while an unfiltered rule is the catch-all.
  // Per dangling edge we pick the first label-filtered rule that matches, else
  // the catch-all. This lets one deleted node route different boundary-edge
  // labels to different RHS targets (e.g. CNRG per-label boundary re-embedding).
  // Backward compatible: a single rule behaves exactly as before.
  const embByLhs = new Map<string, EmbeddingRule[]>()
  for (const er of rule.embedding) {
    const list = embByLhs.get(er.lhsNodeId)
    if (list) list.push(er)
    else embByLhs.set(er.lhsNodeId, [er])
  }

  for (const d of danglings) {
    const rules = embByLhs.get(d.lhsNodeId)
    // First rule (in declaration order) whose label AND direction filters both
    // admit this dangling edge; an absent filter is a wildcard, so a fully
    // unfiltered rule is the catch-all. Place specific rules before the catch-all.
    const er = rules?.find(
      (r) =>
        (!r.edgeLabelFilter || r.edgeLabelFilter === d.edge.label) &&
        (!r.directionFilter || (r.directionFilter === 'outgoing') === d.danglingIsSource),
    )
    const strategy = er?.strategy ?? 'remove'
    if (!er || strategy === 'remove') continue
    const newLabel = er?.newEdgeLabel || d.edge.label
    const targets: string[] = []
    if (strategy === 'redirectTo' && er?.targetRhsNodeId) {
      const h = rhsToHost.get(er.targetRhsNodeId)
      if (h) targets.push(h)
    } else if (strategy === 'redirectToAll') {
      for (const id of created) targets.push(id)
    }
    for (const t of targets) {
      const src = d.danglingIsSource ? t : d.externalNodeId
      const tgt = d.danglingIsSource ? d.externalNodeId : t
      const ne = makeEdge(src, tgt, newLabel, d.edge.directed, { ...d.edge.props })
      host.addEdge(ne)
      createdEdges.push(ne.id)
    }
  }

  // Now delete the LHS-deleted host nodes (removes remaining incident edges).
  for (const hid of lhsDeleted) {
    if (host.nodes.has(hid)) {
      for (const e of host.incidentEdges(hid)) {
        if (host.edges.has(e.id)) deletedEdges.push(e.id)
      }
      host.removeNode(hid)
      deletedNodes.push(hid)
    }
  }

  // 6b. Create new RHS edges (not preserved). Resolve endpoints via rhsToHost.
  // An RHS edge kept from an LHS path link is not a real edge: skip it.
  const pathLinks = new Set(rule.lhs.edges.filter((e) => e.path).map((e) => e.id))
  for (const re of rule.rhs.edges) {
    if (re.mapFrom && pathLinks.has(re.mapFrom)) continue
    if (re.mapFrom && preservedHostEdges.has(match.edgeMap[re.mapFrom] ?? '')) {
      // preserved edge: optionally relabel and merge any setProps onto it.
      const hostId = match.edgeMap[re.mapFrom]
      const he = host.edges.get(hostId)
      if (he) {
        if (re.label && re.label !== '*' && re.label !== he.label) he.label = re.label
        he.props = applySetProps(he.props, re.setProps, ctx, host, nodeMap, env)
      }
      continue
    }
    const s = rhsToHost.get(re.source)
    const t = rhsToHost.get(re.target)
    if (!s || !t) continue // endpoint not resolvable (shouldn't happen)
    const props = applySetProps({ ...re.props }, re.setProps, ctx, host, nodeMap, env)
    const ne = makeEdge(s, t, re.label === '*' ? '' : re.label, re.directed, props)
    host.addEdge(ne)
    createdEdges.push(ne.id)
  }

  // 7. Commit the global writes computed before the rewrite.
  if (ctx.globals) Object.assign(ctx.globals.values, globalWrites)

  // 8. The change box's on: lines, top to bottom, on the rewritten map.
  if (script) runOn(script, ctx, host, nodeMap, env, rhsToHost, created, createdEdges)

  return { createdNodes: created, createdEdges, deletedNodes, deletedEdges }
}

/**
 * Evaluate a rule's `setGlobals` against the pre-rewrite host and globals.
 * Writes to a global that is missing or not writable are dropped.
 */
function computeGlobalWrites(
  rule: Rule,
  ctx: RewriteContext,
  host: GraphIndex,
  nodeMap: Record<string, string>,
  env: ExprEnv,
): Props {
  const writes: Props = {}
  if (!rule.setGlobals || !ctx.globals) return writes
  for (const [name, expr] of Object.entries(rule.setGlobals)) {
    if (!ctx.globals.writable.has(name)) continue
    writes[name] = evalExpr(expr, ctx, host, nodeMap, env)
  }
  return writes
}

// ----------------------------------------------------------------------------
// The change box (Rule.script, see script.ts).
// ----------------------------------------------------------------------------

interface ScriptRun {
  script: Script
  /** Values named in before:. */
  locals: Props
  /** Names of nodes this rule creates → their RHS node ids. */
  rhsRefs: Map<string, string>
}

function startScript(
  rule: Rule,
  ctx: RewriteContext,
  host: GraphIndex,
  nodeMap: Record<string, string>,
  env: ExprEnv,
): ScriptRun | null {
  const script = parseScript(rule.script)
  if (!script.before.length && !script.on.length) return null
  const rhsRefs = new Map<string, string>()
  for (const rn of rule.rhs.nodes) if (!rn.mapFrom && rn.ref) rhsRefs.set(rn.ref, rn.id)
  const locals: Props = {}
  const scope: ExprScope = {
    globals: ctx.globals?.values,
    locals,
    props: (ref) => {
      const id = env.refs.get(ref)
      return id ? env.before.get(id) : undefined
    },
    hostId: (ref) => {
      const id = env.refs.get(ref)
      return id ? nodeMap[id] : undefined
    },
    dist: (a, b, via) => hostDist(host, a, b, { via }),
    degree: (id) => host.degree(id),
    rng: ctx.rng,
    counter: () => ++ctx.counter.value,
  }
  for (const b of script.before) locals[b.name] = evalAst(b.ast, scope)
  return { script, locals, rhsRefs }
}

const isNum = (v: PropValue | undefined): v is number => typeof v === 'number' && Number.isFinite(v)

/** The value an on: line computes from the target's current value. */
function stepValue(st: Stmt, cur: PropValue | undefined, v: PropValue): PropValue {
  if (st.kind === 'step') return (isNum(cur) ? cur : 0) + (st.op === '++' ? 1 : -1)
  if (st.kind !== 'set') return null
  if (st.op === '=') return v
  if (st.op === '+=' && (typeof cur === 'string' || typeof v === 'string')) return String(cur ?? '') + String(v ?? '')
  if (!isNum(v)) return null
  const base = isNum(cur) ? cur : 0
  switch (st.op) {
    case '+=':
      return base + v
    case '-=':
      return base - v
    case '*=':
      return base * v
    case '/=':
      return v === 0 ? null : base / v
  }
  return null
}

/** Most nodes one grid(...) line makes, so a bad global cannot freeze the page. */
const GRID_MAX_NODES = 10_000
/** Graph units between grid points for the first x/y. The Grid layout in the editor sets its own. */
const GRID_SEED_STEP = 80

/** The inclusive gx and gy ranges of a grid(...) line, or null when a part is not a number. */
function gridBounds(values: PropValue[], range: boolean): [number, number, number, number] | null {
  if (!values.every(isNum)) return null
  const v = values as number[]
  if (!range) return [0, Math.floor(v[0]) - 1, 0, Math.floor(v[1]) - 1]
  const ends = (a: number, b: number): [number, number] => {
    const lo = Math.round(Math.min(a, b))
    const hi = Math.round(Math.max(a, b))
    return [lo, hi]
  }
  return [...ends(v[0], v[1]), ...ends(v[2], v[3])]
}

/**
 * The nodes and links of a grid(...) line: one node per point with gx and gy, each
 * linked (undirected, no label) to its lower-gx and lower-gy neighbour, so every
 * node links to each cardinal neighbour once. Nothing when a part is not a number.
 */
function makeGrid(
  host: GraphIndex,
  values: PropValue[],
  range: boolean,
  label: string,
): { nodes: string[]; edges: string[] } {
  const none = { nodes: [], edges: [] }
  const bounds = gridBounds(values, range)
  if (!bounds) return none
  const [xFrom, xTo, yFrom, yTo] = bounds
  const width = Math.max(0, xTo - xFrom + 1)
  const height = Math.max(0, yTo - yFrom + 1)
  if (width * height > GRID_MAX_NODES) return none
  const nodes: string[] = []
  const edges: string[] = []
  const link = (a: string, b: string) => {
    const edge = makeEdge(a, b, '', false)
    host.addEdge(edge)
    edges.push(edge.id)
  }
  for (let gy = yFrom; gy < yFrom + height; gy++)
    for (let gx = xFrom; gx < xFrom + width; gx++) {
      // gy grows up, as in the editor's Grid layout (canvas y grows down)
      const node = makeNode(label, { gx, gy }, gx * GRID_SEED_STEP, (0 - gy) * GRID_SEED_STEP)
      host.addNode(node)
      nodes.push(node.id) // index (gy - yFrom) * width + (gx - xFrom)
      if (gx > xFrom) link(nodes[nodes.length - 2], node.id)
      if (gy > yFrom) link(nodes[nodes.length - 1 - width], node.id)
    }
  return { nodes, edges }
}

function runOn(
  run: ScriptRun,
  ctx: RewriteContext,
  host: GraphIndex,
  nodeMap: Record<string, string>,
  env: ExprEnv,
  rhsToHost: Map<string, string>,
  created: string[],
  createdEdges: string[],
) {
  const hostOf = (ref: string): string | undefined => {
    const lhsId = env.refs.get(ref)
    if (lhsId) return nodeMap[lhsId]
    const rhsId = run.rhsRefs.get(ref)
    return rhsId ? rhsToHost.get(rhsId) : undefined
  }
  // A kept or new node reads its current props; a deleted one its last ones.
  const propsOf = (ref: string): Props | undefined => {
    const hid = hostOf(ref)
    const live = hid ? host.nodes.get(hid) : undefined
    if (live) return live.props
    const lhsId = env.refs.get(ref)
    return lhsId ? env.before.get(lhsId) : undefined
  }
  const globals = ctx.globals
  const scope: ExprScope = {
    globals: globals?.values,
    locals: run.locals,
    props: propsOf,
    hostId: (ref) => {
      const hid = hostOf(ref)
      return hid && host.nodes.has(hid) ? hid : undefined
    },
    dist: (a, b, via) => hostDist(host, a, b, { via }),
    degree: (id) => host.degree(id),
    rng: ctx.rng,
    counter: () => ++ctx.counter.value,
  }
  for (const st of run.script.on) {
    if (st.kind === 'copy') {
      const hid = hostOf(st.ref)
      const node = hid ? host.nodes.get(hid) : undefined
      const from = propsOf(st.from)
      if (node && from) node.props = { ...node.props, ...from }
      continue
    }
    if (st.kind === 'jump') {
      const v = evalAst(st.ast, scope)
      if (isNum(v)) ctx.jumpTo = v
      continue
    }
    if (st.kind === 'grid') {
      const grid = makeGrid(
        host,
        st.args.map((a) => evalAst(a, scope)),
        st.range,
        st.label,
      )
      created.push(...grid.nodes)
      createdEdges.push(...grid.edges)
      continue
    }
    const t = st.target
    if (t.kind === 'prop') {
      const hid = hostOf(t.ref)
      const node = hid ? host.nodes.get(hid) : undefined
      if (!node) continue // a deleted or unknown node: nothing to change
      if (st.kind === 'remove') {
        const { [t.key]: _gone, ...rest } = node.props
        node.props = rest
        continue
      }
      const v = st.kind === 'set' ? evalAst(st.ast, scope) : null
      node.props = { ...node.props, [t.key]: stepValue(st, node.props[t.key], v) }
      continue
    }
    if (st.kind === 'remove') continue
    const v = st.kind === 'set' ? evalAst(st.ast, scope) : null
    if (t.name in run.locals) run.locals[t.name] = stepValue(st, run.locals[t.name], v)
    else if (globals && globals.writable.has(t.name)) globals.values[t.name] = stepValue(st, globals.values[t.name], v)
  }
}
