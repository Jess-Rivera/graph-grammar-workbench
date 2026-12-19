import * as d3 from 'd3'
import {
  DEFAULT_FORCE,
  pullVector,
  type ForceParams,
  type GraphLayout,
  type LabelPulls,
  type LayoutLink,
  type LayoutHandlers,
  type LayoutNode,
} from './types.ts'

// ============================================================================
// ForceLayout , the original d3-force simulation behind the GraphLayout
// interface. Continuous + interactive: ticks every frame and responds to live
// dragging by pinning a node's fx/fy.
// ============================================================================

/** Even spacing is all-pairs, so it switches itself off past this size. */
const EVEN_MAX_NODES = 700
/** Overall pull of the even-spacing springs (the link force uses 0.5). */
const EVEN_STRENGTH = 0.6

export class ForceLayout implements GraphLayout {
  readonly kind = 'force' as const
  readonly interactive = true
  private sim: d3.Simulation<LayoutNode, undefined>
  private linkForce: d3.ForceLink<LayoutNode, LayoutLink>
  private nodes: LayoutNode[] = []
  /** Live force tuning (repulsion / link distance / collision). Seeded from the
   *  caller (so a layout swap inherits the current settings) and mutated by
   *  setForceParams. */
  private params: ForceParams
  /** Per-label pulls (label → side). A pulled node gets a steady push toward its
   *  side and drops the centring force on that axis, so the two don't fight. */
  private pulls: LabelPulls

  constructor(
    private h: LayoutHandlers,
    params?: Partial<ForceParams>,
    pulls?: LabelPulls,
  ) {
    this.params = { ...DEFAULT_FORCE, ...params }
    this.pulls = { ...pulls }
    this.cachePulls()
    this.linkForce = d3
      .forceLink<LayoutNode, LayoutLink>([])
      .id((d) => d.id)
      .distance((l) => this.linkLength(l))
      .strength(0.5)
    this.sim = d3
      .forceSimulation<LayoutNode>([])
      .force('link', this.linkForce)
      .force('charge', d3.forceManyBody<LayoutNode>().strength(this.params.charge).theta(0.9).distanceMax(400))
      .force('collide', d3.forceCollide<LayoutNode>(this.params.collideRadius))
      .force(
        'x',
        d3.forceX<LayoutNode>(0).strength((n) => (this.pullsX(n) ? 0 : 0.03)),
      )
      .force(
        'y',
        d3.forceY<LayoutNode>(0).strength((n) => (this.pullsY(n) ? 0 : 0.03)),
      )
      .force('pull', (alpha: number) => this.applyPull(alpha))
      .force('even', (alpha: number) => this.applyEven(alpha))
      .alphaDecay(0.025)
      .on('tick', () => this.h.onTick())
      .on('end', () => this.h.onEnd())
    this.sim.stop()
  }

  /** Per-node link count, rebuilt in setGraph. */
  private degree = new Map<string, number>()

  /** Dynamic link length: busy nodes need room for their neighbours, so a link
   *  grows with the combined degree of its ends. A plain corridor link (two
   *  degree-2 ends) keeps the base length; hub links stretch, leaf links shrink. */
  private linkLength(l: LayoutLink): number {
    const id = (e: LayoutLink['source']) => (typeof e === 'object' ? e.id : String(e))
    const sum = (this.degree.get(id(l.source)) ?? 1) + (this.degree.get(id(l.target)) ?? 1)
    const scale = Math.min(2.2, Math.max(0.7, 1 + 0.35 * (Math.sqrt(sum) - 2)))
    return this.params.linkDistance * scale
  }

  private buildDegrees() {
    this.degree.clear()
    for (const l of this.links) {
      for (const e of [l.source, l.target]) {
        const k = typeof e === 'object' ? e.id : String(e)
        this.degree.set(k, (this.degree.get(k) ?? 0) + 1)
      }
    }
  }

  /** Even spacing: when on, every pair of connected nodes is pulled toward a
   *  screen distance of (steps between them) x linkDistance, so a long corridor
   *  stretches out instead of bunching up. Pairs and their step counts are found
   *  once per graph change (breadth-first from every node), not per tick. */
  private even = false
  private evenPairs: Array<{ a: LayoutNode; b: LayoutNode; d: number }> = []
  private links: LayoutLink[] = []

  setEvenSpacing(on: boolean) {
    if (on === this.even) return
    this.even = on
    this.buildEvenPairs()
    this.sim.alpha(Math.max(this.sim.alpha(), 0.5)).restart()
  }

  private buildEvenPairs() {
    this.evenPairs = []
    const n = this.nodes.length
    if (!this.even || n > EVEN_MAX_NODES) return
    const at = new Map(this.nodes.map((node, i) => [node.id, i]))
    const adj: number[][] = this.nodes.map(() => [])
    for (const l of this.links) {
      const s = at.get(typeof l.source === 'object' ? l.source.id : String(l.source))
      const t = at.get(typeof l.target === 'object' ? l.target.id : String(l.target))
      if (s === undefined || t === undefined || s === t) continue
      adj[s].push(t)
      adj[t].push(s)
    }
    const dist = new Int32Array(n)
    const queue = new Int32Array(n)
    for (let i = 0; i < n; i++) {
      dist.fill(-1)
      dist[i] = 0
      let head = 0
      let tail = 0
      queue[tail++] = i
      while (head < tail) {
        const c = queue[head++]
        for (const nb of adj[c]) {
          if (dist[nb] !== -1) continue
          dist[nb] = dist[c] + 1
          queue[tail++] = nb
        }
      }
      // Linked pairs (d = 1) are already held by the link force.
      for (let j = i + 1; j < n; j++)
        if (dist[j] > 1) this.evenPairs.push({ a: this.nodes[i], b: this.nodes[j], d: dist[j] })
    }
  }

  /** Stress-style spring per pair, weighted 1/d^2 so near neighbours matter most
   *  and far pairs only shape the whole. */
  private applyEven(alpha: number) {
    if (!this.even || this.evenPairs.length === 0) return
    const L = this.params.linkDistance
    for (const { a, b, d } of this.evenPairs) {
      const dx = (b.x ?? 0) + (b.vx ?? 0) - (a.x ?? 0) - (a.vx ?? 0)
      const dy = (b.y ?? 0) + (b.vy ?? 0) - (a.y ?? 0) - (a.vy ?? 0)
      const len = Math.hypot(dx, dy) || 1e-6
      const k = (((len - d * L) / len) * alpha * EVEN_STRENGTH) / (d * d)
      const fx = dx * k * 0.5
      const fy = dy * k * 0.5
      b.vx = (b.vx ?? 0) - fx
      b.vy = (b.vy ?? 0) - fy
      a.vx = (a.vx ?? 0) + fx
      a.vy = (a.vy ?? 0) + fy
    }
  }

  /** Pull vectors per label, cached so the tick loop does no trig. */
  private pullVecs = new Map<string, { x: number; y: number }>()

  private pullsX(n: LayoutNode): boolean {
    return (this.pullVecs.get(n.label)?.x ?? 0) !== 0
  }

  private pullsY(n: LayoutNode): boolean {
    return (this.pullVecs.get(n.label)?.y ?? 0) !== 0
  }

  /** The pull force: a constant push (scaled by alpha like every d3 force) on
   *  each node whose label has an angle. Constant rather than spring-like, so
   *  it works the same however big the graph is. */
  private applyPull(alpha: number) {
    const k = this.params.pull * alpha
    if (k === 0 || this.pullVecs.size === 0) return
    for (const n of this.nodes) {
      const v = this.pullVecs.get(n.label)
      if (!v) continue
      n.vx = (n.vx ?? 0) + v.x * k
      n.vy = (n.vy ?? 0) + v.y * k
    }
  }

  private cachePulls() {
    this.pullVecs = new Map(Object.entries(this.pulls).map(([l, deg]) => [l, pullVector(deg)]))
  }

  setLabelPulls(pulls: LabelPulls) {
    this.pulls = { ...pulls }
    this.cachePulls()
    // Re-evaluate the per-node centring strengths for the new pull set.
    const fx = this.sim.force('x') as d3.ForceX<LayoutNode> | undefined
    fx?.strength((n) => (this.pullsX(n) ? 0 : 0.03))
    const fy = this.sim.force('y') as d3.ForceY<LayoutNode> | undefined
    fy?.strength((n) => (this.pullsY(n) ? 0 : 0.03))
    this.sim.alpha(Math.max(this.sim.alpha(), 0.3)).restart()
  }

  getForceParams(): ForceParams {
    return { ...this.params }
  }

  /**
   * Retune the simulation's forces in place and re-energise it so the change is
   * visible. The headline use is dialling up repulsion (a more-negative `charge`)
   * to spread out a dense diagram.
   */
  setForceParams(p: Partial<ForceParams>) {
    this.params = { ...this.params, ...p }
    this.linkForce.distance((l) => this.linkLength(l))
    const charge = this.sim.force('charge') as d3.ForceManyBody<LayoutNode> | undefined
    charge?.strength(this.params.charge)
    // Collision may have been dropped for very large graphs (see setGraph); only
    // retune it if it's currently installed.
    const collide = this.sim.force('collide') as d3.ForceCollide<LayoutNode> | undefined
    collide?.radius(this.params.collideRadius)
    // Nudge alpha up (never down) so an idle layout actually re-settles around the
    // new forces without yanking a still-warm one.
    this.sim.alpha(Math.max(this.sim.alpha(), 0.3)).restart()
  }

  setGraph(nodes: LayoutNode[], links: LayoutLink[]) {
    this.nodes = nodes
    this.links = links
    this.buildDegrees()
    this.sim.nodes(nodes)
    this.linkForce.links(links)
    this.buildEvenPairs()
    // Scale cost to size: big graphs settle fast and drop collision so the page
    // reaches idle quickly instead of churning.
    const n = nodes.length
    this.sim.alphaDecay(n > 4000 ? 0.08 : 0.0228)
    const hasCollide = !!this.sim.force('collide')
    if (n > 8000 && hasCollide) this.sim.force('collide', null)
    else if (n <= 8000 && !hasCollide) this.sim.force('collide', d3.forceCollide<LayoutNode>(this.params.collideRadius))
  }

  run(structural: boolean) {
    if (structural) this.sim.alpha(this.nodes.length > 4000 ? 0.12 : 0.6).restart()
  }

  reheat() {
    this.sim.alpha(0.9).restart()
  }

  wake() {
    if (this.nodes.length < 2000) this.sim.alpha(0.3).restart()
  }

  stop() {
    this.sim.stop()
  }

  dragStart(n: LayoutNode) {
    n.fx = n.x
    n.fy = n.y
    this.sim.alphaTarget(0.2).restart()
  }

  dragMove(n: LayoutNode, x: number, y: number) {
    n.fx = x
    n.fy = y
  }

  dragEnd(n: LayoutNode, pin: boolean) {
    if (!pin) {
      n.fx = null
      n.fy = null
    }
    this.sim.alphaTarget(0)
  }

  destroy() {
    this.sim.on('tick', null).on('end', null)
    this.sim.stop()
  }
}
