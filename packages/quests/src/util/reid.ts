import type { Graph } from 'graph-grammar'

// ============================================================================
// Deterministic re-identification. The engine's `uid()` mixes Date.now() +
// Math.random(), so node ids are NOT reproducible across runs — but a *seeded*
// engine run adds nodes in a deterministic ORDER (Map insertion order, surfaced
// by toGraph()). Re-iding by array position therefore yields run-stable ids
// (n0, n1, …), so corpus files diff cleanly. Hashing stays id-independent
// regardless (see util/wl.ts), but stable ids keep artifacts readable.
// ============================================================================

export function reidGraph(g: Graph): Graph {
  const idMap = new Map<string, string>()
  const nodes = g.nodes.map((n, i) => {
    const id = `n${i}`
    idMap.set(n.id, id)
    return { ...n, id }
  })
  const edges = g.edges
    .filter((e) => idMap.has(e.source) && idMap.has(e.target))
    .map((e, i) => ({
      ...e,
      id: `e${i}`,
      source: idMap.get(e.source) as string,
      target: idMap.get(e.target) as string,
    }))
  return { nodes, edges }
}
