import type { Graph, GNode } from 'graph-grammar'
import { type NodeKind, nodeKindOf } from './vocab.ts'

// ============================================================================
// Quality scoring & tiering. Cheap, dependency-free structural checks used to
// triage a (possibly messy) corpus. Induction trains on gold+silver; evaluation
// compares generations against the gold distribution.
// ============================================================================

export type Tier = 'gold' | 'silver' | 'bronze' | 'reject'

export interface QualityScores {
  nodes: number
  edges: number
  hasGiver: boolean
  hasStep: boolean
  components: number
  connected: boolean
  sizeOk: boolean
  /** 0..1 fraction of structural desiderata satisfied. */
  completeness: number
}

const MIN_NODES = 2
const MAX_NODES = 400

function kindOf(n: GNode): NodeKind {
  const k = n.props?.kind
  return typeof k === 'string' ? (k as NodeKind) : nodeKindOf(n.label)
}

/** Weakly-connected component count via union-find over the undirected projection. */
function componentCount(g: Graph): number {
  const parent = new Map<string, string>()
  for (const n of g.nodes) parent.set(n.id, n.id)
  const find = (x: string): string => {
    let r = x
    while (parent.get(r) !== r) r = parent.get(r) as string
    // path compression
    let c = x
    while (parent.get(c) !== r) {
      const nxt = parent.get(c) as string
      parent.set(c, r)
      c = nxt
    }
    return r
  }
  const union = (a: string, b: string) => {
    const ra = find(a)
    const rb = find(b)
    if (ra !== rb) parent.set(ra, rb)
  }
  for (const e of g.edges) {
    if (parent.has(e.source) && parent.has(e.target)) union(e.source, e.target)
  }
  const roots = new Set<string>()
  for (const n of g.nodes) roots.add(find(n.id))
  return roots.size
}

export function scoreGraph(g: Graph): QualityScores {
  const nodes = g.nodes.length
  const edges = g.edges.length
  // The giver is an NPC with role:'giver' (the dedicated 'Giver' label is legacy).
  const hasGiver = g.nodes.some((n) => kindOf(n) === 'Giver' || (kindOf(n) === 'NPC' && n.props?.role === 'giver'))
  const hasStep = g.nodes.some((n) => kindOf(n) === 'Step')
  const components = nodes === 0 ? 0 : componentCount(g)
  const connected = components === 1
  const sizeOk = nodes >= MIN_NODES && nodes <= MAX_NODES
  const flags = [hasGiver, hasStep, connected, sizeOk]
  const completeness = flags.filter(Boolean).length / flags.length
  return { nodes, edges, hasGiver, hasStep, components, connected, sizeOk, completeness }
}

/** Assign a tier from scores plus a validity verdict (from the validity module). */
export function tierOf(s: QualityScores, validityOk: boolean): Tier {
  if (!s.sizeOk || s.nodes === 0 || !s.hasStep || s.components === 0) return 'reject'
  if (s.connected && s.hasGiver && s.hasStep && validityOk) return 'gold'
  if (s.connected && s.hasStep) return 'silver'
  return 'bronze'
}
