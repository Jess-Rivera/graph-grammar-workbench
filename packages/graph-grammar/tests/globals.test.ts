import { describe, it, expect } from 'vitest'
import { Engine } from '../src/engine.ts'
import { plan, hasNodeLabeled } from '../src/plan.ts'
import { evalPredicate, evalRelation } from '../src/match.ts'
import { exportGrammar, importGrammar } from '../src/serialize.ts'
import { makeNode, emptyGraph } from '../src/graph.ts'
import { pn, rn, rule, grammar, incProp, globalValue } from '../src/builders.ts'
import type { GlobalVar, Graph, Rule } from '../src/types.ts'

/** A start graph with one node `A` carrying `props`. */
function oneNode(props: Record<string, number> = {}): Graph {
  const g = emptyGraph()
  g.nodes.push(makeNode('A', props))
  return g
}

/** A grammar over `oneNode` with the given rules and globals. */
function withGlobals(rules: Rule[], globals: GlobalVar[], props: Record<string, number> = {}) {
  const g = grammar('globals', rules, oneNode(props), { strategy: 'priority' })
  g.globals = globals
  return g
}

/** A rule that rewrites A to itself (so it can fire repeatedly) with extras. */
function selfRule(name: string, extras: Partial<Parameters<typeof rule>[0]> = {}): Rule {
  return rule({
    name,
    lhs: { nodes: [pn('a', 'A')], edges: [] },
    rhs: { nodes: [rn('a', 'A', { mapFrom: 'a' })], edges: [] },
    ...extras,
  })
}

describe('grammar globals', () => {
  it('max apps can be a global, read when the rule is considered', () => {
    const tick = selfRule('tick', {
      maxApplications: { global: 'cap' },
      setGlobals: { count: globalValue('count', 1) },
    })
    // `roll` fires first (higher priority) and sets the cap that `tick` then obeys.
    const roll = selfRule('roll', { priority: 10, maxApplications: 1, setGlobals: { cap: globalValue('rolled') } })
    const engine = new Engine(
      withGlobals(
        [roll, tick],
        [
          { name: 'rolled', value: 4, writable: false },
          { name: 'cap', value: 0, writable: true },
          { name: 'count', value: 0, writable: true },
        ],
      ),
    )
    engine.run()
    expect(engine.globals.cap).toBe(4)
    expect(engine.globals.count).toBe(4)
  })

  it('a max-apps global that is missing blocks the rule', () => {
    const tick = selfRule('tick', {
      maxApplications: { global: 'nope' },
      setGlobals: { count: globalValue('count', 1) },
    })
    const engine = new Engine(withGlobals([tick], [{ name: 'count', value: 0, writable: true }]))
    engine.run()
    expect(engine.globals.count).toBe(0)
  })

  it('a global max apps survives export and import', () => {
    const tick = selfRule('tick', { maxApplications: { global: 'cap' } })
    const g = withGlobals([tick], [{ name: 'cap', value: 2, writable: false }])
    const back = importGrammar(exportGrammar(g))
    expect(back.rules[0].maxApplications).toEqual({ global: 'cap' })
  })

  it('a predicate compares a prop against a global, with no node for it in the pattern', () => {
    expect(evalPredicate({ n: 3 }, { key: 'n', op: 'lt', value: { global: 'max' } }, { max: 5 })).toBe(true)
    expect(evalPredicate({ n: 5 }, { key: 'n', op: 'lt', value: { global: 'max' } }, { max: 5 })).toBe(false)
    expect(evalPredicate({ n: 5 }, { key: 'n', op: 'lt', value: { global: 'max', add: 1 } }, { max: 5 })).toBe(true)
    // a missing global fails a comparison instead of matching everything
    expect(evalPredicate({ n: 3 }, { key: 'n', op: 'lt', value: { global: 'nope' } }, { max: 5 })).toBe(false)
  })

  it('grows a prop up to a protected global maximum', () => {
    const grow = rule({
      name: 'grow',
      lhs: { nodes: [pn('a', 'A', { predicates: [{ key: 'n', op: 'lt', value: { global: 'max' } }] })], edges: [] },
      rhs: { nodes: [rn('a', 'A', { mapFrom: 'a', setProps: { n: incProp('a', 'n', 1) } })], edges: [] },
    })
    const engine = new Engine(withGlobals([grow], [{ name: 'max', value: 7, writable: false }], { n: 1 }))
    engine.run()
    expect(engine.graph.nodes[0].props.n).toBe(7)
  })

  it('writes a writable global, leaves the grammar untouched, and resets', () => {
    const tick = selfRule('tick', { maxApplications: 3, setGlobals: { count: globalValue('count', 1) } })
    const g = withGlobals([tick], [{ name: 'count', value: 0, writable: true }])
    const engine = new Engine(g)
    engine.run()
    expect(engine.globals.count).toBe(3)
    expect(g.globals![0].value).toBe(0)
    engine.reset()
    expect(engine.globals.count).toBe(0)
  })

  it('skips writes to a protected global', () => {
    const tick = selfRule('tick', { maxApplications: 3, setGlobals: { count: globalValue('count', 1) } })
    const engine = new Engine(withGlobals([tick], [{ name: 'count', value: 0, writable: false }]))
    engine.run()
    expect(engine.globals.count).toBe(0)
  })

  it('every expression in a firing reads the globals from before it fired', () => {
    const stamp = selfRule('stamp', {
      maxApplications: 1,
      setGlobals: { count: globalValue('count', 1) },
    })
    stamp.rhs.nodes[0].setProps = { seen: globalValue('count') }
    const engine = new Engine(withGlobals([stamp], [{ name: 'count', value: 4, writable: true }]))
    engine.run()
    expect(engine.graph.nodes[0].props.seen).toBe(4)
    expect(engine.globals.count).toBe(5)
  })

  it('uses a global as a random-range bound', () => {
    const roll = selfRule('roll', { maxApplications: 1 })
    roll.rhs.nodes[0].setProps = { v: { kind: 'randInt', min: { global: 'lo' }, max: { global: 'lo' } } }
    const engine = new Engine(withGlobals([roll], [{ name: 'lo', value: 9, writable: false }]))
    engine.run()
    expect(engine.graph.nodes[0].props.v).toBe(9)
  })

  it('an offset can be another global, on a global or a prop bound', () => {
    const vals = { pathMax: 10, adj: 3 }
    const lt = (n: number) =>
      evalPredicate({ n }, { key: 'n', op: 'lt', value: { global: 'pathMax', add: { global: 'adj' } } }, vals)
    expect(lt(12)).toBe(true)
    expect(lt(13)).toBe(false)
    // a missing offset global leaves the reference unresolved, so the comparison fails
    expect(
      evalPredicate({ n: 1 }, { key: 'n', op: 'lt', value: { global: 'pathMax', add: { global: 'nope' } } }, vals),
    ).toBe(false)

    const roll = selfRule('roll', {
      maxApplications: 1,
      setGlobals: {
        len: {
          kind: 'randInt',
          min: { global: 'pathMax', add: { global: 'adj' } },
          max: { global: 'pathMax', add: { global: 'adj' } },
        },
      },
    })
    roll.rhs.nodes[0].setProps = {
      v: {
        kind: 'randInt',
        min: { from: 'a', key: 'n', add: { global: 'adj' } },
        max: { from: 'a', key: 'n', add: { global: 'adj' } },
      },
    }
    const engine = new Engine(
      withGlobals(
        [roll],
        [
          { name: 'pathMax', value: 10, writable: false },
          { name: 'adj', value: 3, writable: false },
          { name: 'len', value: 0, writable: true },
        ],
        { n: 4 },
      ),
    )
    engine.run()
    expect(engine.globals.len).toBe(13)
    expect(engine.graph.nodes[0].props.v).toBe(7)
  })

  it('a relation offset can be a global', () => {
    const rel = { a: 'x', aKey: 'n', op: 'gt' as const, b: 'y', bKey: 'm', value: { global: 'gap' } }
    expect(evalRelation({ n: 9 }, { m: 5 }, rel, { gap: 3 })).toBe(true)
    expect(evalRelation({ n: 8 }, { m: 5 }, rel, { gap: 3 })).toBe(false)
    expect(evalRelation({ n: 9 }, { m: 5 }, rel, {})).toBe(false)
    // a blank value with eq still compares any props
    expect(evalRelation({ n: 'a' }, { m: 'a' }, { ...rel, op: 'eq', value: undefined })).toBe(true)
  })

  it('the planner treats states that differ only in a global as different states', () => {
    // `tick` changes nothing in the graph, only the global; `win` needs 3 ticks.
    const tick = selfRule('tick', { setGlobals: { count: globalValue('count', 1) } })
    const win = rule({
      name: 'win',
      priority: 1,
      lhs: {
        nodes: [pn('a', 'A', { predicates: [{ key: 'need', op: 'lte', value: { global: 'count' } }] })],
        edges: [],
      },
      rhs: { nodes: [rn('a', 'Goal', { mapFrom: 'a' })], edges: [] },
    })
    const result = plan(
      withGlobals([tick, win], [{ name: 'count', value: 0, writable: true }], { need: 3 }),
      hasNodeLabeled('Goal'),
    )
    expect(result.found).toBe(true)
    expect(result.steps.map((s) => s.ruleName)).toEqual(['tick', 'tick', 'tick', 'win'])
  })

  it('survives export and import', () => {
    const tick = selfRule('tick', { setGlobals: { count: globalValue('count', 1) } })
    tick.lhs.nodes[0].predicates = [{ key: 'n', op: 'lt', value: { global: 'max', add: 2 } }]
    const g = withGlobals(
      [tick],
      [
        { name: 'count', value: 0, writable: true },
        { name: 'max', value: 10, writable: false },
      ],
    )
    const back = importGrammar(exportGrammar(g))
    expect(back.globals).toEqual(g.globals)
    expect(back.rules[0].setGlobals).toEqual(tick.setGlobals)
    expect(back.rules[0].lhs.nodes[0].predicates).toEqual(tick.lhs.nodes[0].predicates)
  })
})
