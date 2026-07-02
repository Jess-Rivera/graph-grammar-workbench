import { STAGE_KEYS, type StageKey } from './kit.ts'

// ============================================================================
// QUEST MORPHOLOGY — the categorization of the system's expansions as QUEST
// FUNCTIONS (quest-focused, not narrative-stage names), and the per-archetype
// PROBABILISTIC seeding of the spine.
//
// A quest does NOT walk a fixed sequence the way a folktale does: Propp's morphology
// and the Monomyth are recurring MOTIFS, not a universal template. So each archetype's
// core SEEDS ITS OWN SPINE — an ordered SUBSET of the functions below — and the optional
// ones are rolled per instance, so two quests of the same type aren't structurally
// identical (and a survive never gets, say, a "negotiate the commission" function).
//
// The 14 spine functions (canonical order) and the implementation stage-slot each maps to
// (the slot the beats fill). Within-stage function SELECTION per archetype is already done
// by the affinity table (e.g. survive has no Pact choice, no Breach branches); this layer
// adds the missing piece — per-archetype, PROBABILISTIC selection of which stage-slots are
// seeded at all.
//
//   GROUNDING    → exposition   the standing world: home, folk, lay of the land
//   PROVOCATION  → exposition   the disturbance: the threat / lack / wrong surfaces
//   CHARGE       → inciting     the call to act: commission / plea / who sends you & why
//   PACT         → inciting     committing: terms, allegiance, the counter-offer
//   OUTFITTING   → rising       securing means: allies, gear, intel, keys, favour, secrets
//   EGRESS       → rising       setting out toward the objective
//   BREACH       → rising       crossing the guarded threshold: infiltrate / unlock
//   GAUNTLET     → rising       trials within: hazards, the delve, complications
//   CRUX         → climax       the decisive confrontation
//   CLAIM        → climax       seizing the goal — or FAILING (the failure mode)
//   TURN         → falling      the reversal: twist, truth, consequence surfaced
//   EXTRACTION   → falling      getting clear: pursuit, the rival's bid, the escape
//   HOMEWARD     → denouement   bearing the outcome home / reaching safety
//   SETTLEMENT   → denouement   the reckoning: reward, fallout, the cost of choices
//
// Off-spine categories: PREMISE (core/seed) · SNAG (hang-off complications) · WEAVE
// (cross-cutting structure — branches, prereqs, parallels, dungeon, knowledge, counter).
// ============================================================================

/** Per-archetype probability that each OPTIONAL stage-slot is seeded (unlisted → 1 = always;
 *  `climax` is always force-seeded by the axiom). Lower probabilities on the texture stages
 *  (exposition / inciting / falling) are the "kept fresh, not the same every time" lever;
 *  they also encode quest-type shape — a survival run is often thrust upon you with no
 *  formal setup or call. */
type SpineDecl = Partial<Record<StageKey, number>>
const SPINES: Record<string, SpineDecl> = {
  // survival/escape are thrust upon you — often no formal setup OR call to action
  survive: { exposition: 0.55, inciting: 0.5, falling: 0.7 },
  escape: { exposition: 0.5, inciting: 0.55, falling: 0.7 },
  // lean acquisition — the setup is frequently skipped straight to the job
  fetch: { exposition: 0.5, falling: 0.7 },
  compete: { exposition: 0.55, falling: 0.75 },
  heist: { exposition: 0.6, falling: 0.85 },
  hunt: { exposition: 0.7, falling: 0.85 },
  slay: { exposition: 0.7, falling: 0.85 },
  // premise-is-known archetypes keep their grounding; the falling reversal stays optional
  defend: { falling: 0.8 },
  escort: { exposition: 0.7, falling: 0.8 },
  rescue: { exposition: 0.7, falling: 0.8 },
  negotiate: { exposition: 0.75, falling: 0.8 },
  // investigate/explore rely on their refined layered exposition — always seed it
  investigate: { falling: 0.85 },
  explore: { falling: 0.85 },
  // provision is a production job — the body is the craft chain; keep its setup, make the falling
  // reversal (a spoiled batch, a raided store) an occasional twist rather than the norm.
  provision: { exposition: 0.7, inciting: 0.75, falling: 0.5 },
}

/** Deterministic per-(seed, pattern, stage) roll in [0,1) — so the resolved spine is stable
 *  for a given quest instance but varies across stages, patterns, and seeds. */
function roll(seed: number, pattern: string, stage: string): number {
  let h = (seed >>> 0) ^ 0x9e3779b9
  for (const c of `${pattern}:${stage}`) h = Math.imul(h ^ c.charCodeAt(0), 0x01000193) >>> 0
  return (h >>> 8) / 0x1000000
}

/** Resolve THIS archetype's spine for a given seed: the ordered subset of stage-slots to
 *  seed, dropping each optional stage by its per-archetype probability. `climax` always kept. */
export function resolveSpine(pattern: string, seed: number): StageKey[] {
  const decl = SPINES[pattern] ?? {}
  const spine = STAGE_KEYS.filter((st) => st === 'climax' || roll(seed, pattern, st) < (decl[st] ?? 1))
  // IN MEDIAS RES — rarely, open on the INCITING hook and deliver the grounding `exposition` AFTER it (a cold
  // open: the threat/call lands first, then who-you-are / the lay of the land), breaking the exposition-first
  // three-act shape on the MAIN spine. Only when both stages are present (so nothing is dropped, only
  // resequenced), and never for the archetypes that are already thrust upon you with little setup
  // (survive/escape). A deterministic per-(seed,pattern) roll, so it is stable for a given quest instance.
  const IN_MEDIAS_RES = new Set([
    'fetch',
    'slay',
    'hunt',
    'heist',
    'escort',
    'rescue',
    'negotiate',
    'defend',
    'investigate',
    'explore',
    'compete',
  ])
  if (
    IN_MEDIAS_RES.has(pattern) &&
    spine.includes('exposition') &&
    spine.includes('inciting') &&
    roll(seed, pattern, 'medias-res') < 0.2
  ) {
    const reordered: StageKey[] = spine.filter((s) => s !== 'exposition')
    reordered.splice(reordered.indexOf('inciting') + 1, 0, 'exposition')
    return reordered
  }
  return spine
}
