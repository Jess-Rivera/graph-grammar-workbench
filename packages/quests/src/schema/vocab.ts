// ============================================================================
// Canonical vocabulary for quest graphs.
//
// The engine's `GNode.label` is free-form; across the example generators it
// ranges over dozens of concrete labels (Giver, Area, Foe, accept, goto, kill,
// Villainy, Liquidation, …). This module folds those onto a small canonical
// `NodeKind` / `EdgeKind` type system so downstream modules (validity, eval,
// lore) can reason about "a quest" without knowing every grammar's labels.
//
// Normalization stores the canonical kind in `props.kind` and preserves the
// original label in `props.srcLabel` (the engine passes extra props through
// import/export untouched, see types.ts). Unmapped labels degrade to `Entity`
// (nodes) / their raw label (edges) and are reported as a corpus-health metric.
// ============================================================================

export type NodeKind =
  | 'Start' // dedicated quest entry terminal — marks where the quest begins
  | 'Giver' // quest source / protagonist anchor: Giver, Hero
  | 'Step' // an action / narrative beat: accept, goto, kill, Villainy, Liquidation, …
  | 'Location' // a place: Location, Area, Place
  | 'NPC' // a non-giver character: NPC, named characters
  | 'Foe' // an antagonist / combat target: Foe, Villain, Guard
  | 'Item' // an object / agent: Item, Agent, Key
  | 'Reward' // a payoff: Reward, Wedding
  | 'SkillCheck' // a stat/skill gate
  | 'Prerequisite' // a precondition gate
  | 'Consequence' // a world reaction a step triggers
  | 'Faction' // a group / power bloc
  | 'Choice' // a branch point
  | 'Motivation' // the WHY behind a beat — a per-step drive (often toward an NPC), can shift over the quest
  | 'Player' // the protagonist's own state (luck, standing, known secrets) — matchable, kept, never stripped
  | 'Terminal' // an explicit end state: End, Done, Fail
  | 'Control' // generator frontier scaffolding: Tale, Quest, Token, *Slot (stripped)
  | 'Entity' // generic world fact (unmapped fallback)

export type EdgeKind =
  | 'begins' // Start → first step — marks the quest entry point
  | 'then' // narrative sequence — the spine
  | 'next' // frontier pointer — control (stripped)
  | 'at' // a step occurs at a Location
  | 'moves_to' // a travel step relocates to a destination Location
  | 'roams' // an actor's habitual movement path between two Locations (world flavor; NOT the party's travel)
  | 'within' // a Location is spatially contained by a parent Location
  | 'gives' // Giver → Step / Reward delivery
  | 'targets' // a step acts on its object (Foe/Item/NPC/Location)
  | 'involves' // a step has a participant NPC
  | 'rewards' // a step / giver yields a Reward
  | 'check' // a step is gated by a SkillCheck
  | 'on_pass' // SkillCheck → the success branch
  | 'on_fail' // SkillCheck → the failure branch
  | 'requires' // a step needs a Prerequisite / Item first
  | 'choice' // a Choice → one of its option steps
  | 'rejoin' // branches → the merge point
  | 'motivated-by' // a step → the Motivation node behind it (the WHY of the beat)
  | 'toward' // a Motivation → the NPC/Foe it is directed at (whose interaction it colours)
  | 'triggers' // a step → a Consequence
  | 'affects' // a Consequence → a Faction / NPC / Location
  | 'member_of' // an NPC → a Faction
  | 'at_war_with' // a Faction ↔ a Faction: the broad enmity (members oppose members without per-NPC edges)
  | 'works_at' // a worker NPC → the workplace venue they staff (a baker → the bakery)
  | 'menaced_by' // a threatened commoner → the Foe whose presence imperils them (grounds a plea)
  | 'bond' // a relationship between actors (kin/beloved/ally/enemy/rival/owes), seeded from the world
  | 'covets' // an actor covets an Item (a greed-driven want; two coveters = a contested prize)
  | 'claims' // an NPC has a rightful, prior claim to a relic a patron covets — a prize-ownership dilemma
  | 'remembers' // an NPC remembers a prior interaction with the Player (a wrong → grudge, or a debt → aid)
  | 'seeks' // an actor wishes to reach/study a Location (the explore-escort motive)
  | 'leads_to' // world map adjacency: a Location connects to another Location
  | 'next_leg' // the next leg of a quest's route through the map (origin → … → destination)
  | 'guards' // a Foe / Hazard / guard holds or blocks a Location (a dungeon room, a vault)
  | 'known_by' // a Knowledge secret is held by an NPC (behind an affinity/skill gate)
  | 'depends_on' // a commoner's life/livelihood hangs on a target (item/actor) — drives a dilemma
  | 'about' // a Knowledge secret concerns a Location (e.g. the hidden way into a vault)
  | 'hidden_passage' // a covert way from one Location INTO another (a secret route into a vault)
  | 'held_by' // an Item is wielded / carried by an actor
  | 'acquire' // an access token → the source it is attained from (interrogate/read/take/steal/divine)
  | 'opens' // an access token (key/passphrase/knower/document/omen) → the Location it grants entry to
  | 'causes' // a step creates a consequence (Villainy → Lack)
  | 'fails_to' // a step → a Fail terminal (an early-failure branch)
  | 'split' // a Fork → its Join (pairs an AND-fork with its barrier)
  | 'slot' // owner → an open reification slot (control; stripped)
  | 'rel' // generic typed relation (unmapped fallback)

/** Concrete node labels → canonical kind. Everything else falls back to a heuristic. */
const NODE_LABEL_TO_KIND: Record<string, NodeKind> = {
  Start: 'Start',
  Giver: 'Giver',
  Hero: 'Giver',
  Location: 'Location',
  Area: 'Location',
  Place: 'Location',
  NPC: 'NPC',
  Foe: 'Foe',
  Villain: 'Foe',
  Guard: 'Foe',
  Enemy: 'Foe',
  FalseHero: 'Foe',
  Item: 'Item',
  Agent: 'Item',
  Key: 'Item',
  Knowledge: 'Item', // a held secret (password / location / identity) is item-like
  Treasure: 'Item',
  Lack: 'Item', // a "lack" is a consumable obligation token, item-like
  Reward: 'Reward',
  Wedding: 'Reward',
  SkillCheck: 'SkillCheck',
  Prerequisite: 'Prerequisite',
  Hazard: 'Prerequisite', // a hazard is a precondition gate
  Consequence: 'Consequence',
  Faction: 'Faction',
  Choice: 'Choice',
  Motivation: 'Motivation', // a narrative annotation — the WHY behind a beat (survives to output, not stripped)
  Player: 'Player', // the protagonist's own state node (kept, not stripped)
  End: 'Terminal',
  Done: 'Terminal',
  Fail: 'Terminal',
  Failure: 'Terminal',
  Success: 'Terminal',
  Tale: 'Control',
  Quest: 'Control',
  Token: 'Control',
  Control: 'Control', // the generation knob node — a key/value container of complexity
  //                     dials (min/max complications, optional-path budget, running tally)
  //                     read & updated by rules during matching; generation-only.
}

/** Control-node labels — scaffolding the corpus stripper removes (frontier +
 *  the reification slots that should never survive to a finished quest). */
export const CONTROL_NODE_LABELS = new Set([
  'Tale',
  'Quest',
  'Token',
  'Control',
  'ExpositionSlot',
  'IncitingSlot',
  'RisingSlot',
  'ClimaxSlot',
  'FallingSlot',
  'DenouementSlot',
  'ComplicationSlot',
  'BeatSlot',
  'ObjectiveSlot',
  'QuestSlot',
  'SagaClimaxSlot',
  // refined rising sub-stage slots (stage refinement showcase)
  'RisingApproachSlot',
  'RisingObstacleSlot',
  'RisingRecoverySlot',
  // refined EXPOSITION sub-stage slots — multi-level exposition for lore-heavy quests
  'ExpositionSceneSlot',
  'ExpositionLoreSlot',
  'ExpositionWrongSlot',
  // refined DENOUEMENT sub-stage slots — Homeward (return/arrival) then Settlement (reckoning)
  'DenouementHomewardSlot',
  'DenouementSettlementSlot',
  // refined INCITING sub-stage slots — Charge (the call/hook) then Pact (committing)
  'IncitingChargeSlot',
  'IncitingPactSlot',
])
/** Control-edge labels — the frontier pointer + slot edges the stripper removes. */
export const CONTROL_EDGE_LABELS = new Set(['next', 'slot'])

/** Scaffolding labels the corpus stripper removes from a FINISHED quest — every control label
 *  EXCEPT `Control` itself. The `Control` knob is deliberately KEPT: its final tally (the running
 *  complication count and the spent-down required/room countdowns) is a useful generation ledger to
 *  inspect at the end of a run, so it survives into the emitted quest graph (it is a standalone
 *  ledger node, not part of the narrative spine). */
export const STRIPPED_NODE_LABELS = new Set([...CONTROL_NODE_LABELS].filter((l) => l !== 'Control'))

const EDGE_LABEL_TO_KIND: Record<string, EdgeKind> = {
  begins: 'begins',
  then: 'then',
  next: 'next',
  at: 'at',
  moves_to: 'moves_to',
  roams: 'roams',
  within: 'within',
  gives: 'gives',
  delivers: 'gives',
  stars: 'gives',
  targets: 'targets',
  involves: 'involves',
  rewards: 'rewards',
  provides: 'rewards', // synonym retired → rewards
  check: 'check',
  on_pass: 'on_pass',
  on_fail: 'on_fail',
  requires: 'requires',
  obtains: 'targets', // synonym retired → targets (with interaction:acquisition)
  choice: 'choice',
  rejoin: 'rejoin',
  'motivated-by': 'motivated-by',
  toward: 'toward',
  triggers: 'triggers',
  affects: 'affects',
  member_of: 'member_of',
  at_war_with: 'at_war_with',
  works_at: 'works_at',
  menaced_by: 'menaced_by',
  bond: 'bond',
  // world actor↔actor relationship labels all fold onto the canonical `bond` kind
  // (the specific relation is preserved in the edge's `kind`/score props).
  kin: 'bond',
  beloved: 'bond',
  ally: 'bond',
  enemy: 'bond',
  rival: 'bond',
  owes: 'bond',
  grudge: 'bond',
  mentor: 'bond',
  comrade: 'bond',
  oathmate: 'bond',
  savior: 'bond',
  protects: 'bond', // one NPC shields another (kin / faction rank / a secret affection)
  leads: 'member_of', // the NPC who LEADS their faction (folds onto the membership kind)
  covets: 'covets',
  claims: 'claims',
  remembers: 'remembers',
  seeks: 'seeks',
  leads_to: 'leads_to',
  next_leg: 'next_leg',
  guards: 'guards',
  known_by: 'known_by',
  about: 'about',
  depends_on: 'depends_on',
  hidden_passage: 'hidden_passage',
  held_by: 'held_by',
  // access-token acquisition routes all fold onto the canonical `acquire` kind.
  interrogate: 'acquire',
  read: 'acquire',
  take: 'acquire',
  steal: 'acquire',
  divine: 'acquire',
  opens: 'opens',
  causes: 'causes',
  fails_to: 'fails_to',
  split: 'split',
  slot: 'slot',
}

/**
 * Canonical kind for a node label. Known labels map directly; otherwise a small
 * heuristic: capitalized single-word nouns that look like world facts are
 * `Entity`, and everything else (verbs, folktale-function names, stage labels)
 * is treated as a narrative `Step` — the common case.
 */
export function nodeKindOf(label: string): NodeKind {
  const direct = NODE_LABEL_TO_KIND[label]
  if (direct) return direct
  // Heuristic fallback. Most unmapped labels in the corpus are step/function
  // beats; a bare capitalized token with no lowercase is more likely a world
  // entity (e.g. a scraped proper noun) → Entity.
  if (/^[A-Z][A-Za-z]+$/.test(label) && label === label.toUpperCase()) return 'Entity'
  return 'Step'
}

export function edgeKindOf(label: string): EdgeKind {
  return EDGE_LABEL_TO_KIND[label] ?? 'rel'
}
