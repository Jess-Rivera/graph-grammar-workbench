// @kiberon-labs/quests — a composable library of graph-grammar modules for
// procedural quest generation. See README.md and the docs for the two ways to
// consume it (compose in TypeScript, or load a pre-built JSON grammar).

// ── Schema, validation & graph utilities ────────────────────────────────────
export * from './schema/index.ts'
export * from './validity/index.ts'
export { wlSignature, fnv1a } from './util/wl.ts'
export { reidGraph } from './util/reid.ts'
export { largestComponent, splitByComponents } from './util/component.ts'

// ── Composition: pick an archetype → compose → run ──────────────────────────
export { cores, coreFor, composeGrammar, composeQuest, stripTransitions, QUEST_ARCHETYPES } from './compose.ts'
export type { CoreDescriptor, QuestArchetype } from './compose.ts'

// ── The module registry: inspect the library, or pick a subset of layers ────
// Every core + stage/structure beat, with its metadata (key, folder, capability
// requirements). `modulesForCore(pattern)` returns the layers affine to an archetype.
export { REGISTRY, modulesFor, modulesForCore, affinityOf } from './modules/registry.ts'
export type { ModuleDescriptor, RegisteredModule } from './modules/registry.ts'

// ── Authoring: build your OWN game-specific beats and archetypes ─────────────
// The module DSL. A beat is a small set of rewrite rules that matches real world
// state and rewrites a slot into concrete quest structure. Write your own to ground
// the ideas in your game's mechanics (see the "Authoring modules" guide).
export {
  beatModule,
  matchModule,
  branchMatchModule,
  complicationModule,
  bondRevealModule,
  matchBeat,
  branchMatchBeat,
} from './modules/kit.ts'
export type { BeatDescriptor, MatchSpec, BeatStep, MotivationSpec, StageKey } from './modules/kit.ts'
