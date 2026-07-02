import { existsSync, readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import { reifyAll } from '../scripts/reify.ts'

// One promptfoo test per generated quest. Prefers the larger EPHEMERAL eval corpus
// (eval/samples/, ≥3 examples per archetype at fixed seeds — run `eval:gen`); falls
// back to the single committed example per archetype (data/quests/) if it's absent.
// Reuses the shared reifier so the story is the single source of truth under judgement;
// the `echo` provider returns `story` verbatim for the GPT-OSS judge to grade.
const here = dirname(fileURLToPath(import.meta.url))
const SAMPLES = join(here, 'samples')
const DATA = join(here, '..', 'data', 'quests')
const dir = existsSync(SAMPLES) && readdirSync(SAMPLES).some((f) => f.endsWith('.sample.graph.json')) ? SAMPLES : DATA

export default reifyAll(dir).map((q) => ({
  description: `${q.key} (${q.beats} beats)`,
  vars: { quest: q.key, story: q.story },
}))
