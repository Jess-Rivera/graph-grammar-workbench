import type { GNode, GEdge } from 'graph-grammar'

// ============================================================================
// Pluggable graph-layout abstraction. The host-graph renderer talks only to a
// `GraphLayout`, so different engines (force / Dagre / ELK …) can be swapped at
// runtime. The tricky part is bridging two very different models:
//   • force   , a *continuous* physics simulation: ticks every frame, responds
//               to live node dragging (fx/fy pins).
//   • dagre/elk , *one-shot* layered layouts: compute positions once (sync or
//               async) and assign them; dragging just moves the node.
// Both write x/y onto the shared GNode objects, so positions persist when you
// switch engines (and the renderer always draws from x/y).
// ============================================================================

export type LayoutKind = 'force' | 'dagre' | 'elk' | 'route' | 'grid'

/**
 * Tunable parameters for the force ({@link GraphLayout}) simulation. Exposed so
 * dense diagrams can be spread out at runtime — bump the (negative) `charge`
 * magnitude for more repulsion, lengthen `linkDistance`, or grow `collideRadius`
 * so node bodies don't pile up. Only the force layout reads these; the one-shot
 * layered engines (dagre / elk) ignore them.
 */
export interface ForceParams {
  /** Many-body charge. NEGATIVE = repulsion; the more negative, the further
   *  nodes push apart. The primary knob for thinning out a dense graph. */
  charge: number
  /** Target spring length between two linked nodes. */
  linkDistance: number
  /** Hard collision radius so node circles don't overlap (0 disables it). */
  collideRadius: number
  /** How hard a node with a label pull (see {@link LabelPulls}) is pushed toward
   *  its side. A steady push per tick, so it does not grow with distance. */
  pull: number
}

/** Stock force parameters — the values the simulation has always shipped with. */
export const DEFAULT_FORCE: ForceParams = { charge: -120, linkDistance: 60, collideRadius: 18, pull: 10 }

/**
 * Per-label pulls for the force layout (label → angle in degrees). The angle
 * reads like a lighting dial: 0 = right, 90 = up, 180 = left, 270 = down. Nodes
 * of a pulled label drift that way instead of toward the centre.
 */
export type LabelPulls = Record<string, number>

/** Normalise an angle to [0, 360). */
export const normAngle = (deg: number): number => ((deg % 360) + 360) % 360

/** Unit vector for a pull angle in canvas space (y grows downward). */
export function pullVector(deg: number): { x: number; y: number } {
  const r = (deg * Math.PI) / 180
  // Round off float dust so 90 gives exactly x = 0 (keeps the centring force on that axis).
  const x = Math.round(Math.cos(r) * 1e9) / 1e9
  const y = Math.round(-Math.sin(r) * 1e9) / 1e9
  return { x, y }
}

/**
 * A host-graph node as the renderer sees it: the engine's `GNode` (which already
 * carries optional `x`/`y` layout coordinates) plus the transient physics state
 * the force simulation needs. The engine does NOT model pins/velocity , they
 * live here, matching d3's `SimulationNodeDatum`.
 */
export interface SimState {
  index?: number
  vx?: number
  vy?: number
  fx?: number | null
  fy?: number | null
}
export type LayoutNode = GNode & SimState

export interface LayoutLink {
  source: LayoutNode
  target: LayoutNode
  edge: GEdge
}

export interface LayoutHandlers {
  /** positions changed → schedule a redraw. */
  onTick: () => void
  /** layout settled / finished → caller may re-frame the view. */
  onEnd: () => void
}

export interface GraphLayout {
  readonly kind: LayoutKind
  /** Does it respond to live node dragging with physics? (force = true) */
  readonly interactive: boolean
  /** Bind the current node/link set (called whenever the graph changes). */
  setGraph(nodes: LayoutNode[], links: LayoutLink[]): void
  /** (Re)position. `structural` = the node/edge set changed this update. */
  run(structural: boolean): void
  /** Explicit full re-layout (the "Re-layout" button). */
  reheat(): void
  /** A gentle nudge on mount / tab-focus / pin , force re-energises, static no-ops. */
  wake(): void
  stop(): void
  /** Tune live force parameters (repulsion / link distance / collision). Only the
   *  force layout implements this; layered engines omit it. */
  setForceParams?(p: Partial<ForceParams>): void
  /** Current force parameters, if this layout has any. */
  getForceParams?(): ForceParams
  /** Set the per-label pulls. Only the force layout implements this. */
  setLabelPulls?(pulls: LabelPulls): void
  /** Space nodes by how many steps apart they are. Only the force layout implements this. */
  setEvenSpacing?(on: boolean): void
  /** Rules are firing (true) or the run ended (false). Route first uses it to
   *  keep up with Dagre during a run and search for fewer crossings after. */
  setGenerating?(on: boolean): void
  // --- drag: force pins via fx/fy; static layouts just move the node ---
  dragStart(n: LayoutNode): void
  dragMove(n: LayoutNode, x: number, y: number): void
  dragEnd(n: LayoutNode, pin: boolean): void
  destroy(): void
}

export interface LayoutMeta {
  kind: LayoutKind
  label: string
  blurb: string
}

export const LAYOUTS: LayoutMeta[] = [
  { kind: 'force', label: 'Force', blurb: 'Physics simulation , interactive, organic' },
  { kind: 'dagre', label: 'Dagre', blurb: 'Layered / hierarchical , good for DAGs' },
  { kind: 'elk', label: 'ELK', blurb: 'Layered with orthogonal routing' },
  { kind: 'route', label: 'Route first', blurb: 'Path above, nPath below; long side areas outside, short ones inside' },
  { kind: 'grid', label: 'Grid', blurb: 'Nodes sit on a dot grid; gx and gy name the point' },
]
