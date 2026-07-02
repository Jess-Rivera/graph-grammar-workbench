import type { Graph } from 'graph-grammar'

// ============================================================================
// Largest weakly-connected component. Several generators (notably quest.ts)
// leave unused world facts (un-killed Foes, un-fetched Items, unvisited Areas)
// as isolated nodes once the frontier is stripped. For learning quest STRUCTURE
// those are noise — we keep the main connected quest and drop the stragglers.
// (This is the one place we drop nodes beyond control scaffolding; it is a
// deliberate structural-normalization choice, not part of stripScaffolding.)
// ============================================================================

export function largestComponent(g: Graph): Graph {
  if (g.nodes.length === 0) return g

  const parent = new Map<string, string>()
  for (const n of g.nodes) parent.set(n.id, n.id)
  const find = (x: string): string => {
    let r = x
    while (parent.get(r) !== r) r = parent.get(r) as string
    let c = x
    while (parent.get(c) !== r) {
      const nxt = parent.get(c) as string
      parent.set(c, r)
      c = nxt
    }
    return r
  }
  for (const e of g.edges) {
    if (!parent.has(e.source) || !parent.has(e.target)) continue
    const ra = find(e.source)
    const rb = find(e.target)
    if (ra !== rb) parent.set(ra, rb)
  }

  const size = new Map<string, number>()
  for (const n of g.nodes) {
    const r = find(n.id)
    size.set(r, (size.get(r) ?? 0) + 1)
  }
  let best = ''
  let bestN = -1
  for (const [root, n] of size) {
    if (n > bestN) {
      bestN = n
      best = root
    }
  }

  const keep = new Set(g.nodes.filter((n) => find(n.id) === best).map((n) => n.id))
  return {
    nodes: g.nodes.filter((n) => keep.has(n.id)),
    edges: g.edges.filter((e) => keep.has(e.source) && keep.has(e.target)),
  }
}

/**
 * Split a graph into one subgraph per weakly-connected component — i.e. one graph
 * per quest when a host graph bundles several disconnected quests (e.g. the
 * stacked Fallout chains). Components are returned largest-first.
 */
export function splitByComponents(g: Graph): Graph[] {
  if (g.nodes.length === 0) return []

  const parent = new Map<string, string>()
  for (const n of g.nodes) parent.set(n.id, n.id)
  const find = (x: string): string => {
    let r = x
    while (parent.get(r) !== r) r = parent.get(r) as string
    let c = x
    while (parent.get(c) !== r) {
      const nxt = parent.get(c) as string
      parent.set(c, r)
      c = nxt
    }
    return r
  }
  for (const e of g.edges) {
    if (!parent.has(e.source) || !parent.has(e.target)) continue
    const ra = find(e.source)
    const rb = find(e.target)
    if (ra !== rb) parent.set(ra, rb)
  }

  const groups = new Map<string, Graph>()
  for (const n of g.nodes) {
    const r = find(n.id)
    let sub = groups.get(r)
    if (!sub) groups.set(r, (sub = { nodes: [], edges: [] }))
    sub.nodes.push(n)
  }
  for (const e of g.edges) {
    const sub = groups.get(find(e.source))
    if (sub && find(e.source) === find(e.target)) sub.edges.push(e)
  }

  return [...groups.values()].sort((a, b) => b.nodes.length - a.nodes.length)
}
