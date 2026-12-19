import { describe, expect, it } from 'vitest'
import { rule, type Grammar } from 'graph-grammar'
import { linkedWith, linkRules, toRoman, unlinkRule } from '../src/links.ts'

const mk = (n: number): Grammar => ({
  id: 'g',
  name: 'g',
  rules: Array.from({ length: n }, (_, i) =>
    rule({ name: `r${i}`, lhs: { nodes: [], edges: [] }, rhs: { nodes: [], edges: [] } }),
  ),
  config: { strategy: 'random', seed: 1, maxSteps: 10 },
  start: { nodes: [], edges: [] },
})

describe('roman numerals', () => {
  it('writes them', () => {
    expect([1, 2, 3, 4, 5, 9, 14, 40, 90, 2024].map(toRoman)).toEqual([
      'I',
      'II',
      'III',
      'IV',
      'V',
      'IX',
      'XIV',
      'XL',
      'XC',
      'MMXXIV',
    ])
  })
})

describe('linked rules', () => {
  it('numbers the first set I and the next II', () => {
    const g = mk(4)
    const [a, b, c, d] = g.rules
    expect(linkRules(g, a.id, b.id)).toBe(true)
    expect(linkRules(g, c.id, d.id)).toBe(true)
    expect([a.link, b.link, c.link, d.link]).toEqual([1, 1, 2, 2])
  })

  it('adds a third rule to a set from either side', () => {
    const g = mk(3)
    const [a, b, c] = g.rules
    linkRules(g, a.id, b.id)
    linkRules(g, c.id, a.id)
    expect(c.link).toBe(1)
    expect(linkedWith(g, a).map((r) => r.name)).toEqual(['r1', 'r2'])
  })

  it('joins two sets into one', () => {
    const g = mk(4)
    const [a, b, c, d] = g.rules
    linkRules(g, a.id, b.id)
    linkRules(g, c.id, d.id)
    linkRules(g, b.id, c.id)
    expect(g.rules.map((r) => r.link)).toEqual([1, 1, 1, 1])
  })

  it('does nothing for a rule and itself or for a pair already linked', () => {
    const g = mk(2)
    const [a, b] = g.rules
    expect(linkRules(g, a.id, a.id)).toBe(false)
    linkRules(g, a.id, b.id)
    expect(linkRules(g, a.id, b.id)).toBe(false)
  })

  it('frees the last rule when a pair is split', () => {
    const g = mk(2)
    const [a, b] = g.rules
    linkRules(g, a.id, b.id)
    expect(unlinkRule(g, a.id)).toBe(true)
    expect([a.link, b.link]).toEqual([undefined, undefined])
  })

  it('keeps a bigger set together when one leaves', () => {
    const g = mk(3)
    const [a, b, c] = g.rules
    linkRules(g, a.id, b.id)
    linkRules(g, a.id, c.id)
    unlinkRule(g, c.id)
    expect([a.link, b.link, c.link]).toEqual([1, 1, undefined])
  })
})
