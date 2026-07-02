import { describe, it, expect } from 'vitest'
import type { Grammar } from 'graph-grammar'
import { grammar, rule, pn, rn, makeNode, emptyGraph } from 'graph-grammar'
import { mergeGrammars, type GrammarModule } from '../src/mergeGrammars.ts'

// A tiny grammar factory: one rule (A -> B) over a start graph of `startLabel`
// nodes, with the given config knobs. Enough to exercise the merge policy.
function tinyGrammar(
  name: string,
  ruleName: string,
  startLabel: string,
  opts: {
    group?: string
    maxSteps?: number
    maxNodes?: number
    strategy?: Grammar['config']['strategy']
    seed?: number
  } = {},
): Grammar {
  const start = emptyGraph()
  start.nodes.push(makeNode(startLabel, {}, 0, 0))
  const r = rule({
    name: ruleName,
    group: opts.group,
    lhs: { nodes: [pn('a', 'A')], edges: [] },
    rhs: { nodes: [rn('b', 'B', { mapFrom: 'a' })], edges: [] },
  })
  return grammar(name, [r], start, {
    strategy: opts.strategy,
    seed: opts.seed,
    maxSteps: opts.maxSteps,
    maxNodes: opts.maxNodes,
  })
}

const mod = (key: string, g: Grammar, title = g.name): GrammarModule => ({ key, title, grammar: g })

describe('mergeGrammars', () => {
  it('returns null for an empty module set', () => {
    expect(mergeGrammars([])).toBeNull()
  })

  it('single module: returns the grammar essentially unchanged (no namespacing)', () => {
    const g = tinyGrammar('Solo', 'Grow', 'A', { group: 'phase1' })
    const merged = mergeGrammars([mod('solo', g)])!
    expect(merged.rules).toHaveLength(1)
    // single-module = old behaviour: rule name/group untouched
    expect(merged.rules[0].name).toBe('Grow')
    expect(merged.rules[0].group).toBe('phase1')
    expect(merged.start.nodes[0].label).toBe('A')
  })

  it('single module: is a deep clone (mutating the result does not touch the source)', () => {
    const g = tinyGrammar('Solo', 'Grow', 'A')
    const merged = mergeGrammars([mod('solo', g)])!
    merged.rules[0].name = 'Mutated'
    expect(g.rules[0].name).toBe('Grow')
  })

  it('unions the rules of every module', () => {
    const a = tinyGrammar('Alpha', 'GrowA', 'A')
    const b = tinyGrammar('Beta', 'GrowB', 'B')
    const merged = mergeGrammars([mod('a', a), mod('b', b)])!
    expect(merged.rules).toHaveLength(2)
  })

  it('namespaces rule names and groups by module title when composing', () => {
    const a = tinyGrammar('Alpha', 'Grow', 'A', { group: 'phase1' })
    const b = tinyGrammar('Beta', 'Grow', 'B') // same rule name, no group
    const merged = mergeGrammars([mod('a', a, 'Alpha'), mod('b', b, 'Beta')])!
    const names = merged.rules.map((r) => r.name)
    expect(names).toContain('Alpha · Grow')
    expect(names).toContain('Beta · Grow')
    const groups = merged.rules.map((r) => r.group)
    expect(groups).toContain('Alpha / phase1') // existing group nested under module
    expect(groups).toContain('Beta') // no original group -> module name
  })

  it('gives composed rules fresh, unique ids so two modules cannot clash', () => {
    const a = tinyGrammar('Alpha', 'Grow', 'A')
    const b = tinyGrammar('Beta', 'Grow', 'B')
    // Force an id collision across the two source grammars.
    b.rules[0].id = a.rules[0].id
    const merged = mergeGrammars([mod('a', a), mod('b', b)])!
    const ids = merged.rules.map((r) => r.id)
    expect(new Set(ids).size).toBe(ids.length) // all unique
    expect(ids).not.toContain(a.rules[0].id) // re-id'd, not reused
  })

  it('uses the FIRST module as primary for the start axiom', () => {
    const a = tinyGrammar('Alpha', 'GrowA', 'A')
    const b = tinyGrammar('Beta', 'GrowB', 'B')
    const merged = mergeGrammars([mod('a', a), mod('b', b)])!
    expect(merged.start.nodes[0].label).toBe('A') // from the primary (first)
  })

  it('takes the primary config strategy/seed and the max of bounded knobs', () => {
    const a = tinyGrammar('Alpha', 'GrowA', 'A', { strategy: 'priority', seed: 7, maxSteps: 100, maxNodes: 50 })
    const b = tinyGrammar('Beta', 'GrowB', 'B', { strategy: 'random', seed: 9, maxSteps: 300, maxNodes: 80 })
    const merged = mergeGrammars([mod('a', a), mod('b', b)])!
    expect(merged.config.strategy).toBe('priority') // primary wins
    expect(merged.config.seed).toBe(7) // primary wins
    expect(merged.config.maxSteps).toBe(300) // max
    expect(merged.config.maxNodes).toBe(80) // max
  })

  it('treats maxNodes === 0 (unbounded) as dominating the merge', () => {
    const a = tinyGrammar('Alpha', 'GrowA', 'A', { maxNodes: 0 })
    const b = tinyGrammar('Beta', 'GrowB', 'B', { maxNodes: 80 })
    const merged = mergeGrammars([mod('a', a), mod('b', b)])!
    expect(merged.config.maxNodes).toBe(0) // any 0 => unbounded
  })
})
