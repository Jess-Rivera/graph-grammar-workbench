import { describe, it, expect } from 'vitest'
import { GridLayout, GRID_SPACING, canvasToGridY, gridToCanvasY } from '../src/layout/grid.ts'
import type { LayoutNode } from '../src/layout/types.ts'

const handlers = { onTick: () => {}, onEnd: () => {} }
const S = GRID_SPACING

describe('grid layout', () => {
  it('puts a gx/gy node on its point and snaps any other node to the nearest point', () => {
    const cell: LayoutNode = { id: 'a', label: 'Cell', props: { gx: 2, gy: 1 }, x: 0, y: 0 }
    const seed: LayoutNode = { id: 'b', label: 'Seed', props: {}, x: S * 0.6, y: S * 2.7 }
    const layout = new GridLayout(handlers)
    layout.setGraph([cell, seed], [])
    layout.reheat()
    expect([cell.x, cell.y]).toEqual([2 * S, -S]) // gy grows up, so gy 1 draws above gy 0
    expect([seed.x, seed.y]).toEqual([S, 3 * S])
  })

  it('turns gy into canvas y and back, maths style', () => {
    expect(gridToCanvasY(2)).toBe(-2 * S)
    expect(canvasToGridY(-2 * S)).toBe(2)
    expect(Object.is(gridToCanvasY(0), 0)).toBe(true) // no -0
    expect(Object.is(canvasToGridY(0), 0)).toBe(true)
  })

  it('moves a dragged node from point to point', () => {
    const node: LayoutNode = { id: 'a', label: 'Cell', props: {}, x: 0, y: 0 }
    const layout = new GridLayout(handlers)
    layout.setGraph([node], [])
    layout.dragMove(node, S * 1.3, S * 3.8)
    expect([node.x, node.y]).toEqual([S, 4 * S])
  })
})
