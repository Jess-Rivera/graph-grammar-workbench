import type { ValidityProfile } from './checks.ts'

// ============================================================================
// Ready-made validity profiles.
// ============================================================================

/**
 * General quest gate. Used to validate generated quests: no frontier residue,
 * no unexpanded `NT{η}` nonterminals (induction artifacts), no orphan nodes.
 * Start→goal reachability is intentionally OFF here — the example corpora don't
 * share a uniform explicit goal node (e.g. `quest.ts` finishes by reporting back
 * to the Giver), so connectivity is scored in quality tiering instead.
 */
export const QUEST_PROFILE: ValidityProfile = {
  checkOrphans: true,
  controlLabels: ['Tale', 'Quest', 'Token'],
  forbiddenLabelPrefixes: ['NT'],
}

/**
 * Stricter gate for the wiki-augmented training quests. On top of QUEST_PROFILE
 * it requires the two boundary terminals to be present: a dedicated `Start`
 * (the explicit quest-entry marker) and at least one `Terminal` (End/Fail). This
 * keeps the annotated corpus honest — a quest with no explicit beginning or end
 * is downgraded out of the gold/silver training set.
 */
export const AUGMENTED_QUEST_PROFILE: ValidityProfile = {
  checkOrphans: true,
  controlLabels: ['Tale', 'Quest', 'Token'],
  forbiddenLabelPrefixes: ['NT'],
  requiredKinds: ['Start', 'Terminal'],
  // A SkillCheck must resolve its result relationally (on_pass/on_fail edge to the
  // outcome node), not leave it stranded in onPass/onFail string props.
  outgoingAnyRules: [
    {
      label: 'SkillCheck',
      anyOf: ['on_pass', 'on_fail'],
      kind: 'skillcheck-no-outcome',
      detail: 'SkillCheck has no on_pass/on_fail outcome edge — its result is only a string prop.',
    },
  ],
}

/**
 * Reproduces the engine's bespoke `validateTale` (propp.ts) as a profile, for
 * the parity test. Checks: no surviving Tale frontier; every Lack/Villain/
 * FalseHero consumed; every Agent used (Chekhov's gun); the obligatory α·A·K·W
 * spine present. No reachability/orphan checks (validateTale does none).
 */
export const TALE_PROFILE: ValidityProfile = {
  controlLabels: ['Tale'],
  forbiddenSurvivors: [
    { label: 'Lack', kind: 'unliquidated-lack', detail: "Lack of '%name%' was never liquidated (missing K)." },
    { label: 'Villain', kind: 'unpunished-villain', detail: "Villain '%name%' was never punished (missing U)." },
    { label: 'FalseHero', kind: 'unexposed-false-hero', detail: "FalseHero '%name%' was never exposed (missing Ex)." },
  ],
  incidentObligations: [
    {
      label: 'Agent',
      via: 'uses',
      kind: 'unfired-gun',
      detail: "Agent '%name%' was received but never used at the climax.",
    },
  ],
  requiredSyms: ['α', 'A', 'K', 'W'],
}
