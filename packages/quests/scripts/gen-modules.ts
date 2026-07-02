import { mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Grammar, Rule, GNode, GEdge, PropExpr } from 'graph-grammar'
import { Engine, grammar, exportGrammar, importGrammar, exportGraph, resetCounter } from 'graph-grammar'
import { modules as cores } from '../src/modules/0-core/index.ts'
import { REGISTRY, modulesForCore } from '../src/modules/registry.ts'
import { AugmentedQuestSchema } from '../src/schema/augmented-quest.ts'
import { nodeKindOf, STRIPPED_NODE_LABELS, CONTROL_EDGE_LABELS } from '../src/schema/vocab.ts'
import { stripTransitions } from './quest-sample.ts'
import { dungeonGrammar, type DungeonType } from '../src/modules/worldgen/dungeon.ts'
import { villageGrammar } from '../src/modules/worldgen/village.ts'

// ============================================================================
// gen-modules — emit the composable quest-module library as Graph Grammar JSON.
//
// For every registered module we write `<folder>/<key>.grammar.json` (the engine
// grammar format, round-trip-validated via importGrammar). For every core
// archetype we ALSO write a composed quest grammar (core + all layers) and a
// generated SAMPLE quest graph (run to a fixpoint), validated against the
// canonical AugmentedQuestSchema. Finally a manifest.json records, per module,
// the capability requirements (the per-module manifest — combat flagged) and the
// interaction types its steps use. Output is deterministic (resetCounter) and
// lands in data/ — a committed, inspectable artifact (the JSON modules
// ARE the product, distinct from the gitignored data/ corpus).
//
//   pnpm --filter graph-grammar-quests modules
// ============================================================================

const here = dirname(fileURLToPath(import.meta.url))
const outRoot = join(here, '..', 'data')
rmSync(outRoot, { recursive: true, force: true })
for (const folder of new Set(REGISTRY.map((m) => m.folder))) mkdirSync(join(outRoot, folder), { recursive: true })
mkdirSync(join(outRoot, 'quests'), { recursive: true })

const writeJson = (rel: string, value: unknown) =>
  writeFileSync(join(outRoot, rel), JSON.stringify(value, null, 2) + '\n')
const writeGrammar = (rel: string, g: Grammar): number => {
  const json = exportGrammar(g) // engine grammar JSON (string)
  importGrammar(json) // round-trip validation — throws on malformed output
  writeFileSync(join(outRoot, rel), JSON.stringify(JSON.parse(json), null, 2) + '\n')
  return g.rules.length
}

/** Distinct Step `interaction` values a module's rules introduce (lit props). */
function interactionsOf(g: Grammar): string[] {
  const set = new Set<string>()
  for (const r of g.rules as Rule[]) {
    for (const n of r.rhs.nodes) {
      const p = (n.setProps as Record<string, PropExpr> | undefined)?.interaction
      if (p && p.kind === 'literal' && typeof p.value === 'string') set.add(p.value)
    }
  }
  return [...set].sort()
}

// ---- 1. per-module grammars + manifest -------------------------------------
interface ModuleManifest {
  key: string
  folder: string
  title: string
  requires: string[]
  combat: boolean
  interactions: string[]
  rules: number
  file: string
}
const manifest: ModuleManifest[] = []
let totalRules = 0
for (const m of REGISTRY) {
  resetCounter()
  const g = m.build()
  const rel = `${m.folder}/${m.key}.grammar.json`
  const rules = writeGrammar(rel, g)
  const interactions = interactionsOf(g)
  manifest.push({
    key: m.key,
    folder: m.folder,
    title: m.title,
    requires: m.requires,
    // `combat` = the module REQUIRES combat. A branching beat may OFFER a combat
    // option among alternatives without requiring it — that shows up in
    // `interactions` (which may include 'combat') but not here.
    combat: m.requires.includes('Combat'),
    interactions,
    rules,
    file: rel,
  })
  totalRules += rules
}

// ---- 2. composed archetype quests + validated sample graphs ----------------
// Only the layers AFFINE to each archetype compose into it (see modulesForCore),
// so a generated quest stays thematically coherent rather than accreting every
// scenario module from every other archetype.
interface QuestSummary {
  core: string
  grammarFile: string
  sampleFile: string
  steps: number
  nodes: number
  schemaValid: boolean
}
const quests: QuestSummary[] = []
for (const core of cores) {
  resetCounter()
  const cg = core.build()
  const rules: Rule[] = [...cg.rules]
  for (const l of modulesForCore(core.pattern)) rules.push(...l.build().rules)
  const composed = grammar(`quest · ${core.title}`, rules, cg.start, cg.config)
  const grammarFile = `quests/${core.key}.grammar.json`
  writeGrammar(grammarFile, composed)

  // Generate one sample quest by running the composed grammar to a fixpoint.
  const eng = new Engine(composed)
  eng.run()
  const g = eng.graph
  const liveNodes = g.nodes.filter((n: GNode) => !STRIPPED_NODE_LABELS.has(n.label))
  const ids = new Set(liveNodes.map((n: GNode) => n.id))
  const liveEdges = g.edges.filter(
    (e: GEdge) => !CONTROL_EDGE_LABELS.has(e.label) && ids.has(e.source) && ids.has(e.target),
  )
  // Strip the no-op `transition` filler steps and bridge the spine (finding #4).
  const sample = stripTransitions(liveNodes, liveEdges)
  const sampleFile = `quests/${core.key}.sample.graph.json`
  writeFileSync(join(outRoot, sampleFile), exportGraph(sample) + '\n')

  const questObj = {
    title: `Quest · ${core.title}`,
    game: 'gen-modules',
    url: 'about:blank',
    nodes: sample.nodes.map((n: GNode) => {
      const k = nodeKindOf(n.label)
      return {
        id: n.id,
        type: k,
        action: k === 'Step' ? (n.props?.action as string | undefined) : undefined,
        props: n.props,
      }
    }),
    edges: sample.edges.map((e: GEdge) => ({ source: e.source, target: e.target, label: e.label, props: {} })),
  }
  const schemaValid = AugmentedQuestSchema.safeParse(questObj).success
  if (!schemaValid) throw new Error(`Composed ${core.key} sample failed AugmentedQuestSchema`)
  const steps = questObj.nodes.filter((n) => n.type === 'Step').length
  quests.push({ core: core.key, grammarFile, sampleFile, steps, nodes: sample.nodes.length, schemaValid })
}

// ---- 2b. WORLDGEN grammars — the world generators emitted as LOADABLE, RUNNABLE engine grammars
// (one per dungeon type + the village/world-growth grammar), so they can be loaded and run to generate
// a dungeon or a world. No samples: a sample is just one run of the grammar. ----
mkdirSync(join(outRoot, 'worldgen'), { recursive: true })
const DUNGEON_TYPES: DungeonType[] = ['cave', 'warren', 'lair', 'fortress', 'crypt']
const worldgenGrammars: Record<string, number> = {}
// a grammar per DUNGEON TYPE — organic caves/warrens (open/hollow-out/fork/pinch-out) and handmade
// lair/fortress/crypt blueprints (lay-the-core + add-a-room). Each is self-contained: load and run it.
for (const t of DUNGEON_TYPES)
  worldgenGrammars[`dungeon.${t}`] = writeGrammar(`worldgen/dungeon.${t}.grammar.json`, dungeonGrammar(t, 1))
// the VILLAGE / world-growth grammar — seed regions → sprinkle resources → grow settlements to steady state.
worldgenGrammars['village'] = writeGrammar('worldgen/village.grammar.json', villageGrammar())
writeJson('worldgen/index.json', {
  generatedBy: 'gen-modules',
  note: 'Loadable engine grammars for the world generators — one per dungeon type + the village/world-growth grammar. Load + run to generate; rule-counts below.',
  grammars: worldgenGrammars,
})

// ---- 3. indexes -------------------------------------------------------------
const capabilities = [...new Set(manifest.flatMap((m) => m.requires))].sort()
writeJson('manifest.json', {
  generatedBy: 'gen-modules',
  moduleCount: manifest.length,
  totalRules,
  capabilities,
  modules: manifest,
})
writeJson('index.json', {
  cores: cores.map((c) => c.key),
  moduleCount: manifest.length,
  byFolder: Object.fromEntries(
    [...new Set(manifest.map((m) => m.folder))].map((f) => [f, manifest.filter((m) => m.folder === f).length]),
  ),
  combatModules: manifest.filter((m) => m.combat).length,
  nonCombatModules: manifest.filter((m) => !m.combat).length,
  capabilities,
  quests,
})

console.log(`✓ ${manifest.length} module grammars (${totalRules} rules) → data/`)
console.log(`✓ ${quests.length} composed quest grammars + validated sample graphs → data/quests/`)
console.log(
  `✓ worldgen: ${Object.keys(worldgenGrammars).length} loadable grammars (5 dungeon types + village) → data/worldgen/`,
)
console.log(
  `✓ manifest.json (${manifest.filter((m) => m.combat).length} combat / ${manifest.filter((m) => !m.combat).length} non-combat) + index.json`,
)
