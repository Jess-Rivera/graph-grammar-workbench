import { mkdirSync, writeFileSync, rmSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { exportGraph } from 'graph-grammar'
import { modules as cores } from '../src/modules/0-core/index.ts'
import { reidGraph } from '../src/util/reid.ts'
import { sampleQuest } from './quest-sample.ts'
import { reifyGraph } from './reify.ts'

// ============================================================================
// gen-eval-set — a LARGER, EPHEMERAL eval corpus for the LLM judge: N (≥3)
// examples per archetype at FIXED seeds, written to eval/samples/ (gitignored).
//
// The promptfoo eval (eval/tests.ts) reads this set when present, so the GPT-OSS
// judge scores a broader, more representative sample than the single committed
// data/quests example per archetype. Seeds are FIXED, so the corpus is byte-stable
// between runs (sampleQuest also resetCounter()s for deterministic ids).
//
//   corepack pnpm --filter graph-grammar-quests run eval:gen
//   EVAL_SAMPLES=5 corepack pnpm --filter graph-grammar-quests run eval:gen   # more
// ============================================================================

const N = Math.max(3, Number(process.env.EVAL_SAMPLES ?? 3))
const SEEDS = Array.from({ length: N }, (_, i) => (i + 1) * 101) // fixed → consistent runs

const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'eval', 'samples')
rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })

let count = 0
for (const core of cores) {
  for (const seed of SEEDS) {
    // reidGraph → deterministic n0/n1 ids (the engine's uid mixes Date.now()+random),
    // so the corpus is byte-identical between runs given the fixed seeds.
    const sample = reidGraph(sampleQuest(core, seed))
    const base = `${core.key}.s${seed}`
    // Raw graph + the reified linear story side by side (the story is what the judge
    // reads; the graph is the source of truth).
    writeFileSync(join(outDir, `${base}.sample.graph.json`), exportGraph(sample) + '\n')
    writeFileSync(join(outDir, `${base}.story.txt`), reifyGraph(sample, base).story + '\n')
    count++
  }
}

console.log(
  `✓ ${count} eval samples — .sample.graph.json + .story.txt each (${cores.length} archetypes × ${SEEDS.length} fixed seeds [${SEEDS.join(', ')}]) → eval/samples/`,
)
