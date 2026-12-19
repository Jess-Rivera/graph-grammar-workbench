import { describe, it, expect } from 'vitest'
import { Engine } from '../src/engine.ts'
import { grammar, rule, pn } from '../src/builders.ts'
import { emptyGraph, makeNode } from '../src/index.ts'
import { parseScript, scriptNames } from '../src/script.ts'
import { evalExprSrc } from '../src/expr.ts'

// One Seed node; the rule deletes it and its changes box makes the grid.
const build = (script: string) => {
  const g = emptyGraph()
  g.nodes.push(makeNode('Seed'))
  const seed = rule({
    name: 'grid',
    priority: 100,
    lhs: { nodes: [pn('s', 'Seed')], edges: [] },
    rhs: { nodes: [], edges: [] },
  })
  seed.lhs.nodes[0].ref = 'seed1'
  seed.maxApplications = 1
  seed.script = script
  return new Engine(grammar('g', [seed], g, { strategy: 'priority', maxSteps: 10 }))
}

describe('grid(cols, rows) in the changes box', () => {
  it('reads grid with and without a label', () => {
    const named = parseScript('on:\n  grid(3, 2, "Room")')
    expect(named.errors).toEqual([])
    expect(named.on[0]).toMatchObject({ kind: 'grid', srcs: ['3', '2'], range: false, label: 'Room' })
    expect(parseScript('on:\n  grid(-2, 2, -1, 1, "Room")').on[0]).toMatchObject({ kind: 'grid', range: true })
    expect(parseScript('on:\n  grid(2, 2)').on[0]).toMatchObject({ kind: 'grid', label: 'Cell' })
  })

  it('gives an error for a wrong grid line', () => {
    expect(parseScript('on:\n  grid(3)').errors.length).toBe(1)
    expect(parseScript('on:\n  grid(3, 2, Room)').errors.length).toBe(1)
    expect(parseScript('on:\n  grid(3, )').errors.length).toBe(1)
  })

  it('names the globals that its sizes read', () => {
    expect(scriptNames('on:\n  grid(gridCols, gridRows)').reads.sort()).toEqual(['gridCols', 'gridRows'])
    expect(scriptNames('on:\n  grid(-w, w, -h, h)').reads.sort()).toEqual(['h', 'w'])
  })

  it('makes cols x rows nodes with each grid point once', () => {
    const e = build('on:\n  grid(3, 2)')
    const r = e.step()
    expect(r.applied).toBe(true)
    const cells = e.graph.nodes.filter((n) => n.label === 'Cell')
    expect(cells.length).toBe(6)
    expect(r.createdNodes.length).toBe(6)
    const points = new Set(cells.map((n) => `${n.props.gx},${n.props.gy}`))
    expect(points).toEqual(new Set(['0,0', '1,0', '2,0', '0,1', '1,1', '2,1']))
    expect(e.graph.nodes.some((n) => n.label === 'Seed')).toBe(false)
  })

  it('links each node to each cardinal neighbour once, undirected', () => {
    const e = build('on:\n  grid(3, 2)')
    const r = e.step()
    const { nodes, edges } = e.graph
    // 3 x 2: (3 - 1) x 2 across + 3 x (2 - 1) down = 7 links
    expect(edges.length).toBe(7)
    expect(r.createdEdges.length).toBe(7)
    const point = new Map(nodes.map((n) => [n.id, n.props as { gx: number; gy: number }]))
    const pairs = new Set<string>()
    for (const edge of edges) {
      expect(edge.directed).toBe(false)
      const a = point.get(edge.source)!
      const b = point.get(edge.target)!
      expect(Math.abs(a.gx - b.gx) + Math.abs(a.gy - b.gy)).toBe(1)
      pairs.add([`${a.gx},${a.gy}`, `${b.gx},${b.gy}`].sort().join('|'))
    }
    expect(pairs.size).toBe(7)
  })

  it('makes a range grid with negative points, centred on 0,0', () => {
    const e = build('on:\n  grid(-1, 1, -2, 2)')
    e.step()
    const { nodes, edges } = e.graph
    expect(nodes.length).toBe(15) // 3 x 5
    // (3 - 1) x 5 across + 3 x (5 - 1) up = 22 links
    expect(edges.length).toBe(22)
    const xs = nodes.map((n) => n.props.gx as number)
    const ys = nodes.map((n) => n.props.gy as number)
    expect([Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]).toEqual([-1, 1, -2, 2])
    expect(nodes.some((n) => n.props.gx === 0 && n.props.gy === 0)).toBe(true)
  })

  it('sign gives -1, 0 or 1', () => {
    const scope = { props: () => undefined }
    expect(evalExprSrc('sign(-3)', scope)).toBe(-1)
    expect(evalExprSrc('sign(0)', scope)).toBe(0)
    expect(evalExprSrc('sign(2.5)', scope)).toBe(1)
  })

  it('makes no nodes when a size is not a number', () => {
    const e = build('on:\n  grid(seed1.missing, 2)')
    e.step()
    expect(e.graph.nodes.length).toBe(0)
  })
})
