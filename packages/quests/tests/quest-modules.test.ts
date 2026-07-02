import { describe, it, expect } from 'vitest'
import type { GNode, GEdge } from 'graph-grammar'
import { Engine, grammar } from 'graph-grammar'
import { modules as cores, type CoreDescriptor } from '../src/modules/0-core/index.ts'
import { REGISTRY, modulesForCore } from '../src/modules/registry.ts'
import { AugmentedQuestSchema } from '../src/schema/augmented-quest.ts'
import { nodeKindOf, edgeKindOf, CONTROL_NODE_LABELS, CONTROL_EDGE_LABELS } from '../src/schema/vocab.ts'
import { reidGraph } from '../src/util/reid.ts'
import { sampleQuest } from '../scripts/quest-sample.ts'
import { reifyGraph } from '../scripts/reify.ts'

// The composable quest-module library: a seeded core archetype + atomic, phase-
// gated beats over the canonical augmented-quest vocabulary. These tests assert
// every archetype composes into a schema-valid quest with a giver, a targeted
// goal, self-describing steps, and no relation that degrades to the generic `rel`.

const LAYERS = REGISTRY.filter((m) => m.folder !== '0-core')

function composeAndRun(core: CoreDescriptor) {
  const cg = core.build()
  const rules = [...cg.rules]
  // Compose only the layers affine to this archetype (the coherent product).
  for (const l of modulesForCore(core.pattern)) rules.push(...l.build().rules)
  const eng = new Engine(grammar(`compose ${core.key}`, rules, cg.start, cg.config))
  eng.run()
  const g = eng.graph
  const nodes = g.nodes.filter((n: GNode) => !CONTROL_NODE_LABELS.has(n.label))
  const ids = new Set(nodes.map((n: GNode) => n.id))
  const edges = g.edges.filter(
    (e: GEdge) => !CONTROL_EDGE_LABELS.has(e.label) && ids.has(e.source) && ids.has(e.target),
  )
  return { nodes, edges }
}

function toQuest(nodes: GNode[], edges: GEdge[]) {
  return {
    title: 'composed',
    game: 'test',
    url: 'about:blank',
    nodes: nodes.map((n) => {
      const k = nodeKindOf(n.label)
      return {
        id: n.id,
        type: k,
        action: k === 'Step' ? (n.props?.action as string | undefined) : undefined,
        props: n.props,
      }
    }),
    edges: edges.map((e) => ({ source: e.source, target: e.target, label: e.label, props: {} })),
  }
}

describe('quest modules: registry', () => {
  it('has the core archetypes and a body of layer beats, all uniquely keyed', () => {
    expect(cores.length).toBe(14)
    expect(LAYERS.length).toBeGreaterThanOrEqual(25)
    const keys = REGISTRY.map((m) => m.key)
    expect(new Set(keys).size).toBe(keys.length)
  })

  it('the library spans combat and non-combat modules (the requires manifest)', () => {
    const reqCombat = REGISTRY.filter((m) => m.requires.includes('Combat'))
    const noCombat = REGISTRY.filter((m) => !m.requires.includes('Combat'))
    expect(reqCombat.length).toBeGreaterThan(0)
    expect(noCombat.length).toBeGreaterThan(0)
  })
})

describe('quest modules: every archetype composes into a valid quest', () => {
  for (const core of cores) {
    it(`${core.key}: schema-valid, has a giver + targeted goal, no rel edges`, () => {
      const { nodes, edges } = composeAndRun(core)
      const quest = toQuest(nodes, edges)

      // Validates against the canonical augmented-quest schema (one Start, every
      // Step self-describing with objective/completion/interaction).
      const parsed = AugmentedQuestSchema.safeParse(quest)
      expect(parsed.success, parsed.success ? '' : JSON.stringify(parsed.error.issues.slice(0, 3))).toBe(true)

      // Invariants the user asked for. The giver is an NPC that `gives` the opening
      // step — usually role:'giver', but in a SELF-COMMISSIONED quest (e.g. an escort
      // the charge themselves hired) the giver IS the target/charge node, so check the
      // structural `gives` edge rather than the role alone. (No dedicated 'Giver' label —
      // keeps NPC matching abstract.)
      const givers = new Set(edges.filter((e) => e.label === 'gives').map((e) => e.source))
      expect(
        nodes.some((n) => n.label === 'NPC' && (n.props?.role === 'giver' || givers.has(n.id))),
        'has a giver NPC',
      ).toBe(true)
      expect(
        nodes.some((n) => n.label === 'Giver'),
        'no concrete Giver label',
      ).toBe(false)
      expect(
        edges.some((e) => e.label === 'targets'),
        'goal targets an entity',
      ).toBe(true)
      expect(
        nodes.some((n) => n.label === 'Location'),
        'actions are sited in places',
      ).toBe(true)
      // Step labels are the abstract 'Step' — never a concrete action verb. A
      // beat is any action-bearing node (the Start/End terminals also carry the
      // quest's overarching `objective`, so filter on `action`, not `objective`).
      expect(
        nodes.filter((n) => n.props?.action).every((n) => n.label === 'Step'),
        'steps use the abstract Step label',
      ).toBe(true)

      // No relation degrades to the generic `rel` kind.
      const rel = edges.filter((e) => edgeKindOf(e.label) === 'rel').map((e) => e.label)
      expect(rel, `unmapped edges: ${rel.join(',')}`).toHaveLength(0)
    })
  }
})

describe('quest modules: emergent structure (multi-seed)', () => {
  // Compose heist + all layers across many seeds and assert the structural
  // capabilities (gated branching, failure, prerequisite chaining, reconciliation)
  // both MANIFEST and never VIOLATE their gating.
  const core = cores.find((c) => c.key === 'heist')!
  const heistLayers = modulesForCore(core.pattern)
  const runs = Array.from({ length: 80 }, (_, i) => {
    const cg = core.build()
    const rules = [...cg.rules]
    for (const l of heistLayers) rules.push(...l.build().rules)
    const eng = new Engine(grammar('heist', rules, cg.start, { ...cg.config, seed: i + 1 }))
    eng.run()
    const g = eng.graph
    const acts = g.nodes.filter((n: GNode) => n.props?.action).map((n: GNode) => n.props!.action as string)
    return {
      acts,
      g,
      leverage: g.nodes.some((n: GNode) => n.props?.role === 'leverage'),
      // the heist's native prerequisite chain: learn the hidden passage (sets `passageKnown` on the
      // vault) → slip through it (the `slip-in` step, which can ONLY fire on a passageKnown vault).
      passageKnown: g.nodes.some((n: GNode) => n.props?.passageKnown),
      slippedIn: acts.includes('slip-in'),
    }
  })

  it('require-gating is never violated (a required fact is always present)', () => {
    // Only `require`-based gating is an end-state guarantee: a required fact, once
    // reified, persists. (`forbid`-based gating is a firing-time guarantee — the
    // forbidden fact can be added by a later beat — so it is not asserted here.)
    for (const r of runs) {
      if (r.acts.includes('bluff')) expect(r.leverage, 'bluff requires leverage').toBe(true)
      if (r.acts.includes('leverage')) expect(r.leverage, 'leverage-use requires the leverage fact').toBe(true)
      // the hidden-passage chain: you can only SLIP IN once the passage-secret was learned.
      if (r.slippedIn) expect(r.passageKnown, 'slipping in requires the passage-secret learned').toBe(true)
    }
  })

  it('branching, failure, and prerequisite chaining all manifest somewhere', () => {
    const any = (p: (r: (typeof runs)[number]) => boolean) => runs.some(p)
    expect(
      any((r) => r.g.nodes.some((n: GNode) => n.label === 'Choice')),
      'a Choice branch appears',
    ).toBe(true)
    expect(
      any((r) => r.g.edges.some((e: GEdge) => e.label === 'fails_to')),
      'a failure branch appears',
    ).toBe(true)
    expect(
      // a prerequisite-gated path appears: heist's native one is the hidden-passage chain (learn →
      // slip in), with leverage/bluff still accepted for completeness.
      any((r) => r.slippedIn || r.acts.includes('bluff') || r.acts.includes('leverage')),
      'a prerequisite-gated path appears',
    ).toBe(true)
  })

  it('every quest terminates: no leftover slots, control ledger kept, goal resolved, single component', () => {
    // Standalone STATE/LEDGER nodes that are intentionally NOT part of the narrative spine: the
    // Control knob (kept now, as a generation ledger) and the Player node. Excluded from the
    // single-component check (they carry no structural edges by design).
    const STANDALONE = new Set(['Control', 'Player'])
    for (const r of runs) {
      // The scaffolding SLOTS / frontier must all be gone — but the Control ledger is kept.
      expect(
        r.g.nodes.some((n: GNode) => CONTROL_NODE_LABELS.has(n.label) && n.label !== 'Control'),
        'no leftover scaffolding slots',
      ).toBe(false)
      expect(
        r.g.nodes.some((n: GNode) => n.label === 'Control'),
        'the Control ledger is kept',
      ).toBe(true)
      expect(
        r.g.edges.some((e: GEdge) => e.label === 'targets'),
        'goal present',
      ).toBe(true)
      // Single weakly-connected component over the NARRATIVE nodes (the parallel fork/join must
      // splice back into the spine, no dangling sub-graph). Standalone state nodes are excluded.
      const narrative = r.g.nodes.filter((n: GNode) => !STANDALONE.has(n.label))
      const live = new Set(narrative.map((n: GNode) => n.id))
      const adj = new Map<string, string[]>()
      for (const n of narrative) adj.set(n.id, [])
      for (const e of r.g.edges) {
        if (!live.has(e.source) || !live.has(e.target)) continue
        adj.get(e.source)?.push(e.target)
        adj.get(e.target)?.push(e.source)
      }
      const seen = new Set<string>([narrative[0].id])
      const stack = [narrative[0].id]
      while (stack.length) {
        const x = stack.pop()!
        for (const y of adj.get(x) ?? [])
          if (!seen.has(y)) {
            seen.add(y)
            stack.push(y)
          }
      }
      expect(seen.size, 'graph is a single connected component').toBe(narrative.length)
    }
  })
})

// ============================================================================
// COHERENCE REGRESSIONS — the contradictory branch patterns we have hit and fixed
// must stay fixed. Two kinds, over a broad fixed-seed corpus (every archetype × many
// seeds, reified the same way the product is):
//
//   1. SAME-PATH ACTION contradictions — two actions that must never both lie on one
//      path to a single ending (e.g. the player DOUBLE-CROSSES the patron — sells the
//      prize to a rival — and yet, on that same branch, still COLLECTS the patron's
//      reward). The walker reverse-reaches every End over the flow edges; a correct
//      double-cross DIVERGES to its own ending and never reaches the reward.
//   2. SAME-CAST FACT contradictions — two facts the reified CAST must never assert
//      together (e.g. a rescue whose patron's TRUE COMMISSION is to SILENCE the captive,
//      yet the captive is also "saved and sworn to you" — the iter-70 dark-rescue bug).
//
// Both lists are EXTENSIBLE: add a new flagged pattern as a row and it is enforced
// across the whole corpus.
// ============================================================================
describe('quest modules: coherence regressions (no self-contradicting branch)', () => {
  const SEEDS = Array.from({ length: 24 }, (_, i) => i + 1)
  const corpus = cores.flatMap((core) =>
    SEEDS.map((seed) => {
      const g = reidGraph(sampleQuest(core, seed))
      return { core: core.key, seed, g, story: reifyGraph(g, `${core.key}.s${seed}`).story }
    }),
  )

  // Flow edges that define "this step can lead to that one" along a path to an ending.
  const FLOW = new Set(['then', 'begins', 'choice', 'rejoin', 'fails_to'])
  // The set of Step `action`s on ANY path that reaches `endId` (reverse reachability over flow edges).
  // A DIVERGENT ending is only reachable through its own branch, so its action set excludes the main
  // spine past the fork — which is exactly why a double-cross diverge can never also "collect the reward".
  function actionsLeadingTo(g: { nodes: GNode[]; edges: GEdge[] }, endId: string): Set<string> {
    const rev = new Map<string, string[]>()
    for (const e of g.edges)
      if (FLOW.has(e.label)) {
        const arr = rev.get(e.target) ?? []
        arr.push(e.source)
        rev.set(e.target, arr)
      }
    const byId = new Map(g.nodes.map((n) => [n.id, n]))
    const seen = new Set<string>([endId])
    const stack = [endId]
    const acts = new Set<string>()
    while (stack.length) {
      const x = stack.pop()!
      const a = byId.get(x)?.props?.action
      if (a) acts.add(String(a))
      for (const p of rev.get(x) ?? [])
        if (!seen.has(p)) {
          seen.add(p)
          stack.push(p)
        }
    }
    return acts
  }

  // 1. ── SAME-PATH ACTION contradictions ─────────────────────────────────────
  const PATH_CONTRADICTIONS: Array<{ name: string; a: Set<string>; b: Set<string> }> = [
    {
      // THE FLAGGED CASE: double-cross the patron (sell the prize to a rival / highest bidder — a
      // pt-double-cross DIVERGE) AND then collect the patron's reward (de-claim-due `collect`) on the
      // SAME branch. NB `sell-out` is the moral-layer FACTION move, not a patron double-cross, so it is
      // deliberately NOT here — preying on a faction does not contradict being paid by your patron.
      name: 'double-cross the patron, yet collect the patron’s reward on the same branch',
      a: new Set(['sell', 'sell-highest']),
      b: new Set(['collect']),
    },
  ]

  for (const c of PATH_CONTRADICTIONS) {
    it(`never: ${c.name}`, () => {
      const offenders: string[] = []
      for (const q of corpus)
        for (const end of q.g.nodes.filter((n) => n.label === 'End')) {
          const acts = actionsLeadingTo(q.g, end.id)
          const hitA = [...c.a].find((x) => acts.has(x))
          const hitB = [...c.b].find((x) => acts.has(x))
          if (hitA && hitB)
            offenders.push(
              `${q.core} s${q.seed} → ending "${q.g.nodes.find((n) => n.id === end.id)?.props?.outcome ?? 'main'}" (${hitA} + ${hitB})`,
            )
        }
      expect(offenders, `contradictory pair on one path:\n  ${offenders.slice(0, 10).join('\n  ')}`).toHaveLength(0)
    })
  }

  // 2. ── SAME-CAST FACT contradictions ───────────────────────────────────────
  it('never: a rescue patron who means to SILENCE the captive, yet the captive is "saved and sworn to you"', () => {
    // iter-70 regression. A `trueIntent` rescue patron (the captive is to be silenced) must SUPPRESS the
    // freed-ally aftermath in reify — otherwise the cast asserts both "the one you bring back is to be
    // silenced" AND "brought safe out of captivity ... sworn to you", a flat contradiction. Scoped to
    // rescue, where the silence-intent and the freed captive are the SAME person.
    const offenders: string[] = []
    for (const q of corpus) {
      if (q.core !== 'rescue') continue
      const darkCommission = /The true commission/.test(q.story)
      const swornFreedAlly = /brought safe out of captivity|owes you their liberty/.test(q.story)
      if (darkCommission && swornFreedAlly) offenders.push(`${q.core} s${q.seed}`)
    }
    expect(offenders, `dark-rescue contradiction (silence + sworn-ally) in:\n  ${offenders.join('\n  ')}`).toHaveLength(
      0,
    )
  })

  it('never: a settlement asserted as BOTH spared the blight and stricken by it in the cast', () => {
    // spreading-blight regression. The containment aftermath ("X is spared the spread") must not co-assert
    // with a flat "its folk stricken" — when the choice fires, the fork's own option text carries the
    // spare-or-strike stakes; the bare containment line renders only when no harvest option is in play.
    const offenders: string[] = []
    for (const q of corpus)
      if (/is spared the spread/.test(q.story) && /its folk stricken now/.test(q.story))
        offenders.push(`${q.core} s${q.seed}`)
    expect(offenders, `blight spared+stricken co-asserted in:\n  ${offenders.join('\n  ')}`).toHaveLength(0)
  })

  it('sanity: the corpus actually exercises the guarded patterns (double-cross + dark commission both occur)', () => {
    // Guards against the regression tests silently passing because the pattern stopped generating at all
    // (e.g. a worldgen gate broke). If these ever hit 0, the "never" tests above are no longer meaningful.
    const doubleCrossSeen = corpus.some((q) =>
      q.g.nodes.some((n) => n.props?.action === 'sell' || n.props?.action === 'sell-highest'),
    )
    const darkCommissionSeen = corpus.some((q) => /The true commission/.test(q.story))
    expect(doubleCrossSeen, 'a double-cross branch occurs somewhere in the corpus').toBe(true)
    expect(darkCommissionSeen, 'a true-commission patron occurs somewhere in the corpus').toBe(true)
  })
})
