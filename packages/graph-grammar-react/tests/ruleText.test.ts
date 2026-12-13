import { describe, expect, it } from 'vitest'
import type { Rule } from 'graph-grammar'
import { Engine, emptyGraph, makeNode } from 'graph-grammar'
import { baseName, convertRuleToText, displayName, ensureNames, ruleNames, ruleTextProblems } from '../src/ruleText.ts'

function base(): Rule {
  return {
    id: 'r',
    name: 'grow',
    enabled: true,
    weight: 1,
    probability: 1,
    priority: 0,
    maxApplications: 1,
    lhs: { nodes: [{ id: 'l1', label: 'nPath', props: {} }], edges: [] },
    rhs: {
      nodes: [
        { id: 'r1', label: 'nPath', props: {}, mapFrom: 'l1' },
        { id: 'r2', label: 'branch', props: {}, mapFrom: null },
      ],
      edges: [],
    },
    morphism: [{ lhsNodeId: 'l1', rhsNodeId: 'r1' }],
    embedding: [],
  }
}

describe('node names', () => {
  it('turns labels into one word', () => {
    expect(baseName('Corridor Transition')).toBe('CorridorTransition')
    expect(baseName('*')).toBe('any')
    expect(baseName('Pre-Gym')).toBe('PreGym')
    expect(baseName('2way')).toBe('n2way')
  })

  it('numbers every node, kept RHS nodes share the LHS name', () => {
    const r = base()
    expect(ensureNames(r)).toBe(true)
    expect(r.lhs.nodes[0].ref).toBe('nPath1')
    expect(r.rhs.nodes[0].ref).toBeUndefined()
    expect(r.rhs.nodes[1].ref).toBe('branch1')
    expect(displayName(r, r.rhs.nodes[0])).toBe('nPath1')
    expect(ensureNames(r)).toBe(false)
  })

  it('never reuses a number, and follows a label change through the text', () => {
    const r = base()
    ensureNames(r)
    r.lhs.nodes.push({ id: 'l2', label: 'nPath', props: {} })
    ensureNames(r)
    expect(r.lhs.nodes[1].ref).toBe('nPath2')
    r.lhs.nodes.splice(1, 1)
    r.lhs.nodes.push({ id: 'l3', label: 'nPath', props: {} })
    ensureNames(r)
    expect(r.lhs.nodes[1].ref).toBe('nPath3')
    r.script = 'on:\n  branch1.x = 1'
    r.rhs.nodes[1].label = 'DeadEnd'
    ensureNames(r)
    expect(r.rhs.nodes[1].ref).toBe('DeadEnd1')
    expect(r.script).toBe('on:\n  DeadEnd1.x = 1')
  })

  it('lists names with what happens to each node', () => {
    const r = base()
    r.rhs.nodes[0].label = 'Corridor'
    ensureNames(r)
    expect(ruleNames(r)).toEqual([
      { name: 'nPath1', where: 'lhs', label: 'nPath', fate: { kept: true, becomes: 'Corridor' } },
      { name: 'branch1', where: 'new', label: 'branch' },
    ])
  })
})

describe('moving older panels into the boxes', () => {
  it('turns predicates, relations and writes into text', () => {
    const r = base()
    r.lhs.nodes.push({ id: 'l2', label: 'nPath', props: {} })
    r.lhs.nodes[0].predicates = [
      { key: 'npathBranchCount', op: 'lt', value: { global: 'npathBranchMax' } },
      { key: 'route', op: 'in', value: ['a', 'b'] },
    ]
    r.lhs.relations = [{ a: 'l1', aKey: 'pos', op: 'within', b: 'l2', bKey: 'pos', value: 4 }]
    r.rhs.nodes[0].setProps = {
      npathBranchCount: { kind: 'increment', from: 'l1', key: 'npathBranchCount', by: 1 },
    }
    r.rhs.nodes[1].setProps = {
      rootPos: { kind: 'copy', from: 'l1', key: 'npathPos' },
      tag: { kind: 'literal', value: 'npath' },
      size: {
        kind: 'randInt',
        min: { gap: { a: { from: 'l1', key: 'pos' }, b: { from: 'l2', key: 'pos' } }, plus: 1 },
        max: { gap: { a: { from: 'l1', key: 'pos' }, b: { from: 'l2', key: 'pos' } }, mul: 2 },
      },
    }
    r.setGlobals = { total: { kind: 'global', name: 'total', add: 1 } }
    ensureNames(r)
    expect(convertRuleToText(r)).toBe(true)
    expect(r.lhs.checks).toBe(
      [
        'nPath1.npathBranchCount < npathBranchMax',
        'nPath1.route in ("a", "b")',
        'abs(nPath1.pos - nPath2.pos) <= 4',
      ].join('\n'),
    )
    expect(r.script).toBe(
      [
        'on:',
        '  nPath1.npathBranchCount++',
        '  branch1.rootPos = nPath1.npathPos',
        '  branch1.tag = "npath"',
        '  branch1.size = randInt(abs(nPath1.pos - nPath2.pos) + 1, abs(nPath1.pos - nPath2.pos) * 2)',
        '  total = total + 1',
      ].join('\n'),
    )
    expect(r.lhs.nodes[0].predicates).toBeUndefined()
    expect(r.lhs.relations).toBeUndefined()
    expect(r.setGlobals).toBeUndefined()
    expect(convertRuleToText(r)).toBe(false)
  })

  it('turns Exact degree into a degree() check, NACs too', () => {
    const r = base()
    r.lhs.nodes[0].exactDegree = 2
    r.nac = [{ nodes: [{ id: 'n1', label: 'Gate', props: {}, exactDegree: 0 }], edges: [] }]
    ensureNames(r)
    expect(convertRuleToText(r)).toBe(true)
    expect(r.lhs.checks).toBe('degree(nPath1) == 2')
    expect(r.nac[0].checks).toBe('degree(Gate1) == 0')
    expect(r.lhs.nodes[0].exactDegree).toBeUndefined()
    expect(convertRuleToText(r)).toBe(false)
  })

  it('reads a value in before: where the old panels read it from before the rule', () => {
    const r = base()
    r.rhs.nodes[0].setProps = { n: { kind: 'literal', value: 5 }, m: { kind: 'copy', from: 'l1', key: 'n' } }
    r.rhs.nodes[1].setProps = {
      copyOfN: { kind: 'copy', from: 'l1', key: 'n' },
      exprOfN: { kind: 'expr', src: 'nPath1.n + 1' },
    }
    ensureNames(r)
    convertRuleToText(r)
    expect(r.script).toBe(
      [
        'before:',
        '  old_nPath1_n = nPath1.n',
        'on:',
        '  nPath1.n = 5',
        '  nPath1.m = old_nPath1_n', // the same node read its own value from before
        '  branch1.copyOfN = nPath1.n', // a new node saw the kept node's new value
        '  branch1.exprOfN = old_nPath1_n + 1', // an expression read from before
      ].join('\n'),
    )
  })

  it('a converted rule does the same as before', () => {
    const make = () => {
      const r = base()
      r.lhs.nodes[0].predicates = [{ key: 'n', op: 'gte', value: 2 }]
      r.rhs.nodes[0].setProps = { n: { kind: 'increment', from: 'l1', key: 'n', by: 1 } }
      r.rhs.nodes[1].setProps = { fromN: { kind: 'copy', from: 'l1', key: 'n' } }
      return r
    }
    const run = (r: Rule) => {
      const start = emptyGraph()
      start.nodes.push(makeNode('nPath', { n: 2 }))
      const e = new Engine({
        id: 'g',
        name: 'g',
        rules: [r],
        start,
        config: { strategy: 'priority', seed: 1, maxSteps: 10, maxNodes: 0 },
      })
      e.run()
      return e.graph.nodes.map((n) => [n.label, n.props])
    }
    const converted = make()
    ensureNames(converted)
    convertRuleToText(converted)
    expect(run(converted)).toEqual(run(make()))
    expect(run(converted)).toEqual([
      ['nPath', { n: 3 }],
      ['branch', { fromN: 3 }], // a new node saw the kept node's new value, as before
    ])
  })
})

describe('checking the boxes', () => {
  it('reports unknown names, deleted targets and protected globals by line', () => {
    const r = base()
    r.lhs.nodes.push({ id: 'l2', label: 'Gone', props: {} })
    ensureNames(r)
    r.lhs.checks = 'nPath1.x < limit\nbranch1.x > 0\nnPath1.x <'
    r.script = 'before:\n  b = branch1.x\non:\n  Gone1.x = 1\n  locked = 2\n  nPath1.y = b + tipp1.z'
    const p = ruleTextProblems(r, [
      { name: 'limit', writable: false },
      { name: 'locked', writable: false },
    ])
    expect(p.lhs.map((x) => x.line)).toEqual([2, 3])
    expect(p.rhs.map((x) => [x.line, x.message])).toEqual([
      [2, 'branch1 is made by this rule, so it does not exist yet here'],
      [4, 'Gone1 is deleted by this rule, so this change is lost'],
      [5, 'locked is protected: tick “writable” in Globals to change it'],
      [6, 'no node named tipp1'],
    ])
  })
})
