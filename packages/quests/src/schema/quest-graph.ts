import { z } from 'zod'
import { GraphSchema, type Graph } from 'graph-grammar'
import { nodeKindOf, edgeKindOf } from './vocab.ts'

// ============================================================================
// The canonical quest-graph form: an engine `Graph` whose nodes/edges carry a
// canonical `kind` in `props` (original label preserved as `srcLabel`). Because
// the kinds ride in `props`, the graph stays a perfectly valid engine `Graph`
// and round-trips through exportGraph/parseGraph and the React workbench
// untouched (the engine passes unknown props through — see types.ts).
// ============================================================================

/** Stamp canonical `kind` (+ original `srcLabel`) onto every node and edge. Pure. */
export function canonicalize(g: Graph): Graph {
  return {
    nodes: g.nodes.map((n) => ({
      ...n,
      props: { ...n.props, kind: nodeKindOf(n.label), srcLabel: n.label },
    })),
    edges: g.edges.map((e) => ({
      ...e,
      props: { ...e.props, kind: edgeKindOf(e.label), srcLabel: e.label },
    })),
  }
}

/**
 * A quest graph is a valid engine graph that additionally has at least one
 * narrative beat. We refine the engine's own `GraphSchema` rather than restate
 * it. (Kept lenient for M1: a `Giver`/source is desirable but scored, not required
 * here — the example corpora vary.)
 */
export const QuestGraphSchema = GraphSchema.refine(
  (g) => g.nodes.some((n) => n.props?.kind === 'Step' || nodeKindOf(n.label) === 'Step'),
  { message: 'quest graph has no Step/beat node' },
)

export type QuestGraph = z.infer<typeof QuestGraphSchema>
