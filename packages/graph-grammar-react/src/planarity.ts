import type { Graph } from 'graph-grammar'

// ============================================================================
// Planarity: can the map be drawn flat with no two links crossing?
//
// The left-right (LR) planarity test of de Fraysseix and Rosenstiehl, in the
// form given by Brandes ("The Left-Right Planarity Test", 2009) and used by
// NetworkX's check_planarity. Linear time. Only the yes/no answer is computed,
// not an embedding. Link direction, repeated links and self-links do not change
// planarity, so the graph is read as simple and undirected.
// ============================================================================

type Edge = number // oriented edge v -> w, encoded as v * n + w

interface Interval {
  low: Edge | null
  high: Edge | null
}

interface ConflictPair {
  left: Interval
  right: Interval
}

const emptyInterval = (): Interval => ({ low: null, high: null })
const isEmpty = (i: Interval) => i.low === null && i.high === null

/** True when the graph can be drawn in the plane without crossings. */
export function isPlanar(graph: Graph): boolean {
  const at = new Map<string, number>()
  graph.nodes.forEach((node, i) => at.set(node.id, i))
  const n = graph.nodes.length
  const adj: number[][] = graph.nodes.map(() => [])
  const seenPair = new Set<number>()
  let m = 0
  for (const e of graph.edges) {
    const a = at.get(e.source)
    const b = at.get(e.target)
    if (a === undefined || b === undefined || a === b) continue
    const key = Math.min(a, b) * n + Math.max(a, b)
    if (seenPair.has(key)) continue
    seenPair.add(key)
    adj[a].push(b)
    adj[b].push(a)
    m++
  }
  // Euler: a simple planar graph with n > 2 nodes has at most 3n - 6 links.
  if (n > 2 && m > 3 * n - 6) return false
  return new LRPlanarity(n, adj).run()
}

class LRPlanarity {
  private n: number
  private adj: number[][]
  private height: Array<number | null>
  private parentEdge: Array<Edge | null>
  private oriented = new Set<number>() // unordered pairs already given a direction
  private out: Edge[][] // oriented out-edges per node
  private lowpt = new Map<Edge, number>()
  private lowpt2 = new Map<Edge, number>()
  private nesting = new Map<Edge, number>()
  private ref = new Map<Edge, Edge | null>()
  private lowptEdge = new Map<Edge, Edge>()
  private stackBottom = new Map<Edge, ConflictPair | null>()
  private S: ConflictPair[] = []
  private roots: number[] = []

  constructor(n: number, adj: number[][]) {
    this.n = n
    this.adj = adj
    this.height = new Array<number | null>(n).fill(null)
    this.parentEdge = new Array<Edge | null>(n).fill(null)
    this.out = adj.map(() => [])
  }

  run(): boolean {
    for (let v = 0; v < this.n; v++) {
      if (this.height[v] !== null) continue
      this.height[v] = 0
      this.roots.push(v)
      this.orient(v)
    }
    for (const list of this.out) list.sort((a, b) => this.nesting.get(a)! - this.nesting.get(b)!)
    for (const r of this.roots) if (!this.test(r)) return false
    return true
  }

  private head(e: Edge): number {
    return e % this.n
  }

  private tail(e: Edge): number {
    return Math.floor(e / this.n)
  }

  private lp(e: Edge | null): number {
    return e === null ? 0 : this.lowpt.get(e)!
  }

  /** Phase 1: DFS orientation, lowpoints and nesting depths. */
  private orient(v: number) {
    const e = this.parentEdge[v]
    const hv = this.height[v]!
    for (const w of this.adj[v]) {
      const pair = Math.min(v, w) * this.n + Math.max(v, w)
      if (this.oriented.has(pair)) continue
      this.oriented.add(pair)
      const vw = v * this.n + w
      this.out[v].push(vw)
      this.lowpt.set(vw, hv)
      this.lowpt2.set(vw, hv)
      if (this.height[w] === null) {
        // tree edge
        this.parentEdge[w] = vw
        this.height[w] = hv + 1
        this.orient(w)
      } else {
        // back edge
        this.lowpt.set(vw, this.height[w]!)
      }
      let depth = 2 * this.lowpt.get(vw)!
      if (this.lowpt2.get(vw)! < hv) depth += 1 // chordal
      this.nesting.set(vw, depth)
      if (e !== null) {
        const lv = this.lowpt.get(vw)!
        const le = this.lowpt.get(e)!
        if (lv < le) {
          this.lowpt2.set(e, Math.min(le, this.lowpt2.get(vw)!))
          this.lowpt.set(e, lv)
        } else if (lv > le) {
          this.lowpt2.set(e, Math.min(this.lowpt2.get(e)!, lv))
        } else {
          this.lowpt2.set(e, Math.min(this.lowpt2.get(e)!, this.lowpt2.get(vw)!))
        }
      }
    }
  }

  private top(): ConflictPair | null {
    return this.S.length ? this.S[this.S.length - 1] : null
  }

  private conflicting(i: Interval, b: Edge): boolean {
    return !isEmpty(i) && this.lp(i.high) > this.lowpt.get(b)!
  }

  private lowest(p: ConflictPair): number {
    if (isEmpty(p.left)) return this.lp(p.right.low)
    if (isEmpty(p.right)) return this.lp(p.left.low)
    return Math.min(this.lp(p.left.low), this.lp(p.right.low))
  }

  /** Phase 2: DFS testing with the conflict-pair stack. */
  private test(v: number): boolean {
    const e = this.parentEdge[v]
    const outs = this.out[v]
    for (let i = 0; i < outs.length; i++) {
      const ei = outs[i]
      const w = this.head(ei)
      this.stackBottom.set(ei, this.top())
      if (ei === this.parentEdge[w]) {
        if (!this.test(w)) return false
      } else {
        this.lowptEdge.set(ei, ei)
        this.S.push({ left: emptyInterval(), right: { low: ei, high: ei } })
      }
      if (this.lowpt.get(ei)! < this.height[v]!) {
        if (i === 0) {
          if (e !== null) this.lowptEdge.set(e, this.lowptEdge.get(ei)!)
        } else if (e !== null && !this.addConstraints(ei, e)) {
          return false
        }
      }
    }
    if (e !== null) this.removeBackEdges(e)
    return true
  }

  private addConstraints(ei: Edge, e: Edge): boolean {
    const P: ConflictPair = { left: emptyInterval(), right: emptyInterval() }
    // merge return edges of ei into P.right
    do {
      const Q = this.S.pop()!
      if (!isEmpty(Q.left)) [Q.left, Q.right] = [Q.right, Q.left]
      if (!isEmpty(Q.left)) return false
      if (this.lp(Q.right.low) > this.lowpt.get(e)!) {
        if (isEmpty(P.right)) P.right = { ...Q.right }
        else this.ref.set(P.right.low!, Q.right.high)
        P.right.low = Q.right.low
      } else {
        this.ref.set(Q.right.low!, this.lowptEdge.get(e)!)
      }
    } while (this.top() !== this.stackBottom.get(ei))
    // merge conflicting return edges of earlier siblings into P.left
    for (;;) {
      const T = this.top()
      if (!T) break
      if (!(this.conflicting(T.left, ei) || this.conflicting(T.right, ei))) break
      const Q = this.S.pop()!
      if (this.conflicting(Q.right, ei)) [Q.left, Q.right] = [Q.right, Q.left]
      if (this.conflicting(Q.right, ei)) return false
      if (P.right.low !== null) this.ref.set(P.right.low, Q.right.high)
      if (Q.right.low !== null) P.right.low = Q.right.low
      if (isEmpty(P.left)) P.left = { ...Q.left }
      else if (P.left.low !== null) this.ref.set(P.left.low, Q.left.high)
      P.left.low = Q.left.low
    }
    if (!(isEmpty(P.left) && isEmpty(P.right))) this.S.push(P)
    return true
  }

  private removeBackEdges(e: Edge) {
    const u = this.tail(e)
    const hu = this.height[u]!
    while (this.S.length && this.lowest(this.top()!) === hu) this.S.pop()
    if (this.S.length) {
      const P = this.S.pop()!
      while (P.left.high !== null && this.head(P.left.high) === u) P.left.high = this.ref.get(P.left.high) ?? null
      if (P.left.high === null && P.left.low !== null) {
        this.ref.set(P.left.low, P.right.low)
        P.left.low = null
      }
      while (P.right.high !== null && this.head(P.right.high) === u) P.right.high = this.ref.get(P.right.high) ?? null
      if (P.right.high === null && P.right.low !== null) {
        this.ref.set(P.right.low, P.left.low)
        P.right.low = null
      }
      this.S.push(P)
    }
    if (this.lowpt.get(e)! < hu && this.S.length) {
      const T = this.top()!
      const hl = T.left.high
      const hr = T.right.high
      this.ref.set(e, hl !== null && (hr === null || this.lp(hl) > this.lp(hr)) ? hl : hr)
    }
  }
}
