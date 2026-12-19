import type { ForceParams, GraphLayout, LabelPulls, LayoutKind, LayoutHandlers } from './types.ts'
import { ForceLayout } from './force.ts'
import { DagreLayout } from './dagre.ts'
import { ElkLayout } from './elk.ts'
import { RouteLayout } from './route.ts'
import { GridLayout } from './grid.ts'

/** `forceParams` seeds the force simulation so swapping layouts (or recreating
 *  one) inherits the current repulsion / distance / collision tuning. */
export function createLayout(
  kind: LayoutKind,
  h: LayoutHandlers,
  forceParams?: Partial<ForceParams>,
  labelPulls?: LabelPulls,
): GraphLayout {
  switch (kind) {
    case 'dagre':
      return new DagreLayout(h)
    case 'elk':
      return new ElkLayout(h)
    case 'route':
      return new RouteLayout(h)
    case 'grid':
      return new GridLayout(h)
    default:
      return new ForceLayout(h, forceParams, labelPulls)
  }
}

export * from './types.ts'
export { GRID_SPACING, toGridCell, gridCellOf, gridToCanvasY, canvasToGridY } from './grid.ts'
