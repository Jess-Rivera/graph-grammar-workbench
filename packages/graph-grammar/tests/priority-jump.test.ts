import { describe, it, expect } from 'vitest'
import { Engine } from '../src/engine.ts'
import { grammar, rule, pn, rn } from '../src/builders.ts'
import { emptyGraph, makeNode } from '../src/index.ts'
import { parseScript } from '../src/script.ts'

// mid (priority 5) sets a flag; hi (priority 10) only matches once the flag is set.
const build = (strategy: 'priority', descendOnly: boolean, script?: string) => {
  const g = emptyGraph()
  g.nodes.push(makeNode('S'))
  const hi = rule({
    name: 'hi',
    priority: 10,
    lhs: { nodes: [pn('s', 'S')], edges: [] },
    rhs: { nodes: [rn('s', 'S', { mapFrom: 's' })], edges: [] },
  })
  hi.lhs.nodes[0].ref = 's1'
  hi.lhs.checks = 's1.go == 1'
  hi.maxApplications = 1
  const mid = rule({
    name: 'mid',
    priority: 5,
    lhs: { nodes: [pn('s', 'S')], edges: [] },
    rhs: { nodes: [rn('s', 'S', { mapFrom: 's' })], edges: [] },
  })
  mid.lhs.nodes[0].ref = 's1'
  mid.maxApplications = 1
  mid.script = script ?? 'on:\n  s1.go = 1'
  return new Engine(grammar('p', [hi, mid], g, { strategy, maxSteps: 10, descendOnly }))
}

describe('descend only and priority jumps', () => {
  it('without descend only, a higher rule that starts to match runs next', () => {
    const e = build('priority', false)
    e.step() // mid
    expect(e.step().applied).toBe(true) // hi, now matching, goes next
  })

  it('with descend only, rules above the one that fired are never tried again', () => {
    const e = build('priority', true)
    e.step() // mid fires at 5, ceiling drops to 5
    expect(e.priorityCeiling).toBe(5)
    expect(e.step().applied).toBe(false) // hi (10) is out of reach
  })

  it('a priority = N line moves the ceiling up again', () => {
    const e = build('priority', true, 'on:\n  s1.go = 1\n  priority = 10')
    e.step()
    expect(e.priorityCeiling).toBe(10)
    expect(e.step().applied).toBe(true)
  })

  it('reads priority = N in the changes box', () => {
    const s = parseScript('on:\n  priority = pathMax + 1')
    expect(s.errors).toEqual([])
    expect(s.on.map((o) => o.kind)).toEqual(['jump'])
    expect(parseScript('on:\n  priority =').errors.length).toBe(1)
  })
})
