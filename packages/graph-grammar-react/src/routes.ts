import type { Graph } from 'graph-grammar'

/** A shortest route through the host graph: its nodes in order, the links it
 *  walks, and its length in steps (links). */
export interface Route {
  nodes: string[]
  edges: string[]
  steps: number
}

/** Limits on which links and nodes a route may use. */
export interface RouteOptions {
  /** Walk only links that carry a label (map routes), skipping unlabelled grid links. */
  labelledLinksOnly?: boolean
  /** Never step onto nodes with this label (case ignored), e.g. 'base'. */
  avoidNodeLabel?: string
}

/**
 * Fewest-steps route from any node in `from` to any node in `to`, walking links
 * in either direction (a map link can be walked both ways). Breadth-first, so
 * ties go to whichever route the search reaches first. Returns null when no `to`
 * node can be reached; a node in both sets gives a 0-step route.
 */
export function shortestRoute(
  graph: Graph,
  from: Iterable<string>,
  to: Iterable<string>,
  opts: RouteOptions = {},
): Route | null {
  const goal = new Set(to)
  if (goal.size === 0) return null
  const avoid = opts.avoidNodeLabel?.toLowerCase()
  const avoided = new Set(
    avoid === undefined ? [] : graph.nodes.filter((n) => n.label.toLowerCase() === avoid).map((n) => n.id),
  )
  const adj = new Map<string, Array<{ node: string; edge: string }>>()
  const link = (a: string, b: string, edge: string) => {
    let list = adj.get(a)
    if (!list) adj.set(a, (list = []))
    list.push({ node: b, edge })
  }
  for (const e of graph.edges) {
    if (opts.labelledLinksOnly && !e.label) continue
    if (avoided.has(e.source) || avoided.has(e.target)) continue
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

/**
 * Route through `stops` in order: the shortest leg from the 1st to the 2nd, then
 * the 2nd to the 3rd, and so on, joined into one route. Steps add up across
 * legs, so a link walked twice counts twice. Null when any leg is cut off.
 */
export function chainRoute(graph: Graph, stops: string[], opts: RouteOptions = {}): Route | null {
  if (stops.length === 0) return null
  const nodes = [stops[0]]
  const edges: string[] = []
  for (let i = 1; i < stops.length; i++) {
    const leg = shortestRoute(graph, [stops[i - 1]], [stops[i]], opts)
    if (!leg) return null
    nodes.push(...leg.nodes.slice(1))
    edges.push(...leg.edges)
  }
  return { nodes, edges, steps: edges.length }
}

/** Walk the map's routes only: labelled links, never the base grid. */
export const MAP_ROUTES: RouteOptions = { labelledLinksOnly: true, avoidNodeLabel: 'base' }

/** Fewest steps from any Start to any Gym along the map's routes, or null when
 *  either is missing or cut off. */
export function startToGym(graph: Graph): Route | null {
  const starts = nodesLabelled(graph, 'Start')
  const gyms = nodesLabelled(graph, 'Gym')
  return starts.length && gyms.length ? shortestRoute(graph, starts, gyms, MAP_ROUTES) : null
}

/** Ids of the nodes carrying `label`, ignoring case ('gym' matches 'Gym'). */
export function nodesLabelled(graph: Graph, label: string): string[] {
  const want = label.toLowerCase()
  return graph.nodes.filter((n) => n.label.toLowerCase() === want).map((n) => n.id)
}
