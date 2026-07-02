import { type BeatDescriptor } from '../kit.ts'
import { BRANCH_MODULES } from './branches.ts'
import { PREREQ_MODULES } from './prereqs.ts'
import { PARALLEL_MODULES } from './parallel.ts'
import { modules as DUNGEON_MODULES } from './dungeon.ts'
import { modules as KNOWLEDGE_MODULES } from './knowledge.ts'
import { modules as COUNTER_MODULES } from './counter.ts'
import stLeverage from './st-leverage.ts'
import stForcedContact from './st-forced-contact.ts'
import stInfiltration from './st-infiltration.ts'
import sbEscortPeril from './sb-escort-peril.ts'
import { modules as CLEAR_AREA_MODULES } from './st-clear-area.ts'
import { modules as PROVISION_CHAIN } from './provision-chain.ts'
import { modules as COMPANION_MODULES } from './companion.ts'
import { modules as TOURNAMENT_MODULES } from './ct-tournament.ts'
import { modules as ASSAULT_WAVE_MODULES } from './df-assault-waves.ts'
import { modules as ESCAPE_PRISONER_MODULES } from './es-prisoners.ts'
import { modules as EXPLORE_CHART_MODULES } from './xp-charting.ts'
import { modules as RENDEZVOUS_MODULES } from './rv-rendezvous.ts'
import { modules as MORAL_MODULES } from './moral.ts'
import { modules as SLAY_LORE_MODULES } from './slay-lore.ts'
import { modules as HEIST_PLAN_MODULES } from './heist-plan.ts'
import { modules as LUCK_MODULES } from './luck.ts'
import { modules as VENGEANCE_MODULES } from './vengeance.ts'
import { modules as REPUTATION_MODULES } from './reputation.ts'
import { modules as DILEMMA_MODULES } from './dilemma.ts'
import { modules as NEGOTIATION_MODULES } from './negotiation.ts'
import { modules as REVERSAL_MODULES } from './reversal.ts'
import { modules as DISCOVERY_MODULES } from './discovery.ts'
import { modules as SURVIVAL_MODULES } from './survival.ts'
import { modules as QUARRY_MODULES } from './quarry.ts'
import { modules as MYSTERY_MODULES } from './mystery.ts'
import { modules as HUNT_TRACK_MODULES } from './hunt-track.ts'
import { modules as AFTERMATH_MODULES } from './aftermath.ts'
import { modules as CONTESTED_CLAIM_MODULES } from './contested-claim.ts'
import { modules as PLAYER_MEMORY_MODULES } from './player-memory.ts'
import { modules as DEADLINE_MODULES } from './deadline.ts'
import { modules as CRUEL_CHOICE_MODULES } from './cruel-choice.ts'
import { modules as TRAITOR_COMPANION_MODULES } from './traitor-companion.ts'
import { modules as PERILOUS_PRIZE_MODULES } from './perilous-prize.ts'
import { modules as AFFLICTED_CAPTIVE_MODULES } from './afflicted-captive.ts'
import { modules as TRUE_COMMISSION_MODULES } from './true-commission.ts'
import { modules as WORLD_EVENT_MODULES } from './world-events.ts'
import { modules as LEGEND_MODULES } from './legend.ts'
import { modules as CATASTROPHE_MODULES } from './catastrophe.ts'
import { modules as BARGAIN_MODULES } from './bargain.ts'
import { modules as FACTION_FALLOUT_MODULES } from './faction-fallout.ts'
import { modules as QUARRY_BOLTS_MODULES } from './quarry-bolts.ts'
import { modules as CONTRACT_MANNER_MODULES } from './contract-manner.ts'
import { modules as CROOKED_CONTEST_MODULES } from './crooked-contest.ts'
import { modules as BLACKMAIL_MODULES } from './blackmail.ts'
import { modules as ASPIRATION_MODULES } from './aspiration.ts'
import { modules as DEEP_DELVE_MODULES } from './deep-delve.ts'
import { modules as NEMESIS_MODULES } from './nemesis.ts'
import { modules as FREED_SOUL_MODULES } from './freed-soul.ts'
import { modules as LIFE_DEBT_MODULES } from './life-debt.ts'
import { modules as SIEGE_DILEMMA_MODULES } from './siege-dilemma.ts'
import { modules as KEEPER_MODULES } from './keeper.ts'
import { modules as HIDDEN_BLOOD_MODULES } from './hidden-blood.ts'
import { modules as EARLY_FORK_MODULES } from './early-fork.ts'
import { modules as PARTING_MODULES } from './parting-of-ways.ts'
import { modules as DEFECTOR_MODULES } from './defector.ts'
import { modules as BLIGHT_MODULES } from './blight.ts'
import { modules as RIVAL_MODULES } from './rival.ts'
import { modules as PREDECESSOR_MODULES } from './predecessor.ts'

// STRUCTURE layer — cross-cutting quest-STRUCTURE modules (not tied to one
// stage's flavour): prerequisite chains (earlier reify → later require), and
// NAC-gated reconciliation. These make quests EMERGENT: a later path is
// available only if an earlier fact was established, and a missing role gets
// repaired by a more-specific fallback. All abstract→reify.
//
// The four index-level exemplars are one-per-file (./st-*.ts); the larger
// thematic families stay grouped in their own sub-files (branches/prereqs/…).
export const modules: BeatDescriptor[] = [
  stLeverage,
  stForcedContact,
  // st-infiltration is a SET of entries (base + one per gated option) — spread.
  ...stInfiltration,
  // (st-parallel-prep retired — its scout/gear/contact-a-local objectives now exist as GROUNDED
  // standalone beats: ri-scout-ahead, ri-typed-gear, ri-gather-allies. The thematic, internally
  // coherent AND-forks live on in PARALLEL_MODULES below.)
  // GATED-BRANCH + FAILURE modules (infiltration, prison break, hijacking,
  // diplomacy, surveillance, hazard crossing, chase, approach + a plain fork).
  ...BRANCH_MODULES,
  // PREREQUISITE chains (evidence→proof, key→unlock, intel→exploit, …).
  ...PREREQ_MODULES,
  // PARALLEL AND-forks + NAC-gated reconciliations.
  ...PARALLEL_MODULES,
  // DUNGEON traversal — optional, fires only when the quest's target/home is a
  // fleshed-out dungeon (loose coupling; universal so any archetype can pick it up).
  ...DUNGEON_MODULES,
  // KNOWLEDGE gates — optional NPC-secret interactions (affinity/skill gated; lore /
  // shortcut / required modes). Fires only when the world seeded a secret to obtain.
  ...KNOWLEDGE_MODULES,
  // COUNTER quests — optional "whose side?" allegiance flip. Fires only when the world
  // offered a counter (a rival-faction patron), so a faction-quest can become two-sided.
  ...COUNTER_MODULES,
  // GAMEPLAY-MECHANIC structures — an escort fail-state (the charge can die ⇒ quest fails) and a
  // clear-the-area objective (cull every enemy on the ground until it is held).
  sbEscortPeril,
  ...CLEAR_AREA_MODULES,
  // PROVISION production chain — gather → refine → craft, the body of the provision archetype.
  ...PROVISION_CHAIN,
  // COMPANIONS — a temporary party member who joins, aids on the road, and either is persuaded to
  // stay or takes their leave mid-quest.
  ...COMPANION_MODULES,
  // ARCHETYPE DEPTH — a real tournament for compete (bouts + prep) and a wave-assault for defend
  // (hold and drive back each wave), so those archetypes are more than travel + a one-line climax.
  ...TOURNAMENT_MODULES,
  ...ASSAULT_WAVE_MODULES,
  // ESCAPE as escort — freed prisoners come along, can be wounded, and if too hurt force a fork to
  // an alternate ending at a known accomplice's safehouse.
  ...ESCAPE_PRISONER_MODULES,
  // EXPLORE as a survey — chart the unknown place reach by reach to coverage before the climax.
  ...EXPLORE_CHART_MODULES,
  // RENDEZVOUS — the patron sends the party on to a contact (found/waited-for/identified/sprung)
  // who holds the rest of the briefing.
  ...RENDEZVOUS_MODULES,
  // MORAL CHOICES — consequential good/neutral/bad forks (give the reward back vs. extort more;
  // spare/rob/silence the helpless; leave/sell-out/break a faction) for real player agency.
  ...MORAL_MODULES,
  // SLAY/HUNT DEPTH — a brood ambush, the beast's source-of-power to put out, and its true nature
  // (a mother to spare, or a hoard to plunder), keyed to the hunted beast.
  ...SLAY_LORE_MODULES,
  // HEIST ARCHITECTURE — case the vault, learn its hidden passage, recruit a locksmith, bribe a
  // low-honour guard, line up a fence. The planning that makes a heist a heist, not a fetch.
  ...HEIST_PLAN_MODULES,
  // LUCK — beneficial encounters a fortunate player (high luck) rolls at generation time, e.g. a
  // roving warband that turns up to help at a defence. Probabilistic; spends the Player's boon.
  ...LUCK_MODULES,
  // VENGEANCE — a slay/hunt becomes a revenge grounded in a remembered wrong (the seeded grudge); the
  // memory hardens it, and a reckoning branch settles it in genuinely different ways. Rare.
  ...VENGEANCE_MODULES,
  // REPUTATION — the world reacts to the player's renown/infamy: a celebrated player has doors opened,
  // a feared one can cow the wary. Player-state-gated branches with different skill checks.
  ...REPUTATION_MODULES,
  // DILEMMA — a no-clean-option fork: the quarry you were sent to kill is an innocent's only ward.
  // Press on (they pay), broker a costly third way, or refuse the contract. Slay/hunt, rare.
  ...DILEMMA_MODULES,
  // NEGOTIATION DEPTH — a coherent diplomatic throughline: learn the counterpart's real position, then
  // choose the shape of the talks (hard terms / fair compromise / lasting peace) with forking ends.
  ...NEGOTIATION_MODULES,
  // REVERSAL — a late "the tables turn" sting: an at-war adversary springs a trap after the climax;
  // break it by force, stealth, or a costly bargain. The missing all-is-lost beat (excitement).
  ...REVERSAL_MODULES,
  // DISCOVERY — the explore payoff: at the heart of a sealed place, find what it concealed (a typed
  // revelation) and choose what to do with it (bring to light / claim / leave sealed). Explore only.
  ...DISCOVERY_MODULES,
  // SURVIVAL ORDEAL — give `survive` a real shape: weather the region's named peril (push / shelter /
  // read the land), then a breaking-point with forking ends (whole / stripped bare / a desperate gamble).
  ...SURVIVAL_MODULES,
  // WORTHY QUARRY — when a slay/hunt target is INTELLIGENT, the kill becomes a choice: fight to the
  // death, offer terms (it yields & lives), or a duel of champions. Rare; lifts combat-quest stakes.
  ...QUARRY_MODULES,
  // THE QUARRY BOLTS — a desperate (non-legend) slay/hunt quarry breaks and runs at the brink: run it
  // down (athletics) / cut off its flight (wits) / let it go → DIVERGE to an ESCAPE failure end. Puts a
  // charged now-or-never on the otherwise-flat kill (lifts EXCITEMENT). Gated on the rare `desperate` flag.
  ...QUARRY_BOLTS_MODULES,
  // THE MANNER OF THE KILLING — a contextual revenge-slay: a grudge-holding patron dictates HOW the
  // wrongdoer dies by their own honour (honourable → a fair open killing; vicious → a cruel covert one),
  // delivered as forced exposition + a skill-gated execution, with a defy-the-demand divergent end. Slay.
  ...CONTRACT_MANNER_MODULES,
  // THE FIX IS IN — a compete contest rigged against you (rare `crookedContest` flag): expose it / beat it /
  // out-cheat it / walk out and expose it (diverge). Turns the flat "win the contest" into intrigue (exc).
  ...CROOKED_CONTEST_MODULES,
  // THE HEART'S HOSTAGE — lever a negotiation counterpart through someone they SECRETLY LOVE (worldgen
  // `secretBond` + a `protects`-bound beloved): expose the bond / pledge discretion / keep their secret
  // (mercy diverge). Distinct from ng-leverage-the-secret (a guilty deed) — this levers a secret love.
  ...BLACKMAIL_MODULES,
  // CIVIC ASPIRATION — a world-EXPANDING aftermath: a quest from a patron who dreams of raising a public
  // venue (playhouse/library/arena…) FOUNDS it at the close — the patron's town gains the venue and grows
  // (concrete `gainedVenue`+`developed` world-state, matchable by later quests). Drives development.
  ...ASPIRATION_MODULES,
  // THE DEEP STIRS — explore/investigate discovery made a THRILL: a deep target (worldgen `deepPeril`) turns
  // the arrival into a point-of-no-return choice (press deeper / read the signs / withdraw → unplumbed end).
  ...DEEP_DELVE_MODULES,
  // THE NEMESIS — compete made PERSONAL: a rival-faction figure in the field (worldgen `nemesis` + a
  // remembered defeat) faced in a rematch (out-think / rattle / settle-apart side-wager diverge). Lifts
  // compete excitement + the memories→revenge theme; humbling them is a concrete `humbled` world change.
  ...NEMESIS_MODULES,
  // THE FREED SOUL'S OFFER — the soul a slay/hunt kill frees (worldgen `savedByPlayer`) offers themselves:
  // take them into your service (a sworn FOLLOWER), bind them to a LIFE-DEBT (callable later), or ask nothing.
  // The player decides what the gratitude becomes — a lasting ally or a marked favour. Slay/hunt, falling.
  ...FREED_SOUL_MODULES,
  // CALL IN THE LIFE-DEBT — the leverage end: when a negotiate counterpart is a soul you once saved (worldgen
  // `lifeDebt` + owes edge), the debt is yours to call in (diverge: terms won clean), hold for later, or
  // forgive to win a friend. The player's past mercy turned to present advantage. Negotiate, rising.
  ...LIFE_DEBT_MODULES,
  // THE SIEGE DILEMMA — rarely a defence is DESPERATE (worldgen `desperateDefense`): hold to the last /
  // evacuate the folk and yield the place (diverge: lost-but-people-live) / sally out to break the siege
  // (diverge). Three distinct end-states where a plain defence has one — structural variety for defend.
  ...SIEGE_DILEMMA_MODULES,
  // THE KEEPER OF THE PRIZE — a fetch prize is sometimes KEPT (worldgen `guarded`): the retrieval becomes a
  // confrontation — face the keeper / outwit it / snatch-and-run (diverge: the keeper's wrath follows). XOR
  // with the perilous-prize twist; de-flats the fetch climax with a guarded retrieval. Fetch, rising.
  ...KEEPER_MODULES,
  // THE HIDDEN BLOOD — rarely a rescue captive is the patron's OWN buried kin (worldgen `kinToGiver`): the
  // truth comes out → acknowledge it / keep their secret / hold it over them (diverge: a patron beholden to
  // your silence). A relationship reveal that recontextualises the rescue. Rescue, rising.
  ...HIDDEN_BLOOD_MODULES,
  // THE OTHER ROAD — an EARLY hard branch (experiment: forks not only at the tail): at the INCITING a rival
  // patron's road forks the quest — hold-to-the-commission (rejoin) or take-the-other-road (DIVERGE to its
  // own short tail + ending, with LATE exposition on that road). Breaks the three-act mould. Counter-giver.
  ...EARLY_FORK_MODULES,
  // THE PARTING OF THE WAYS — structural variety for survive (the most fixed-sequence archetype): the way to
  // the haven sometimes forks (worldgen `crossingFork`) → swift-brutal-way / long-sure-way (rejoin) /
  // turn-back-and-live (DIVERGE). A fork + a varied end-state where survive had a single straight line.
  ...PARTING_MODULES,
  // THE DEFECTOR — the inverse of the planted traitor: a rival operative set against you is `disaffected`
  // (worldgen) and ripe to TURN → win-them-over (an enemy made an ally, their bloc the weaker) / use-them-once
  // / refuse-the-turncoat. Rich enemy-NPC interaction with a reason of their own. Combat/infiltration jobs.
  ...DEFECTOR_MODULES,
  // THE SPREADING BLIGHT — rarely a slay/hunt quarry FOULS the land, a rot festering toward the home that hired
  // you: purge the source (valor, home spared) / study it to ward the home (insight) / HARVEST the taint for coin
  // and loose the plague on the home (diverge → a failure ending). A concrete inter-place stake. Slay/hunt.
  ...BLIGHT_MODULES,
  // THE RIVAL ON THE SAME TRAIL — rarely a prize-hunt (fetch/heist/slay/hunt/explore) draws a freelance PEER
  // after the same objective (worldgen `rivalSeeker`+`rivalReason`+`rivalRep`): outpace them (athletics) /
  // make common cause (presence) / sell them the claim for a cut (diverge → a grey "won by another hand" end).
  ...RIVAL_MODULES,
  // THE ONE WHO CAME BEFORE — rarely a dangerous target-place already claimed a predecessor (worldgen
  // `priorAttempt`+`priorName`+`priorFate`+`priorSign`): read the signs (forewarned) / take up their cause
  // (finish it, give them a grave) / heed the warning and turn back (diverge → a wise-withdrawal end). Recontextualises
  // the quest — you are not the first. Slay/hunt/fetch/heist/explore/rescue with a deadly target-place.
  ...PREDECESSOR_MODULES,
  // THE LEGEND — rarely a slay/hunt quarry is a creature of dread renown (a specific notorious deed): study
  // the legend (insight), challenge it openly (valor), or lay a snare for it (wits). Rejoins; layers approach
  // onto the kill. Gated on the rare `legendary` flag — a SPECIFIC foe with a SPECIFIC history. Slay/hunt.
  ...LEGEND_MODULES,
  // THE CATASTROPHE — rarely the destination itself gives way at the climax (flood/fire/collapse matched
  // to the place's nature): flee with the prize / press through / turn back for a trapped soul (diverge).
  // Gated on worldgen's rare `disaster` flag — a specific, world-fitted tension spike (lifts excitement).
  ...CATASTROPHE_MODULES,
  // THE OTHERWORLDLY BARGAIN — the one supernatural seam: a thing older than the realm waits at a wild/
  // ruined/watery destination and offers a boon for a price (accept & owe / refuse / outwit → diverge).
  // Gated on worldgen's rare `numinous` flag (kind-matched), so it only appears at fitting places.
  ...BARGAIN_MODULES,
  // FACTION FALLOUT — bringing down a faction's champion durably weakens that faction (a lasting
  // `powerShift` on the faction node) and tips any war it is in toward its rival. Targets IMPACT — the
  // quest visibly moves the balance of power. Self-gated on a high-threat foe who belongs to a faction.
  ...FACTION_FALLOUT_MODULES,
  // MYSTERY — the investigate whodunit payoff: weigh real suspects at the scene, then an accusation
  // that can be proven, gambled (and damn an innocent), or turned on the power behind it. Investigate.
  ...MYSTERY_MODULES,
  // HUNT — give hunt its own pursuit identity (vs reading like a slay): run the quarry's trail, and a
  // cunning (high-wits) quarry turns it into a cat-and-mouse (out-think / wear-down / bait). Hunt only.
  ...HUNT_TRACK_MODULES,
  // AFTERMATH — a dark deed (the moral layer's `loot` trace) catches up: word spreads and the player's
  // infamy rises. Self-gated (no loot, no reckoning), tying a choice back to player state.
  ...AFTERMATH_MODULES,
  // RIGHTFUL CLAIMANT — the recovered prize was someone's before the patron coveted it: deliver it as
  // commissioned, return it to its rightful owner (defy the patron), or broker a third way. Fetch/heist.
  ...CONTESTED_CLAIM_MODULES,
  // THE PLAYER'S PAST — an NPC in the quest remembers the player: a past wrong (a grudge AGAINST the
  // player → make amends / face down / turn to use) or an old debt (they aid you). Player-state-gated.
  ...PLAYER_MEMORY_MODULES,
  // THE CLOCK — a rescue against a deadline: race the hour (punishing pace / risky shortcut / steady),
  // and on the doomed tail a "too late" fork with real failure endings (avenge / salvage). Rescue only.
  ...DEADLINE_MODULES,
  // THE CRUELER CHOICE — a second captive is held alongside the one you were sent for, and you can free
  // only one: keep the contract, save the other (and fail it), or gamble for both. Rescue only.
  ...CRUEL_CHOICE_MODULES,
  // THE TRAITOR — a recruited companion who was a planted enemy agent betrays the party: cut them down,
  // spring a counter-trap (forewarned), or flip them into a double agent. Journey archetypes; rare.
  ...TRAITOR_COMPANION_MODULES,
  // THE PRIZE BITES — a perilous fetch/heist prize (warded/cursed/living) turns on you at the seizure:
  // master it, pay its price and bear it away, or leave it as too dear. Fetch/heist; rare.
  ...PERILOUS_PRIZE_MODULES,
  // THE STRICKEN CAPTIVE — the rescued one is dying of a wound/poison/fever/curse: race them to a
  // healer, tend them yourself, or gamble a desperate remedy. A second clock; rescue; rare.
  ...AFFLICTED_CAPTIVE_MODULES,
  // THE TRUE COMMISSION — a low-honour patron's stated job masks a darker purpose; learned mid-quest,
  // you honour the coin, refuse the deed, or turn it against them. Rare, world-gated; many archetypes.
  ...TRUE_COMMISSION_MODULES,
  // WORLD EVENTS — the home settlement is rarely gripped by a festival / plague / ill omen; each gates a
  // distinct scene-setting choice, so the same quest plays out against a different world state. Universal.
  ...WORLD_EVENT_MODULES,
]
