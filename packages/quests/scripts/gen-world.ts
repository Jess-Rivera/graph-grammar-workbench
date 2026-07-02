import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { exportGraph } from 'graph-grammar'
import { generateWorld, renderWorld, worldToGraph } from '../src/modules/worldgen/index.ts'

// Generate a world and write it for inspection:
//   pnpm --filter graph-grammar-quests world [seed]
//   → eval/world.json        (the world DATA model)
//   → eval/world.graph.json  (an engine NODE/EDGE GRAPH — same shape as the quest
//                             samples, so it opens in the workbench)
// Also prints the readable summary to stdout.
const here = dirname(fileURLToPath(import.meta.url))
const outRoot = join(here, '..', 'eval')
const seed = Number(process.argv[2] ?? 1)

const world = generateWorld(seed)
const graph = worldToGraph(world)

writeFileSync(join(outRoot, 'world.json'), JSON.stringify(world, null, 2) + '\n')
writeFileSync(join(outRoot, 'world.graph.json'), exportGraph(graph) + '\n')

console.log(renderWorld(world))
console.log(
  `\n✓ wrote eval/world.json (data) + eval/world.graph.json (${graph.nodes.length} nodes / ${graph.edges.length} edges) — seed ${seed}`,
)
