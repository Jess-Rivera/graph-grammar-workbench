import { describe, it, expect } from 'vitest'
import { Engine } from '../src/engine.ts'
import { GraphIndex, makeNode, makeEdge, emptyGraph } from '../src/graph.ts'
import { findMatches } from '../src/match.ts'
import { evalExprSrc } from '../src/expr.ts'
import { parseScript, parseChecks, scriptNames, codeLines } from '../src/script.ts'
import { pn, rn, rule, grammar } from '../src/builders.ts'
import type { Graph, PatternGraph, Rule } from '../src/types.ts'

const s0 = { props: () => undefined }

describe('expression additions', () => {
  it('chains comparisons', () => {
    expect(evalExprSrc('1 < 3 <= 4', s0)).toBe(true)
    expect(evalExprSrc('1 < 5 <= 4', s0)).toBe(false)
    expect(evalExprSrc('2 < 2 < 4', s0)).toBe(false)
    // a chain compares neighbours: 1 < 2 and 2 == true
    expect(evalExprSrc('1 < 2 == true', s0)).toBe(false)
    expect(evalExprSrc('not 1 > 2 and 3 > 2', s0)).toBe(true)
  })

  it('checks membership with in', () => {
    expect(evalExprSrc('"rest" in ("reward", "rest")', s0)).toBe(true)
    expect(evalExprSrc('"shop" in ("reward", "rest")', s0)).toBe(false)
    expect(evalExprSrc('not 3 in (1, 2)', s0)).toBe(true)
  })

  it('ignores comments', () => {
    expect(evalExprSrc('1 + 2 // three', s0)).toBe(3)
  })
})

describe('box parsing', () => {
  it('reads code lines without comments or blanks', () => {
    expect(codeLines('a < 1\n\n  // note\nb > 2 // why')).toEqual([
      { line: 1, text: 'a < 1' },
      { line: 4, text: 'b > 2' },
    ])
  })

  it('splits before and on, and reads every statement form', () => {
    const s = parseScript(
      [
        'before:',
        '  gap = abs(a1.pos - b1.pos)',
        'on:',
        '  tip1.left = randInt(gap + 1, gap * 2)',
        '  n1.count++',
        '  n1.count -= 2',
        '  total += 1',
        '  remove n1.joined',
      ].join('\n'),
    )
    expect(s.errors).toEqual([])
    expect(s.before.map((b) => b.name)).toEqual(['gap'])
    expect(s.on.map((o) => o.kind)).toEqual(['set', 'step', 'set', 'set', 'remove'])
  })

  it('expands a chained assignment so every target gets the one value', () => {
    const s = parseScript(['on:', '  a1.p = b1.p = n = randInt(1, 5)', '  a1.q = b1.q == 3'].join('\n'))
    const lines = s.on.map((o) =>
      o.kind === 'set'
        ? `${'name' in o.target ? o.target.name : o.target.ref + '.' + o.target.key} = ${o.src}`
        : o.kind,
    )
    expect(lines).toEqual(['n = randInt(1, 5)', 'b1.p = n', 'a1.p = b1.p', 'a1.q = b1.q == 3'])
  })

  it('reads a wildcard copy', () => {
    const s = parseScript(['on:', '  branch1.* = path1.*'].join('\n'))
    expect(s.errors).toEqual([])
    expect(s.on).toEqual([{ kind: 'copy', line: 2, ref: 'branch1', from: 'path1' }])
  })

  it('reports bad lines with their line number', () => {
    const s = parseScript('before:\n  x++\non:\n  a1.k == 3\n  a1.k = (1 +')
    expect(s.errors.map((e) => e.line)).toEqual([2, 4, 5])
  })

  it('lists the names a box uses', () => {
    expect(scriptNames('before:\n g = abs(a1.p - lim)\non:\n b1.x = g + top\n count++')).toEqual({
      reads: ['lim', 'top', 'count'],
      writes: ['count'],
      locals: ['g'],
      refs: ['a1', 'b1'],
    })
  })

  it('parses check lines', () => {
    const c = parseChecks('n1.x < 3\nn1.y ==')
    expect(c).toHaveLength(2)
    expect('error' in c[1].ast).toBe(true)
  })
})

function nodes(...items: [string, Record<string, number | string>][]): Graph {
  const g = emptyGraph()
  for (const [label, props] of items) g.nodes.push(makeNode(label, props))
  return g
}

describe('checks box in matching', () => {
  it('filters on one node and across nodes', () => {
    const host = new GraphIndex(nodes(['A', { v: 1 }], ['A', { v: 5 }], ['A', { v: 9 }]))
    const pat: PatternGraph = {
      nodes: [
        { ...pn('x', 'A'), ref: 'A1' },
        { ...pn('y', 'A'), ref: 'A2' },
      ],
      edges: [],
      checks: 'A1.v < 4 // small one\n1 < A2.v - A1.v <= 4',
    }
    const m = findMatches('r', pat, host)
    expect(m).toHaveLength(1)
    expect(host.nodes.get(m[0].nodeMap.y)!.props.v).toBe(5)
  })

  it('a check naming a missing node never matches', () => {
    const host = new GraphIndex(nodes(['A', { v: 1 }]))
    const pat: PatternGraph = { nodes: [{ ...pn('x', 'A'), ref: 'A1' }], edges: [], checks: 'nope1.v == 1' }
    expect(findMatches('r', pat, host)).toHaveLength(0)
  })
})

/** Run one rule once on `start`, with the given globals. */
function fire(r: Rule, start: Graph, globals: { name: string; value: number; writable: boolean }[] = []) {
  r.maxApplications = 1
  const g = grammar('g', [r], start)
  g.globals = globals
  const e = new Engine(g)
  e.run()
  return e
}

describe('change box in rewriting', () => {
  it('runs on: lines top to bottom, each seeing the ones above', () => {
    const r = rule({
      name: 'r',
      lhs: { nodes: [{ ...pn('a', 'A'), ref: 'A1' }], edges: [] },
      rhs: { nodes: [rn('a', 'A', { mapFrom: 'a' })], edges: [] },
    })
    r.script = 'on:\n  A1.n = 5\n  A1.m = A1.n + 1\n  A1.n++\n  A1.k *= 3'
    const e = fire(r, nodes(['A', { k: 2 }]))
    expect(e.graph.nodes[0].props).toEqual({ k: 6, n: 6, m: 6 })
  })

  it('before: reads the map from before the rule, once', () => {
    const r = rule({
      name: 'r',
      lhs: { nodes: [{ ...pn('a', 'A'), ref: 'A1' }], edges: [] },
      rhs: { nodes: [rn('a', 'A', { mapFrom: 'a' })], edges: [] },
    })
    r.script =
      'before:\n  old = A1.n\n  roll = randInt(1, 1000000)\non:\n  A1.n = 10\n  A1.was = old\n  A1.r1 = roll\n  A1.r2 = roll'
    const p = fire(r, nodes(['A', { n: 3 }])).graph.nodes[0].props
    expect(p.n).toBe(10)
    expect(p.was).toBe(3)
    expect(p.r1).toBe(p.r2)
  })

  it('writes to new nodes by their name, and ++ starts a missing prop at 0', () => {
    const r = rule({
      name: 'grow',
      lhs: { nodes: [{ ...pn('a', 'nPath'), ref: 'nPath1' }], edges: [] },
      rhs: {
        nodes: [rn('a', 'nPath', { mapFrom: 'a' }), { ...rn('b', 'branch'), ref: 'branch1' }],
        edges: [],
      },
    })
    r.script = [
      'on:',
      '  nPath1.npathBranchCount++',
      '  branch1.rootPos = nPath1.npathPos',
      '  branch1.pathORnpath = "npath"',
    ].join('\n')
    const g = fire(r, nodes(['nPath', { npathPos: 4 }])).graph
    expect(g.nodes.find((n) => n.label === 'nPath')!.props).toEqual({ npathPos: 4, npathBranchCount: 1 })
    expect(g.nodes.find((n) => n.label === 'branch')!.props).toEqual({ rootPos: 4, pathORnpath: 'npath' })
  })

  it('remove deletes a prop; writes to a deleted node are dropped', () => {
    const start = nodes(['A', { j: true as unknown as number }], ['B', {}])
    start.edges.push(makeEdge(start.nodes[0].id, start.nodes[1].id, '', false, {}))
    const r = rule({
      name: 'r',
      lhs: {
        nodes: [
          { ...pn('a', 'A'), ref: 'A1' },
          { ...pn('b', 'B'), ref: 'B1' },
        ],
        edges: [],
      },
      rhs: { nodes: [rn('a', 'A', { mapFrom: 'a' })], edges: [] },
    })
    r.script = 'on:\n  remove A1.j\n  B1.x = 1\n  A1.fromGone = exists(B1.x)'
    const g = fire(r, start).graph
    expect(g.nodes).toHaveLength(1)
    expect(g.nodes[0].props).toEqual({ fromGone: false })
  })

  it('writes globals by bare name, only writable ones', () => {
    const r = rule({
      name: 'r',
      lhs: { nodes: [{ ...pn('a', 'A'), ref: 'A1' }], edges: [] },
      rhs: { nodes: [rn('a', 'A', { mapFrom: 'a' })], edges: [] },
    })
    r.script = 'on:\n  total += 2\n  total++\n  locked = 9\n  A1.seen = total'
    const e = fire(r, nodes(['A', {}]), [
      { name: 'total', value: 1, writable: true },
      { name: 'locked', value: 0, writable: false },
    ])
    expect(e.globals.total).toBe(4)
    expect(e.globals.locked).toBe(0)
    expect(e.graph.nodes[0].props.seen).toBe(4)
  })
})

describe('degree()', () => {
  // a star: hub linked to three leaves, plus a lone node
  function star(): Graph {
    const g = nodes(['Hub', {}], ['Leaf', {}], ['Leaf', {}], ['Leaf', {}], ['Leaf', {}])
    for (let i = 1; i <= 3; i++) g.edges.push(makeEdge(g.nodes[0].id, g.nodes[i].id, '', false))
    return g
  }

  it('counts a matched node’s links in checks', () => {
    const host = new GraphIndex(star())
    const leaf = (checks: string): PatternGraph => ({
      nodes: [{ ...pn('x', 'Leaf'), ref: 'Leaf1' }],
      edges: [],
      checks,
    })
    expect(findMatches('r', leaf('degree(Leaf1) == 1'), host)).toHaveLength(3)
    expect(findMatches('r', leaf('degree(Leaf1) == 0'), host)).toHaveLength(1)
    const hub: PatternGraph = {
      nodes: [{ ...pn('h', 'Hub'), ref: 'Hub1' }],
      edges: [],
      checks: '2 < degree(Hub1) <= 3',
    }
    expect(findMatches('r', hub, host)).toHaveLength(1)
  })

  it('reads the map before the change in before:, after it in on:', () => {
    const r = rule({
      name: 'r',
      lhs: { nodes: [{ ...pn('h', 'Hub'), ref: 'Hub1' }], edges: [] },
      rhs: { nodes: [rn('h', 'Hub', { mapFrom: 'h' }), rn('n', 'Leaf')], edges: [] },
    })
    r.rhs.edges.push({ id: 'e', source: 'h', target: 'n', label: '', props: {}, directed: false })
    r.script = 'before:\n  was = degree(Hub1)\non:\n  Hub1.was = was\n  Hub1.now = degree(Hub1)'
    const hub = fire(r, star()).graph.nodes.find((n) => n.label === 'Hub')!
    expect(hub.props).toEqual({ was: 3, now: 4 })
  })

  it('treats its argument as a node name, for renames', () => {
    expect(scriptNames('on:\n  x = degree(Hub1) + limit').refs).toEqual(['Hub1'])
    expect(scriptNames('on:\n  x = degree(Hub1) + limit').reads).toEqual(['limit'])
  })
})
