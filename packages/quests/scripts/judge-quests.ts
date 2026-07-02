import { existsSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { reifyGraph, type ReifiedQuest } from './reify.ts'
import { sampleQuest } from './quest-sample.ts'
import { modules as cores } from '../src/modules/0-core/index.ts'

// Load credentials from the package-root .env (if present) BEFORE reading env vars,
// so callers don't need a globally-exported key. Already-set real env vars win.
const ENV_PATH = join(dirname(fileURLToPath(import.meta.url)), '..', '.env')
if (existsSync(ENV_PATH)) process.loadEnvFile(ENV_PATH)

// ============================================================================
// judge-quests — LLM-as-a-judge over the generated example quests, run on a
// GPT-OSS model (OpenAI's open-weight model) via any OpenAI-compatible endpoint.
//
// Each quest is reified into a linear story (reify.ts) and scored 1–10 on four
// per-quest dimensions by the model (coherence, excitement, agency, grounding); the
// weighted total leans hardest on COHERENCE. Output is a console table +
// data/quests/_judge-report.{json,md}. Deterministic prompt ("foo"); strict JSON.
//
// OPT-IN RICH MODE (JUDGE_RICH=1) adds a 5th per-quest dimension, IMPACT (does finishing
// the quest leave a lasting mark on the world?), AND a separate cross-run ONGOING-NOVELTY
// pass (showing the model every seeded run of an archetype at once, to catch "same skeleton
// re-skinned" replays). It is OFF by default because the novelty pass adds one model call
// per archetype and ~doubles wall-clock — the default suite is the fast 4-dim methodology.
//
// GPT-OSS setup (defaults to OpenRouter):
//     export OPENROUTER_API_KEY=sk-or-...
//     pnpm --filter graph-grammar-quests judge
// Override via env: JUDGE_BASE_URL, JUDGE_MODEL, JUDGE_API_KEY, JUDGE_PROMPT.
// e.g. cheaper 20b:  JUDGE_MODEL=openai/gpt-oss-20b pnpm --filter graph-grammar-quests judge
// e.g. local Ollama: JUDGE_BASE_URL=http://localhost:11434/v1 JUDGE_MODEL=gpt-oss:20b \
//                    JUDGE_API_KEY=ollama pnpm --filter graph-grammar-quests judge
// ============================================================================

const BASE_URL = process.env.JUDGE_BASE_URL ?? 'https://openrouter.ai/api/v1'
const MODEL = process.env.JUDGE_MODEL ?? 'openai/gpt-oss-120b'
const API_KEY = process.env.JUDGE_API_KEY ?? process.env.OPENROUTER_API_KEY ?? ''
const PROMPT_KEY = process.env.JUDGE_PROMPT ?? 'foo'

// RICH MODE (opt-in, slower) — adds the per-quest IMPACT dimension AND a separate cross-run ONGOING-NOVELTY
// pass (one extra model call PER ARCHETYPE, each inlining every seeded run, so the suite runs markedly
// longer). DEFAULT is the previous, fast 4-dimension methodology (coherence/excitement/agency/grounding);
// set JUDGE_RICH=1 to add impact + novelty when you want the deeper, slower read.
const RICH = process.env.JUDGE_RICH === '1'

type Dim = 'coherence' | 'excitement' | 'agency' | 'grounding' | 'impact'
// Coherence leads; the rest split between excitement, agency, and GROUNDING (a quest set in a specific,
// named, consistent world). In RICH mode coherence eases to make room for IMPACT (does finishing it leave
// a lasting mark, or reset the world?). The 4-dim DEFAULT composite stays comparable to the long history;
// the 5-dim RICH composite is a separate scale.
const WEIGHTS: Partial<Record<Dim, number>> = RICH
  ? { coherence: 0.3, excitement: 0.175, agency: 0.175, grounding: 0.175, impact: 0.175 }
  : { coherence: 0.4, excitement: 0.2, agency: 0.2, grounding: 0.2 }
const ACTIVE_DIMS = Object.keys(WEIGHTS) as Dim[]

// The per-dimension rubric (numbered); only the ACTIVE_DIMS (4 by default, +impact in RICH) are shown.
const DIM_RUBRIC: Record<Dim, string> = {
  coherence:
    '1. coherence — THE MOST IMPORTANT. Do the beats form a believable CAUSAL CHAIN: each step following from the last, early set-ups paying off later, ONE story with a clear throughline from the stated GOAL to the ending? Penalize non-sequiturs, beats unrelated to the goal, contradictions, and genuine filler. (A beat that fits the archetype and serves the goal is NOT filler.)',
  excitement:
    '2. excitement — Are the beats ENGAGING and MEANINGFUL — real things happen, with stakes and consequence — and is the quest FREE OF FILLER and pointless padding? Judge whether each beat EARNS its place, NOT whether the quest hits a variety quota. Penalize copy-pasted identical beats, busy-work, and repetition that advances nothing — but do NOT penalize a quest for being appropriately focused for its archetype, nor for leaving the tactical thrills to live play.',
  agency:
    '3. agency — Does the quest offer MEANINGFUL choices and forks that could matter — genuine decisions, alternative paths, moral or consequential forks, failure branches — WHERE THEY SUIT the premise? Reward real branching; but some archetypes are naturally more linear (a slay’s drama is the confrontation itself), so do not demand branching the premise would not support.',
  grounding:
    '4. grounding — Is the quest set in a SPECIFIC, CONSISTENT world — named characters with stated motives, named factions and places, real relationships and reasons — rather than generic placeholders ("a foe", "an ally", "the place")? Reward concreteness, specificity, and a world that feels real and internally consistent; penalize vague, generic, mad-libs prose.',
  impact:
    '5. impact — Does finishing this quest leave a LASTING MARK on the world, or is it an isolated errand that resets everything to exactly how it was? Reward durable consequences that persist beyond the quest and could matter later: a named character dead or permanently changed, a faction’s fortunes or allegiances shifted, a secret / leverage / asset gained that could be spent later, the player’s standing or reputation altered, a place or the world-state visibly advanced. Judge what the quest’s OUTCOME changes in the world, NOT how exciting the action was. A self-contained fetch-and-return that changes nothing scores low; an ending that genuinely moves the world (someone dies, a power rises or falls, a lasting bond or enmity is forged, knowledge is won) scores high.',
}

// --- Prompts (a registry so the rubric is swappable; `foo` is the default). ---
const PROMPTS: Record<string, string> = {
  // The current rubric. Archetype-aware and fair: it judges a quest on its own archetype's terms,
  // not against a one-size-fits-all "lots of varied combat" ideal.
  foo: [
    'You are a STRICT but FAIR judge evaluating a procedurally-generated video-game quest reified into a single linear story (EITHER/OR choices and MEANWHILE parallel blocks are inlined).',
    'The quest name is its ARCHETYPE (e.g. "slay", "investigate", "heist", "escort"). CALIBRATE your scoring to it — a quest that fits its archetype well is GOOD, not a flaw.',
    '',
    'Keep two things in mind throughout:',
    ' • TACTICAL PLAY IS OFF-SCREEN. The actual fighting, sneaking, and skill execution happen in live gameplay; the quest only provides STRUCTURE. So a single "defeat the foe" / "win the contest" / "crack the vault" beat is a MAJOR set-piece, not a thin moment — never mark a quest down for "only one combat beat" or for leaving the action implicit.',
    ' • ARCHETYPE FOCUS IS NOT A FLAW. An investigation is naturally deduction- and dialogue-heavy; a slay or defend is naturally combat-heavy; a heist is naturally stealth-heavy. That concentration is appropriate and expected. Do NOT penalize a quest for leaning into its archetype.',
    '',
    'Score each dimension as an INTEGER from 1 (terrible) to 10 (excellent):',
    '',
    ...ACTIVE_DIMS.map((d) => DIM_RUBRIC[d]),
    '',
    'Respond with ONLY a JSON object, no prose, no markdown fences:',
    '{' + ACTIVE_DIMS.map((d) => `"${d}":{"score":<int>,"reason":"<one sentence>"}`).join(',') + '}',
  ].join('\n'),
}

// The ONGOING-NOVELTY rubric — a SEPARATE, cross-run judgement. Radiant quests are meant to be replayed
// many times; the danger is not that one run is dull but that EVERY run is the SAME skeleton with the
// proper nouns swapped. This prompt shows the judge several independent playthroughs of ONE archetype at
// once and asks how much they genuinely differ in ways a player would notice — structural and scenario
// variety, not cosmetic re-skinning. Reported per-archetype and fleet-wide, alongside the per-quest dims.
const NOVELTY_PROMPT = [
  'You are judging the ONGOING NOVELTY (replayability) of a procedurally-generated quest ARCHETYPE in a video game.',
  'Below are several INDEPENDENT playthroughs of the SAME archetype, each from a different random seed. A player will run this kind of quest many times over a playthrough, so the question is NOT whether any single run is good — it is whether the runs stay FRESH or collapse into one repeated pattern.',
  '',
  'Rate ONGOING NOVELTY as an INTEGER from 1 to 10:',
  ' • 10 — each run feels like a genuinely different story: different scenarios, complications, twists, branches, kinds of NPC relationships, and OUTCOMES/endings arise, so a player keeps being surprised.',
  ' • 5  — the runs share a rigid backbone but vary meaningfully in places (some different complications or endings).',
  ' • 1  — the runs are the SAME beats in the same order, differing only in proper nouns (names, places) — pure re-skinning a player would see through immediately.',
  '',
  'Reward STRUCTURAL and SCENARIO variety — different things HAPPEN across runs (different forks taken, different rare events, different consequences) — NOT mere changes of name/place. Penalize a fixed template that always plays out the same way.',
  '',
  'Respond with ONLY a JSON object, no prose, no markdown fences:',
  '{"novelty":{"score":<int>,"reason":"<one sentence naming the concrete ways the runs do or do not differ>"}}',
].join('\n')

interface DimScore {
  score: number
  reason: string
}
interface Verdict {
  coherence: DimScore
  excitement: DimScore
  agency: DimScore
  grounding: DimScore
  impact?: DimScore // RICH mode only
}
interface Scored extends ReifiedQuest {
  verdict: Verdict
  weighted: number
  archetype: string
}

/** Pull the first balanced {...} JSON object out of a model response (gpt-oss may
 *  prepend reasoning or wrap the JSON in a code fence). */
function extractJson(text: string): unknown {
  try {
    return JSON.parse(text)
  } catch {
    /* fall through */
  }
  const start = text.indexOf('{')
  if (start < 0) throw new Error(`no JSON object in response: ${text.slice(0, 200)}`)
  let depth = 0
  for (let i = start; i < text.length; i++) {
    if (text[i] === '{') depth++
    else if (text[i] === '}' && --depth === 0) return JSON.parse(text.slice(start, i + 1))
  }
  throw new Error(`unbalanced JSON in response: ${text.slice(0, 200)}`)
}

const TIMEOUT_MS = Number(process.env.JUDGE_TIMEOUT_MS ?? 120000)
const RETRIES = Number(process.env.JUDGE_RETRIES ?? 3)

/** One scoring attempt: call the model, parse + validate the verdict. Throws on a
 *  timeout, an HTTP error, or a malformed/out-of-range verdict. */
async function judgeAttempt(q: ReifiedQuest): Promise<Verdict> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(`${BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${API_KEY}` },
      signal: ctl.signal,
      body: JSON.stringify({
        model: MODEL,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: PROMPTS[PROMPT_KEY] },
          { role: 'user', content: `Quest "${q.key}".\n\n${q.story}` },
        ],
      }),
    })
    if (!res.ok) throw new Error(`${MODEL} HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`)
    const data = (await res.json()) as { choices: Array<{ message: { content: string } }> }
    const v = extractJson(data.choices[0].message.content) as Verdict
    for (const d of Object.keys(WEIGHTS) as Dim[]) {
      const s = v[d]?.score
      if (typeof s !== 'number' || s < 1 || s > 10) throw new Error(`bad ${d} score: ${JSON.stringify(v[d])}`)
    }
    return v
  } finally {
    clearTimeout(timer)
  }
}

/** Score one quest, retrying on the transient failures gpt-oss occasionally hits
 *  (a degenerate JSON object, a flaky 5xx, a slow call that times out) so a single
 *  bad response never silently drops a quest from the eval. */
async function judgeOne(q: ReifiedQuest): Promise<Verdict> {
  let lastErr: unknown
  for (let attempt = 1; attempt <= RETRIES; attempt++) {
    try {
      return await judgeAttempt(q)
    } catch (err) {
      lastErr = err
      if (attempt < RETRIES)
        console.error(`  ${q.key.padEnd(12)} retry ${attempt}/${RETRIES - 1}: ${(err as Error).message.slice(0, 80)}`)
    }
  }
  throw lastErr
}

const weightedOf = (v: Verdict) =>
  Number(ACTIVE_DIMS.reduce((t, d) => t + (WEIGHTS[d] ?? 0) * (v[d]?.score ?? 0), 0).toFixed(2))

interface NoveltyScore {
  score: number
  reason: string
}

/** ONE ongoing-novelty attempt: show the model every seeded run of one archetype at once and ask how
 *  much they genuinely differ across playthroughs. Throws on timeout / HTTP error / malformed verdict. */
async function noveltyAttempt(archetype: string, stories: string[]): Promise<NoveltyScore> {
  const ctl = new AbortController()
  const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS)
  const body = stories.map((s, i) => `--- PLAYTHROUGH ${i + 1} of "${archetype}" ---\n${s}`).join('\n\n')
  try {
    const res = await fetch(`${BASE_URL}/chat/completions`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${API_KEY}` },
      signal: ctl.signal,
      body: JSON.stringify({
        model: MODEL,
        temperature: 0,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: NOVELTY_PROMPT },
          { role: 'user', content: `${stories.length} independent runs of the "${archetype}" archetype:\n\n${body}` },
        ],
      }),
    })
    if (!res.ok) throw new Error(`${MODEL} HTTP ${res.status}: ${(await res.text()).slice(0, 200)}`)
    const data = (await res.json()) as { choices: Array<{ message: { content: string } }> }
    const v = extractJson(data.choices[0].message.content) as { novelty?: NoveltyScore }
    const s = v.novelty?.score
    if (typeof s !== 'number' || s < 1 || s > 10) throw new Error(`bad novelty score: ${JSON.stringify(v.novelty)}`)
    return v.novelty as NoveltyScore
  } finally {
    clearTimeout(timer)
  }
}

/** Score one archetype's ongoing novelty, retrying transient gpt-oss failures (as judgeOne does). A
 *  single run (one seed) cannot be judged for novelty, so that case returns null and is reported as n/a. */
async function judgeNovelty(archetype: string, stories: string[]): Promise<NoveltyScore | null> {
  if (stories.length < 2) return null
  let lastErr: unknown
  for (let attempt = 1; attempt <= RETRIES; attempt++) {
    try {
      return await noveltyAttempt(archetype, stories)
    } catch (err) {
      lastErr = err
      if (attempt < RETRIES)
        console.error(
          `  ${`${archetype} novelty`.padEnd(18)} retry ${attempt}/${RETRIES - 1}: ${(err as Error).message.slice(0, 80)}`,
        )
    }
  }
  throw lastErr
}

async function main() {
  if (!(PROMPT_KEY in PROMPTS))
    throw new Error(`unknown JUDGE_PROMPT "${PROMPT_KEY}" (have: ${Object.keys(PROMPTS).join(', ')})`)
  if (!API_KEY) {
    console.error(
      `No API key. Set OPENROUTER_API_KEY (default judge is OpenRouter ${MODEL}).\nOr point at a keyless local endpoint: JUDGE_BASE_URL=http://localhost:11434/v1 JUDGE_MODEL=gpt-oss:20b JUDGE_API_KEY=ollama`,
    )
    process.exit(1)
  }
  // Archetypes deliberately EXCLUDED from the eval: their value is not narrative excitement, so
  // judging them on it only drags the composite. `provision` is a quiet, on-purpose-unexciting
  // production job (make bread / a blade / a draught); it is graded on mechanics, not story.
  const EVAL_EXCLUDE = new Set((process.env.JUDGE_EXCLUDE ?? 'provision').split(',').map((s) => s.trim()))
  // Judge N SEEDS per archetype and AVERAGE them — a single sample per archetype is far too noisy
  // (per-quest swings of ±1.5 between runs swamp real changes), so the per-iteration "is it improving?"
  // check was unreliable. Averaging several independent seeds collapses that noise (SE ≈ σ/√N). Tune
  // with JUDGE_SEEDS (default 3); each seed is one extra model call per archetype.
  const SEEDS = Math.max(1, Number(process.env.JUDGE_SEEDS ?? 3))
  const quests = cores
    .filter((c) => !EVAL_EXCLUDE.has(c.key))
    .flatMap((c) =>
      Array.from({ length: SEEDS }, (_, i) => {
        const rq = reifyGraph(sampleQuest(c, i + 1), c.key)
        return { ...rq, key: `${c.key}#${i + 1}`, archetype: c.key }
      }),
    )
  console.log(
    `Judging ${cores.filter((c) => !EVAL_EXCLUDE.has(c.key)).length} archetypes × ${SEEDS} seeds = ${quests.length} samples with ${MODEL} @ ${BASE_URL} (prompt: ${PROMPT_KEY})` +
      (EVAL_EXCLUDE.size ? ` — excluding ${[...EVAL_EXCLUDE].join(', ')}` : '') +
      '\n',
  )

  const scored: Scored[] = []
  for (const q of quests) {
    try {
      const verdict = await judgeOne(q)
      scored.push({ ...q, verdict, weighted: weightedOf(verdict) })
      const v = verdict
      console.log(
        `  ${q.key.padEnd(12)} coh ${v.coherence.score} · exc ${v.excitement.score} · agcy ${v.agency.score} · grd ${v.grounding.score}${RICH ? ` · imp ${v.impact?.score}` : ''}  → ${weightedOf(v).toFixed(2)}`,
      )
    } catch (err) {
      console.error(`  ${q.key.padEnd(12)} FAILED: ${(err as Error).message}`)
      if (
        (err as Error).message.includes('fetch') ||
        (err as { cause?: { code?: string } }).cause?.code === 'ECONNREFUSED'
      ) {
        console.error(
          `\nCannot reach the GPT-OSS endpoint at ${BASE_URL}.\nCheck OPENROUTER_API_KEY and connectivity, or override JUDGE_BASE_URL / JUDGE_MODEL / JUDGE_API_KEY (e.g. a local Ollama daemon).`,
        )
        process.exit(1)
      }
    }
  }
  if (!scored.length) {
    console.error('No quests scored.')
    process.exit(1)
  }

  // AGGREGATE PER ARCHETYPE — the mean of its seeds, which is what collapses the single-sample noise.
  const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length
  const byArch = new Map<string, Scored[]>()
  for (const s of scored) {
    const list = byArch.get(s.archetype) ?? []
    list.push(s)
    byArch.set(s.archetype, list)
  }

  // ONGOING-NOVELTY PASS (RICH only) — one cross-run judgement per archetype, comparing all of its seeded
  // runs at once. This is what catches "every playthrough is the same skeleton re-skinned", which the
  // per-quest dims (each scoring ONE run) structurally cannot see. One extra model call per archetype — the
  // reason it is opt-in: it roughly doubles wall-clock on top of the impact prompt, so the DEFAULT suite
  // skips it entirely.
  const noveltyByArch = new Map<string, NoveltyScore | null>()
  if (RICH) {
    console.log('\nScoring ongoing novelty (cross-run, per archetype)…')
    for (const [archetype, ss] of byArch) {
      try {
        const nov = await judgeNovelty(
          archetype,
          ss.map((s) => s.story),
        )
        noveltyByArch.set(archetype, nov)
        if (nov) console.log(`  ${archetype.padEnd(12)} novelty ${nov.score}  — ${nov.reason}`)
      } catch (err) {
        console.error(`  ${archetype.padEnd(12)} novelty FAILED: ${(err as Error).message}`)
        noveltyByArch.set(archetype, null)
      }
    }
  }

  interface ArchAgg {
    archetype: string
    n: number
    coherence: number
    excitement: number
    agency: number
    grounding: number
    impact: number | null
    weighted: number
    novelty: number | null
    noveltyReason: string | null
  }
  const aggs: ArchAgg[] = [...byArch.entries()]
    .map(([archetype, ss]) => {
      const nov = noveltyByArch.get(archetype) ?? null
      return {
        archetype,
        n: ss.length,
        coherence: Number(mean(ss.map((s) => s.verdict.coherence.score)).toFixed(2)),
        excitement: Number(mean(ss.map((s) => s.verdict.excitement.score)).toFixed(2)),
        agency: Number(mean(ss.map((s) => s.verdict.agency.score)).toFixed(2)),
        grounding: Number(mean(ss.map((s) => s.verdict.grounding.score)).toFixed(2)),
        impact: RICH ? Number(mean(ss.map((s) => s.verdict.impact?.score ?? 0)).toFixed(2)) : null,
        weighted: Number(mean(ss.map((s) => s.weighted)).toFixed(2)),
        novelty: nov ? nov.score : null,
        noveltyReason: nov ? nov.reason : null,
      }
    })
    .sort((a, b) => b.weighted - a.weighted)
  // Fleet = mean of the per-archetype means (each archetype counts once, whatever its seed count).
  const fleet = (sel: (a: ArchAgg) => number) => Number(mean(aggs.map(sel)).toFixed(2))
  // Ongoing novelty averages only over archetypes that actually got a novelty score (≥2 seeds).
  const novScored = aggs.filter((a) => a.novelty != null)
  const fleetNovelty = novScored.length ? Number(mean(novScored.map((a) => a.novelty as number)).toFixed(2)) : null
  console.log(`\nPer-archetype (mean of ${SEEDS} seeds):`)
  for (const a of aggs)
    console.log(
      `  ${a.weighted.toFixed(2).padStart(5)}  ${a.archetype.padEnd(12)} (coh ${a.coherence} · exc ${a.excitement} · agcy ${a.agency} · grd ${a.grounding}${RICH ? ` · imp ${a.impact}` : ''})${RICH ? ` · novelty ${a.novelty ?? 'n/a'}` : ''}`,
    )
  console.log(
    `\nFleet averages — coherence ${fleet((a) => a.coherence)} · excitement ${fleet((a) => a.excitement)} · agency ${fleet((a) => a.agency)} · grounding ${fleet((a) => a.grounding)}${RICH ? ` · impact ${fleet((a) => a.impact ?? 0)}` : ''} · weighted ${fleet((a) => a.weighted)}`,
  )
  if (RICH) console.log(`Ongoing novelty (cross-run, mean over archetypes): ${fleetNovelty ?? 'n/a — need ≥2 seeds'}`)

  const outDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'quests')
  writeFileSync(
    join(outDir, '_judge-report.json'),
    JSON.stringify(
      {
        model: MODEL,
        prompt: PROMPT_KEY,
        rich: RICH,
        seeds: SEEDS,
        weights: WEIGHTS,
        fleetNovelty,
        aggregates: aggs,
        scored,
      },
      null,
      2,
    ) + '\n',
  )
  const weightStr = ACTIVE_DIMS.map((d) => `${d} ${WEIGHTS[d]}`).join(', ')
  const md = [
    '# Quest judge report',
    `Model: \`${MODEL}\` · prompt: \`${PROMPT_KEY}\`${RICH ? ' · RICH (impact + novelty)' : ''} · ${SEEDS} seeds/archetype · weights: ${weightStr}`,
    '',
    `**Fleet (mean of per-archetype means): coherence ${fleet((a) => a.coherence)} · excitement ${fleet((a) => a.excitement)} · agency ${fleet((a) => a.agency)} · grounding ${fleet((a) => a.grounding)}${RICH ? ` · impact ${fleet((a) => a.impact ?? 0)}` : ''} · weighted ${fleet((a) => a.weighted)}**`,
    ...(RICH ? [`**Ongoing novelty (cross-run, mean over archetypes): ${fleetNovelty ?? 'n/a'}**`] : []),
    '',
    `| archetype | coherence | excitement | agency | grounding |${RICH ? ' impact |' : ''} **weighted** |${RICH ? ' novelty |' : ''}`,
    `|---|---|---|---|---|---|${RICH ? '---|---|' : ''}`,
    ...aggs.map(
      (a) =>
        `| ${a.archetype} | ${a.coherence} | ${a.excitement} | ${a.agency} | ${a.grounding} |${RICH ? ` ${a.impact} |` : ''} **${a.weighted.toFixed(2)}** |${RICH ? ` ${a.novelty ?? 'n/a'} |` : ''}`,
    ),
    ...(RICH
      ? [
          '',
          '## Ongoing novelty (cross-run, per archetype)',
          ...aggs.map((a) => `- **${a.archetype}** (${a.novelty ?? 'n/a'}): ${a.noveltyReason ?? '—'}`),
        ]
      : []),
    '',
    '## Rationale (per seed)',
    ...scored.flatMap((s) => [
      `### ${s.key} — ${s.weighted.toFixed(2)}`,
      `- coherence (${s.verdict.coherence.score}): ${s.verdict.coherence.reason}`,
      `- excitement (${s.verdict.excitement.score}): ${s.verdict.excitement.reason}`,
      `- agency (${s.verdict.agency.score}): ${s.verdict.agency.reason}`,
      `- grounding (${s.verdict.grounding.score}): ${s.verdict.grounding.reason}`,
      ...(RICH && s.verdict.impact ? [`- impact (${s.verdict.impact.score}): ${s.verdict.impact.reason}`] : []),
    ]),
  ].join('\n')
  writeFileSync(join(outDir, '_judge-report.md'), md + '\n')
  console.log('\nWrote data/quests/_judge-report.{json,md}')
}

main().catch((err) => {
  console.error(err)
  process.exit(1)
})
