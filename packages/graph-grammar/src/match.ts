import type {
  PatternGraph,
  PatternNode,
  PatternEdge,
  PatternRelation,
  PropPredicate,
  Props,
  GNode,
  GEdge,
  Match,
} from './types.ts'
import { GraphIndex } from './graph.ts'
import type { RNG } from './util.ts'
import { isExprRef, isGlobalRef, readGlobal, resolveOffset } from './globals.ts'
import { evalExprSrc, exprNames, patternRefs, truthy, type ExprScope } from './expr.ts'
import { checkSources } from './script.ts'

// ============================================================================
// Subgraph matching.
//
// We find occurrences of an LHS PatternGraph inside a host graph (indexed).
// The algorithm is a backtracking search (VF2/VF2++-flavoured) with:
//   * label + predicate based candidate pruning,
//   * VF2++ "infrequent-label-first" seed selection , the first pattern node
//     bound is the one with the fewest host candidates, so the search tree is
//     narrow at the top,
//   * connectivity-guided variable ordering , every subsequent pattern node is
//     reached through an already-bound neighbour, so candidate sets are just
//     "neighbours of a bound node",
//   * injective node mapping,
//   * incremental, allocation-4free edge constraint checks (we iterate the
//     index's internal id-sets directly rather than materialising arrays).
//
// An optional RNG turns the search into a uniform-ish *random first match*
// (shuffled candidate order), so the engine can apply one match per step
// without enumerating the entire match set , the difference between O(N) and
// O(matches) per rewrite on parallel-growth grammars.
// ============================================================================

/**
 * Test one prop against a predicate. A predicate whose value is a global
 * reference compares against that global in `globals`; a missing global fails
 * every op that needs a value.
 */
export function evalPredicate(props: Props, predicate: PropPredicate, globals?: Props, scope?: ExprScope): boolean {
  let p = predicate
  if (isExprRef(predicate.value)) {
    const resolved = evalExprSrc(
      predicate.value.expr,
      scope ?? { globals, props: (ref) => (ref === 'this' ? props : undefined) },
    )
    if (resolved === null && predicate.op !== 'exists' && predicate.op !== 'absent') return false
    p = { ...predicate, value: resolved }
  } else if (isGlobalRef(predicate.value)) {
    const resolved = readGlobal(predicate.value, globals)
    if (resolved === undefined && predicate.op !== 'exists' && predicate.op !== 'absent') return false
    p = { ...predicate, value: resolved }
  }
  const v = props[p.key]
  switch (p.op) {
    case 'exists':
      return v !== undefined && v !== null
    case 'absent':
      return v === undefined || v === null
    case 'eq':
      return v === p.value
    case 'neq':
      return v !== p.value
    case 'gt':
      return typeof v === 'number' && typeof p.value === 'number' && v > p.value
    case 'gte':
      return typeof v === 'number' && typeof p.value === 'number' && v >= p.value
    case 'lt':
      return typeof v === 'number' && typeof p.value === 'number' && v < p.value
    case 'lte':
      return typeof v === 'number' && typeof p.value === 'number' && v <= p.value
    case 'contains':
      return typeof v === 'string' && typeof p.value === 'string' && v.includes(p.value)
    case 'regex':
      try {
        return typeof v === 'string' && new RegExp(String(p.value)).test(v)
      } catch {
        return false
      }
    case 'in':
      return Array.isArray(p.value) && (p.value as unknown[]).includes(v as never)
    default:
      return false
  }
}

function isWildLabel(pn: PatternNode): boolean {
  return !!pn.wildcard || pn.label === '*' || pn.label === ''
}

/**
 * Evaluate a cross-node relation on two bound host nodes' props. A global
 * offset reads `globals`; a missing or non-numeric one fails the relation.
 */
export function evalRelation(aProps: Props, bProps: Props, r: PatternRelation, globals?: Props): boolean {
  const a = aProps[r.aKey]
  const b = bProps[r.bKey]
  if ((r.op === 'eq' || r.op === 'neq') && r.value === undefined) return (a === b) === (r.op === 'eq')
  const offset = resolveOffset(r.value, globals)
  if (offset === undefined) return false
  if (typeof a !== 'number' || typeof b !== 'number') return false
  switch (r.op) {
    case 'within':
      return Math.abs(a - b) <= offset
    case 'beyond':
      return Math.abs(a - b) > offset
    case 'eq':
      return a === b + offset
    case 'neq':
      return a !== b + offset
    case 'lt':
      return a < b + offset
    case 'lte':
      return a <= b + offset
    case 'gt':
      return a > b + offset
    case 'gte':
      return a >= b + offset
    default:
      return false
  }
}

/** Does a predicate's value read nodes other than `this`? Then it waits for the full match. */
function readsOtherNodes(p: PropPredicate): boolean {
  return isExprRef(p.value) && exprNames(p.value.expr).refs.some((r) => r !== 'this')
}

function nodeMatches(pn: PatternNode, hn: GNode, globals: Props | undefined): boolean {
  if (!isWildLabel(pn) && pn.label !== hn.label) return false
  const preds = pn.predicates
  if (preds) {
    for (let i = 0; i < preds.length; i++) {
      if (readsOtherNodes(preds[i])) continue
      if (!evalPredicate(hn.props, preds[i], globals)) return false
    }
  }
  return true
}

export interface DistOptions {
  /** Only pass through nodes with this label (the end node may be anything). */
  via?: string
  /** Follow directed edges source → target only. */
  directed?: boolean
  /** Give up beyond this many steps. */
  maxSteps?: number
}

/**
 * Fewest steps from host node `a` to host node `b` (breadth-first), or null
 * when `b` cannot be reached within the limits. 0 when a = b.
 */
export function hostDist(host: GraphIndex, a: string, b: string, opts: DistOptions = {}): number | null {
  if (a === b) return 0
  const max = opts.maxSteps ?? Infinity
  const seen = new Set<string>([a])
  let frontier = [a]
  for (let depth = 1; frontier.length && depth <= max; depth++) {
    const next: string[] = []
    for (const cur of frontier) {
      const inc = host.incident.get(cur)
      if (!inc) continue
      for (const eid of inc) {
        const e = host.edges.get(eid)
        if (!e) continue
        if (opts.directed && !(e.directed && e.source === cur)) continue
        const other = e.source === cur ? e.target : e.source
        if (seen.has(other)) continue
        if (other === b) return depth
        seen.add(other)
        if (opts.via && host.nodes.get(other)?.label !== opts.via) continue
        next.push(other)
      }
    }
    frontier = next
  }
  return null
}

/** Does a path link hold between two bound host nodes? */
function pathHolds(
  pe: PatternEdge,
  host: GraphIndex,
  hostSource: string,
  hostTarget: string,
  globals: Props | undefined,
): boolean {
  const spec = pe.path!
  const min = spec.min === undefined ? 1 : resolveOffset(spec.min, globals)
  const max = spec.max === undefined ? Infinity : resolveOffset(spec.max, globals)
  if (min === undefined || max === undefined) return false
  const directed = pe.directed && !pe.anyDirection
  const d = hostDist(host, hostSource, hostTarget, { via: spec.via || undefined, directed, maxSteps: max })
  return d !== null && d >= min && d <= max
}

function edgeLabelMatches(pe: PatternEdge, he: GEdge): boolean {
  if (pe.wildcard || pe.label === '*' || pe.label === '') return true
  return pe.label === he.label
}

function edgePropsMatch(pe: PatternEdge, he: GEdge, globals: Props | undefined): boolean {
  const preds = pe.predicates
  if (!preds) return true
  for (let i = 0; i < preds.length; i++) if (!evalPredicate(he.props, preds[i], globals)) return false
  return true
}

/** Does host edge `he` satisfy pattern edge `pe` given the bound orientation? */
function edgeSatisfies(
  pe: PatternEdge,
  he: GEdge,
  hostSource: string,
  hostTarget: string,
  globals: Props | undefined,
): boolean {
  if (!edgeLabelMatches(pe, he)) return false
  if (!edgePropsMatch(pe, he, globals)) return false
  // A *directed* pattern edge is an orientation constraint: the host edge must
  // itself be directed AND run the same way (source→target). An *undirected* (or
  // `anyDirection`) pattern edge is "don't care about direction" , it matches a
  // host edge of either kind in either orientation. Note we must NOT relax the
  // constraint just because the *host* edge is undirected: an undirected host
  // edge has no orientation to satisfy a directed pattern, so it should never
  // match one (otherwise direction depends on the arbitrary stored src/tgt order).
  const orientationConstrained = pe.directed && !pe.anyDirection
  if (orientationConstrained) {
    return he.directed && he.source === hostSource && he.target === hostTarget
  }
  return (
    (he.source === hostSource && he.target === hostTarget) || (he.source === hostTarget && he.target === hostSource)
  )
}

const EMPTY: Iterable<string> = []

interface BackEdge {
  pe: PatternEdge
  otherIdx: number
  thisIsSource: boolean
}

interface PathCheck {
  pe: PatternEdge
  otherIdx: number
  thisIsSource: boolean
}

interface DeferredPredicate {
  idx: number
  pred: PropPredicate
}

interface CompiledRelation {
  ai: number
  bi: number
  rel: PatternRelation
}

interface CompiledPattern {
  order: PatternNode[]
  backEdges: BackEdge[][]
  patEdgeIndex: Map<string, number>
  edgeCount: number
  /** Relations whose two nodes are both in the pattern, as binding positions. */
  relations: CompiledRelation[]
  /** Path links to check when the later of their two ends is bound. */
  pathChecks: PathCheck[][]
  /** Expression name → binding position. */
  refIndex: Map<string, number>
  /** Predicates that read other nodes, checked on the full match. */
  deferred: DeferredPredicate[]
  /** Conditions and check lines, by the binding position after which all their nodes are bound. */
  checksAt: string[][]
}

/**
 * Compile a pattern into a binding order. `labelCount` (host label frequency)
 * lets us seed from the rarest label (VF2++). Connectivity then drives the rest.
 * Patterns are tiny, so this is cheap; we don't bother caching it.
 */
function compilePattern(pat: PatternGraph, labelCount: (n: PatternNode) => number): CompiledPattern {
  const nodeById = new Map(pat.nodes.map((n) => [n.id, n]))
  const adj = new Map<string, PatternEdge[]>()
  for (const n of pat.nodes) adj.set(n.id, [])
  // Path links do not join nodes by a host edge, so they take no part in the
  // binding order or the neighbour-candidate search; they are checked apart.
  for (const e of pat.edges) {
    if (e.path) continue
    adj.get(e.source)?.push(e)
    adj.get(e.target)?.push(e)
  }

  const remaining = new Set(pat.nodes.map((n) => n.id))
  const order: PatternNode[] = []

  // First seed: the connected-component representative with the fewest expected
  // host candidates (rarest label, most predicates). Subsequent picks prefer
  // nodes already connected to the bound set, breaking ties by fewest candidates
  // and highest degree.
  while (remaining.size) {
    let best: string | null = null
    let bestKey: [number, number, number] | null = null // [connected?, -candidates, degree]
    for (const id of remaining) {
      const node = nodeById.get(id)!
      const connected = (adj.get(id) ?? []).some((e) => !remaining.has(e.source === id ? e.target : e.source)) ? 1 : 0
      const cand = isWildLabel(node) ? Number.MAX_SAFE_INTEGER : labelCount(node)
      const deg = adj.get(id)?.length ?? 0
      const key: [number, number, number] = [connected, -cand, deg]
      if (
        bestKey === null ||
        key[0] > bestKey[0] ||
        (key[0] === bestKey[0] && (key[1] > bestKey[1] || (key[1] === bestKey[1] && key[2] > bestKey[2])))
      ) {
        bestKey = key
        best = id
      }
    }
    order.push(nodeById.get(best!)!)
    remaining.delete(best!)
  }

  const indexOf = new Map(order.map((n, i) => [n.id, i]))
  const backEdges: BackEdge[][] = order.map(() => [])
  const patEdgeIndex = new Map(pat.edges.map((e, i) => [e.id, i]))
  for (let i = 0; i < order.length; i++) {
    const n = order[i]
    for (const e of adj.get(n.id) ?? []) {
      const otherId = e.source === n.id ? e.target : e.source
      const otherIdx = indexOf.get(otherId)!
      if (otherIdx < i) backEdges[i].push({ pe: e, otherIdx, thisIsSource: e.source === n.id })
    }
  }
  const relations: CompiledRelation[] = []
  for (const rel of pat.relations ?? []) {
    const ai = indexOf.get(rel.a)
    const bi = indexOf.get(rel.b)
    if (ai !== undefined && bi !== undefined) relations.push({ ai, bi, rel })
  }
  const pathChecks: PathCheck[][] = order.map(() => [])
  for (const e of pat.edges) {
    if (!e.path) continue
    const si = indexOf.get(e.source)
    const ti = indexOf.get(e.target)
    if (si === undefined || ti === undefined) continue
    if (si > ti) pathChecks[si].push({ pe: e, otherIdx: ti, thisIsSource: true })
    else pathChecks[ti].push({ pe: e, otherIdx: si, thisIsSource: false })
  }
  const refIndex = new Map<string, number>()
  for (const [name, id] of patternRefs(pat)) refIndex.set(name, indexOf.get(id)!)
  const deferred: DeferredPredicate[] = []
  order.forEach((n, idx) => {
    for (const pred of n.predicates ?? []) if (readsOtherNodes(pred)) deferred.push({ idx, pred })
  })
  // Each condition or check line runs as soon as every node it names is
  // bound, so a check on one node prunes as early as a predicate would. A line
  // naming a node that is not in the pattern waits for the end (and fails).
  const checksAt: string[][] = order.map(() => [])
  const last = order.length - 1
  for (const src of [...(pat.conditions ?? []).filter((c) => c.trim() !== ''), ...checkSources(pat.checks)]) {
    let at = 0
    for (const ref of exprNames(src).refs) {
      const idx = refIndex.get(ref)
      at = Math.max(at, idx === undefined ? last : idx)
    }
    if (last >= 0) checksAt[at].push(src)
  }
  return {
    order,
    backEdges,
    patEdgeIndex,
    edgeCount: pat.edges.length,
    relations,
    pathChecks,
    refIndex,
    deferred,
    checksAt,
  }
}

export interface MatchOptions {
  /** Stop after finding this many matches (0 = all). */
  limit?: number
  /** When set, candidate order is randomised → a random first match without
   *  enumerating the whole match set. Use with limit:1 for stochastic rewriting. */
  rng?: RNG
  /** Current grammar global values, for predicates that compare against a global. */
  globals?: Props
}

/** Find matches of `pattern` in the indexed host graph. */
export function findMatches(ruleId: string, pattern: PatternGraph, host: GraphIndex, opts: MatchOptions = {}): Match[] {
  const results: Match[] = []
  const P = pattern.nodes.length
  if (P === 0) return results
  const labelCount = (n: PatternNode) => host.byLabel.get(n.label)?.size ?? 0
  // Cheap impossibility check: a concrete-label node with no host bucket ⇒ no match.
  for (const pn of pattern.nodes) {
    if (!isWildLabel(pn) && (host.byLabel.get(pn.label)?.size ?? 0) === 0) return results
  }
  const cp = compilePattern(pattern, labelCount)
  const limit = opts.limit ?? 0
  const rng = opts.rng
  const globals = opts.globals

  const boundHost: (string | null)[] = new Array(P).fill(null)
  const usedHost = new Set<string>()
  const edgeBindings: (GEdge | null)[] = new Array(cp.edgeCount).fill(null)

  // Reusable scratch for collecting back-edge bindings without per-call allocs.
  const satScratch: GEdge[] = []

  function shuffle(arr: string[]): string[] {
    if (!rng) return arr
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1))
      const t = arr[i]
      arr[i] = arr[j]
      arr[j] = t
    }
    return arr
  }

  /**
   * A stream of candidate host-node ids for pattern position `pi`. Label /
   * predicate / used filtering is done in recurse so the seed stream can stay
   * lazy: for a label-seed with an RNG we walk the random-access bucket in
   * pseudo-random order *without* materialising it , so applying one match is
   * O(depth), not O(bucket size).
   */
  function candidateStream(pi: number): Iterable<string> {
    const back = cp.backEdges[pi]
    if (back.length > 0) {
      // neighbours of the first already-bound anchor (small set)
      const anchorHost = boundHost[back[0].otherIdx]!
      const inc = host.incident.get(anchorHost)
      if (!inc) return EMPTY
      const seen = new Set<string>()
      const out: string[] = []
      for (const eid of inc) {
        const e = host.edges.get(eid)
        if (!e) continue
        const otherId = e.source === anchorHost ? e.target : e.source
        if (otherId === anchorHost || seen.has(otherId)) continue
        seen.add(otherId)
        out.push(otherId)
      }
      return shuffle(out)
    }
    const pn = cp.order[pi]
    if (!isWildLabel(pn)) {
      const bucket = host.byLabel.get(pn.label)
      if (!bucket) return EMPTY
      return rng ? bucket.iterRandom(rng) : bucket
    }
    return host.nodes.keys() // wildcard seed (rare)
  }

  // Verify all back-edges of pattern node pi when bound to host node hid.
  // Returns the satisfying host edges (in satScratch) or null on failure.
  function backEdgesOk(pi: number, hid: string): GEdge[] | null {
    const back = cp.backEdges[pi]
    satScratch.length = 0
    for (let k = 0; k < back.length; k++) {
      const be = back[k]
      const otherHost = boundHost[be.otherIdx]!
      const hSource = be.thisIsSource ? hid : otherHost
      const hTarget = be.thisIsSource ? otherHost : hid
      const set = host.edgeIdsBetween(hid, otherHost)
      let found: GEdge | null = null
      if (set) {
        for (const eid of set) {
          const he = host.edges.get(eid)
          if (!he) continue
          if (edgeSatisfies(be.pe, he, hSource, hTarget, globals)) {
            // edge-injectivity within this node's back-edges
            let dup = false
            for (let s = 0; s < satScratch.length; s++) {
              if (satScratch[s] === he) {
                dup = true
                break
              }
            }
            if (!dup) {
              found = he
              break
            }
          }
        }
      }
      if (!found) return null
      satScratch.push(found)
    }
    return satScratch
  }

  function degreeOk(pn: PatternNode, hid: string): boolean {
    return pn.exactDegree == null || host.degree(hid) === pn.exactDegree
  }

  function pathsOk(pi: number, hid: string): boolean {
    for (const pc of cp.pathChecks[pi]) {
      const other = boundHost[pc.otherIdx]!
      const ok = pc.thisIsSource
        ? pathHolds(pc.pe, host, hid, other, globals)
        : pathHolds(pc.pe, host, other, hid, globals)
      if (!ok) return false
    }
    return true
  }

  /** Expression scope over the current bindings; `self` is the binding position `this` stands for. */
  function scopeFor(self: number | undefined): ExprScope {
    const hostIdOf = (ref: string) => {
      const idx = ref === 'this' ? self : cp.refIndex.get(ref)
      return idx === undefined ? undefined : (boundHost[idx] ?? undefined)
    }
    return {
      globals,
      props: (ref) => {
        const hid = hostIdOf(ref)
        return hid ? host.nodes.get(hid)?.props : undefined
      },
      hostId: hostIdOf,
      dist: (a, b, via) => hostDist(host, a, b, { via }),
      degree: (id) => host.degree(id),
    }
  }

  // Relations, predicates that read other nodes and conditions need every
  // node bound, so they gate the full match.
  function relationsOk(): boolean {
    for (const { ai, bi, rel } of cp.relations) {
      if (!evalRelation(host.nodes.get(boundHost[ai]!)!.props, host.nodes.get(boundHost[bi]!)!.props, rel, globals))
        return false
    }
    for (const { idx, pred } of cp.deferred) {
      const props = host.nodes.get(boundHost[idx]!)!.props
      if (!evalPredicate(props, pred, globals, scopeFor(idx))) return false
    }
    return true
  }

  /** Conditions and check lines whose nodes are all bound once position `pi` is. */
  function checksOk(pi: number): boolean {
    const list = cp.checksAt[pi]
    if (!list.length) return true
    const scope = scopeFor(undefined)
    for (const c of list) if (!truthy(evalExprSrc(c, scope))) return false
    return true
  }

  function recurse(pi: number): boolean {
    if (limit && results.length >= limit) return true
    if (pi === P) {
      if (!relationsOk()) return false
      const nodeMap: Record<string, string> = {}
      for (let i = 0; i < P; i++) nodeMap[cp.order[i].id] = boundHost[i]!
      const edgeMap: Record<string, string> = {}
      for (const [eid, idx] of cp.patEdgeIndex) {
        const he = edgeBindings[idx]
        if (he) edgeMap[eid] = he.id
      }
      results.push({ ruleId, nodeMap, edgeMap })
      return false
    }
    const pn = cp.order[pi]
    const back = cp.backEdges[pi]
    for (const hid of candidateStream(pi)) {
      if (usedHost.has(hid)) continue
      const hn = host.nodes.get(hid)
      if (!hn || !nodeMatches(pn, hn, globals)) continue
      if (!degreeOk(pn, hid)) continue
      const sat = backEdgesOk(pi, hid)
      if (sat === null) continue
      if (cp.pathChecks[pi].length && !pathsOk(pi, hid)) continue
      boundHost[pi] = hid
      if (!checksOk(pi)) {
        boundHost[pi] = null
        continue
      }
      usedHost.add(hid)
      for (let k = 0; k < back.length; k++) edgeBindings[cp.patEdgeIndex.get(back[k].pe.id)!] = sat[k]
      const done = recurse(pi + 1)
      usedHost.delete(hid)
      boundHost[pi] = null
      for (let k = 0; k < back.length; k++) edgeBindings[cp.patEdgeIndex.get(back[k].pe.id)!] = null
      if (done) return true
    }
    return false
  }

  recurse(0)
  return results
}

/** True if the pattern has at least one match (cheap early-exit). */
export function hasMatch(pattern: PatternGraph, host: GraphIndex, globals?: Props): boolean {
  return findMatches('_probe', pattern, host, { limit: 1, globals }).length > 0
}

/** Find a single, randomly-chosen match (or null) without enumerating all. */
export function findOneMatch(
  ruleId: string,
  pattern: PatternGraph,
  host: GraphIndex,
  rng: RNG,
  globals?: Props,
): Match | null {
  const m = findMatches(ruleId, pattern, host, { limit: 1, rng, globals })
  return m.length ? m[0] : null
}

/** Count matches up to `cap`; returns the count (≤ cap). Used for UI badges. */
export function countMatches(pattern: PatternGraph, host: GraphIndex, cap: number, globals?: Props): number {
  return findMatches('_count', pattern, host, { limit: cap, globals }).length
}
