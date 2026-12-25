import type { GEdge, GNode, Graph, Props, RNG } from 'graph-grammar'

// ============================================================================
// The helpers a Generate or Populate script gets as `helpers`. They are made
// fresh for each run around that run's graph and rng, so the same graph and seed
// give the same result. Scripts destructure what they use:
//
//   const { node, cells, at, addNode, addLink, pick } = helpers
//
// Script-specific code (floods, noise, walks) stays in the scripts.
// ============================================================================

/** The id prefixes for nodes and links a script adds: 'gn'/'ge' for generate, 'pn'/'pe' for populate. */
export interface IdPrefix {
  node: string
  link: string
}

/**
 * What `helpers` holds. N and L let a script's own JSDoc Node and Link types (whose props are
 * `any`) flow through: `@param {import('…/scriptHelpers.ts').ScriptHelpers<Node, Link>} input.helpers`.
 */
export interface ScriptHelpers<N = GNode, L = GEdge> {
  // ---- find ----
  /** The node with this id, or undefined. */
  node(id: string): N | undefined
  /** Every node where fn(n) is true; every node when there is no fn. */
  cells(fn?: (n: N) => boolean): N[]
  /** The node at a grid cell, or undefined. Do not move a node by changing its gx or gy: at() would lose it. */
  at(gx: number, gy: number): N | undefined

  // ---- neighbours and links ----
  /** Every link that touches n. */
  links(n: N): L[]
  /** The nodes linked to n, each once. */
  neighbours(n: N): N[]
  /** The link between a and b in either direction, or undefined. */
  linkBetween(a: N, b: N): L | undefined

  // ---- read ----
  /** True when a value is set (not undefined or null), like exists() in rule text. */
  exists(v: unknown): boolean
  /** One piece of info from a node: its id, label, or any prop. */
  get(n: N, name: string): unknown
  /** Several pieces of info from a node, in the order you ask. */
  getAll(n: N, names: string[]): unknown[]

  // ---- random (all use the run's rng) ----
  /** A whole number from lo to hi, both ends included. Reversed ends are swapped. */
  randInt(lo: number, hi: number): number
  /** A number from lo to hi. */
  randFloat(lo: number, hi: number): number
  /** True with odds p, from 0 to 1. */
  chance(p: number): boolean
  /** One of the values, picked by weight: pick([6, 1], ['encounter', 'puzzle']). */
  pick<T>(weights: number[], values: T[]): T
  /** A shuffled copy of arr. */
  shuffle<T>(arr: T[]): T[]

  // ---- path ----
  /**
   * The shortest route from a to b as a list of nodes, a and b included, or null when there is
   * none. Ignores link direction. With `through`, every node in between must have that label.
   */
  path(a: N, b: N, through?: string): N[] | null
  /** Links walked from a to b, or null when there is no route. Same options as path(). */
  dist(a: N, b: N, through?: string): number | null

  // ---- change ----
  // To relabel a node or set a prop, assign it: n.label = 'field', n.props.role = 'puzzle'.
  /** Add a node and return it. It gets a new id. */
  addNode(label: string, props?: Record<string, unknown>): N
  /** Remove a node and every link that touches it. */
  removeNode(n: N): void
  /** Add a link from a to b and return it. Undirected unless `directed`. */
  addLink(a: N, b: N, label?: string, directed?: boolean): L
  /** Remove a link. */
  removeLink(l: L): void
}

const cellKeyOf = (gx: unknown, gy: unknown) => `${gx},${gy}`

/** Remove every item of arr where fn is true, in place. */
function removeWhere<T>(arr: T[], fn: (item: T) => boolean) {
  for (let i = arr.length - 1; i >= 0; i--) if (fn(arr[i])) arr.splice(i, 1)
}

/** Build the helpers for one run. They read and change `graph` in place and draw from `rng`. */
export function makeScriptHelpers(graph: Graph, rng: RNG, prefix: IdPrefix): ScriptHelpers {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]))
  const byCell = new Map(graph.nodes.map((n) => [cellKeyOf(n.props.gx, n.props.gy), n]))

  const links = (n: GNode) => graph.edges.filter((e) => e.source === n.id || e.target === n.id)

  const path = (a: GNode, b: GNode, through?: string): GNode[] | null => {
    const adj = new Map<string, string[]>()
    const join = (from: string, to: string) => {
      const list = adj.get(from)
      if (list) list.push(to)
      else adj.set(from, [to])
    }
    for (const e of graph.edges) {
      join(e.source, e.target)
      join(e.target, e.source)
    }
    const prev = new Map<string, string | null>([[a.id, null]])
    const queue = [a.id]
    for (let i = 0; i < queue.length && !prev.has(b.id); i++) {
      for (const next of adj.get(queue[i]) ?? []) {
        const m = byId.get(next)
        if (!m || prev.has(next)) continue
        if (through !== undefined && next !== b.id && m.label !== through) continue
        prev.set(next, queue[i])
        queue.push(next)
      }
    }
    if (!prev.has(b.id)) return null
    const route: GNode[] = []
    let id: string | null = b.id
    while (id !== null) {
      const m = byId.get(id)
      if (m) route.unshift(m)
      id = prev.get(id) ?? null
    }
    return route
  }

  const usedIds = new Set([...graph.nodes.map((n) => n.id), ...graph.edges.map((e) => e.id)])
  let idCount = 0
  const freshId = (p: string) => {
    let id = ''
    do {
      id = `${p}${++idCount}`
    } while (usedIds.has(id))
    usedIds.add(id)
    return id
  }

  const get = (n: GNode, name: string): unknown => (name === 'id' || name === 'label' ? n[name] : n.props[name])

  return {
    node: (id) => byId.get(id),
    cells: (fn = () => true) => graph.nodes.filter(fn),
    at: (gx, gy) => byCell.get(cellKeyOf(gx, gy)),

    links,
    neighbours: (n) => {
      const ids = new Set(links(n).map((e) => (e.source === n.id ? e.target : e.source)))
      const out: GNode[] = []
      for (const id of ids) {
        const m = byId.get(id)
        if (m) out.push(m)
      }
      return out
    },
    linkBetween: (a, b) =>
      graph.edges.find((e) => (e.source === a.id && e.target === b.id) || (e.source === b.id && e.target === a.id)),

    exists: (v) => v !== undefined && v !== null,
    get,
    getAll: (n, names) => names.map((name) => get(n, name)),

    randInt: (lo, hi) => (lo <= hi ? rng.int(lo, hi) : rng.int(hi, lo)),
    randFloat: (lo, hi) => rng.float(Math.min(lo, hi), Math.max(lo, hi)),
    chance: (p) => rng.next() < p,
    pick: (weights, values) => {
      if (weights.length !== values.length)
        throw new Error(`pick: ${weights.length} weights for ${values.length} values`)
      const total = weights.reduce((a, b) => a + b, 0)
      if (!(total > 0)) throw new Error('pick: the weights add up to 0')
      let r = rng.next() * total
      for (let i = 0; i < values.length; i++) {
        r -= weights[i]
        if (r < 0) return values[i]
      }
      return values[values.length - 1]
    },
    shuffle: (arr) => {
      const out = [...arr]
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(rng.next() * (i + 1))
        ;[out[i], out[j]] = [out[j], out[i]]
      }
      return out
    },

    path,
    dist: (a, b, through) => {
      const route = path(a, b, through)
      return route ? route.length - 1 : null
    },

    addNode: (label, props = {}) => {
      const n: GNode = { id: freshId(prefix.node), label, props: { ...props } as Props }
      graph.nodes.push(n)
      byId.set(n.id, n)
      byCell.set(cellKeyOf(n.props.gx, n.props.gy), n)
      return n
    },
    removeNode: (n) => {
      removeWhere(graph.edges, (e) => e.source === n.id || e.target === n.id)
      removeWhere(graph.nodes, (m) => m.id === n.id)
      byId.delete(n.id)
      const key = cellKeyOf(n.props.gx, n.props.gy)
      if (byCell.get(key) === n) byCell.delete(key)
    },
    addLink: (a, b, label = '', directed = false) => {
      const e: GEdge = { id: freshId(prefix.link), source: a.id, target: b.id, label, directed, props: {} }
      graph.edges.push(e)
      return e
    },
    removeLink: (l) => removeWhere(graph.edges, (e) => e.id === l.id),
  }
}
