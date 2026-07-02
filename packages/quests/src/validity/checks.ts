import type { Graph, GNode } from 'graph-grammar'
import { type NodeKind, nodeKindOf } from '../schema/vocab.ts'

// ============================================================================
// Configurable validity / solvability checker for quest graphs.
//
// This generalizes the bespoke `validateTale` in the engine's propp.ts (which
// hard-codes Tale/Lack/Villain/Agent and the α·A·K·W spine) into a profile-
// driven check. Each sub-check runs ONLY when its profile field is present, so
// a profile can reproduce exactly the checks a given grammar cares about (see
// TALE_PROFILE in ./config.ts, which reproduces validateTale).
//
// Dual use: tier the training corpus (reject the unsolvable) and gate generated
// quests in evaluation.
// ============================================================================

export interface Violation {
  kind: string
  detail: string
  nodeId?: string
}

export interface ValidityResult {
  ok: boolean
  violations: Violation[]
}

/** "Every node of `label` must have an OUTGOING edge labelled `via`." */
export interface ObligationRule {
  label: string
  via: string
  kind: string
  detail: string
}

/** "Every node of `label` must have an INCIDENT edge labelled `via`." (Chekhov's gun.) */
export interface IncidentObligation {
  label: string
  via: string
  kind: string
  detail: string
}

/** "Every node of `label` must have ≥1 OUTGOING edge whose label is in `anyOf`." */
export interface OutgoingAnyRule {
  label: string
  anyOf: string[]
  kind: string
  detail: string
}

/** A node label that must NOT survive to the finished graph (a consumed obligation). */
export interface ForbiddenSurvivor {
  label: string
  kind: string
  detail: string
}

export interface LockKeyPair {
  keyLabel: string
  lockLabel: string
}

export interface ValidityProfile {
  /** Reachability runs only if BOTH of these are non-empty. */
  startKinds?: NodeKind[]
  goalKinds?: NodeKind[]
  /** Edge labels that count as forward progress for reachability / ordering. */
  traversalEdges?: string[]
  /** Flag nodes that have no incident edges at all. */
  checkOrphans?: boolean
  /** Node kinds that MUST be present at least once (e.g. `['Start','Terminal']`). */
  requiredKinds?: NodeKind[]
  /** Frontier scaffolding labels that must have been torn down. */
  controlLabels?: string[]
  /** Label prefixes that must not survive — e.g. `['NT']` catches unexpanded nonterminals. */
  forbiddenLabelPrefixes?: string[]
  obligationRules?: ObligationRule[]
  outgoingAnyRules?: OutgoingAnyRule[]
  incidentObligations?: IncidentObligation[]
  forbiddenSurvivors?: ForbiddenSurvivor[]
  /** Every one of these `props.sym` values must appear somewhere (the obligatory spine). */
  requiredSyms?: string[]
  lockKeyPairs?: LockKeyPair[]
}

function kindOf(n: GNode): NodeKind {
  const k = n.props?.kind
  return typeof k === 'string' ? (k as NodeKind) : nodeKindOf(n.label)
}

/** Directed adjacency over edges whose label is in `allow` (undirected edges go both ways). */
function forwardAdj(g: Graph, allow: Set<string>): Map<string, string[]> {
  const adj = new Map<string, string[]>()
  const push = (a: string, b: string) => {
    const list = adj.get(a)
    if (list) list.push(b)
    else adj.set(a, [b])
  }
  for (const e of g.edges) {
    if (allow.size && !allow.has(e.label)) continue
    push(e.source, e.target)
    if (!e.directed) push(e.target, e.source)
  }
  return adj
}

function bfsReach(starts: string[], adj: Map<string, string[]>): Set<string> {
  const seen = new Set<string>(starts)
  const queue = [...starts]
  while (queue.length) {
    const cur = queue.shift() as string
    for (const nxt of adj.get(cur) ?? []) {
      if (!seen.has(nxt)) {
        seen.add(nxt)
        queue.push(nxt)
      }
    }
  }
  return seen
}

export function checkValidity(g: Graph, profile: ValidityProfile): ValidityResult {
  const v: Violation[] = []
  const byLabel = (l: string) => g.nodes.filter((n) => n.label === l)

  // 1. Frontier residue — the generator never finished tearing down its control nodes.
  if (profile.controlLabels?.length) {
    const control = new Set(profile.controlLabels)
    for (const n of g.nodes) {
      if (control.has(n.label)) {
        v.push({
          kind: 'unfinished',
          detail: `Control node '${n.label}' still present — generation did not complete.`,
          nodeId: n.id,
        })
      }
    }
  }

  // 1b. Forbidden label prefixes — e.g. unexpanded `NT{η}` nonterminals from induction.
  if (profile.forbiddenLabelPrefixes?.length) {
    for (const n of g.nodes) {
      if (profile.forbiddenLabelPrefixes.some((p) => n.label.startsWith(p))) {
        v.push({
          kind: 'unexpanded-nonterminal',
          detail: `Node '${n.label}' was never expanded to a terminal.`,
          nodeId: n.id,
        })
      }
    }
  }

  // 2. Forbidden survivors — consumed obligations that were never discharged.
  for (const f of profile.forbiddenSurvivors ?? []) {
    for (const n of byLabel(f.label)) {
      v.push({
        kind: f.kind,
        detail: f.detail.replace('%name%', String(n.props?.name ?? n.props?.of ?? '?')),
        nodeId: n.id,
      })
    }
  }

  // 3. Outgoing-edge obligations.
  for (const o of profile.obligationRules ?? []) {
    for (const n of byLabel(o.label)) {
      const has = g.edges.some((e) => e.source === n.id && e.label === o.via)
      if (!has) v.push({ kind: o.kind, detail: o.detail, nodeId: n.id })
    }
  }

  // 3b. Outgoing-any obligations — a node must resolve to one of several edge labels
  // (e.g. a SkillCheck must have an on_pass/on_fail outcome edge, not just a string).
  for (const o of profile.outgoingAnyRules ?? []) {
    const allow = new Set(o.anyOf)
    for (const n of byLabel(o.label)) {
      const has = g.edges.some((e) => e.source === n.id && allow.has(e.label))
      if (!has) v.push({ kind: o.kind, detail: o.detail, nodeId: n.id })
    }
  }

  // 4. Incident-edge obligations (Chekhov's gun: a received agent must be used).
  for (const o of profile.incidentObligations ?? []) {
    for (const n of byLabel(o.label)) {
      const has = g.edges.some((e) => (e.source === n.id || e.target === n.id) && e.label === o.via)
      if (!has) v.push({ kind: o.kind, detail: o.detail.replace('%name%', String(n.props?.name ?? '?')), nodeId: n.id })
    }
  }

  // 5. Required spine symbols.
  if (profile.requiredSyms?.length) {
    const syms = new Set(g.nodes.map((n) => n.props?.sym).filter(Boolean) as string[])
    for (const s of profile.requiredSyms) {
      if (!syms.has(s)) v.push({ kind: 'missing-core', detail: `Obligatory function ${s} is absent.` })
    }
  }

  // 5b. Required kinds — every listed kind must appear at least once.
  if (profile.requiredKinds?.length) {
    const present = new Set(g.nodes.map((n) => kindOf(n)))
    for (const k of profile.requiredKinds) {
      if (!present.has(k)) v.push({ kind: 'missing-kind', detail: `No node of required kind '${k}'.` })
    }
  }

  // 6. Reachability / solvability — a goal must be reachable from a start.
  const traversal = new Set(profile.traversalEdges ?? [])
  if (profile.startKinds?.length && profile.goalKinds?.length) {
    const startKinds = new Set(profile.startKinds)
    const goalKinds = new Set(profile.goalKinds)
    const starts = g.nodes.filter((n) => startKinds.has(kindOf(n))).map((n) => n.id)
    const goals = g.nodes.filter((n) => goalKinds.has(kindOf(n)))
    if (starts.length === 0) {
      v.push({ kind: 'no-start', detail: `No start node of kind {${[...startKinds].join(', ')}}.` })
    } else if (goals.length === 0) {
      v.push({ kind: 'no-goal', detail: `No goal node of kind {${[...goalKinds].join(', ')}}.` })
    } else {
      const reach = bfsReach(starts, forwardAdj(g, traversal))
      if (!goals.some((n) => reach.has(n.id))) {
        v.push({
          kind: 'unreachable-goal',
          detail: 'No goal node is reachable from any start node along progress edges.',
        })
      }
      // Steps that float off the spine.
      for (const n of g.nodes) {
        if (kindOf(n) === 'Step' && !reach.has(n.id)) {
          v.push({
            kind: 'unreachable-step',
            detail: `Step '${n.label}' is not reachable from the start.`,
            nodeId: n.id,
          })
        }
      }
    }
  }

  // 7. Orphans — nodes with no edges at all.
  if (profile.checkOrphans) {
    const deg = new Map<string, number>()
    for (const e of g.edges) {
      deg.set(e.source, (deg.get(e.source) ?? 0) + 1)
      deg.set(e.target, (deg.get(e.target) ?? 0) + 1)
    }
    for (const n of g.nodes) {
      if ((deg.get(n.id) ?? 0) === 0)
        v.push({ kind: 'orphan-node', detail: `Node '${n.label}' has no edges.`, nodeId: n.id })
    }
  }

  // 8. Lock-and-key ordering — a key must precede its lock along the progress DAG.
  if (profile.lockKeyPairs?.length) {
    const order = topoOrder(g, traversal)
    if (!order) {
      v.push({ kind: 'cyclic-spine', detail: 'Progress graph has a cycle; lock/key ordering not checked.' })
    } else {
      const idx = (label: string): number => {
        const ranks = byLabel(label).map((n) => order.get(n.id) ?? Infinity)
        return ranks.length ? Math.min(...ranks) : Infinity
      }
      for (const { keyLabel, lockLabel } of profile.lockKeyPairs) {
        const k = idx(keyLabel)
        const l = idx(lockLabel)
        if (l !== Infinity && !(k < l)) {
          v.push({ kind: 'key-after-lock', detail: `Key '${keyLabel}' does not precede lock '${lockLabel}'.` })
        }
      }
    }
  }

  return { ok: v.length === 0, violations: v }
}

/** Kahn's algorithm over the progress edges; returns null on a cycle. */
function topoOrder(g: Graph, allow: Set<string>): Map<string, number> | null {
  const adj = new Map<string, string[]>()
  const indeg = new Map<string, number>()
  for (const n of g.nodes) indeg.set(n.id, 0)
  const link = (a: string, b: string) => {
    const list = adj.get(a)
    if (list) list.push(b)
    else adj.set(a, [b])
    indeg.set(b, (indeg.get(b) ?? 0) + 1)
  }
  for (const e of g.edges) {
    if (allow.size && !allow.has(e.label)) continue
    link(e.source, e.target)
    if (!e.directed) link(e.target, e.source)
  }
  const queue = [...indeg.entries()].filter(([, d]) => d === 0).map(([id]) => id)
  const order = new Map<string, number>()
  let rank = 0
  while (queue.length) {
    const cur = queue.shift() as string
    order.set(cur, rank++)
    for (const nxt of adj.get(cur) ?? []) {
      const d = (indeg.get(nxt) ?? 0) - 1
      indeg.set(nxt, d)
      if (d === 0) queue.push(nxt)
    }
  }
  return order.size === g.nodes.length ? order : null
}
