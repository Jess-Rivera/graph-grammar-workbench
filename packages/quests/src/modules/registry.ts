import type { Grammar } from 'graph-grammar'
import { modules as core } from './0-core/index.ts'
import { modules as exposition } from './1-exposition/index.ts'
import { modules as inciting } from './2-inciting/index.ts'
import { modules as rising } from './3-rising-action/index.ts'
import { modules as climax } from './4-climax/index.ts'
import { modules as complication } from './5-complication/index.ts'
import { modules as falling } from './6-falling-action/index.ts'
import { modules as denouement } from './7-denouement/index.ts'
import { modules as structure } from './8-structure/index.ts'

// ============================================================================
// Module registry — the single source of truth for the grammar-module library.
//
// Folders are numerically prefixed so their NARRATIVE / LOAD order is carried by
// the name itself: 0-core (the archetype spine) then the Freytag arc
// 1-exposition → 2-inciting → 3-rising-action → 4-climax → 5-complication →
// 6-falling-action → 7-denouement. A consumer loads a core, then any subset of
// layers; capability gating = filtering these descriptors by `requires`.
// ============================================================================

export interface ModuleDescriptor {
  key: string
  title: string
  requires: string[]
  build: () => Grammar
}
export interface RegisteredModule extends ModuleDescriptor {
  folder: string
}

const FOLDERS: Array<{ folder: string; modules: ModuleDescriptor[] }> = [
  { folder: '0-core', modules: core },
  { folder: '1-exposition', modules: exposition },
  { folder: '2-inciting', modules: inciting },
  { folder: '3-rising-action', modules: rising },
  { folder: '4-climax', modules: climax },
  { folder: '5-complication', modules: complication },
  { folder: '6-falling-action', modules: falling },
  { folder: '7-denouement', modules: denouement },
  { folder: '8-structure', modules: structure },
]

export const REGISTRY: RegisteredModule[] = FOLDERS.flatMap((f) => f.modules.map((m) => ({ ...m, folder: f.folder })))

/**
 * Static capability gate: the modules a target game can use, i.e. every module
 * whose `requires` is a subset of the supported `caps`. A module that needs
 * combat is excluded from a combat-free game; a branch module that merely OFFERS
 * a combat option (requires []) is kept (it has non-combat paths). This is how a
 * consumer picks which modules to compose — the per-module manifest in action.
 */
export function modulesFor(caps: string[], registry: RegisteredModule[] = REGISTRY): RegisteredModule[] {
  const supported = new Set(caps)
  return registry.filter((m) => m.requires.every((r) => supported.has(r)))
}

// ============================================================================
// ARCHETYPE AFFINITY — which SCENARIO-SPECIFIC modules belong with which cores.
//
// The generic Freytag beats (exposition/inciting/rising/falling/denouement base
// layers, complications, the self-gating climax goals) are UNIVERSAL — they fit
// any quest and have no entry here. But the scenario-specific structure modules
// (8-structure branches `sb-`/prereqs `sp-`/parallels+reconciles `sl-`/exemplars
// `st-`), the plot hooks (`ph-`) and the plot twists (`pt-`) each encode a
// concrete situation (a prison break, a cure, a courtroom, a hijacking). Loading
// ALL of them into EVERY core produced incoherent quests (a `survive` quest that
// brewed cures, ran a trial, and broke out of jail). This table scopes each such
// module to the core archetypes it actually fits; `modulesForCore` filters on it.
//
// A module with NO entry here is universal. Keyed by module key; a gated-branch
// family (base `sb-x` + options `sb-x-*`) is matched by its base-key prefix.
// ============================================================================
const AFFINITY: Record<string, string[]> = {
  // -- gated branches (sb-) : "how do you get past this obstacle?" --
  // Affinity is tuned so EVERY archetype gets 2–3 branches in DISTINCT stages
  // (exposition E / inciting I / rising R / falling F), so reliable-firing choices
  // (weight 6) spread across the arc instead of piling into one stage. Every
  // archetype below appears in ≥2 entries; fetch & compete (previously branch-less,
  // hence fully linear) now have their own.
  'sb-infiltrate': ['rescue', 'slay', 'fetch'], //  R — NOT heist (its own hs- architecture owns the way in)
  'sb-prison-break': ['escape', 'rescue'], //                I
  'sb-retake': ['escort'], //                               R — escort only; a seized conveyance is a non-sequitur in defend/escape
  'sb-court': ['negotiate', 'investigate'], //              E
  'sb-cover': ['investigate'], //                           R
  'sb-chase': ['hunt', 'investigate'], //                   F
  'sb-approach': ['hunt', 'slay', 'compete'], //            I
  'sb-standoff': ['slay', 'defend', 'rescue', 'escort', 'negotiate', 'heist', 'compete'], // F — not survive (a social standoff has no setup in a survival ordeal)
  'sb-breach-locked': ['explore'], // R — matches the locked target Location's access facts seeded for explore
  'sb-hold-line': ['defend'], //                            R — defend's rising choice (brace for the assault)
  // -- prerequisite chains (sp-) : earlier fact unlocks a later path --
  'sp-evidence': ['investigate'],
  'sp-key': ['escape', 'fetch'], // NOT heist — a vault has no loose key; hs-recruit-locksmith owns the lock
  'sp-intel': ['slay', 'defend', 'hunt'], // NOT heist — hs-case-the-vault owns the casing
  'sp-lore': ['slay', 'investigate', 'defend', 'explore'],
  'sp-levy': ['defend', 'slay', 'rescue'],
  'sp-antidote': ['defend'], // a besieged populace with an affliction. NOT rescue (the cure mints its own
  //   generic "afflicted" NPC unconnected to the captive — a non-sequitur in a "free the captive" quest;
  //   a grounded sick-captive variant would need an `afflicted` flag on the captive — see backlog) and
  //   NOT survive (no afflicted subject in a weather trek).
  'sp-passage-token': ['escort', 'escape'], // NOT heist — hs-learn-secret-way owns the covert way in
  'sp-witness': ['investigate'],
  // -- parallel AND-forks + their reconciliations (sl-) --
  'sl-assault-prep': ['defend', 'slay', 'rescue'], // NOT heist — a stealth job is not a wave assault
  'sl-rescue-siege': ['rescue', 'escape'],
  'sl-run-operation': ['defend', 'compete'], // only where ph-put-in-charge can seed the Faction:operation it requires
  'sl-multi-investigation': ['investigate'],
  'sl-act-on-guesswork': ['slay', 'defend', 'hunt'], // pairs with sp-intel (not heist — no intel chain there now)
  'sl-press-conscripts': ['defend', 'slay', 'rescue'], // pairs with sp-levy
  'sl-rely-on-testimony': ['investigate'], // pairs with sp-evidence
  'sl-force-the-lock': ['escape', 'fetch'], // pairs with sp-key (not heist — vault entry is the hs- architecture; not explore, which uses sb-breach-locked). Gated by notWhile:'RisingSlot'.
  // -- 8-structure in-index exemplars (st-) --
  'st-leverage': ['negotiate', 'heist', 'investigate'],
  'st-forced-contact': ['rescue', 'defend', 'escort'],
  'st-infiltration': ['rescue', 'slay', 'investigate', 'explore'], // NOT heist — hs- beats own infiltration
  // -- heist architecture (hs-) : the planning that makes a heist a heist, not a fetch --
  'hs-case-the-vault': ['heist'],
  'hs-learn-secret-way': ['heist'],
  'hs-slip-through-passage': ['heist'],
  'hs-slip-known-passage': ['heist'],
  'hs-recruit-locksmith': ['heist'],
  'hs-bribe-guard': ['heist'],
  'hs-line-up-fence': ['heist'],
  // -- dynamic denouement (de-) : a low-standing patron betrays at the hand-over (return quests only) --
  'de-patron-betrayal': ['fetch', 'heist'],
  // -- luck (lk-) : a fortunate player rolls a beneficial encounter (combat archetypes — a fight to aid) --
  'lk-roving-warband': ['defend', 'slay', 'rescue', 'hunt', 'escort', 'escape', 'survive'],
  // -- vengeance (vg-) : a revenge grounded in a remembered wrong (the seeded grudge) — slay/hunt only --
  'vg-the-memory': ['slay', 'hunt'],
  'vg-reckoning': ['slay', 'hunt'],
  // -- reputation (rp-) : the world reacts to the player's renown/infamy (social-facing archetypes) --
  'rp-renown-opens-doors': [
    'rescue',
    'escort',
    'negotiate',
    'investigate',
    'fetch',
    'heist',
    'slay',
    'hunt',
    'defend',
    'compete',
  ],
  'rp-feared-reputation': [
    'rescue',
    'escort',
    'negotiate',
    'investigate',
    'fetch',
    'heist',
    'slay',
    'hunt',
    'defend',
    'compete',
  ],
  // -- dilemma (dl-) : a no-clean-option fork — the quarry is an innocent's only ward (slay/hunt) --
  'dl-dependent-quarry': ['slay', 'hunt'],
  // -- rightful claimant (rc-) : the recovered prize was someone's first — deliver / return / broker.
  //    The archetypes that recover a coveted relic (fetch, heist); fires only when one is seeded. --
  'rc-rightful-claim': ['fetch', 'heist'],
  // -- the clock (tc-) : a rescue against a deadline — race the hour, or arrive too late (rescue only;
  //    fires only when worldgen stamped a `doom` on the captive). --
  'tc-race-the-clock': ['rescue'],
  'tc-too-late': ['rescue'],
  // -- crueler choice (cc-) : a second captive is held — save one, not both (rescue only; fires only
  //    when worldgen seeded a `fellowCaptive`). --
  'cc-save-one': ['rescue'],
  // -- negotiation depth (ng-) : a coherent diplomatic throughline — negotiate only --
  'ng-the-position': ['negotiate'],
  'ng-the-shape': ['negotiate'],
  'ng-leverage-the-secret': ['negotiate'], // press a counterpart's guilty secret as blackmail/leverage
  // -- discovery (xp-the-revelation) : the explore payoff — what the sealed place conceals (explore) --
  'xp-the-revelation': ['explore'],
  // -- survival ordeal (sv-) : weather the region's peril + a breaking point + a stalking predator (survive only) --
  'sv-weather-it': ['survive'],
  'sv-dwindling-supplies': ['survive'], // a second compounding hardship — the stores run thin
  'sv-breaking-point': ['survive'],
  'sv-the-wild-has-teeth': ['survive'],
  // -- worthy quarry (wq-) : an intelligent slay/hunt target → fight/terms/duel (slay, hunt) --
  'wq-worthy-quarry': ['slay', 'hunt'],
  // -- the legend (lf-) : a quarry of dread renown (rare `legendary` flag) → study/challenge/snare (slay, hunt) --
  'lf-the-legend': ['slay', 'hunt'],
  // -- the quarry bolts (qb-) : a desperate quarry runs at the brink → run-down/cut-off/let-go(escape diverge).
  //    A now-or-never tension spike on the kill (rare `desperate` flag). Slay/hunt. --
  'qb-the-quarry-bolts': ['slay', 'hunt'],
  // -- the manner of the killing (ck-) : a contextual REVENGE-slay — the grudge-holding patron dictates HOW
  //    by their honor (honourable open killing / cruel covert one) + a defy-diverge. Slay only. --
  'ck-honourable-vengeance': ['slay'],
  'ck-cruel-vengeance': ['slay'],
  // -- the fix is in (cc-) : a rigged compete contest (rare `crookedContest` flag) → expose / beat / out-cheat
  //    / walk-out-expose (diverge). Compete only. --
  'cc-the-fix-is-in': ['compete'],
  // -- heart's hostage (bl-) : lever a counterpart through someone they SECRETLY LOVE (worldgen `secretBond`
  //    + a `protects`-bound beloved) → expose-the-bond / pledge-discretion / keep-their-secret (mercy diverge).
  //    Negotiate only; distinct from ng-leverage-the-secret (a guilty DEED) by levering a secret LOVE. --
  'bl-the-hearts-hostage': ['negotiate'],
  // -- civic aspiration (as-) : a quest from a patron with a civic dream FOUNDS a public venue in their own
  //    town at the close — concrete world growth (gainedVenue+developed). Scoped to development-coherent
  //    archetypes whose 'fruits' plausibly fund a venue (errands/contests, not a monster-slaying). --
  'as-found-the-venue': ['fetch', 'provision', 'escort', 'negotiate', 'explore', 'compete', 'rendezvous'],
  // -- the deep stirs (xp-) : a discovery primed as a place of depth/dread (worldgen `deepPeril`) makes the
  //    arrival a point-of-no-return THRILL — press deeper / read the signs / withdraw (unplumbed diverge).
  //    Targets explore's flat excitement; investigate too when it centres on a strange place. --
  'xp-the-deep-stirs': ['explore', 'investigate'],
  // -- the nemesis (co-) : a compete rival is PERSONAL (worldgen `nemesis` + a remembered defeat) → a rematch
  //    branch (out-think / rattle / settle-apart side-wager diverge); humbling them is a concrete change.
  //    Compete only. Memories→revenge in a sporting key; lifts compete excitement. --
  'co-the-nemesis': ['compete'],
  // -- the freed soul's offer (gs-) : the soul a slay/hunt kill frees (worldgen `savedByPlayer`) offers
  //    themselves → take-into-service (follower) / bind-to-a-life-debt (callable later) / ask-nothing.
  //    Slay/hunt only; the player decides what the saved life becomes. --
  'gs-the-freed-soul': ['slay', 'hunt'],
  // -- call in the life-debt (ng-) : the negotiate counterpart is a soul you once saved (worldgen `lifeDebt`
  //    + owes edge) → call it in (diverge: terms won clean) / hold it for later / forgive it (win a friend).
  //    Negotiate only; the leverage payoff of a life saved. --
  'ng-call-the-life-debt': ['negotiate'],
  // -- siege dilemma (df-) : a DESPERATE defence (worldgen `desperateDefense`) → hold-to-the-last / evacuate
  //    (diverge: place lost, folk live) / sally-out (diverge: siege broken). Defend only; 3 distinct ends. --
  'df-the-siege-dilemma': ['defend'],
  // -- keeper of the prize (fk-) : a fetch prize is KEPT (worldgen `guarded`+`keeperKind`) → face it / outwit
  //    it / snatch-and-run (diverge: the keeper's wrath follows). Fetch only; de-flats the retrieval climax. --
  'fk-the-keeper': ['fetch'],
  // -- the hidden blood (kr-) : a rescue captive is the patron's OWN buried kin (worldgen `kinToGiver`+`kinTie`)
  //    → acknowledge it / keep their secret / hold it over them (diverge: a patron beholden to your silence).
  //    Rescue only; a relationship reveal that recontextualises the rescue. --
  'kr-the-hidden-blood': ['rescue'],
  // -- the other road (ef-) : an EARLY hard branch — at the inciting a rival patron's counter-offer can
  //    DIVERGE the whole quest (abandon the commission at the outset, take the rival's road, with late
  //    exposition on it). Self-gates on a counter-giver; mercenary jobs where a rival patron makes sense. --
  'ef-the-other-road': ['fetch', 'slay', 'hunt', 'heist', 'escort', 'rescue', 'explore', 'investigate', 'defend'],
  // -- the parting of the ways (sv-) : a survive crossing forks (worldgen `crossingFork`) → swift-brutal-way
  //    / long-sure-way (rejoin) / turn-back-and-live (diverge). Survive only; a fork + varied end-state for
  //    the most fixed-sequence archetype. --
  'sv-parting-of-the-ways': ['survive'],
  // -- the defector (tr-) : a disaffected rival operative (worldgen `disaffected`+`disaffectReason`) is ripe
  //    to TURN → win-them-over / use-them-once / refuse-the-turncoat. The inverse of the planted traitor.
  //    Combat/infiltration archetypes where a rival operative is plausibly in the field. --
  'tr-the-defector': ['slay', 'hunt', 'heist', 'fetch', 'defend', 'rescue', 'explore', 'investigate'],
  // -- the spreading blight (bl-) : a slay/hunt quarry FOULS the land (worldgen `blightSource`+`blightKind`),
  //    a rot creeping toward the home that hired you → purge the source (home spared) / study it (ward the home) /
  //    HARVEST the taint for coin and loose the plague on the home (diverge → failure ending). Slay/hunt only. --
  'bl-the-festering-source': ['slay', 'hunt'],
  // -- the rival (rl-) : a freelance peer after the SAME prize (worldgen `rivalSeeker`+`rivalReason`+`rivalRep`),
  //    NOT a faction operative — outpace them / make common cause / sell them the claim for a cut (grey diverge).
  //    Prize-hunt archetypes only (there must be a single objective to race for). --
  'rl-the-rival': ['fetch', 'heist', 'slay', 'hunt', 'explore'],
  // -- the one who came before (pd-) : a deadly target-place already claimed a predecessor (worldgen
  //    `priorAttempt`+`priorName`+`priorFate`+`priorSign`) — read the signs (forewarned) / take up their cause
  //    (finish it, give them a grave) / heed the warning and turn back (diverge). Deadly-place prize-hunts/delves. --
  'pd-the-one-before': ['slay', 'hunt', 'fetch', 'heist', 'explore', 'rescue'],
  // -- faction fallout (fa-) : bringing down a factional high-threat foe durably weakens their bloc (IMPACT).
  //    Self-gates on Foe[threat:high] + member_of Faction; scoped to archetypes with such a foe. --
  'fa-faction-fallout': ['slay', 'hunt', 'defend', 'rescue', 'escort', 'fetch', 'heist', 'explore', 'investigate'],
  // -- the catastrophe (ct-) : the destination gives way at the climax (rare `disaster` flag) → flee /
  //    press through / turn back for a trapped soul (diverge). Place-centred archetypes. --
  'ct-the-place-comes-apart': ['fetch', 'heist', 'rescue', 'slay', 'explore', 'investigate', 'defend'],
  // -- the otherworldly bargain (ot-) : a numinous wild/ruined/watery destination (rare `numinous` flag)
  //    → accept & owe / refuse / outwit (diverge). Kind-gated in worldgen to fitting places. --
  'ot-the-otherworldly-bargain': ['fetch', 'slay', 'hunt', 'explore', 'rescue', 'escape', 'investigate', 'survive'],
  // -- mystery (mq-) : the whodunit payoff — weigh suspects + a branching accusation (investigate);
  //    plus the COMBAT-KIND variant (beast/blight source): cut for sign + confront the source with teeth --
  'mq-weigh-suspects': ['investigate'],
  'mq-the-accusation': ['investigate'],
  'mq-secret-surfaces': ['investigate'], // a suspect's guilty secret surfaces mid-case (a clue/red herring)
  'mq-cut-for-sign': ['investigate'],
  'mq-source-has-teeth': ['investigate'],
  // -- hunt tracking (ht-) : the pursuit identity — run the trail + a cunning quarry (hunt only) --
  'ht-run-the-trail': ['hunt'],
  'ht-cunning-prey': ['hunt'],
  // -- reversal (tn-) : a late "tables turn" trap by an at-war adversary, sprung as you EXTRACT. Only
  // archetypes with a real "way out" to be cornered on — NOT defend (you hold a place, no exit),
  // escort (the journey is the quest), or compete (a tournament has no ambush-out). --
  'tn-tables-turn': ['slay', 'hunt', 'rescue', 'escape'],
  // (st-parallel-prep retired — see 8-structure/index.ts; its objectives are now grounded standalone beats)
  // -- plot hooks (ph-) : scenario-specific calls to action --
  'ph-framed': ['investigate', 'escape'],
  'ph-hijacked-conveyance': ['escort', 'survive'], // not escape — a seized conveyance mid prison-break is a non-sequitur
  'ph-put-in-charge': ['defend', 'compete', 'escort'],
  'ph-transported': ['explore', 'survive'], // not escape — "transported to an unfamiliar place" contradicts breaking out of a known keep
  'ph-surveillance-orders': ['investigate', 'slay'],
  'ph-bizarre-phenomenon': ['investigate', 'explore'],
  'ph-already-struck': ['investigate', 'hunt', 'slay'],
  // -- plot twists (pt-) : scenario-specific reversals --
  'pt-victim-was-villain': ['rescue'], // match-driven: needs the seeded captive NPC to unmask
  'pt-villain-is-loved': ['slay', 'hunt'], // only where seededSpineAxiom seeds a foe↔giver bond to MATCH
  'pt-taken-off-the-case': ['investigate', 'slay', 'defend'],
  'pt-danger-was-communicating': ['slay', 'hunt', 'defend'], // match-driven: needs the seeded hidden-truth Consequence (kind:misread)
  // (pt-take-them-alive retired — see plots.ts: it contradicted the kill climax; wq-worthy-quarry serves the spare-the-foe intent correctly)
  'pt-you-caused-this': ['slay', 'hunt', 'defend'], // match-driven: needs the seeded hidden-truth Consequence (kind:self-caused)
  'pt-rival-beat-you': ['fetch', 'heist', 'compete'], // match-driven: needs the seeded rival Faction coveting the item target
  'pt-real-target-protected': ['escort'], // match-driven: matches the escort charge (the protected one)
  // -- gameplay-mechanic structures --
  'sb-escort-peril': ['escort'], //                 escort fail-state: the charge can die ⇒ quest fails
  // clear-the-area (offensive sweep) — slay/hunt; defend uses the wave-assault hold instead.
  'st-warband': ['slay', 'hunt'], //                seeds the sized enemy force to clear
  'st-cull-area': ['slay', 'hunt'], //              clear-the-area objective (cull every rank)
  'st-area-secured': ['slay', 'hunt'],
  // compete TOURNAMENT — a field of bouts + optional prep.
  'ct-train': ['compete'],
  'ct-edge': ['compete'],
  'ct-stage': ['compete'],
  'ct-win-bout': ['compete'],
  'ct-final-bout': ['compete'],
  // defend WAVE-ASSAULT — hold and drive back each wave.
  'df-host': ['defend'],
  'df-hold-wave': ['defend'],
  'df-host-spent': ['defend'],
  // escape AS ESCORT — freed prisoners + injury + the accomplice-ending fork.
  'es-free-fellow': ['escape'],
  'es-prisoner-hurt': ['escape'],
  'es-prisoner-falters': ['escape'],
  // MORAL CHOICES — mr-reward-fork is a settlement beat (where the reward is), so the return
  // archetypes; mr-prey/mr-faction are universal (kept out of provision via EXCLUDE below).
  'mr-reward-fork': [
    'rescue',
    'fetch',
    'slay',
    'investigate',
    'defend',
    'escort',
    'heist',
    'hunt',
    'explore',
    'negotiate',
    'compete',
  ],
  // SLAY/HUNT DEPTH — brood ambush, source-of-power, and the beast's nature (mother / hoard).
  'sy-brood': ['slay', 'hunt'],
  'sy-source': ['slay', 'hunt'],
  'sy-beast-mother': ['slay', 'hunt'],
  'sy-beast-hoard': ['slay', 'hunt'],
  // RENDEZVOUS — patron sends you to a contact (find/wait/identify/spring) for the rest of the brief.
  'rv-sent-to-contact': ['investigate', 'fetch', 'slay', 'hunt', 'rescue', 'negotiate'], // not heist (kept lean on its own crew/architecture)
  'rv-reach-contact': ['investigate', 'fetch', 'slay', 'hunt', 'rescue', 'negotiate'],
  'rv-contact-brief': ['investigate', 'fetch', 'slay', 'hunt', 'rescue', 'negotiate'],
  // explore SURVEY — chart the unknown place reach by reach to coverage.
  'xp-survey': ['explore'],
  'xp-chart-site': ['explore'],
  'xp-mapped': ['explore'],
  // companions — a temporary party member; the journey archetypes where a hand on the road counts.
  'cp-recruit': ['rescue', 'fetch', 'slay', 'hunt', 'explore', 'escape', 'escort', 'survive'],
  'cp-aid': ['rescue', 'fetch', 'slay', 'hunt', 'explore', 'escape', 'escort', 'survive'],
  'cp-persuade': ['rescue', 'fetch', 'slay', 'hunt', 'explore', 'escape', 'escort', 'survive'],
  'cp-depart': ['rescue', 'fetch', 'slay', 'hunt', 'explore', 'escape', 'escort', 'survive'],
  // the traitor twist — a planted companion betrays you; same journey archetypes a companion travels.
  'tc-the-turn': ['rescue', 'fetch', 'slay', 'hunt', 'explore', 'escape', 'escort', 'survive'],
  // the prize bites — a perilous prize turns on you at the seizure (fetch + heist, the recover-a-thing archetypes).
  'pp-the-prize-bites': ['fetch', 'heist'],
  // the stricken captive — a second clock (the captive's failing body) on a rescue.
  'ac-save-the-stricken': ['rescue'],
  // the true commission — a low-honour patron's hidden dark purpose, learned mid-quest (the archetypes
  // where the patron receives/uses what you bring, so the deception is coherent).
  'cm-the-true-commission': ['fetch', 'heist', 'rescue', 'escort', 'investigate', 'explore', 'slay', 'hunt'],
  // provision archetype — the craft chain + its deliver-climax fire ONLY for provision.
  'pv-food-gather': ['provision'],
  'pv-food-refine': ['provision'],
  'pv-food-craft': ['provision'],
  'pv-weapon-gather': ['provision'],
  'pv-weapon-refine': ['provision'],
  'pv-weapon-craft': ['provision'],
  'pv-potion-gather': ['provision'],
  'pv-potion-refine': ['provision'],
  'pv-potion-craft': ['provision'],
  'pv-list-meat': ['provision'],
  'pv-list-plant': ['provision'],
  'pv-list-fill': ['provision'],
  'cl-deliver-provisions': ['provision'],
  // -- objective-typed gear (ri-arm-* / ri-assemble-* provider + fa-*-gear payoff) --
  // Scoped to the archetypes whose objective the gear is typed AGAINST, so a weapon-for-the-quarry
  // only appears in a slay/hunt and a heist kit only in a heist. Provider and payoff share affinity.
  'ri-arm-vs-quarry': ['slay'],
  'ri-arm-vs-prey': ['hunt'],
  'fa-honed-weapon-tells': ['slay', 'hunt'],
  'ri-assemble-kit': ['heist'],
  'fa-kit-earns-keep': ['heist'],
  // -- generic BASE beats scoped away from archetypes where they are non-sequiturs --
  // (these were universal and fired everywhere with vague prose — e.g. a `defend`
  // quest "noticing a small sign something is wrong" when the assault is the premise).
  // Scoped to archetypes where an uncertain/investigative opening or reflective close
  // actually fits. The premise-is-known archetypes (defend/escort/heist/…) instead
  // open on in-plea / in-offer-of-reward / in-witness-threat and their plot hooks.
  'ex-foreshadow': ['investigate', 'explore', 'slay', 'hunt'],
  // later (mid-quest) exposition — needs the inciting clue + a culprit, so investigate only.
  'ex-follow-the-lead': ['investigate'],
  // later (mid-quest) exposition, generalised — word of the real peril ahead; gated on a perilous,
  // non-home quest place, so it surfaces only on the traveling archetypes that pass through danger.
  'ex-word-on-the-road': ['fetch', 'slay', 'hunt', 'rescue', 'explore', 'escort', 'escape', 'survive', 'investigate'],
  // refined multi-level exposition — only investigate/explore expand their exposition.
  'ex-scene': ['investigate', 'explore'],
  'ex-lore': ['investigate', 'explore'],
  'ex-wrong': ['investigate', 'explore'],
  'in-tip-off': ['investigate', 'slay', 'hunt', 'heist', 'negotiate'],
  'in-discover-clue': ['investigate', 'explore', 'hunt', 'slay'],
  // patron/faction-grounded inciting — not escape/survive (ephemeral giver, no faction
  // patron to haggle with or race). in-the-commission stays universal (every quest has a giver).
  'in-rival-stirs': [
    'rescue',
    'fetch',
    'slay',
    'investigate',
    'defend',
    'escort',
    'heist',
    'hunt',
    'explore',
    'negotiate',
    'compete',
  ],
  'sb-take-commission': [
    'rescue',
    'fetch',
    'slay',
    'investigate',
    'defend',
    'escort',
    'heist',
    'hunt',
    'explore',
    'negotiate',
    'compete',
  ],
  'fa-loose-ends': ['investigate', 'negotiate', 'rescue', 'escort'],
  'fa-ripples-outward': ['defend', 'negotiate', 'compete', 'investigate', 'slay', 'heist'],
  // -- denouement closers (de-) : exactly ONE mandatory close per archetype --
  // "return to the giver's home" fits quests that send you back; the one-way journeys
  // (escape/survive) END at the destination, so they get their own arrival closer
  // instead (returning home would send them back to the place they fled).
  'de-return-and-reward': [
    'rescue',
    'fetch',
    'slay',
    'investigate',
    'defend',
    'escort',
    'heist',
    'hunt',
    'explore',
    'negotiate',
    'compete',
  ],
  'de-reach-exit': ['escape'],
  'de-reach-haven': ['survive'],
  'de-deliver-and-paid': ['escort'], // self-commissioned escort: paid at the destination, not back home (NACs out de-return-and-reward)
  // SETTLEMENT reward-claim — every archetype that returns to a patron to be paid. Not escape/
  // survive (their close IS reaching the exit/haven; there is no patron waiting to settle up).
  'de-claim-due': [
    'rescue',
    'fetch',
    'slay',
    'investigate',
    'defend',
    'escort',
    'heist',
    'hunt',
    'explore',
    'negotiate',
    'compete',
  ],
}

// ============================================================================
// EXCLUSIONS — universal modules that should NOT fire for specific archetypes.
//
// Affinity is an ALLOW-list (a non-universal module lists the archetypes it fits). The inverse case
// — a UNIVERSAL module that fits almost everything but is a non-sequitur for ONE archetype — is
// awkward to express by re-listing every other archetype. EXCLUDE handles it directly: keyed by
// archetype, the universal module keys it must NOT pull in. Used for provision, a quiet domestic
// production job (make bread / a blade / a draught) that has no business dragging in faction
// politics, a rival operative, a debt-collector, a long haggled road, or a tavern-recruited band.
// ============================================================================
const EXCLUDE: Record<string, Set<string>> = {
  provision: new Set([
    'ri-rival-agenda', //   a rival faction's operative — politics a bread order doesn't have
    'ri-faction-move', //   a faction throwing its weight — likewise
    'ri-rival-claimant', // a rival staking a claim
    'ri-debt-called', //    an old debt called in mid-errand
    'ri-bargain-passage', // haggling passage — there is no long road
    'ri-folk-in-peril', // folk-in-peril is a roadside-rescue beat, off-topic for a workshop job
    // Generic/dramatic INCITING hooks — a quiet domestic commission has no threat to witness, no
    // crime it is framed for, no mystery, no covert op. Its inciting beat is settling the order
    // (in-the-commission / in-offer-of-reward / sb-take-commission), nothing more lurid.
    'in-plea-for-help', // a desperate menaced-folk plea — a workshop commission has no menace at the door
    'in-witness-threat', // "witness the threat act in the open" — there is no threat in a bread order
    'in-tip-off', //        a commoner's tip-off — about what? there is no plot to a provisions run
    'in-discover-clue', //  a clue to follow — a domestic errand is no mystery
    'ph-framed', //              accused of a crime — not on a baking commission
    'ph-hijacked-conveyance', // a conveyance seized mid-journey — there is no perilous journey
    'ph-put-in-charge', //       command of "the operation" — overwrought for an errand
    'ph-transported', //         spirited off to a strange place — not a provisions run
    'ph-surveillance-orders', // a covert watch — nothing to surveil in a workshop
    'ph-bizarre-phenomenon', //  an eerie portent — nothing uncanny about making bread
    'ph-already-struck', //      culprits' cold trail — no crime scene on an errand
    'in-rival-stirs', // "a rival faction is moving on the same matter" — not for an errand
    'ex-faction-backdrop', // the factions' rivalries — irrelevant to making bread
    'mr-prey-on-helpless', // no helpless souls at the mercy of a baker on a workshop errand
    'mr-move-on-faction', // a bread order grants no leverage over a power bloc
  ]),
  // ESCORT — ONE throughline (keep the charge alive on the road). Keep only threats to the CHARGE
  // (foe ambush, terrain perils, a sealed way, the escort-peril fail-state); cut faction politics
  // and roadside detours that made it "jump between unrelated hazards" (the judge's coherence drag).
  escort: new Set([
    'ri-rival-agenda', // a rival faction's operative — not the escort's concern
    'ri-faction-move', // faction throwing its weight — off the road
    'ri-rival-claimant', // a rival staking a claim
    'ri-debt-called', // an old debt called in mid-journey
    'ri-bargain-passage', // a separate haggle-the-road beat (the journey is already the quest)
    'ri-folk-in-peril', // stopping for roadside folk is exactly the unrelated detour to cut
    'in-rival-stirs', // not racing a rival — escorting a charge
    'ex-faction-backdrop', // the factions' rivalries are not what this journey is about
    'mr-prey-on-helpless', // a side-quest in morality that derails the escort
    'mr-move-on-faction', // an escort grants no faction leverage
    // a full room-by-room DUNGEON CRAWL is tonally wrong for an escort — you are getting a charge to a
    // place, not delving a monster-warren with them in tow (on the big world the dest is often a
    // dungeon; without this the escort vanishes into an 8-room grind). Reaching it is the quest.
    'du-clear-foe',
    'du-cross-hazard',
    'du-loot-reward',
  ]),
  // SURVIVE — person-vs-NATURE: one throughline, OUTLAST the killing country and reach the haven. The
  // ordeal is carried by the bespoke sv-weather-it / sv-breaking-point beats, so cut (a) the generic
  // per-type peril-crossing beats that DUPLICATE the weathering (ri-peril-* — "how to weather the storm"
  // landing twice), (b) faction politics a survival trek doesn't have, and (c) roadside-rescue / leverage
  // detours. Keeps a foe, a sealed way, the companion, and a moral choice (a lost soul in the wild).
  survive: new Set([
    'ri-peril-*', //         the GENERIC peril-crossing family — sv-weather-it is the bespoke version
    'ri-faction-move', //    a faction throwing its weight — nature is the enemy here, not a bloc
    'ri-rival-agenda', //    a rival operative — off-theme for an endurance trek
    'ri-rival-claimant', //  a rival staking a claim
    'ri-debt-called', //     an old debt called in mid-blizzard
    'ri-bargain-passage', // haggling passage — the wild has no toll-keeper
    'ri-folk-in-peril', //   a roadside-rescue detour (mr-prey-on-helpless already covers a lost soul)
    'in-rival-stirs', //     not racing a rival — racing the weather
    'ex-faction-backdrop', // factional rivalries are not what beating the storm is about
    'mr-move-on-faction', // a survival trek grants no leverage over a power bloc
  ]),
  // RESCUE — a focused, time-critical throughline: get IN, free the captive, get them home (often
  // against a deadline). Its drama is the infiltration/siege + the deadline / cruel-choice / traitor
  // twists — which were getting BURIED under faction politics and roadside detours (the laggard's flat
  // excitement). Cut those; KEEP the rescue identity (sb-infiltrate / sb-prison-break / sl-rescue-siege,
  // the dungeon storm du-*), a rival operative also after the captive (ri-rival-agenda), and a moral
  // choice (mr-prey-on-helpless). The ungrounded cure (sp-antidote) is dropped via its affinity above.
  rescue: new Set([
    'ri-faction-move', //    a faction throwing its weight — bystander politics in a desperate rescue
    'ri-rival-claimant', //  a rival staking a claim — not what a captive-rescue is about
    'ri-debt-called', //     an old debt called in mid-rescue
    'ri-bargain-passage', // haggling passage while the clock runs on a captive's life
    'ri-folk-in-peril', //   a roadside-rescue detour that derails THE rescue
    'in-rival-stirs', //     not racing a rival bloc — racing to free a prisoner
    'ex-faction-backdrop', // the factions' rivalries are not the point of a rescue
    'mr-move-on-faction', // a rescue grants no leverage over a power bloc
    // The rendezvous sub-plot (sent → find → brief) is a three-beat go-meet-a-contact errand grafted onto
    // a time-critical rescue — exactly the "loosely-tied side encounters" sprawl (it ballooned rescue
    // seed 2 to 63 lines, dragging coherence). The clock is running on a captive's life; the brief is given
    // up front, not chased across town. (fetch/hunt/negotiate cut these too.) Eval #18 lean.
    'rv-sent-to-contact',
    'rv-reach-contact',
    'rv-contact-brief',
  ]),
  // NEGOTIATE — a diplomatic throughline (the parley, not a road of fights). Keep faction politics
  // (apt for a treaty), st-leverage, sb-court, in-tip-off and the new ng- beats; cut the roadside
  // detours and rendezvous padding that made it read as "loosely-tied side encounters" (coherence 5).
  negotiate: new Set([
    'rv-sent-to-contact', // a side-trek to a contact — padding for a sit-down parley
    'rv-reach-contact',
    'rv-contact-brief',
    'ri-folk-in-peril', // a roadside rescue — off-topic for diplomacy
    'ri-bargain-passage', // haggling a road there is no long version of
    'ri-foe-ambush', // a wilderness ambush belongs to a journey, not a parley
    'mr-prey-on-helpless', // a morality side-quest that derails the talks
    // The parley itself is the quest (the counterpart + the leverage branches). On the mega world these
    // JOURNEY/POLITICS beats leaked in on top and sprawled it to 70-line, 5-fork incoherence (eval #19
    // negotiate coh 5.67). Cut them; keep ri-faction-move (one on-theme complication + the floor-filler),
    // the counter-offer "whose side?", and the ng-* parley/leverage branches.
    'ri-rival-agenda', // a rival operative to fight past — redundant with the counterpart's own politics
    'ri-gather-allies', // "win a willing local to lend a hand" — a journey beat, not a diplomatic one
    'rp-renown-opens-doors', // a reputation beat stacking on top of the parley branches
    'rp-feared-reputation', // likewise — the leverage is the secret/the terms, not a fearsome name
  ]),
  // FETCH — a focused recovery throughline (go, take the thing, bring it back). The relic itself can
  // be contested, so faction/rival interference is fair game (and now own-faction-safe). What dragged
  // fetch's coherence down was the OFF-TOPIC roadside detour: ri-folk-in-peril casts an unrelated
  // menaced bystander mid-errand ("a candlemaker's daughter menaced by the Drowned King") that has
  // nothing to do with recovering the prize. Cut it so the recovery reads as one clean line.
  fetch: new Set([
    'ri-folk-in-peril', // a roadside rescue of an unrelated bystander — off the recovery throughline
    // The rendezvous sub-plot (sent → find → brief) is a three-beat go-meet-a-contact errand that
    // reads as an unrelated side-quest grafted onto a recovery — the judge's "loosely-tied side
    // encounters" complaint (it dragged fetch seed 3 to coherence 5). The recovery is the throughline;
    // the patron's brief is given up front, not chased across town. (negotiate/hunt cut these too.)
    'rv-sent-to-contact',
    'rv-reach-contact',
    'rv-contact-brief',
  ]),
  // HUNT — a PURSUIT throughline (cut the trail, run the quarry down). Its identity is the chase
  // (ht-run-the-trail, ht-cunning-prey, arm-vs-prey, the track→catch climax), not a go-meet-a-contact
  // errand or a roadside rescue. The reified hunt sprawled across a rendezvous sub-plot (sent → find →
  // brief) and an unrelated menaced-bystander detour — the "loosely-tied side encounters" the judge
  // marks down. Cut them so the hunt reads as one closing chase.
  hunt: new Set([
    'rv-sent-to-contact', // a side-trek to a contact for a brief — padding on a pursuit
    'rv-reach-contact',
    'rv-contact-brief',
    'ri-folk-in-peril', // a roadside rescue of an unrelated bystander — off the chase
  ]),
  // EXPLORE — a CHART-THE-UNKNOWN throughline (reach the place → survey it → the revelation, + the rare
  // deep-stirs thrill). On the mega world it sprawled to 60–80 lines (eval #19 coh 4): off-theme FACTION
  // POLITICS (a rival bloc "already moving", "leverage over a faction — sell them out / break them") and
  // MORAL side-quests grafted onto an expedition to chart a tomb. Cut those; the control cap (min2/max3 in
  // explore.ts) trims the stacked terrain-hazard choices. KEEP the on-theme crossings (perils/sealed-way),
  // the survey/revelation/deep-stirs, and the whose-side counter-offer (a legitimate core choice).
  explore: new Set([
    'ri-rival-agenda', //    a rival faction's operative — politics, not the point of charting the unknown
    'ri-faction-move', //    a faction throwing its weight against an expedition
    'ri-rival-claimant', //  a rival staking a claim
    'ri-debt-called', //     an old debt called in mid-expedition
    'ri-bargain-passage', // haggling passage to a place with no settled road
    'ri-folk-in-peril', //   a roadside-rescue detour off the expedition
    'in-rival-stirs', //     "a rival faction is already moving on the same matter" — off-theme padding
    'ex-faction-backdrop', // the factions' rivalries are not what charting the unknown is about
    'mr-prey-on-helpless', // a morality side-quest that derails the expedition
    'mr-move-on-faction', // "leverage over a faction — sell them out / break them" — wholly off-theme here
  ]),
}

/** The archetype affinity of a module key, or `null` (universal). A gated-branch
 *  option key (`sb-x-opt`) inherits its family base (`sb-x`). */
export function affinityOf(key: string): string[] | null {
  if (key in AFFINITY) return AFFINITY[key]
  for (const base of Object.keys(AFFINITY)) if (key.startsWith(base + '-')) return AFFINITY[base]
  return null
}

/**
 * The LAYER modules to compose for a given core archetype (`pattern`): every
 * non-core module that is either universal (no affinity entry) or lists this
 * archetype. This is what keeps a generated quest THEMATICALLY coherent — a
 * `survive` quest no longer pulls in courtroom/prison-break/cure machinery.
 */
export function modulesForCore(pattern: string, registry: RegisteredModule[] = REGISTRY): RegisteredModule[] {
  const excluded = EXCLUDE[pattern]
  // An EXCLUDE entry may end in `*` to exclude a whole family by key-PREFIX (e.g. `ri-peril-*` cuts
  // every per-type peril-crossing beat); otherwise it is an exact key match.
  const isExcluded = (key: string): boolean => {
    if (!excluded) return false
    if (excluded.has(key)) return true
    for (const e of excluded) if (e.endsWith('*') && key.startsWith(e.slice(0, -1))) return true
    return false
  }
  return registry.filter((m) => {
    if (m.folder === '0-core') return false
    if (isExcluded(m.key)) return false
    const aff = affinityOf(m.key)
    return aff === null || aff.includes(pattern)
  })
}
