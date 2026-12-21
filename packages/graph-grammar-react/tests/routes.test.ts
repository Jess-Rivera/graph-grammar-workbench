import { describe, expect, it } from 'vitest'
import { makeEdge, makeNode, type Graph } from 'graph-grammar'
import { chainRoute, nodesLabelled, shortestRoute } from '../src/routes.ts'

// Start -> a -> b -> Gym, plus a longer detour a -> c -> d -> Gym.
function map() {
  const start = makeNode('Start')
  const a = makeNode('Path')
  const b = makeNode('Path')
  const c = makeNode('Corridor')
  const d = makeNode('Corridor')
  const gym = makeNode('Gym')
  const lone = makeNode('Island')
  const g: Graph = {
    nodes: [start, a, b, c, d, gym, lone],
    edges: [
      makeEdge(start.id, a.id),
      makeEdge(a.id, b.id),
      makeEdge(b.id, gym.id),
      makeEdge(a.id, c.id),
      makeEdge(c.id, d.id),
      makeEdge(d.id, gym.id),
    ],
  }
  return { g, start, a, b, c, d, gym, lone }
}

describe('shortestRoute', () => {
  it('finds the fewest steps and lists nodes and links in order', () => {
    const { g, start, a, b, gym } = map()
    const r = shortestRoute(g, [start.id], [gym.id])!
    expect(r.steps).toBe(3)
    expect(r.nodes).toEqual([start.id, a.id, b.id, gym.id])
    expect(r.edges).toHaveLength(3)
  })

  it('walks links against their direction', () => {
    const { g, start, gym } = map()
    expect(shortestRoute(g, [gym.id], [start.id])!.steps).toBe(3)
  })

  it('gives 0 steps from a node to itself and null when cut off', () => {
    const { g, a, lone } = map()
    expect(shortestRoute(g, [a.id], [a.id])!.steps).toBe(0)
    expect(shortestRoute(g, [a.id], [lone.id])).toBeNull()
  })

  it('takes the nearest pair across several starts and goals', () => {
    const { g, c, d } = map()
    const starts = nodesLabelled(g, 'Start')
    const r = shortestRoute(g, starts, [c.id, d.id])!
    expect(r.steps).toBe(2)
  })

  it('matches labels ignoring case', () => {
    const { g, start } = map()
    expect(nodesLabelled(g, 'start')).toEqual([start.id])
  })

  it('can keep to labelled links and step around base nodes', () => {
    // start -routeA- p -routeA- gym, plus a 1-step unlabelled shortcut and a
    // 2-step labelled path through a base node.
    const start = makeNode('start')
    const p = makeNode('loop')
    const base = makeNode('base')
    const gym = makeNode('gym')
    const g: Graph = {
      nodes: [start, p, base, gym],
      edges: [
        makeEdge(start.id, p.id, 'routeA'),
        makeEdge(p.id, gym.id, 'routeA'),
        makeEdge(start.id, gym.id),
        makeEdge(start.id, base.id, 'routeB'),
        makeEdge(base.id, gym.id, 'routeB'),
      ],
    }
    expect(shortestRoute(g, [start.id], [gym.id])!.steps).toBe(1)
    const r = shortestRoute(g, [start.id], [gym.id], { labelledLinksOnly: true, avoidNodeLabel: 'Base' })!
    expect(r.nodes).toEqual([start.id, p.id, gym.id])
  })
})

describe('chainRoute', () => {
  it('walks the stops in order and adds up the legs', () => {
    const { g, start, a, b, c, gym } = map()
    // start -> c is 2 steps (via a), c -> b is 2 (via a), b -> gym is 1.
    const r = chainRoute(g, [start.id, c.id, b.id, gym.id])!
    expect(r.steps).toBe(5)
    expect(r.nodes).toEqual([start.id, a.id, c.id, a.id, b.id, gym.id])
    expect(r.edges).toHaveLength(5)
  })

  it('is null when any leg is cut off', () => {
    const { g, start, gym, lone } = map()
    expect(chainRoute(g, [start.id, lone.id, gym.id])).toBeNull()
  })
})
