import { describe, it, expect } from 'vitest'
import { Engine } from '../src/engine.ts'
import { GraphIndex, makeNode, makeEdge, emptyGraph } from '../src/graph.ts'
import { findMatches, hostDist } from '../src/match.ts'
import {
  parseExpr,
  isParseError,
  evalExprSrc,
  exprNames,
  renameInExpr,
  patternRefs,
  exprProblems,
} from '../src/expr.ts'
import { resolveOffset } from '../src/globals.ts'
import { importGrammar, exportGrammar } from '../src/serialize.ts'
import { pn, pe, rn, rule, grammar } from '../src/builders.ts'
import type { Graph, PatternGraph, Props } from '../src/types.ts'

const scope = (globals: Props = {}, nodes: Record<string, Props> = {}) => ({
  globals,
  props: (ref: string) => nodes[ref],
})

describe('expression parsing and evaluation', () => {
  it('does arithmetic with precedence and functions', () => {
    expect(evalExprSrc('1 + 2 * 3', scope())).toBe(7)
    expect(evalExprSrc('(1 + 2) * 3', scope())).toBe(9)
    expect(evalExprSrc('-2 * 3', scope())).toBe(-6)
    expect(evalExprSrc('max(1, pathLen, 3) / 2', scope({ pathLen: 8 }))).toBe(4)
    expect(evalExprSrc('round(7 / 2)', scope())).toBe(4)
    expect(evalExprSrc('clamp(12, 0, 10)', scope())).toBe(10)
    expect(evalExprSrc('abs(a.x - b.x)', scope({}, { a: { x: 2 }, b: { x: 7 } }))).toBe(5)
  })

  it('reads globals with or without the diamond, and node props', () => {
    expect(evalExprSrc('◆pathLen + 1', scope({ pathLen: 4 }))).toBe(5)
    expect(evalExprSrc('tip.corridorLeft', scope({}, { tip: { corridorLeft: 3 } }))).toBe(3)
    expect(evalExprSrc('this.n * 2', scope({}, { this: { n: 5 } }))).toBe(10)
  })

  it('gives null for missing values and division by zero, false for comparisons with them', () => {
    expect(evalExprSrc('nope + 1', scope())).toBe(null)
    expect(evalExprSrc('a.missing * 2', scope({}, { a: {} }))).toBe(null)
    expect(evalExprSrc('4 / 0', scope())).toBe(null)
    expect(evalExprSrc('nope < 3', scope())).toBe(false)
    expect(evalExprSrc('exists(a.k)', scope({}, { a: { k: 1 } }))).toBe(true)
    expect(evalExprSrc('exists(a.j)', scope({}, { a: { k: 1 } }))).toBe(false)
  })

  it('handles comparison and logic words', () => {
    expect(evalExprSrc('1 < 2 and 3 >= 3', scope())).toBe(true)
    expect(evalExprSrc('1 > 2 or not false', scope())).toBe(true)
    expect(evalExprSrc('a.r = "path"', scope({}, { a: { r: 'path' } }))).toBe(true)
  })

  it('reports parse errors with a position', () => {
    const bad = parseExpr('1 + * 2')
    expect(isParseError(bad)).toBe(true)
    expect(isParseError(parseExpr('foo(1)'))).toBe(true)
    expect(isParseError(parseExpr('min()'))).toBe(true)
  })

  it('lists the globals and refs an expression names', () => {
    expect(exprNames('pathLen - tip.x + dist(a, b)')).toEqual({ globals: ['pathLen'], refs: ['tip', 'a', 'b'] })
  })

  it('renames a global or a ref without touching keys or functions', () => {
    expect(renameInExpr('max(len, tip.len) + len', 'global', 'len', 'size')).toBe('max(size, tip.len) + size')
    expect(renameInExpr('tip.x + dist(tip, b) + tip', 'ref', 'tip', 'head')).toBe('head.x + dist(head, b) + tip')
  })

  it('offsets can be expressions over globals', () => {
    expect(resolveOffset({ expr: 'pathMax * 2 - 1' }, { pathMax: 7 })).toBe(13)
    expect(resolveOffset({ expr: 'nope' }, {})).toBeUndefined()
  })

  it('names pattern nodes by ref, else by a unique plain label', () => {
    const pat: PatternGraph = {
      nodes: [
        { ...pn('1', 'branchDead'), ref: 'left' },
        pn('2', 'branchDead'),
        pn('3', 'corridorTip'),
        pn('4', 'Corridor Transition'),
      ],
      edges: [],
    }
    expect([...patternRefs(pat)]).toEqual([
      ['left', '1'],
      ['corridorTip', '3'],
    ])
    expect(
      exprProblems('left.x + branchDead.x', { globals: [], refs: patternRefs(pat).keys(), allowThis: false }),
    ).toEqual(['“left.x + branchDead.x”: no node named “branchDead” in the pattern'])
  })
})

/** A chain S - m1 - m2 - ... - E with `props.pos` along it. */
function chain(middle: number, middleLabel = 'M'): Graph {
  const g = emptyGraph()
  const ids: string[] = []
  const labels = ['S', ...Array(middle).fill(middleLabel), 'E']
  labels.forEach((l, i) => {
    const n = makeNode(l, { pos: i })
    g.nodes.push(n)
    ids.push(n.id)
  })
  for (let i = 0; i + 1 < ids.length; i++) g.edges.push(makeEdge(ids[i], ids[i + 1], '', false, {}))
  return g
}

describe('path links', () => {
  const pathPattern = (path: object, directed = false): PatternGraph => ({
    nodes: [pn('s', 'S'), pn('e', 'E')],
    edges: [{ ...pe('p', 's', 'e', { directed }), path }],
  })

  it('match when the fewest steps is within min..max', () => {
    const host = new GraphIndex(chain(3)) // S to E is 4 steps
    expect(findMatches('r', pathPattern({ min: 1, max: 4 }), host)).toHaveLength(1)
    expect(findMatches('r', pathPattern({ min: 1, max: 3 }), host)).toHaveLength(0)
    expect(findMatches('r', pathPattern({ min: 5 }), host)).toHaveLength(0)
    expect(findMatches('r', pathPattern({}), host)).toHaveLength(1)
  })

  it('take globals and expressions as bounds', () => {
    const host = new GraphIndex(chain(3))
    expect(findMatches('r', pathPattern({ max: { global: 'm' } }), host, { globals: { m: 4 } })).toHaveLength(1)
    expect(findMatches('r', pathPattern({ max: { expr: 'm - 1' } }), host, { globals: { m: 4 } })).toHaveLength(0)
  })

  it('can require a label for the nodes in between', () => {
    const host = new GraphIndex(chain(2, 'Corridor'))
    expect(findMatches('r', pathPattern({ via: 'Corridor' }), host)).toHaveLength(1)
    expect(findMatches('r', pathPattern({ via: 'Other' }), host)).toHaveLength(0)
  })

  it('follow direction when directed', () => {
    const g = chain(1)
    g.edges.forEach((e) => (e.directed = true)) // S -> M -> E
    const host = new GraphIndex(g)
    expect(findMatches('r', pathPattern({}, true), host)).toHaveLength(1)
    const back: PatternGraph = {
      nodes: [pn('s', 'S'), pn('e', 'E')],
      edges: [{ ...pe('p', 'e', 's', { directed: true }), path: {} }],
    }
    expect(findMatches('r', back, host)).toHaveLength(0)
  })

  it('are never created as real edges by the rewrite', () => {
    const r = rule({
      name: 'mark',
      maxApplications: 1,
      lhs: pathPattern({}),
      rhs: {
        nodes: [rn('s', 'S', { mapFrom: 's' }), rn('e', 'Done', { mapFrom: 'e' })],
        edges: [{ id: 'rp', source: 's', target: 'e', label: '', props: {}, directed: false, mapFrom: 'p' }],
      },
    })
    const engine = new Engine(grammar('g', [r], chain(2)))
    engine.run()
    const g = engine.graph
    expect(g.nodes.some((n) => n.label === 'Done')).toBe(true)
    expect(g.edges).toHaveLength(3)
  })

  it('hostDist counts steps', () => {
    const host = new GraphIndex(chain(3))
    const s = [...host.byLabel.get('S')!][0]
    const e = [...host.byLabel.get('E')!][0]
    expect(hostDist(host, s, e)).toBe(4)
    expect(hostDist(host, s, e, { maxSteps: 3 })).toBe(null)
  })
})

describe('conditions and expression predicates', () => {
  it('a condition compares two matched nodes', () => {
    const g = emptyGraph()
    g.nodes.push(makeNode('A', { v: 1 }), makeNode('A', { v: 5 }))
    const host = new GraphIndex(g)
    const pat: PatternGraph = {
      nodes: [
        { ...pn('x', 'A'), ref: 'lo' },
        { ...pn('y', 'A'), ref: 'hi' },
      ],
      edges: [],
      conditions: ['lo.v + 2 < hi.v'],
    }
    const m = findMatches('r', pat, host)
    expect(m).toHaveLength(1)
    expect(host.nodes.get(m[0].nodeMap.x)!.props.v).toBe(1)
  })

  it('a predicate value can compare a node with itself or with another node', () => {
    const g = emptyGraph()
    g.nodes.push(makeNode('T', { step: 1, left: 3 }), makeNode('T', { step: 3, left: 1 }), makeNode('G', { cap: 2 }))
    const host = new GraphIndex(g)
    const self: PatternGraph = {
      nodes: [{ ...pn('t', 'T'), predicates: [{ key: 'step', op: 'lt', value: { expr: 'this.left' } }] }],
      edges: [],
    }
    expect(findMatches('r', self, host)).toHaveLength(1)
    const other: PatternGraph = {
      nodes: [{ ...pn('t', 'T'), predicates: [{ key: 'step', op: 'gt', value: { expr: 'G.cap' } }] }, pn('g', 'G')],
      edges: [],
    }
    const m = findMatches('r', other, host)
    expect(m).toHaveLength(1)
    expect(host.nodes.get(m[0].nodeMap.t)!.props.step).toBe(3)
  })

  it('Set properties and Set globals evaluate expressions on the values from before the rule', () => {
    const start = emptyGraph()
    start.nodes.push(makeNode('A', { n: 4 }))
    const r = rule({
      name: 'half',
      maxApplications: 1,
      lhs: { nodes: [pn('a', 'A')], edges: [] },
      rhs: {
        nodes: [
          rn('a', 'A', {
            mapFrom: 'a',
            setProps: { n: { kind: 'expr', src: 'this.n / 2' }, m: { kind: 'expr', src: 'A.n + 1' } },
          }),
          rn('b', 'B', { setProps: { fromA: { kind: 'expr', src: 'A.n * k' } } }),
        ],
        edges: [],
      },
      setGlobals: { out: { kind: 'expr', src: 'A.n - 1' } },
    })
    const gr = grammar('g', [r], start)
    gr.globals = [
      { name: 'k', value: 10, writable: false },
      { name: 'out', value: 0, writable: true },
    ]
    const engine = new Engine(gr)
    engine.run()
    const a = engine.graph.nodes.find((n) => n.label === 'A')!
    const b = engine.graph.nodes.find((n) => n.label === 'B')!
    expect(a.props).toEqual({ n: 2, m: 5 })
    expect(b.props.fromA).toBe(40)
    expect(engine.globals.out).toBe(3)
  })

  it('new fields survive export and import', () => {
    const r = rule({
      name: 'r',
      maxApplications: { expr: 'pathLen * 2' },
      lhs: {
        nodes: [
          { ...pn('a', 'S'), ref: 'start', predicates: [{ key: 'x', op: 'lt', value: { expr: 'this.y' } }] },
          pn('b', 'E'),
        ],
        edges: [{ ...pe('p', 'a', 'b'), path: { min: 2, max: { global: 'm' }, via: 'M' } }],
        conditions: ['start.x < 3'],
      },
      rhs: {
        nodes: [rn('a', 'S', { mapFrom: 'a', setProps: { z: { kind: 'expr', src: 'start.x + 1' } } })],
        edges: [],
      },
    })
    const back = importGrammar(exportGrammar(grammar('g', [r], chain(1))))
    const r2 = back.rules[0]
    expect(r2.maxApplications).toEqual({ expr: 'pathLen * 2' })
    expect(r2.lhs.nodes[0].ref).toBe('start')
    expect(r2.lhs.nodes[0].predicates?.[0].value).toEqual({ expr: 'this.y' })
    expect(r2.lhs.edges[0].path).toEqual({ min: 2, max: { global: 'm' }, via: 'M' })
    expect(r2.lhs.conditions).toEqual(['start.x < 3'])
    expect(r2.rhs.nodes[0].setProps?.z).toEqual({ kind: 'expr', src: 'start.x + 1' })
  })
})
