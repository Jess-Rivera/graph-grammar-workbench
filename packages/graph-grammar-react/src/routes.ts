import type { Graph } from 'graph-grammar'

/** A shortest route through the host graph: its nodes in order, the links it
 *  walks, and its length in steps (links). */
export interface Route {
  nodes: string[]
  edges: string[]
  steps: number
}

/**
 * Fewest-steps route from any node in `from` to any node in `to`, walking links
 * in either direction (a map link can be walked both ways). Breadth-first, so
 * ties go to whichever route the search reaches first. Returns null when no `to`
 * node can be reached; a node in both sets gives a 0-step route.
 */
export function shortestRoute(graph: Graph, from: Iterable<string>, to: Iterable<string>): Route | null {
  const goal = new Set(to)
  if (goal.size === 0) return null
  const adj = new Map<string, Array<{ node: string; edge: string }>>()
  const link = (a: string, b: string, edge: string) => {
    let list = adj.get(a)
    if (!list) adj.set(a, (list = []))
    list.push({ node: b, edge })
  }
  for (const e of graph.edges) {
    link(e.source, e.target, e.id)
    if (e.source !== e.target) link(e.target, e.source, e.id)
  }

  const prev = new Map<string, { node: string; edge: string } | null>()
  const queue: string[] = []
  for (const id of from) {
    if (prev.has(id)) continue
    prev.set(id, null)
    queue.push(id)
  }
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i]
    if (goal.has(cur)) {
      const nodes = [cur]
      const edges: string[] = []
      for (let p = prev.get(cur); p; p = prev.get(p.node)) {
        nodes.push(p.node)
        edges.push(p.edge)
      }
      nodes.reverse()
      edges.reverse()
      return { nodes, edges, steps: edges.length }
    }
    for (const nb of adj.get(cur) ?? []) {
      if (prev.has(nb.node)) continue
      prev.set(nb.node, { node: cur, edge: nb.edge })
      queue.push(nb.node)
    }
  }
  return null
}

/** Ids of the nodes carrying `label`. */
export function nodesLabelled(graph: Graph, label: string): string[] {
  return graph.nodes.filter((n) => n.label === label).map((n) => n.id)
}
