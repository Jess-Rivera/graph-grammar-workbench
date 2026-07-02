import { Engine, grammar, resetCounter } from 'graph-grammar'
import type { GNode, GEdge, Grammar } from 'graph-grammar'
import { modules as cores } from './modules/0-core/index.ts'
import type { CoreDescriptor } from './modules/0-core/index.ts'
import { modulesForCore } from './modules/registry.ts'
import { STRIPPED_NODE_LABELS, CONTROL_EDGE_LABELS } from './schema/vocab.ts'

// ============================================================================
// The public composition API. A quest is generated in three moves:
//   1. pick an archetype CORE (a seeded spine — rescue, fetch, slay, …),
//   2. COMPOSE it with the stage/structure layers affine to it (`composeGrammar`),
//   3. RUN the grammar and strip the generator's scaffolding (`composeQuest`).
// Games that want to run the engine themselves (a custom strategy, partial
// generation) use `composeGrammar`; games that just want a finished quest graph
// use `composeQuest`.
// ============================================================================

export { cores }
export type { CoreDescriptor }

/** The quest archetypes this library ships (the seeded cores). */
export const QUEST_ARCHETYPES = [
  'compete',
  'defend',
  'escape',
  'escort',
  'explore',
  'fetch',
  'heist',
  'hunt',
  'investigate',
  'negotiate',
  'provision',
  'rescue',
  'slay',
  'survive',
] as const
export type QuestArchetype = (typeof QUEST_ARCHETYPES)[number]

/** Look up a shipped archetype core by its pattern tag (throws on an unknown archetype). */
export function coreFor(archetype: QuestArchetype): CoreDescriptor {
  const found = cores.find((c) => c.pattern === archetype)
  if (!found) throw new Error(`unknown quest archetype: ${archetype}`)
  return found
}

/**
 * Compose the full grammar for an archetype — its core spine PLUS every stage and
 * structure layer affine to it. The result is a runnable {@link Grammar}: hand it to
 * the graph-grammar `Engine` yourself (to pick a strategy, or generate partially), or
 * pass the core straight to {@link composeQuest} for a finished graph.
 *
 * Deterministic when `seed` is supplied; the archetype's default world otherwise.
 */
export function composeGrammar(core: CoreDescriptor, seed?: number): Grammar {
  const cg = core.build(seed)
  const rules = [...cg.rules]
  for (const layer of modulesForCore(core.pattern)) rules.push(...layer.build().rules)
  return grammar(`quest · ${core.title}`, rules, cg.start, seed != null ? { ...cg.config, seed } : cg.config)
}

/**
 * Remove `transition` filler steps (the slot-resolver's empty-stage no-ops) and bridge
 * their `then` neighbours, so an empty stage simply is not represented. Iterative; only
 * `then` edges touch these nodes, so connectivity is preserved.
 */
export function stripTransitions(nodes: GNode[], edges: GEdge[]): { nodes: GNode[]; edges: GEdge[] } {
  let ns = nodes
  let es = edges
  for (;;) {
    const t = ns.find(
      (n) => n.label === 'Step' && (n.props as Record<string, unknown> | undefined)?.action === 'transition',
    )
    if (!t) break
    const preds = es.filter((e) => e.label === 'then' && e.target === t.id).map((e) => e.source)
    const succs = es.filter((e) => e.label === 'then' && e.source === t.id).map((e) => e.target)
    ns = ns.filter((n) => n.id !== t.id)
    es = es.filter((e) => e.source !== t.id && e.target !== t.id)
    for (const p of preds)
      for (const s of succs)
        if (p !== s && !es.some((e) => e.label === 'then' && e.source === p && e.target === s))
          es.push({ id: `e_bridge_${p}_${s}`, source: p, target: s, label: 'then', directed: true, props: {} } as GEdge)
  }
  return { nodes: ns, edges: es }
}

/**
 * Compose AND run an archetype into a finished quest graph — the graph a game consumes,
 * with the generator's control scaffolding (frontier slots, the Control ledger) and the
 * empty-stage transitions stripped out. Deterministic when `seed` is given; varied per
 * call when omitted.
 *
 * @example
 * import { coreFor, composeQuest } from '@kiberon-labs/quests'
 * const quest = composeQuest(coreFor('heist'), 42)
 * // quest.nodes / quest.edges — walk them to drive your game's side effects.
 */
export function composeQuest(core: CoreDescriptor, seed?: number): { nodes: GNode[]; edges: GEdge[] } {
  resetCounter()
  const eng = new Engine(composeGrammar(core, seed))
  eng.run()
  const g = eng.graph
  const live = g.nodes.filter((n: GNode) => !STRIPPED_NODE_LABELS.has(n.label))
  const ids = new Set(live.map((n: GNode) => n.id))
  const liveE = g.edges.filter(
    (e: GEdge) => !CONTROL_EDGE_LABELS.has(e.label) && ids.has(e.source) && ids.has(e.target),
  )
  return stripTransitions(live, liveE)
}
