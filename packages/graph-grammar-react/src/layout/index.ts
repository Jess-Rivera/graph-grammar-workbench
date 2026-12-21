import type { GraphLayout, LayoutHandlers } from './types.ts'
import { GridLayout } from './grid.ts'

/** The graph view's layout. Grid is the only one: nodes sit on their gx/gy points. */
export function createLayout(h: LayoutHandlers): GraphLayout {
  return new GridLayout(h)
}

export * from './types.ts'
export { GRID_SPACING, toGridCell, gridCellOf, gridToCanvasY, canvasToGridY } from './grid.ts'
