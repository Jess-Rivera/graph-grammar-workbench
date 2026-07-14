// Off-screen force-layout baking. The live canvas sim ticks on its own clock and
// gets re-heated by every rewrite, which reads as constant bouncing in a render.
// Instead we run the SAME d3-force physics (tuning mirrored from the editor's
// ForceLayout in graph-grammar-react/src/layout/force.ts) to convergence after
// every engine step, producing one settled "keyframe" per step. The scene then
// tweens node positions between consecutive keyframes on the video clock — the
// organic force-directed look, but smooth, stable and fully deterministic.
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY } from 'd3-force'
import type { Graph } from 'graph-grammar'

export interface XY {
  x: number
  y: number
}

export interface Keyframe {
  /** Settled position per node id, centred on the centroid. */
  positions: Map<string, XY>
  /** Seed position of nodes born in THIS keyframe — the tween origin, so new
   *  nodes glide out of their parent instead of teleporting in. */
  births: Map<string, XY>
}

interface SimNode {
  id: string
  x?: number
  y?: number
}

// Mirrors ForceLayout's tuning so baked frames look like the live editor.
const CHARGE = -120
const LINK_DISTANCE = 60
const COLLIDE_RADIUS = 18
/** d3's default alpha schedule reaches alphaMin in ~300 ticks — fully settled. */
const SETTLE_TICKS = 300

/**
 * Deterministic per-node angle from its INDEX in the graph's node list. Engine
 * node ids are random per process, so anything keyed on id would bake different
 * equilibria in every render chunk (each chunk cold-replays the scene in a fresh
 * page). Insertion order, by contrast, is fully deterministic — the engine's
 * rewrite RNG is seeded (Mulberry32). Golden-angle spacing keeps seeds spread.
 */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))
const indexAngle = (i: number): number => i * GOLDEN_ANGLE

export function bakeKeyframe(graph: Graph, prev: Keyframe | null): Keyframe {
  const births = new Map<string, XY>()
  const byId = new Map<string, SimNode>()
  const nodes: SimNode[] = graph.nodes.map((n) => {
    const sn: SimNode = { id: n.id, ...(prev?.positions.get(n.id) ?? {}) }
    byId.set(n.id, sn)
    return sn
  })

  // Seed newborns near an already-positioned neighbour (they emerge from their
  // parent), falling back to a deterministic ring around the origin.
  for (const [i, n] of nodes.entries()) {
    if (n.x != null) continue
    const a = indexAngle(i)
    let sx = Math.cos(a) * 40
    let sy = Math.sin(a) * 40
    for (const e of graph.edges) {
      const other = e.source === n.id ? byId.get(e.target) : e.target === n.id ? byId.get(e.source) : undefined
      if (other?.x != null && other.y != null) {
        sx = other.x + Math.cos(a) * 24
        sy = other.y + Math.sin(a) * 24
        break
      }
    }
    n.x = sx
    n.y = sy
    births.set(n.id, { x: sx, y: sy })
  }

  const links = graph.edges
    .filter((e) => byId.has(e.source) && byId.has(e.target) && e.source !== e.target)
    .map((e) => ({ source: e.source, target: e.target }))

  const sim = forceSimulation(nodes)
    .force(
      'link',
      forceLink(links)
        .id((d) => (d as SimNode).id)
        .distance(LINK_DISTANCE)
        .strength(0.5),
    )
    .force('charge', forceManyBody().strength(CHARGE).theta(0.9).distanceMax(400))
    .force('collide', forceCollide(COLLIDE_RADIUS))
    .force('x', forceX(0).strength(0.03))
    .force('y', forceY(0).strength(0.03))
    .stop()
  sim.tick(SETTLE_TICKS)

  // Centre on the centroid (what the renderer's recenter() does) so keyframes
  // tween without drift and per-frame re-fits are spatial no-ops.
  let cx = 0
  let cy = 0
  for (const n of nodes) {
    cx += n.x ?? 0
    cy += n.y ?? 0
  }
  cx /= nodes.length || 1
  cy /= nodes.length || 1
  const positions = new Map<string, XY>(nodes.map((n) => [n.id, { x: (n.x ?? 0) - cx, y: (n.y ?? 0) - cy }]))
  for (const [id, p] of births) births.set(id, { x: p.x - cx, y: p.y - cy })
  return { positions, births }
}
