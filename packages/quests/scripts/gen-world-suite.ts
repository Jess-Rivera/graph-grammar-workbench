import { mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { exportGraph } from 'graph-grammar'
import { modules as cores } from '../src/modules/0-core/index.ts'
import { generateWorld, worldToGraph, renderWorld } from '../src/modules/worldgen/index.ts'
import { reidGraph } from '../src/util/reid.ts'
import { sampleQuest } from './quest-sample.ts'
import { reifyGraph } from './reify.ts'

// ============================================================================
// world:suite — for ONE seed, emit the world graph PLUS every quest type generated
// against it. The whole point: verify that a single rich world seed supports varied
// quest types, all reifying against the same shared entities.
//   pnpm --filter graph-grammar-quests world:suite [seed]
// → eval/suite/_world.graph.json                 (the world, opens in the workbench)
// → eval/suite/<archetype>.graph.json + .story.txt  (each quest, against that world)
// ============================================================================
const seed = Number(process.argv[2] ?? 1)
const here = dirname(fileURLToPath(import.meta.url))
const outDir = join(here, '..', 'eval', 'suite')
rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })

const world = generateWorld(seed)
writeFileSync(join(outDir, '_world.graph.json'), exportGraph(worldToGraph(world)) + '\n')
console.log(renderWorld(world))

console.log(`\nQUESTS @ seed ${seed} — all reified against the one world above:`)
for (const core of cores) {
  const g = reidGraph(sampleQuest(core, seed)) // deterministic ids for clean diffs / viewing
  const rq = reifyGraph(g, core.key)
  writeFileSync(join(outDir, `${core.key}.graph.json`), exportGraph(g) + '\n')
  writeFileSync(join(outDir, `${core.key}.story.txt`), rq.story + '\n')
  console.log(`  ${core.key.padEnd(11)} (${String(rq.beats).padStart(2)} beats)  ${rq.goal}`)
}

console.log(`\n✓ wrote eval/suite/ — _world.graph.json + ${cores.length} quest graphs/stories (seed ${seed})`)
