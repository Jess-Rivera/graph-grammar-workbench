import { describe, expect, it } from 'vitest'
import type { Rule } from 'graph-grammar'
import { findLeftovers, removeLeftovers } from '../src/leftovers.ts'

function sample(): Rule {
  return {
    id: 'r',
    name: 'R',
    enabled: true,
    weight: 1,
    probability: 1,
    priority: 0,
    maxApplications: 0,
    lhs: {
      nodes: [
        { id: 'a', label: 'Tip', props: {}, setProps: { left: { kind: 'literal', value: 1 } } } as never,
        { id: 'b', label: 'Gate', props: {} },
      ],
      edges: [],
      relations: [
        { a: 'a', aKey: 'pos', op: 'lt', b: 'b', bKey: 'pos' },
        { a: 'gone1', aKey: 'rootPos', op: 'within', b: 'gone2', bKey: 'rootPos', value: 4 },
      ],
    },
    rhs: { nodes: [{ id: 'ra', label: 'Tip', props: {}, mapFrom: 'a' }], edges: [] },
    morphism: [
      { lhsNodeId: 'a', rhsNodeId: 'ra' },
      { lhsNodeId: 'gone1', rhsNodeId: 'ra' },
    ],
    embedding: [{ lhsNodeId: 'gone1', strategy: 'drop' } as never],
  } as Rule
}

describe('leftovers', () => {
  it('finds orphan relations, LHS set properties, stale mappings and embeddings', () => {
    const found = findLeftovers(sample())
    expect(found.map((l) => l.key.split(':')[0])).toEqual(['rel', 'set', 'map', 'emb'])
  })

  it('removes one at a time and keeps the live parts', () => {
    const rule = sample()
    findLeftovers(rule)[0].remove(rule)
    expect(rule.lhs.relations).toEqual([{ a: 'a', aKey: 'pos', op: 'lt', b: 'b', bKey: 'pos' }])
    expect(findLeftovers(rule)).toHaveLength(3)
  })

  it('removes all', () => {
    const rule = sample()
    expect(removeLeftovers(rule)).toBe(4)
    expect(findLeftovers(rule)).toHaveLength(0)
    expect(rule.morphism).toEqual([{ lhsNodeId: 'a', rhsNodeId: 'ra' }])
    expect(rule.embedding).toEqual([])
    expect('setProps' in rule.lhs.nodes[0]).toBe(false)
  })
})
