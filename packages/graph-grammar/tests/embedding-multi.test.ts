import { describe, it, expect } from 'vitest'
import { Engine } from '../src/engine.ts'
import { grammar, rule, pn, rn, emb } from '../src/builders.ts'
import { emptyGraph, makeNode, makeEdge } from '../src/graph.ts'

// Per-label embedding routing: a single deleted node may carry several embedding
// rules, each governing one boundary-edge label. Backward compatibility (one
// rule) is covered by the wider suite; this asserts the multi-rule routing.

describe('embedding: multiple rules per deleted node route by edge label', () => {
  it('routes each boundary label to its own RHS target, preserving direction', () => {
    const start = emptyGraph()
    const x = makeNode('X')
    const p = makeNode('P')
    const q = makeNode('Q')
    start.nodes.push(x, p, q)
    start.edges.push(makeEdge(p.id, x.id, 'a', true)) // p --a--> x
    start.edges.push(makeEdge(x.id, q.id, 'b', true)) // x --b--> q

    const r = rule({
      name: 'route',
      lhs: { nodes: [pn('x', 'X')], edges: [] },
      rhs: { nodes: [rn('n1', 'N1'), rn('n2', 'N2')], edges: [] },
      embedding: [
        emb('x', 'redirectTo', { edgeLabelFilter: 'a', targetRhsNodeId: 'n1' }),
        emb('x', 'redirectTo', { edgeLabelFilter: 'b', targetRhsNodeId: 'n2' }),
      ],
    })

    const engine = new Engine(grammar('t', [r], start, { strategy: 'priority', maxSteps: 1 }))
    engine.step()
    const out = engine.graph

    const id = (label: string) => out.nodes.find((n) => n.label === label)?.id
    const n1 = id('N1')
    const n2 = id('N2')
    const pId = id('P')
    const qId = id('Q')

    expect(out.nodes.some((n) => n.label === 'X')).toBe(false)
    // 'a' edge re-embedded onto N1 (incoming direction preserved: P --a--> N1)
    expect(out.edges.some((e) => e.source === pId && e.target === n1 && e.label === 'a')).toBe(true)
    // 'b' edge re-embedded onto N2 (outgoing direction preserved: N2 --b--> Q)
    expect(out.edges.some((e) => e.source === n2 && e.target === qId && e.label === 'b')).toBe(true)
    // no cross-routing
    expect(out.edges.some((e) => e.source === pId && e.target === n2)).toBe(false)
  })

  it('routes same-label edges by direction (incoming vs outgoing)', () => {
    const start = emptyGraph()
    const x = makeNode('X')
    const p = makeNode('P')
    const q = makeNode('Q')
    start.nodes.push(x, p, q)
    start.edges.push(makeEdge(p.id, x.id, 'then', true)) // p --then--> x  (incoming to x)
    start.edges.push(makeEdge(x.id, q.id, 'then', true)) // x --then--> q  (outgoing from x)

    const r = rule({
      name: 'route-by-dir',
      lhs: { nodes: [pn('x', 'X')], edges: [] },
      rhs: { nodes: [rn('n1', 'N1'), rn('n2', 'N2')], edges: [] },
      embedding: [
        emb('x', 'redirectTo', { edgeLabelFilter: 'then', directionFilter: 'incoming', targetRhsNodeId: 'n1' }),
        emb('x', 'redirectTo', { edgeLabelFilter: 'then', directionFilter: 'outgoing', targetRhsNodeId: 'n2' }),
      ],
    })

    const engine = new Engine(grammar('t', [r], start, { strategy: 'priority', maxSteps: 1 }))
    engine.step()
    const out = engine.graph
    const id = (label: string) => out.nodes.find((n) => n.label === label)?.id
    // incoming then → N1 ; outgoing then → N2
    expect(out.edges.some((e) => e.source === id('P') && e.target === id('N1') && e.label === 'then')).toBe(true)
    expect(out.edges.some((e) => e.source === id('N2') && e.target === id('Q') && e.label === 'then')).toBe(true)
  })
})
