import { describe, it, expect } from 'vitest'
import type { Grammar } from 'graph-grammar'
import { grammar, rule, pn, rn, makeNode, emptyGraph } from 'graph-grammar'
import { AppState } from '../src/state.ts'

// A tiny grammar: one rule (`ruleName`: A -> B) over a start graph of a single
// `startLabel` node. Mirrors the factory in mergeGrammars.test.ts.
function tinyGrammar(name: string, ruleName: string, startLabel: string): Grammar {
  const start = emptyGraph()
  start.nodes.push(makeNode(startLabel, {}, 0, 0))
  const r = rule({
    name: ruleName,
    lhs: { nodes: [pn('a', 'A')], edges: [] },
    rhs: { nodes: [rn('b', 'B', { mapFrom: 'a' })], edges: [] },
  })
  return grammar(name, [r], start, {})
}

// Composed (multi-module) rule names are namespaced "<title> · <ruleName>"; a
// single enabled module keeps the original name. This helper matches either so
// assertions read by the underlying rule name.
const hasRule = (app: AppState, ruleName: string) =>
  app.grammar.rules.some((r) => r.name === ruleName || r.name.endsWith(`· ${ruleName}`))

describe('AppState grammar modules: enable/disable/delete', () => {
  it('a disabled module is kept but its rules are excluded from the composed grammar', () => {
    const app = new AppState()
    app.addGrammarModule('a', tinyGrammar('Alpha', 'GrowA', 'A'), 'Alpha')
    app.addGrammarModule('b', tinyGrammar('Beta', 'GrowB', 'B'), 'Beta')
    expect(app.grammar.rules).toHaveLength(2)

    app.setModuleEnabled('b', false)
    // Still tracked (stays in the sidebar list) ...
    expect(app.isModuleLoaded('b')).toBe(true)
    expect(app.loadedModules.map((m) => m.key)).toEqual(['a', 'b'])
    // ... but its rule is no longer composed in.
    expect(app.grammar.rules).toHaveLength(1)
    expect(hasRule(app, 'GrowA')).toBe(true)
    expect(hasRule(app, 'GrowB')).toBe(false)

    // Re-enabling restores it with no re-import.
    app.setModuleEnabled('b', true)
    expect(app.grammar.rules).toHaveLength(2)
    expect(hasRule(app, 'GrowB')).toBe(true)
  })

  it('primary falls through to the first ENABLED module for start/config', () => {
    const app = new AppState()
    app.addGrammarModule('a', tinyGrammar('Alpha', 'GrowA', 'A'), 'Alpha')
    app.addGrammarModule('b', tinyGrammar('Beta', 'GrowB', 'B'), 'Beta')
    // Both enabled: primary = first loaded = Alpha (start label A).
    expect(app.grammar.start.nodes[0].label).toBe('A')
    expect(app.loadedModules.find((m) => m.primary)?.key).toBe('a')

    // Disable the first: primary should fall through to Beta (start label B).
    app.setModuleEnabled('a', false)
    expect(app.grammar.start.nodes[0].label).toBe('B')
    expect(app.loadedModules.find((m) => m.primary)?.key).toBe('b')
  })

  it('falls back to a blank grammar (no crash) when zero modules are enabled', () => {
    const app = new AppState()
    app.addGrammarModule('a', tinyGrammar('Alpha', 'GrowA', 'A'), 'Alpha')
    app.setModuleEnabled('a', false)
    // Module stays listed; the active grammar is empty but coherent.
    expect(app.isModuleLoaded('a')).toBe(true)
    expect(app.grammar.rules).toHaveLength(0)
    expect(app.loadedModules.some((m) => m.primary)).toBe(false)
    // Engine is rebuilt on the fallback grammar (no throw on step).
    expect(() => app.step()).not.toThrow()
  })

  it('toggleModuleEnabled flips the flag and recomposes', () => {
    const app = new AppState()
    app.addGrammarModule('a', tinyGrammar('Alpha', 'GrowA', 'A'), 'Alpha')
    expect(app.isModuleEnabled('a')).toBe(true)
    expect(app.toggleModuleEnabled('a')).toBe(false)
    expect(app.isModuleEnabled('a')).toBe(false)
    expect(app.grammar.rules).toHaveLength(0)
    expect(app.toggleModuleEnabled('a')).toBe(true)
    expect(app.grammar.rules).toHaveLength(1)
  })

  it('removeGrammarModule deletes a module entirely', () => {
    const app = new AppState()
    app.addGrammarModule('a', tinyGrammar('Alpha', 'GrowA', 'A'), 'Alpha')
    app.addGrammarModule('b', tinyGrammar('Beta', 'GrowB', 'B'), 'Beta')
    app.removeGrammarModule('a')
    expect(app.isModuleLoaded('a')).toBe(false)
    expect(app.loadedModules.map((m) => m.key)).toEqual(['b'])
    // Beta is now the only (and primary) module.
    expect(app.loadedModules[0].primary).toBe(true)
    expect(app.grammar.start.nodes[0].label).toBe('B')
  })

  it('re-adding a disabled module preserves its disabled state', () => {
    const app = new AppState()
    app.addGrammarModule('a', tinyGrammar('Alpha', 'GrowA', 'A'), 'Alpha')
    app.setModuleEnabled('a', false)
    // Refresh the same key (e.g. re-import / re-toggle in a gallery).
    app.addGrammarModule('a', tinyGrammar('Alpha', 'GrowA2', 'A'), 'Alpha')
    expect(app.isModuleEnabled('a')).toBe(false)
    expect(app.grammar.rules).toHaveLength(0)
  })

  it('addGrammarModule starts a fresh module enabled', () => {
    const app = new AppState()
    app.addGrammarModule('a', tinyGrammar('Alpha', 'GrowA', 'A'), 'Alpha')
    expect(app.isModuleEnabled('a')).toBe(true)
    expect(app.loadedModules[0].enabled).toBe(true)
  })

  it('reorderRules moves a rule to just before the target rule', () => {
    const app = new AppState()
    const r = (name: string) =>
      rule({
        name,
        lhs: { nodes: [pn('a', 'A')], edges: [] },
        rhs: { nodes: [rn('b', 'B', { mapFrom: 'a' })], edges: [] },
      })
    const start = emptyGraph()
    start.nodes.push(makeNode('A', {}, 0, 0))
    const rules = [r('r0'), r('r1'), r('r2'), r('r3')]
    app.loadGrammar(grammar('Flat', rules, start, {}))
    const ids = rules.map((x) => x.id)

    // Drag r0 onto r2 -> r0 lands just before r2.
    app.reorderRules(ids[0], ids[2])
    expect(app.grammar.rules.map((x) => x.name)).toEqual(['r1', 'r0', 'r2', 'r3'])

    // Unknown ids and self-drops are no-ops.
    app.reorderRules('nope', ids[1])
    app.reorderRules(ids[1], ids[1])
    expect(app.grammar.rules.map((x) => x.name)).toEqual(['r1', 'r0', 'r2', 'r3'])
  })

  it('reorderRuleGroups moves whole groups, keeping intra-group order', () => {
    const app = new AppState()
    const r = (name: string, group: string) =>
      rule({
        name,
        group,
        lhs: { nodes: [pn('a', 'A')], edges: [] },
        rhs: { nodes: [rn('b', 'B', { mapFrom: 'a' })], edges: [] },
      })
    const start = emptyGraph()
    start.nodes.push(makeNode('A', {}, 0, 0))
    // Groups in source order: G1 (r1, r2), then G2 (r3).
    app.loadGrammar(grammar('Grouped', [r('r1', 'G1'), r('r2', 'G1'), r('r3', 'G2')], start, {}))
    expect(app.grammar.rules.map((x) => x.name)).toEqual(['r1', 'r2', 'r3'])

    // Pull G2 in front of G1; rules within G1 keep their relative order.
    app.reorderRuleGroups(['G2', 'G1'])
    expect(app.grammar.rules.map((x) => x.name)).toEqual(['r3', 'r1', 'r2'])
  })

  it('Add composes onto an already-loaded grammar instead of replacing it', () => {
    // Mirrors the UI: a grammar loaded via loadGrammar (example/import) tracks
    // NO modules. The first "Add grammars…" must keep that grammar, not swap it.
    const app = new AppState()
    app.loadGrammar(tinyGrammar('Alpha', 'GrowA', 'A'))
    expect(app.loadedModules).toHaveLength(0)
    expect(hasRule(app, 'GrowA')).toBe(true)

    app.addGrammarModule('b', tinyGrammar('Beta', 'GrowB', 'B'), 'Beta')
    // Both the seeded Alpha and the added Beta are now composed in.
    expect(app.grammar.rules).toHaveLength(2)
    expect(hasRule(app, 'GrowA')).toBe(true)
    expect(hasRule(app, 'GrowB')).toBe(true)
    // Alpha (the previously-loaded grammar) is the primary / start provider.
    expect(app.grammar.start.nodes[0].label).toBe('A')
    expect(app.loadedModules.find((m) => m.primary)?.title).toBe('Alpha')
  })

  it('reorderModules changes the primary/start and rule composition order', () => {
    const app = new AppState()
    app.addGrammarModule('a', tinyGrammar('Alpha', 'GrowA', 'A'), 'Alpha')
    app.addGrammarModule('b', tinyGrammar('Beta', 'GrowB', 'B'), 'Beta')
    expect(app.loadedModules.map((m) => m.key)).toEqual(['a', 'b'])
    expect(app.grammar.start.nodes[0].label).toBe('A')

    app.reorderModules(['b', 'a'])
    expect(app.loadedModules.map((m) => m.key)).toEqual(['b', 'a'])
    // Primary (start provider) is now Beta; both rules still composed in.
    expect(app.loadedModules.find((m) => m.primary)?.key).toBe('b')
    expect(app.grammar.start.nodes[0].label).toBe('B')
    expect(app.grammar.rules).toHaveLength(2)

    // A partial / unknown-key list keeps unlisted modules and ignores junk.
    app.reorderModules(['a', 'zzz'])
    expect(app.loadedModules.map((m) => m.key)).toEqual(['a', 'b'])
  })

  it('adding/toggling a module preserves the live working graph (does not reset it)', () => {
    const app = new AppState()
    app.addGrammarModule('a', tinyGrammar('Alpha', 'GrowA', 'A'), 'Alpha')
    // Establish a distinctive working graph (3 X nodes) on the primary.
    const work = emptyGraph()
    work.nodes.push(makeNode('X', {}, 0, 0), makeNode('X', {}, 1, 0), makeNode('X', {}, 2, 0))
    app.setStartGraph(work)
    expect(app.engine.graph.nodes).toHaveLength(3)

    // Adding another module must NOT wipe the graph back to a start axiom.
    app.addGrammarModule('b', tinyGrammar('Beta', 'GrowB', 'B'), 'Beta')
    expect(app.engine.graph.nodes).toHaveLength(3)
    expect(app.engine.graph.nodes.every((n) => n.label === 'X')).toBe(true)

    // Toggling a module off and back on likewise preserves the graph.
    app.setModuleEnabled('b', false)
    expect(app.engine.graph.nodes).toHaveLength(3)
    app.setModuleEnabled('b', true)
    expect(app.engine.graph.nodes).toHaveLength(3)

    // Removing a module also preserves the graph.
    app.removeGrammarModule('b')
    expect(app.engine.graph.nodes).toHaveLength(3)
  })
})

describe('AppState batch runs (seed sweep)', () => {
  it('range mode runs consecutive seeds and captures each output', () => {
    const app = new AppState()
    app.loadGrammar(tinyGrammar('Alpha', 'GrowA', 'A'))
    const n = app.runBatch({ count: 3, mode: 'range', start: 10 })
    expect(n).toBe(3)
    expect(app.batchActive).toBe(true)
    expect(app.batchRuns.map((r) => r.seed)).toEqual([10, 11, 12])
    // First run is shown, and each run fired A->B once (one B node, no edges).
    expect(app.batchIndex).toBe(0)
    expect(app.batchRuns[0]).toMatchObject({ nodes: 1, edges: 0, steps: 1 })
  })

  it('navigation wraps and loads the shown run onto the engine', () => {
    const app = new AppState()
    app.loadGrammar(tinyGrammar('Alpha', 'GrowA', 'A'))
    app.runBatch({ count: 3, mode: 'range', start: 0 })
    app.showBatchRun(2)
    expect(app.batchIndex).toBe(2)
    app.nextBatchRun() // wraps past the end -> 0
    expect(app.batchIndex).toBe(0)
    app.prevBatchRun() // wraps before the start -> 2
    expect(app.batchIndex).toBe(2)
    // The engine host graph reflects the shown run (the rewritten B node).
    expect(app.engine.graph.nodes.some((x) => x.label === 'B')).toBe(true)
    // config.seed tracks the shown run so a follow-up Step/Reset reproduces it.
    expect(app.grammar.config.seed).toBe(2)
  })

  it('clearBatch and loading a grammar both drop the results', () => {
    const app = new AppState()
    app.loadGrammar(tinyGrammar('Alpha', 'GrowA', 'A'))
    app.runBatch({ count: 2, mode: 'random' })
    expect(app.batchActive).toBe(true)
    app.clearBatch()
    expect(app.batchActive).toBe(false)

    app.runBatch({ count: 2, mode: 'random' })
    expect(app.batchActive).toBe(true)
    app.loadGrammar(tinyGrammar('Beta', 'GrowB', 'B'))
    expect(app.batchActive).toBe(false)
  })
})
