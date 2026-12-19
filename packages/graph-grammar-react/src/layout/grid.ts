import type { LayoutKind, LayoutNode } from './types.ts'
import { StaticLayout } from './static.ts'

// ============================================================================
// Grid layout: nodes sit on the points of a square dot grid (the renderer draws
// the dots). A node with numeric `gx` and `gy` props sits on that point; any
// other node snaps to the point nearest to it. A drag moves a node from point to
// point, never between them; the renderer writes the new gx/gy after the drop.
// ============================================================================

/** Graph units between two grid points. */
export const GRID_SPACING = 80

/** The grid coordinate nearest to a graph coordinate. */
export const toGridCell = (v: number): number => Math.round(v / GRID_SPACING)

const cellValue = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)

/** The grid point a node's gx/gy props name, or null when it has no numeric pair. */
export function gridCellOf(n: LayoutNode): { gx: number; gy: number } | null {
  const gx = cellValue(n.props.gx)
  const gy = cellValue(n.props.gy)
  return gx === null || gy === null ? null : { gx, gy }
}

export class GridLayout extends StaticLayout {
  readonly kind: LayoutKind = 'grid'

  protected compute() {
    for (const n of this.nodes) {
      const cell = gridCellOf(n)
      n.x = (cell ? cell.gx : toGridCell(n.x ?? 0)) * GRID_SPACING
      n.y = (cell ? cell.gy : toGridCell(n.y ?? 0)) * GRID_SPACING
      n.fx = null
      n.fy = null
    }
    this.h.onTick()
    this.h.onEnd()
  }

  dragMove(n: LayoutNode, x: number, y: number) {
    super.dragMove(n, toGridCell(x) * GRID_SPACING, toGridCell(y) * GRID_SPACING)
  }
}
