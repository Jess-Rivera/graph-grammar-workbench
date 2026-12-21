import type { GNode, GEdge } from 'graph-grammar'

// ============================================================================
// Graph-layout abstraction. The host-graph renderer talks only to a
// `GraphLayout`. The grid layout is the only one: it writes x/y onto the shared
// GNode objects from their gx/gy props, and the renderer always draws from x/y.
// ============================================================================

export type LayoutKind = 'grid'

/**
 * Leftover layout state a node may carry. `fx`/`fy` were pins for the old force
 * layout; the grid clears them, and saved graphs still hold them as null.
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
  /** layout finished → caller may re-frame the view. */
  onEnd: () => void
}

export interface GraphLayout {
  readonly kind: LayoutKind
  /** Bind the current node/link set (called whenever the graph changes). */
  setGraph(nodes: LayoutNode[], links: LayoutLink[]): void
  /** (Re)position. `structural` = the node/edge set changed this update. */
  run(structural: boolean): void
  /** Explicit full re-layout (the "Re-layout" button). */
  reheat(): void
  /** A nudge on mount / tab-focus; the grid has nothing to wake. */
  wake(): void
  stop(): void
  // --- drag: the node moves with the pointer and snaps to a grid point ---
  dragStart(n: LayoutNode): void
  dragMove(n: LayoutNode, x: number, y: number): void
  dragEnd(n: LayoutNode, pin: boolean): void
  destroy(): void
}
