import type { Graph, GNode, GEdge } from 'graph-grammar'
import { makeNode } from 'graph-grammar'
import { rng, pick, int, chance, shuffle } from './rng.ts'
import { type DungeonType, BOSS_ROOMTYPES, DUNGEON_MONSTERS, growDungeonRooms } from './dungeon.ts'
import { buildHugeWorld } from './village.ts'

// ============================================================================
// worldgen — generate a rich, relational WORLD STATE that quests reify against.
//
// The point of a graph grammar is matching on the relational structure of FACTS,
// not rolling beats from a bucket. So we generate a world FIRST — a map of places,
// people with desires and relationships, factions, and items — and quests (and
// their expansions) then MATCH against it: "an antagonist the giver is kin to",
// "a locked place on the route and the key that opens it", "a rival who covets the
// prize". Deterministic per seed (a self-contained PRNG), so a world is stable.
//
// This is the DATA model + generator. Emitting a world (or a quest-relevant
// subgraph) as engine graph nodes/edges, and the precondition-matching that reads
// it, build on top of this.
// ============================================================================

export type Access = 'open' | 'guarded' | 'locked' | 'hidden'
export type RelKind =
  | 'kin'
  | 'beloved'
  | 'ally'
  | 'owes'
  | 'rival'
  | 'enemy'
  | 'grudge'
  | 'mentor' // the foe once trained the patron (or vice versa) — a teacher now an enemy
  | 'comrade' // they fought side by side once — a brother-in-arms turned foe
  | 'oathmate' // they swore the same oath together, long ago
  | 'savior' // the foe once saved the patron's life, a debt never repaid
  | 'protects' // one NPC shields another — for kin, faction rank, or a (often secret) affection

export interface WLocation {
  id: string
  name: string
  kind: string
  access: Access
  leadsTo: string[]
  /** A specific natural PERIL of this terrain (dangerous-country kinds only) — a named hazard
   *  (`peril`) and its `perilType`, keyed off the kind. This is what makes a wild place actually
   *  dangerous: the typed crossing branches choose how to get past it (each type its own way),
   *  and a survive quest's threat IS its destination/home region's peril. */
  peril?: string
  perilType?: PerilType
  /** For a WORKPLACE sub-location (a bakery, a smithy, …): the id of the settlement it sits INSIDE.
   *  Emitted as a `within` edge; such venues are off the travel map (`leadsTo` empty) so they never
   *  bloat a quest's route — they are interior detail the party visits, not road to walk. */
  within?: string
  /** A secured STRONGROOM (a heist target): a locked sub-location `within` a settlement that holds a
   *  prize. The heist architecture (front lock / hidden passage / bribed guard) is built around it. */
  vault?: boolean
  /** For a vault: the id of the outer place a HIDDEN PASSAGE secretly connects into it. Emitted as a
   *  `hidden_passage` edge so a heist can MATCH a covert way in — known only to whoever holds the
   *  passage-secret (a Knowledge `about` this vault). */
  hiddenFrom?: string
  /** What a sealed/ruined place actually CONCEALS — the payoff of exploring it. A typed discovery
   *  (`revelationKind`: lost-truth / sealed-danger / lost-soul / great-hoard) with prose
   *  (`revelation`). An explore quest binds to such a place and its climax reveals this, then forks on
   *  what to do with it. Emitted as Location props so a discovery beat MATCHES the real find. */
  revelationKind?: string
  revelation?: string
  /** ── HUGE-WORLD GROWTH FIELDS (set only when the world is grown at scale) ──
   *  A settlement's economic SEED: the resource that drew folk here and shapes how it grew (an iron
   *  mine → a smithing town; good farmland → a granary village; a fishery → a port). Drives which
   *  buildings it sprouts. */
  resource?: ResourceKind
  /** How long the settlement has stood (rough "generations"), the AGE PREDICATE that gates growth: an
   *  old, resource-rich place has had time to grow large; a young or poor one stalls early. */
  age?: number
  /** Derived DEVELOPMENT tier (0–5) from age × resource richness: caps how many buildings the
   *  settlement grows and therefore how many folk live there. Low tier stalls at a handful of
   *  buildings; high tier sprawls into a town/city with many. */
  development?: number
  /** Which REGION (sub-map) this place belongs to — huge worlds are several regions linked by roads. */
  region?: string
  /** For a dungeon (ruin/prison): WHAT KIND it is — a natural `cave`/`warren` grown organically, or a
   *  handmade `lair`/`fortress`/`crypt` laid out to a blueprint. Shapes its rooms, layout, and monsters. */
  dungeonType?: DungeonType
}

/** A settlement's founding resource (huge-world growth). `none` is a crossroads/waystation that never
 *  had an economic engine, so it stays small. */
export type ResourceKind = 'coal' | 'iron' | 'farmland' | 'fishery' | 'timber' | 'stone' | 'trade' | 'none'

/** Options for {@link generateWorld}. `huge` grows a large, procedurally-generated world (many regions,
 *  resource-seeded settlements that grow by an age/development predicate, and engine-grown dungeons) for
 *  stress-testing the matcher; omitted/false keeps the compact, fixed Marches map the quests use. */
export interface WorldOpts {
  huge?: boolean
  /** Target number of settlements when `huge` (each grows its own interior + folk). Default 28. */
  settlements?: number
  /** Number of dungeons/ruins to grow with the engine grammar when `huge`. Default 8. */
  dungeons?: number
  /** Generation-control dials (the same `Control` config questWorldStart takes). The WORLD-CHARACTER
   *  drama rolls — grudges, coveted relics, tragic ties, buried secrets, revelations — read its
   *  `drama`/group multipliers so the single config tunes the world's dramatic texture too. At the
   *  defaults this changes nothing. */
  control?: Partial<ControlConfig>
}

/** Categories of terrain peril, each with its own set of ways across (see ri-cross-peril). */
export type PerilType = 'storm' | 'cold' | 'flood' | 'mire' | 'rockfall' | 'chasm' | 'thicket' | 'collapse'
/** The pool of specific perils per dangerous location KIND (deterministic pick per world). */
const PERILS: Record<string, ReadonlyArray<readonly [PerilType, string]>> = {
  wilds: [
    ['storm', 'sudden killing storms'],
    ['rockfall', 'scree-slopes and rockfall'],
    ['cold', 'a night-cold that kills'],
  ],
  ruin: [
    ['collapse', 'crumbling, treacherous ground'],
    ['chasm', 'pits where the floors have fallen'],
  ],
  marsh: [
    ['mire', 'the sucking mire'],
    ['flood', 'rising black water'],
  ],
  crossing: [['flood', 'the flooded ford']],
  shore: [
    ['flood', 'the treacherous tideflats'],
    ['storm', 'storms blowing in off the water'],
  ],
  mire: [['mire', 'the sinking mire']],
  drowned: [['flood', 'the tide-drowned causeway']],
  wood: [['thicket', 'a pathless thornwood']],
  wastes: [
    ['storm', 'the killing ash-storms'],
    ['cold', 'the night-cold'],
  ],
}

/**
 * Per-individual ATTRIBUTES, each a 0–100 roll. Two groups:
 *  - ability scores (raw capability): how strong / quick / hardy / clever / perceptive /
 *    commanding the person is. A low `constitution`, for instance, marks a FRAIL figure who
 *    can die under hard pressure (see the torture / reorientation mechanic).
 *  - personality axes (BIPOLAR — one slider per opposed pair, NOT a separate bar each). The
 *    LOW pole and HIGH pole are named in each comment; e.g. `valor` 0 = utterly cowardly,
 *    100 = fearless. These gate how a person can be worked: a cowardly figure can be
 *    intimidated, a greedy one bribed, a lustful one tempted, an honourable one appealed to.
 * Beats MATCH these props with `lte` / `gte` against a literal (the engine compares prop to
 * literal only), so a holder's actual disposition decides which approaches are even available.
 */
export interface WTraits {
  strength: number // brawn / raw force
  dexterity: number // speed / finesse
  constitution: number // toughness / resilience (LOW = frail, can die under duress)
  intellect: number // reasoning / knowledge
  wits: number // perception / cunning
  presence: number // force of personality / bearing
  valor: number // 0 cowardly  ↔ 100 brave
  greed: number // 0 generous  ↔ 100 greedy
  lust: number // 0 temperate ↔ 100 lustful
  honor: number // 0 treacherous ↔ 100 honourable
  temper: number // 0 placid    ↔ 100 wrathful
}

export interface WActor {
  id: string
  name: string
  kind: 'npc' | 'foe'
  /** A patron GIVES quests (an authority figure); a commoner is the folk a quest is
   *  ABOUT (a captive / charge / the wronged). Keeps roles from colliding — a giver is
   *  never also the captive they send you to save. Foes are antagonists (no station). */
  station?: 'patron' | 'commoner'
  at: string // location id where they currently are
  faction: string // faction id
  desire: string // what drives them (their motivation)
  route: string[] // places they may move through as the quest evolves (location ids)
  /** The PARTY's standing with this NPC (0–100). Seeded as a baseline; a "win favour"
   *  beat can raise it in-quest, so an affinity-gated secret can be EARNED, not only
   *  pre-met. Gates compare against it with `gte`. Foes have none. */
  affinity?: number
  /** How SAFE this person is (0 = in peril · 100 = secure). LOW safety — folk near a foe
   *  or in a threatened place — is who makes a PLEA for help and who an "establish the
   *  scene" beat finds caught up in it. Set on commoners/folk; patrons are secure, foes none. */
  safety?: number
  /** Individual ability scores + personality axes (each 0–100). Every actor (NPC and foe)
   *  has them; they gate how the person can be worked and feed quest-giver intent. */
  traits?: WTraits
  /** A profession (baker / blacksmith / merchant / priest …) — a worker who staffs a settlement
   *  workplace. Flavour + a deeper, more varied pool of folk for the quest binder to draw on. */
  job?: string
  /** The WORKPLACE sub-location id this worker staffs (their `at` is the parent settlement, so quest
   *  routing still works; `worksAt` places them IN the bakery / smithy / market for flavour). */
  worksAt?: string
  /** For a GUARD: the id of the place they guard (a vault). Emitted as a `guards` edge so a heist
   *  can MATCH the guards on a vault — and, where their `honor` is low, bribe one for entry. */
  guardsLoc?: string
  /** For a threatened commoner: the id of the FOE whose presence (at or beside their home)
   *  makes them unsafe — the concrete CAUSE of their peril. Lets a plea-for-help beat ground
   *  its desperation in a named menace (and reify surface "menaced by «foe»") rather than an
   *  abstract low number. Unset for the secure and for foes/patrons. */
  menacedBy?: string
  /** A MEMORY OF THE PLAYER — this person knew the protagonist before this quest and has not
   *  forgotten. `deed` is the prior interaction; `sentiment` whether it left them WRONGED (they
   *  bear a grudge against the player now — a justification for their hostility) or INDEBTED (they
   *  owe the player and will help). Wired to the Player node as a `remembers` edge at bind time, so
   *  a beat fires only when this person also holds a quest role. Rare; the player's past catching up. */
  remembersPlayer?: { deed: string; sentiment: 'wronged' | 'indebted' }
  /** Position WITHIN their faction: the one who LEADS it, an OFFICER, or rank-and-file. Gives the social
   *  world vertical structure (a leader is a bigger prize/ally than a footsoldier). Unset for the unaligned
   *  (a `faction` of '') and for foes. */
  factionRank?: 'leader' | 'officer' | 'member'
  /** A HIDDEN affection this person would be ruined to have known (they secretly love/shield another).
   *  Matchable leverage — a BLACKMAIL beat can wield it against them. `secretBondNote` is what it is. */
  secretBond?: boolean
  secretBondNote?: string
  /** A CIVIC ASPIRATION: this patron means to raise a public venue (a playhouse / library / arena …) in
   *  their own town and so drive its development. A WORLD-EXPANDING quest hook — when this patron sends you,
   *  the fruits of the errand can found the venue at the close (a concrete world change: the settlement the
   *  patron is `at` gains the venue and rises in development). Set only on patrons; rare. */
  aspiresVenue?: string
}
export interface WFaction {
  id: string
  name: string
  bent: string
}

/** A piece of KNOWLEDGE an NPC holds — a secret the party can obtain only by clearing a
 *  gate (enough affinity with the holder, or a skill check). How it pays off is set by
 *  `mode`: pure lore, an easier path (provides a fact a later branch can use), or a hard
 *  requirement the quest cannot progress past until the secret is in hand. */
export type KnowledgeKind = 'password' | 'location' | 'identity'
export interface WKnowledge {
  id: string
  kind: KnowledgeKind
  about: string // the subject — what the password opens / the place / whose identity
  knownBy: string // actor id who holds the secret
  gate: { kind: 'affinity' | 'skill'; threshold: number; skill?: string }
  mode: 'lore' | 'shortcut' | 'required'
  /** Optional: the Location this secret concerns (e.g. the vault a hidden passage leads into).
   *  Emitted as an `about` edge knowledge→location so a beat can MATCH the secret to its place. */
  aboutLoc?: string
}

export type ItemKind = 'key' | 'passphrase' | 'sigil' | 'document' | 'relic'
/** How an access token can be ATTAINED — `from` references an actor id (interrogate
 *  / steal / take from a holder) or an item id (read a document). `divine` (magical
 *  means) needs no source. A secret usually carries SEVERAL of these, so a locked
 *  way can be opened by any of multiple matched routes. */
export interface WAcquire {
  via: 'take' | 'interrogate' | 'steal' | 'read' | 'divine'
  from?: string
}
export interface WItem {
  id: string
  name: string
  kind: ItemKind
  at?: string // stored AT a location
  heldBy?: string // wielded / held BY an actor
  opens?: string // (access tokens) the location it unlocks
  acquire?: WAcquire[] // (access tokens) the ways to attain it
}
/** A scored, directed relationship between two actors (or actor↔faction). */
export interface WRel {
  from: string
  to: string
  kind: RelKind
  score: number
  /** Free-form memory the relationship carries — for a `grudge`, the remembered WRONG that justifies
   *  it ("burned their steading", "slew their kin under a flag of truce"). Emitted on the bond edge so
   *  a revenge beat can surface the specific deed, not a bare "they hate them". */
  note?: string
  /** Whether the relationship is HIDDEN from the wider world (a secret affection, a covert protection).
   *  A secret bond is leverage — knowing it is power over the one who would keep it hidden (blackmail). */
  secret?: boolean
}

/** A ROOM inside a dungeon — its own sub-location, with internal connectivity and,
 *  optionally, a guarding foe, an environmental hazard, and a cached reward. Quest
 *  beats traverse rooms (clear the foe / get past the hazard / take the reward), which
 *  grounds options on concrete world structure AND makes dungeon quests vary in length
 *  (more rooms → a longer, less three-act quest). The dungeon's own Location carries the
 *  lock/key (access tokens), so entering it reuses the existing acquisition mechanism. */
export interface WRoom {
  id: string
  name: string
  dungeon: string // parent dungeon Location id (the room is `within` it)
  leadsTo: string[] // sibling room ids reachable from here (internal connectivity)
  depth: number // 0 = entrance, deeper rooms have higher depth
  hazard?: { name: string; difficulty: string } // a trap / environmental hazard guarding the room
  foe?: string // actor id of a foe guarding this room
  reward?: string // item id cached here
  /** The room's FUNCTION (a natural `chamber`, or — in a handmade dungeon — an `armory`, `barracks`,
   *  `treasury`, `infirmary`, `assembly`, `throne`, …). Drives where it sits, what it holds, and which
   *  monsters congregate in it. */
  roomType?: string
  /** A WAY IN from the outside — a handmade dungeon has more than one (a main gate + a service entry
   *  near the supply/armoury wing), so the layout is not one linear corridor. */
  entrance?: boolean
  /** Monsters that CONGREGATE here (a barracks pack, a treasury guardian, the boss in its throne) —
   *  varied in `size`, and only in the room types that fit. Distinct from a single named `foe`. */
  denizens?: { kind: string; size: 'small' | 'medium' | 'large' | 'huge'; count: number }
}

/** A patron's COVETOUS DESIRE for a specific relic — the direct, named want that gives a
 *  fetch/heist/compete quest its real motive (and, when two patrons covet the SAME relic, the
 *  hook for a double-cross: sell it to the rival collector instead of the patron who hired you). */
export interface WCovet {
  who: string
  item: string
}
/** A curious soul's wish to reach and study a specific (sealed) place — the real reason behind
 *  an explore-escort: they go to LOOK, and need someone to keep them alive while they do. */
export interface WSeek {
  who: string
  place: string
}
/** A DEPENDENCY — a commoner whose survival/livelihood hangs on a specific item or actor (`on`). When
 *  that thing is also the quest's TARGET, completing the quest costs the dependent dearly: the makings
 *  of a no-clean-option dilemma (do the job and a life is undone, or spare them and fail the patron).
 *  `stake` names what they stand to lose. */
export interface WDependency {
  who: string
  on: string
  stake: string
}
/** A RIGHTFUL CLAIM — an NPC who has a legitimate, prior claim to a relic that a patron merely COVETS
 *  (it was taken from their kin, their people forged it, it is their village's sacred trust). When that
 *  relic is the quest's prize, recovering it is no clean grab: the patron who hired you only wants it,
 *  but someone here has a true right to it — the makings of a no-clean-option dilemma over what to do
 *  with the prize once it is in hand. `basis` names why the claim is just. */
export interface WClaim {
  who: string
  item: string
  basis: string
}

export interface World {
  seed: number
  region: string
  locations: WLocation[]
  factions: WFaction[]
  actors: WActor[]
  items: WItem[]
  relationships: WRel[]
  rooms: WRoom[] // rooms of the dungeons (locations of kind dungeon/ruin), fleshed out
  knowledge: WKnowledge[] // secrets held by NPCs, behind affinity/skill gates
  covetings: WCovet[] // who covets which relic (greed-driven; some relics contested by two)
  seekings: WSeek[] // who wishes to explore which sealed place (explore-escort motive)
  dependencies: WDependency[] // a commoner whose life/livelihood hangs on a target → a dilemma
  claims: WClaim[] // an NPC with a rightful claim to a coveted relic → a prize-ownership dilemma
}

/** Roll a full set of individual attributes — every ability score + personality axis is an
 *  independent 0–100 value, so each figure has their own strengths, weaknesses, and bent.
 *  Each is the AVERAGE of two 0–100 rolls → a triangular (bell-ish) distribution peaked at 50,
 *  so most folk are middling and pronounced extremes (the very cowardly, the truly greedy —
 *  exactly the matchable handles the trait-gated beats key on) are the rarer, more telling ends. */
function rollTraits(r: () => number): WTraits {
  const d = () => Math.round((int(r, 0, 100) + int(r, 0, 100)) / 2)
  return {
    strength: d(),
    dexterity: d(),
    constitution: d(),
    intellect: d(),
    wits: d(),
    presence: d(),
    valor: d(),
    greed: d(),
    lust: d(),
    honor: d(),
    temper: d(),
  }
}

// ---- content pools (the Marches of Vael) -------------------------------------
const REGION = 'the Marches of Vael'

// A fixed, coherent map — places + which places they connect to (undirected).
const MAP: ReadonlyArray<{ id: string; name: string; kind: string; access: Access; near: string[] }> = [
  { id: 'harrowfen', name: 'the village of Harrowfen', kind: 'village', access: 'open', near: ['thornwatch', 'wood'] },
  {
    id: 'thornwatch',
    name: 'Thornwatch keep',
    kind: 'keep',
    access: 'guarded',
    near: ['greymoor', 'saltbridge', 'mordath'],
  },
  { id: 'saltbridge', name: 'the Saltbridge', kind: 'crossing', access: 'guarded', near: ['saltreach'] },
  { id: 'saltreach', name: 'the free port of Saltreach', kind: 'town', access: 'open', near: ['drowned', 'athenaeum'] },
  { id: 'athenaeum', name: 'the Vael Athenaeum', kind: 'hall', access: 'locked', near: [] },
  { id: 'mordath', name: 'the dungeons of Caer Mordath', kind: 'prison', access: 'locked', near: [] },
  { id: 'greymoor', name: 'the Greymoor fells', kind: 'wilds', access: 'open', near: ['ashfell'] },
  { id: 'ashfell', name: 'the Ashfell wastes', kind: 'wilds', access: 'open', near: ['vault'] },
  { id: 'vault', name: 'the Sunken Vault', kind: 'ruin', access: 'locked', near: [] },
  { id: 'wood', name: 'the Whispering Wood', kind: 'wilds', access: 'hidden', near: ['mire'] },
  { id: 'mire', name: 'the Hollow Mire', kind: 'marsh', access: 'hidden', near: ['drowned'] },
  { id: 'drowned', name: 'the Drowned Coast', kind: 'shore', access: 'open', near: [] },
  // --- the wider Marches: more settlements (each fleshed out with workplaces + folk) and the
  // wilds that link them, so quests draw on a deep, varied pool of places, not the same dozen. ---
  {
    id: 'eastvale',
    name: 'the village of Eastvale',
    kind: 'village',
    access: 'open',
    near: ['harrowfen', 'thistledown'],
  },
  { id: 'thistledown', name: 'the hamlet of Thistledown', kind: 'village', access: 'open', near: ['kingsford'] },
  {
    id: 'kingsford',
    name: 'the market town of Kingsford',
    kind: 'town',
    access: 'open',
    near: ['saltbridge', 'highcairn'],
  },
  { id: 'highcairn', name: 'Highcairn hold', kind: 'keep', access: 'guarded', near: ['greymoor', 'pinefell'] },
  { id: 'pinefell', name: 'the Pinefell woods', kind: 'wilds', access: 'open', near: ['redhollow'] },
  { id: 'redhollow', name: 'the village of Redhollow', kind: 'village', access: 'open', near: ['ashfell'] },
  { id: 'fenwick', name: 'the fishing town of Fenwick', kind: 'town', access: 'open', near: ['mire', 'drowned'] },
  { id: 'oldmere', name: 'the Old Mere', kind: 'marsh', access: 'open', near: ['fenwick'] },
] as const

const FACTIONS: ReadonlyArray<WFaction> = [
  { id: 'wardens', name: 'the Wardens of Vael', bent: 'order' },
  { id: 'guild', name: 'the Saltreach Guild', bent: 'profit' },
  { id: 'legion', name: 'the Ashen Legion', bent: 'conquest' },
  { id: 'clans', name: 'the marsh-clans', bent: 'survival' },
]
// who is hostile to whom (drives enemy relationships + foe placement)
const HOSTILE: ReadonlyArray<[string, string]> = [
  ['wardens', 'legion'],
  ['guild', 'clans'],
]

const NPCS: ReadonlyArray<{ id: string; name: string; home: string; faction: string; station: 'patron' | 'commoner' }> =
  [
    // patrons — authority figures who hand out quests
    { id: 'brannoc', name: 'Watch-Captain Brannoc', home: 'thornwatch', faction: 'wardens', station: 'patron' },
    { id: 'ysolde', name: 'Mother Ysolde', home: 'harrowfen', faction: 'wardens', station: 'patron' },
    { id: 'vell', name: 'Magister Vell', home: 'athenaeum', faction: 'wardens', station: 'patron' },
    { id: 'orla', name: 'Guildmaster Orla', home: 'saltreach', faction: 'guild', station: 'patron' },
    { id: 'reeve', name: 'Reeve Aldous', home: 'saltreach', faction: 'guild', station: 'patron' },
    // commoners — the folk a quest is ABOUT (captives, charges, the wronged)
    { id: 'wren', name: 'the envoy Lady Wren', home: 'saltreach', faction: 'wardens', station: 'commoner' },
    { id: 'pip', name: 'Pip the miller’s lad', home: 'harrowfen', faction: 'wardens', station: 'commoner' },
    { id: 'mara', name: 'Mara the fisher', home: 'drowned', faction: 'guild', station: 'commoner' },
    { id: 'odo', name: 'Odo the drover', home: 'greymoor', faction: 'wardens', station: 'commoner' },
    { id: 'sela', name: 'Sela the scribe', home: 'athenaeum', faction: 'wardens', station: 'commoner' },
    // --- the wider Marches: more patrons (givers) and commoners (the folk quests are about) ---
    { id: 'aldric', name: 'Lord Aldric of Highcairn', home: 'highcairn', faction: 'wardens', station: 'patron' },
    { id: 'thessaly', name: 'Factor Thessaly', home: 'kingsford', faction: 'guild', station: 'patron' },
    { id: 'bensa', name: 'Reeve Bensa', home: 'eastvale', faction: 'wardens', station: 'patron' },
    { id: 'harlon', name: 'Harbourmaster Harlon', home: 'fenwick', faction: 'guild', station: 'patron' },
    { id: 'cordwell', name: 'Cordwell the wool-factor', home: 'kingsford', faction: 'guild', station: 'commoner' },
    { id: 'tibb', name: 'Tibb the cooper', home: 'eastvale', faction: 'wardens', station: 'commoner' },
    { id: 'ysmae', name: 'Ysmae the netwife', home: 'fenwick', faction: 'guild', station: 'commoner' },
    { id: 'gowan', name: 'Gowan the shepherd', home: 'redhollow', faction: 'wardens', station: 'commoner' },
    { id: 'perrin', name: 'Perrin the foundling', home: 'thistledown', faction: 'wardens', station: 'commoner' },
  ]
const FOE_ACTORS: ReadonlyArray<{ id: string; name: string; home: string; faction: string }> = [
  { id: 'gravewing', name: 'Gravewing the bonelord', home: 'vault', faction: 'legion' },
  { id: 'drownedking', name: 'the Drowned King', home: 'drowned', faction: 'legion' },
  { id: 'mirewitch', name: 'the Mire Witch', home: 'mire', faction: 'clans' },
  { id: 'redcaul', name: 'Caul the Red', home: 'ashfell', faction: 'legion' },
]

const DESIRES: Record<string, readonly string[]> = {
  order: [
    'to hold the marches against the dark',
    'to see the old law kept',
    'to shield those who cannot shield themselves',
    'to atone for a battle lost',
  ],
  profit: [
    'to corner the trade of the coast',
    'to clear a ruinous debt',
    'to rise above their birth',
    'to buy back a forfeited name',
  ],
  conquest: [
    'to break the marches and rule the ash',
    'to feed a hunger that never ends',
    'to avenge an ancient wrong',
    'to drag the living down into the dark',
  ],
  survival: [
    'to keep the clans fed through the winter',
    'to be left alone by the lowlanders',
    'to reclaim a drowned homeland',
    'to keep an old pact unbroken',
  ],
}
// documents a secret can be READ from (each is a real item, placed in the world)
const DOCS = [
  'a ciphered ledger',
  'a warden’s sealed dispatch',
  'a weathered wall-inscription',
  'a smuggler’s manifest',
  'a torn page of thieves’ cant',
]
// notable RELICS — candidate quest targets (the prize / sought item / trophy)
const RELICS = [
  'the Sunfire Lantern',
  'the Tidewardens’ ledger',
  'the Drowned Crown',
  'the Warden’s Seal',
  'the Ember Codex',
  'the Marsh-King’s torc',
]
// room HAZARDS — environmental traps that guard a room ([name, difficulty])
const ROOM_HAZARDS: ReadonlyArray<readonly [string, string]> = [
  ['a rune-warded threshold', 'hard'],
  ['a flooded pit', 'moderate'],
  ['a floor of crumbling flagstones', 'moderate'],
  ['a vent of grave-gas', 'hard'],
  ['a nest of trip-wards', 'moderate'],
  ['a chasm spanned by a rotten span', 'hard'],
]
// dungeon REWARDS — caches found deep inside (distinct from the headline RELICS)
const DUNGEON_REWARDS = [
  'a coffer of old coin',
  'a warded reliquary',
  'a hoard of relic-silver',
  'a cache of warden-steel',
  'an urn of grave-pearls',
  'a sheaf of lost deeds',
]
// KNOWLEDGE an NPC can hold (by kind) — the `about` subject is filled from the world
const KNOWLEDGE_SUBJECTS: Record<KnowledgeKind, readonly string[]> = {
  password: [
    'the watchword of the inner gate',
    'the cant that stays the wardens’ blades',
    'the sign that opens the smugglers’ door',
  ],
  location: ['where the prize is truly kept', 'the safe road past the ambush', 'the bolt-hole the quarry flees to'],
  identity: ['who the culprit really is', 'which captain has been bought', 'the traitor inside the watch'],
}
// the skill a skill-gated secret is wrung loose with
const KNOWLEDGE_SKILLS = ['Investigation', 'Speech', 'Insight']
// resident FOLK — ordinary people who live at the inhabited places (a face per location)
const FOLK = [
  'a fieldhand',
  'an old widow',
  'the innkeeper',
  'a frightened mother',
  'a young apprentice',
  'a marsh-trapper',
  'the harbour-master',
  'a tithe-collector',
  'a herbalist',
  'the village reeve',
  'a drover',
  'a netmender',
  'a candlemaker’s daughter',
  'an old soldier turned farmer',
]
const FOLK_DESIRES = [
  'to keep their family safe',
  'to see another harvest in',
  'to be left in peace',
  'to keep a roof over their head',
  'to pay off an old debt',
  'to lay their dead to rest in peace',
]

// WORKPLACES a settlement is fleshed out with, keyed by settlement kind. Each is a sub-location that
// sits `within` the settlement and is staffed by a job NPC the party would actually deal with — a
// baker, a blacksmith, a merchant. `patron` workers (a merchant, a priest, a steward) can GIVE
// quests, so the giver pool deepens too. This turns "the village of Harrowfen" from a bare dot into
// a place with a bakery, a smithy and a market — the variety the bigger world is meant to add.
const VENUES: Record<string, ReadonlyArray<{ suffix: string; job: string; patron?: boolean }>> = {
  village: [
    { suffix: 'bakery', job: 'baker' },
    { suffix: 'smithy', job: 'blacksmith' },
    { suffix: 'mill', job: 'miller' },
    { suffix: 'market stall', job: 'merchant', patron: true },
    { suffix: 'inn', job: 'innkeeper' },
    { suffix: 'shrine', job: 'priest', patron: true },
    { suffix: 'herbary', job: 'herbalist' },
  ],
  town: [
    { suffix: 'market', job: 'merchant', patron: true },
    { suffix: 'smithy', job: 'blacksmith' },
    { suffix: 'warehouse', job: 'trader', patron: true },
    { suffix: 'counting-house', job: 'moneylender', patron: true },
    { suffix: 'inn', job: 'innkeeper' },
    { suffix: 'temple', job: 'priest', patron: true },
    { suffix: 'apothecary', job: 'apothecary' },
    { suffix: 'quayside', job: 'dockmaster' },
  ],
  keep: [
    { suffix: 'forge', job: 'armourer' },
    { suffix: 'barracks', job: 'sergeant' },
    { suffix: 'armoury', job: 'quartermaster', patron: true },
    { suffix: 'great hall', job: 'steward', patron: true },
  ],
  hall: [
    { suffix: 'library', job: 'scholar', patron: true },
    { suffix: 'scriptorium', job: 'scribe' },
    { suffix: 'observatory', job: 'astronomer' },
  ],
}
// given names for the workers who staff the venues (so each is a person, not "a baker")
const WORKER_NAMES = [
  'Tomas',
  'Bryn',
  'Edda',
  'Cal',
  'Maeve',
  'Roan',
  'Sib',
  'Garrick',
  'Lena',
  'Osric',
  'Wyn',
  'Hale',
  'Petra',
  'Dunstan',
  'Isolde',
  'Faro',
  'Nell',
  'Corin',
  'Asha',
  'Berin',
  'Mab',
  'Tace',
  'Ulric',
  'Vesna',
  'Wat',
  'Yorrick',
  'Audra',
  'Bevan',
  'Clem',
  'Doran',
  'Elsa',
  'Fenn',
  'Greta',
  'Hewet',
  'Inga',
  'Joss',
]
// names a secured strongroom takes, and the distinct prizes a vault keeps (its own pool, so a vault
// prize never collides with a relic placed loose in the world).
const VAULT_NAMES = [
  'the strongroom',
  'the warded undercroft',
  'the sealed reliquary',
  'the counting-house vault',
  'the deep treasury',
]
const VAULT_PRIZES = [
  'the Crown of Vael',
  'the Obsidian Reliquary',
  'a coffer of crown-jewels',
  'the Doomsday Ledger',
  'the Saltreach charter',
  'a chest of guild-gold',
]
// remembered WRONGS — the specific past deed behind a grudge, so a revenge quest names what is being
// avenged (a memory of a prior interaction) rather than an abstract hatred.
// the tragic tie between a quest-giver and the foe they send you against — a [kind, remembered moment]
// pair. The MEMORY (the shared past) is what makes "the villain is someone you know" land: it is not a
// stranger but the one who taught you / saved you / stood beside you. Drives the villain-is-loved twist.
const TRAGIC_TIES: ReadonlyArray<readonly [RelKind, string]> = [
  ['kin', 'they are your own blood, thought dead these long years'],
  ['beloved', 'you loved them once, before whatever turned them to this'],
  ['mentor', 'they trained you — everything you know of the work, they taught you'],
  ['comrade', 'you fought side by side through a war neither of you should have lived through'],
  ['oathmate', 'you swore the same oath together, a lifetime ago, and meant it'],
  ['savior', 'they once pulled you back from a certain death you never repaid'],
]
const WRONGS = [
  'burned their steading to the ground',
  'slew their kin under a flag of truce',
  'left their company to die in the snow',
  'put their village to the sword',
  'broke a sworn oath and took what was theirs',
  'dragged their firstborn into the dark',
  'maimed them and left them for dead',
  'betrayed them to the enemy for coin',
]
// what a DEPENDANT stands to lose if the quest takes the thing they rely on — the heart of a dilemma.
// ITEM stakes: the relic is their whole livelihood / lifeline. FOE stakes: the "monster" is the only
// thing holding back a worse fate, so killing it dooms them.
const ITEM_STAKES = [
  'it is the last thing their family has left to live on',
  'pawning it is the only thing keeping their children fed',
  'it is the relic their whole village’s faith is built around',
  'selling it is the only way they clear a debt that will see them enslaved',
]
const FOE_STAKES = [
  'it is the only thing holding back a far worse horror from their valley',
  'its death will break the wards that keep their drowned dead in the deep',
  'it has kept the rival warband off their lands for a generation',
  'their sick child lives only by a bargain struck with it',
]
// why an NPC's claim to a coveted relic is JUST — the prize is not simply loot, it was theirs first.
// Drives the rightful-claimant dilemma: the patron covets it, but this person has a true right to it,
// so what the party does with the prize once it is in hand is a real choice, not a clean delivery.
const CLAIM_BASES = [
  'it was looted from their family’s tomb within living memory',
  'their people forged it generations ago, and it was taken by force',
  'it is the last token of a kin line all but wiped out',
  'it is their village’s sacred trust, stolen in a raid they still mourn',
  'it was their parent’s, willed to them, and stolen before it could pass',
  'it holds the bones of their patron saint, carried off by treasure-hunters',
]
// THE PLAYER'S PAST — a prior interaction this person had with the protagonist, BEFORE this quest, that
// they have not forgotten. WRONGED deeds justify a present grudge AGAINST the player (the mirror of the
// NPC-vs-foe grudge: now the player is the one with a history to answer for); INDEBTED deeds buy aid.
const WRONGED_BY_PLAYER = [
  'you left their brother to die on a job that went bad, and took your pay anyway',
  'you burned the bridge that cost their hamlet its harvest, to slow a pursuit',
  'you took the bounty that was rightly theirs, and let them take the blame',
  'you broke a deal with them once and walked away richer for it',
  'you gave their name to the people hunting them, to save your own skin',
  'you looted their dead and were seen doing it',
]
const INDEBTED_TO_PLAYER = [
  'you once pulled them from a river in flood when no one else would',
  'you cleared the debt that would have seen them sold into bondage',
  'you avenged their kin when the law would not, and asked nothing for it',
  'you carried them out of a fight they should not have walked away from',
  'you kept their secret when telling it would have paid you well',
]
// A DEADLINE — the FATE that falls on a held captive if they are not reached in time, and the HOUR it
// falls. Turns a rescue into a RACE: a clock that gives the quest urgency and, in the worst case, a
// "too late" ending with teeth. The fate is grim and concrete so the stakes read.
// A PERILOUS PRIZE's nature — WHY taking it up is dangerous (a fetch/heist target). `kind` drives the
// beat's match; `note` is the concrete danger reify surfaces. Kept so the seizure is a real moment, not
// a pickup: a ward springs, a curse takes hold, or a sealed thing wakes.
const PERIL_KINDS: ReadonlyArray<{ kind: string; note: string }> = [
  { kind: 'warded', note: 'a death-ward its makers set to kill the first hand that lifts it' },
  { kind: 'warded', note: 'a snare of old wards woven through its resting place' },
  { kind: 'cursed', note: 'an old curse bound into it, that falls on whoever bears it away' },
  { kind: 'cursed', note: 'a blight on it that sickens and maddens the one who carries it' },
  { kind: 'living', note: 'a bound thing sealed within it that wakes the moment it is moved' },
  { kind: 'living', note: 'a caged and starving creature that is the prize itself' },
]
// A KEEPER set over a fetch prize — a guardian that makes the retrieval a confrontation, not a quiet lift.
// Each names the kind of warden a `fk-the-keeper` branch then has the player overcome / outwit / snatch past.
const KEEPER_KINDS: readonly string[] = [
  'a sworn warden who has kept it since before you were born, and will fall before they yield it',
  'a sentinel of stone and old binding that wakes the moment a hand comes near',
  'a great beast that has made its nest upon it and reckons the hoard its own',
  'a bound shade that suffers no thief to leave the place still breathing',
  'a brotherhood of keepers who watch it in shifts and miss nothing that moves',
]
// A GUILTY SECRET an NPC harbours — a shameful or criminal thing that would ruin them if it came out, and
// so a VULNERABILITY others can wield. Surfaced as a clue in an investigation, or pressed as leverage
// against a counterpart in a negotiation. Concrete so reify can name the stakes.
const GUILTY_SECRETS = [
  'a love affair that would ruin them and another house if it came out',
  'a killing years ago they were never called to answer for',
  'coin long embezzled from the very people who trust them',
  'a betrayal of their own folk, secrets sold to a rival bloc',
  'a forged claim to the name and lands they hold',
  'a desertion in battle they have buried ever since',
  'a child fathered and abandoned, paid to stay silent',
  'a bargain struck with something they should never have dealt with',
]
// A WORLD EVENT gripping a settlement at quest-time — a rare, specific condition of the WORLD STATE that
// the quest happens to coincide with (a festival, a plague, an ill omen), each gating its own beat. The
// `kind` selects the matching beat; `note` is what reify surfaces. Rolled rarely on the home settlement.
const WORLD_EVENTS: ReadonlyArray<{ kind: string; note: string }> = [
  { kind: 'festival', note: 'a feast-day fair has the whole place thronged, loud, and reeling with drink' },
  { kind: 'plague', note: 'a sickness is loose in the streets, the gates watched and the dying carted out by night' },
  { kind: 'omen', note: 'a blood moon hangs over the land, and folk read terrible portents in it' },
]
const EVENT_HOME_KINDS = new Set(['village', 'town', 'keep', 'hamlet', 'hall', 'crossing', 'shore'])
// A LEGEND — a specific, notorious DEED that makes a slay/hunt quarry a named legend rather than a generic
// high-threat foe. Rolled rarely onto the quarry; the deed grounds its dread reputation, and a "how do you
// face a legend?" beat (8-structure/legend.ts) lets the player choose their approach. Each deed is distinct,
// so a legendary quarry feels SPECIFIC — compelling precisely because this exact foe has this exact history.
const LEGEND_DEEDS: readonly string[] = [
  'has slain a dozen who came for it, and wears their gear and bones as trophies',
  'razed a whole village in a single night and left not one soul to tell it true',
  'is old beyond reckoning — three generations of hunters have gone after it and none returned',
  'broke a lord’s war-band on its own, and the handful who lived will not say its name aloud',
  'bears an old curse, and common steel turns on its hide as on river-stone',
  'carried off a bride from her own wedding-feast, and the song of it is sung yet in fear',
]
// A BLOOD-FEUD — a slain quarry sometimes leaves SURVIVING KIN who will not let the killing rest. Worldgen
// flags the quarry with a named `avenger` and their `avengerTie`; reify surfaces a concrete sworn enemy the
// killing creates (the player becomes the TARGET of a future vengeance — memories→revenge, turned around).
// Only the killing actually forges it (gated in reify on the slay/hunt kill), so sparing the quarry leaves
// no feud. A real, named, lasting consequence — not mood — and a hook a later quest could pay off.
const AVENGER_TIES: readonly string[] = [
  'brother',
  'sister',
  'daughter',
  'son',
  'sworn-brother',
  'widow',
  'old war-comrade',
  'right hand',
]
// THE SPREADING BLIGHT — a slay/hunt quarry that does not merely kill but FOULS the land around its lair: a
// rot/murrain/fever that, left to fester, would creep down the roads to the very settlement that hired you.
// Worldgen flags the quarry `blightSource` + a `blightKind` + names the threatened home (`blightThreatens`).
// Killing it CONTAINS the blight (home concretely spared — reify surfaces it on the kill); a dark
// `bl-the-festering-source` branch instead lets you HARVEST the taint for coin and leave the source festering,
// loosing the plague on home (a real failure ending). A concrete INTER-PLACE world stake. Dedicated stream, rare.
const BLIGHT_KINDS: readonly string[] = [
  'a black rot that turns the ground to slick ruin',
  'a wasting murrain that takes the beasts first and the children after',
  'a witch-fever that burns hot and spreads on the breath',
  'a creeping corruption that greys the leaves and curdles the wells',
  'a foul miasma that hangs in the low places and will not lift',
  'a blood-flux that empties a household in a week',
]
// THE RIVAL ON THE SAME TRAIL — for a prize-hunt (fetch/heist/slay/hunt/explore) a freelance PEER is sometimes
// after the very same thing, for a reason of their own. Not a faction's operative (ri-rival-agenda) and not a
// menaced bystander — an independent competitor with their own stake. Worldgen flags a capable unattached NPC
// `rivalSeeker` + a `rivalReason` (the why) + a `rivalRep` (how they are known); an `rl-the-rival` branch makes
// the rivalry the player's to resolve: outpace them, make common cause, or sell them the claim for a cut.
const RIVAL_REASONS: readonly string[] = [
  'to clear a debt that will cost them dear if they come up short',
  'to make a name that will open the doors still closed to them',
  'on a commission of their own, from a buyer who pays better than yours',
  'to settle a private score with the thing you are sent after',
  'because their own kin once held a claim to it, long ago',
  'for the plain glory of reaching it before anyone else can',
]
const RIVAL_REPS: readonly string[] = [
  'a hungry up-and-comer with everything to prove',
  'a seasoned hand not used to losing',
  'a cold sort said to leave no rivals behind them',
  'a charming rogue half the taverns have a story about',
]
// THE ONE WHO CAME BEFORE — a dangerous place sometimes already CLAIMED a predecessor: another hand tried this
// very thing and failed. Worldgen flags the target's LOCATION `priorAttempt` + a named `priorName`, the manner
// of their failure (`priorFate`), and what they left behind (`priorSign`). A `pd-the-one-before` branch makes
// the predecessor's fate the player's to use: read the signs (go in forewarned), take up their cause (finish it
// and lay them to rest — a concrete grave where there was only a vanishing), or heed the warning and turn back.
const PRIOR_FATES: readonly string[] = [
  'fell at the threshold and never rose',
  'was dragged screaming into the dark',
  'came back with their wits gone and would not speak of it again',
  'went in and was never found',
  'lies yet where they fell, half-buried and unburied both',
  'bought the rest of their party a way out with their own life',
]
const PRIOR_SIGNS: readonly string[] = [
  'a journal, its last pages clawed and brown with old blood',
  'a map marked in a hand that shook worse with every line',
  'a warning gouged deep into the stone, half-finished',
  'their gear, and the manner of their death writ plain upon it',
  'a child’s token they had carried, dropped at the last turn',
]
// THE HIDDEN BLOOD — a rescue captive who is secretly the PATRON'S OWN, a tie the patron buried and would not
// own to a hired sword. Each names the kind of blood, surfaced by a `kr-the-hidden-blood` branch on the rescue.
const KIN_TIES: readonly string[] = [
  'own child, given up or stolen away long years ago and never spoken of since',
  'brother or sister, a sibling the patron has not owned to in a lifetime',
  'own parent, let to be thought long dead by all who know the patron',
  'child by a love the patron buried and will not name even now',
  'own blood by a marriage no one was ever meant to learn of',
]
// A PATRON who DOES NOT LIVE to see the work done — you return to find the one who sent you dead, and the
// commission orphaned. A rare, concrete structural twist (a real death of the real giver) that changes the
// END-STATE: who pays you now, what was it even for. Each fate is a concrete cause. Surfaced at the close.
const PATRON_FATES: readonly string[] = [
  'cut down by an assassin while you were away — a knife in the dark, and no one held to account',
  'taken in the night by a sickness no leech could turn',
  'dead as the old die, in their sleep, the very eve of your return',
  'killed when a long-banked feud came at last to its head',
  'drowned when a swollen ford took them — an ordinary death for so careful a soul',
]
// A CROOKED CONTEST — a compete quest where the contest is FIXED against you. Rolled rarely onto the prize
// (the thing the contest is for); a `cc-the-fix-is-in` branch then lets you expose it, beat it anyway, or
// out-cheat the cheats. Each kind names a concrete way the fix is in. Turns "win the contest" into intrigue.
const CROOK_KINDS: readonly string[] = [
  'the judges are bought, and will score against you however you perform',
  'the favourite means to foul you the moment the watching eyes are elsewhere',
  'the draw is fixed to throw you against the field’s best, one exhausting bout after another',
  'the crowd has been bought to bait and rattle you at every turn',
]
// A NEMESIS — a compete quest where one rival in the field is PERSONAL: someone who bested you once, the
// memory still raw, so this contest is a rematch and a chance to settle the score. Worldgen flags a real
// rival-faction figure (an `adversary`) `nemesis` + a `nemesisDeed` (the remembered defeat). A `co-the-
// nemesis` branch then makes facing them a choice (out-think / rattle / a side-wager to settle it apart from
// the prize). Memories of a prior defeat → a grudge match — the user's "memories→revenge" in a sporting key.
// A DISAFFECTED ADVERSARY — a rival-faction operative ripe to TURN, and WHY (the inverse of the planted
// traitor: an enemy who would join you). A `tr-the-defector` branch wins them over / uses them once / refuses.
const DEFECTOR_REASONS: readonly string[] = [
  'passed over for command one time too many, and done being loyal to those who forgot them',
  'sick to the bone of the bloodshed their masters keep ordering and they keep doing',
  'nursing a private grudge against their own captain that no oath can outweigh',
  'owed back-pay they will never see, and willing to be bought by anyone who actually pays',
  'kin to someone their own side put in the ground, and only waiting for the chance to even it',
]
// Combat / infiltration archetypes where a rival operative is plausibly in the field to be turned.
const DEFECTOR_PATTERNS = new Set(['slay', 'hunt', 'heist', 'fetch', 'defend', 'rescue', 'explore', 'investigate'])
const NEMESIS_DEEDS: readonly string[] = [
  'beat you in the final at the last games, and has worn the laurel you came for ever since',
  'took your eye in a bout years past, and laughed doing it',
  'cost you a championship with a foul the judges never saw',
  'humiliated you before a watching crowd when you were green, and has dined on the story since',
  'edged you by a hair the one time it counted, and never let you forget it',
]
// A LIFE-DEBT the player already HOLDS over someone — a soul they saved in the past, who owes them a life and
// has never forgotten it. Pre-seeded on a negotiation COUNTERPART (a person you are now set against across a
// table), so the debt can be LEVERAGED: call it in for the terms, hold it for a greater need, or forgive it
// to win a friend. Models the player's accumulated debts paying off — "someone sends you against the very
// soul who owes you their life, and you turn it to your advantage." Each names the past deed that forged it.
const LIFE_DEBT_DEEDS: readonly string[] = [
  'you pulled them from a river in flood when no one else would chance the water',
  'you carried them out of a burning hall with the roof coming down behind you',
  'you stood over them on a lost field and held until they could be dragged clear',
  'you cut them down from a gallows the very hour before the drop',
  'you gave them the last of your water in a dry country and asked nothing back',
]
// AN EPITHET — a NAME earned for a notable deed, a reward beyond coin, item, or faction standing: the world
// comes to call the player BY their achievement (a legend's bane, the shield of a held wall, the ghost of a
// cracked vault). A concrete, lasting, identity-level change stamped on the Player (`epithet` + `epithetDeed`)
// and surfaced as a reward at the close. Title patterns are name-DERIVED where a real foe/place makes them
// specific (so two playthroughs earn different names), with small pools for the rest. Awarded only for a
// notable achievement (a legendary kill, a held place, a cracked vault, a plumbed deep…), so a name is earned.
const stripThe = (s: string): string => s.replace(/^the\s+/i, '')
const leadWord = (s: string): string => stripThe(s).split(/\s+/)[0] || s
// Reduce a place's full name to a short proper name fit for a title: "town of Fenfield" → "Fenfield",
// "strongroom beneath the town of Eaststead" → "Eaststead", "Coldwatch hold" → "Coldwatch hold".
const placeShort = (s: string): string => {
  const t = stripThe(s)
  const m = t.match(/ of (.+)$/)
  return m ? m[1] : t
}
function buildEpithet(
  pattern: string,
  ctx: { quarry?: string; legendary?: boolean; place?: string; captive?: string },
  r: () => number,
): { title: string; deed: string } | null {
  const P = (xs: string[]): string => pick(r, xs)
  switch (pattern) {
    case 'slay':
    case 'hunt':
      if (!ctx.quarry) return null
      return {
        title: P([`${leadWord(ctx.quarry)}bane`, `the ${leadWord(ctx.quarry)}-slayer`]),
        deed: ctx.legendary
          ? `for the slaying of ${ctx.quarry}, a foe of dread renown`
          : `for the slaying of ${ctx.quarry}`,
      }
    case 'defend':
      if (!ctx.place) return null
      return {
        title: P([
          `the Shield of ${placeShort(ctx.place)}`,
          `the Warden of ${placeShort(ctx.place)}`,
          `the Bulwark of ${placeShort(ctx.place)}`,
        ]),
        deed: `for holding ${ctx.place} when the assault came`,
      }
    case 'heist':
      if (!ctx.place) return null
      return {
        title: P([`the Ghost of ${placeShort(ctx.place)}`, `the Shadow of ${placeShort(ctx.place)}`]),
        deed: `for breaching ${ctx.place} and walking out with none the wiser`,
      }
    case 'explore':
      if (!ctx.place) return null
      return {
        title: P([`the Deepdelver`, `the Unseen Walker`, `who came back from ${placeShort(ctx.place)}`]),
        deed: `for walking the deeps of ${ctx.place} where none had gone, and returning to tell it`,
      }
    case 'rescue':
      return {
        title: P([`the Deliverer`, `the Unbinder`, ...(ctx.captive ? [`the Hope of ${leadWord(ctx.captive)}`] : [])]),
        deed: ctx.captive
          ? `for bringing ${ctx.captive} home out of the dark`
          : `for bringing a captive home out of the dark`,
      }
    case 'compete':
      return {
        title: P([`the Champion`, `the Undefeated`, ...(ctx.place ? [`the Laurel of ${placeShort(ctx.place)}`] : [])]),
        deed: `for taking the laurel against all comers`,
      }
    case 'escape':
      return {
        title: P([
          `the Unchained`,
          `the Vanished`,
          ...(ctx.place ? [`the one ${placeShort(ctx.place)} could not hold`] : []),
        ]),
        deed: ctx.place ? `for breaking free of ${ctx.place}` : `for breaking free where none escape`,
      }
    default:
      return null
  }
}
// A CATASTROPHE that can strike the quest's destination — a sudden environmental disaster matched to what
// that PLACE actually is (an underground vault floods or caves in; a timber hall burns; a stone keep's wall
// gives way; a marsh floods; the wilds catch fire). Rolled rarely onto the target place as `disaster` +
// a `disasterKind` phrase; a `ct-the-place-comes-apart` branch then turns the climax into a scramble
// (flee / press through / turn back for a trapped soul). Specific because it fits THIS place's nature.
const DISASTER_BY_KIND: ReadonlyArray<{ kinds: ReadonlyArray<string>; disasters: ReadonlyArray<string> }> = [
  {
    kinds: ['cave', 'cavern', 'warren', 'crypt', 'lair', 'vault', 'ruin', 'hidden', 'mine', 'dungeon'],
    disasters: [
      'a cave-in, the roof groaning down in a choke of dust',
      'black water flooding up cold and fast from the deeps',
    ],
  },
  {
    kinds: ['village', 'hamlet', 'hall', 'town', 'manor'],
    disasters: [
      'a fire catching in the timbers and racing wall to wall',
      'a burning roof coming down in a gout of sparks',
    ],
  },
  {
    kinds: ['keep', 'fortress', 'fort', 'citadel', 'tower', 'hold', 'prison'],
    disasters: [
      'a powder-store touched off, the walls heaving and cracking',
      'an old wall letting go in a roar of falling stone',
    ],
  },
  {
    kinds: ['marsh', 'fen', 'shore', 'coast', 'crossing'],
    disasters: [
      'a flash flood tearing through, the water climbing by the breath',
      'the ground turning to sucking bog beneath your boots',
    ],
  },
  {
    kinds: ['wilds', 'forest', 'highland', 'mountain'],
    disasters: [
      'a wildfire racing down the wind faster than a horse can run',
      'a whole slope letting go in a slide of rock and earth',
    ],
  },
]
// Archetypes centred on getting to and working at a fixed PLACE (so a disaster there lands). Not hunt
// (prey roams), not escort/negotiate/compete/survive (no single climactic interior), not escape (its
// geography is inverted — it STARTS at the place).
const DISASTER_PATTERNS = new Set(['fetch', 'heist', 'rescue', 'slay', 'explore', 'investigate', 'defend'])
// A PLACE OF DEPTH AND DREAD — the inmost reach of an unknown place where no one living has gone, primed so
// that arriving there is a point-of-no-return THRILL rather than a calm survey: as you cross the threshold
// the way behind stops being sure and the place makes its strangeness felt (matched to what the place IS).
// Flagged on the explore target as `deepPeril` + a kind-appropriate `deepPerilKind`; an `xp-the-deep-stirs`
// branch then forces a choice at the brink (press on / read the signs / withdraw with your life). Distinct
// from a CATASTROPHE (the place destroys itself) and an OTHERWORLDLY presence (a thing bargains with you):
// this is the dread of going deeper into the genuinely unknown. Only places of depth/wild/ruin qualify.
const DELVE_BY_KIND: ReadonlyArray<{ kinds: ReadonlyArray<string>; perils: ReadonlyArray<string> }> = [
  {
    kinds: ['cave', 'cavern', 'warren', 'crypt', 'lair', 'vault', 'ruin', 'hidden', 'mine', 'dungeon'],
    perils: [
      'the dark ahead drinks your torchlight whole, and the passage behind is no longer where you left it',
      'a breathing cold from far below, and the sense of something vast that has not stirred in an age',
      'the deeper you go the more the walls bear marks no living hand made, still wet, still fresh',
    ],
  },
  {
    kinds: ['highland', 'mountain', 'wilds', 'forest'],
    perils: [
      'the air thins to a knife and the path falls away into cloud — one wrong step is the last',
      'the wood goes silent and watchful, every trail folding back so the way out unmakes itself behind you',
    ],
  },
  {
    kinds: ['marsh', 'fen', 'shore', 'coast', 'crossing'],
    perils: [
      'the mist closes to an arm’s length and the ground turns to neither water nor land beneath you',
      'the tide and the dark come in together, and the way you walked in is already gone under',
    ],
  },
]
// Explore IS the going-where-none-have-gone archetype, so the delve-dread is its own (and investigate, when
// it centres on a strange place). Kept narrow so the thrill stays specific to a real expedition into the deep.
const DELVE_PATTERNS = new Set(['explore', 'investigate'])
// AN OTHERWORLDLY PRESENCE at a wild or haunted destination — the one supernatural seam in an otherwise
// grounded world. Matched to what the place IS (a drowned thing in the black water; a restless dead in a
// barrow or ruin; a keeper of the crossroads; an old power of the deep wood; a voice from the dark below).
// It offers a boon for a price, which an `ot-the-otherworldly-bargain` branch lets the player take, refuse,
// or try to cheat. Only wild/ruin/water/crossroads/cave destinations qualify (a town has no bog-wight),
// so it is naturally rare and atmospheric.
const SPIRIT_BY_KIND: ReadonlyArray<{
  kinds: ReadonlyArray<string>
  being: string
  boon: string
  price: string
}> = [
  {
    kinds: ['fen', 'marsh', 'shore', 'coast'],
    being: 'a drowned thing risen pale and dripping from the black water',
    boon: 'sure passage through, and a secret of the deep ways no living soul knows',
    price: 'a year taken off the far end of your life',
  },
  {
    kinds: ['ruin', 'crypt', 'lair', 'hidden', 'sealed'],
    being: 'a restless dead that has not forgotten the warmth of the living',
    boon: 'the dead’s own cold knowledge of what waits ahead of you',
    price: 'a cherished memory, lifted out of you and never given back',
  },
  {
    kinds: ['crossing'],
    being: 'a grey keeper that has held this crossing since before the roads were named',
    boon: 'a road that will not turn under you nor betray you to your enemies',
    price: 'a vow to come back and serve it one day, whatever you are about when it calls',
  },
  {
    kinds: ['wilds', 'forest', 'highland'],
    being: 'an old green power of the deep wood, crowned with antler and bark',
    boon: 'the wood’s favour, so that no beast of it will lift claw or tooth against you',
    price: 'a debt the wood will collect in a season of its own choosing',
  },
  {
    kinds: ['cave', 'cavern', 'warren'],
    being: 'a patient voice out of the dark below, older than the stone around it',
    boon: 'a cold light that shows the one true way down through the dark',
    price: 'the first thing you carry living out of this place',
  },
]
// Archetypes whose road or goal can reach a wild/ruined/watery place where such a thing might wait.
const NUMINOUS_PATTERNS = new Set(['fetch', 'slay', 'hunt', 'explore', 'rescue', 'escape', 'investigate', 'survive'])
// LASTING OUTCOMES for the archetypes that otherwise RESET the world (escort/survive/escape) are now
// CONCRETE, REPRESENTED world-state changes rather than narrative mood — set inline in questWorldStart
// (a charge `delivered`, a route `charted`, a `bounty` posted on the player) and surfaced by reify as a
// factual "Aftermath" line. See the concrete-outcome block in questWorldStart.
// THE TRUE COMMISSION — a low-honour patron's REAL, darker purpose behind the stated job (you are their
// unwitting tool). Keyed by archetype so the deception is coherent with what the patron receives/uses;
// surfaced as a mid-quest revelation only when the matching beat fires.
const TRUE_INTENTS: Record<string, readonly string[]> = {
  fetch: [
    'they mean to WIELD it as a weapon, not keep it safe as they swore',
    'they have already promised it to the very bloc you were told it must be kept from',
  ],
  heist: [
    'they mean to WIELD it as a weapon, not keep it safe as they swore',
    'the prize is bait — lifting it springs a war they mean to profit from',
  ],
  rescue: [
    'the one you are to bring back is to be SILENCED, not sheltered — they know too much',
    'the "rescue" is a ransom: the freed soul is to be sold straight back to those who held them',
  ],
  escort: [
    'the charge is being led not to safety but into a trap laid for them',
    'the one in your care is the price of a bargain, to be handed over at journey’s end',
  ],
  investigate: [
    'the proof is wanted to DAMN AN INNOCENT, not the guilty — and the patron is the guilty one',
    'they mean to bury what you uncover, not bring it to light',
  ],
  explore: [
    'what the place holds, the patron means to seize and loose upon their rivals',
    'the way you open is for their soldiers, not for any knowledge',
  ],
  slay: ['the one you are sent to kill is no monster but an inconvenient witness to the patron’s own crime'],
  hunt: ['the quarry you are sent for carries a truth the patron would kill to keep buried'],
}
// A STRICKEN captive's affliction — WHY freeing them is not enough (a second clock: their failing body).
// Concrete so reify surfaces real stakes; the `ac-save-the-stricken` beat races to save them.
const AFFLICTIONS = [
  'a wound from the taking gone bad, the rot already in the blood',
  'a slow poison their captors fed them, creeping toward the heart',
  'a gaol-fever burning through them, worse by the hour',
  'a wasting curse laid on them, draining the life by degrees',
  'a draught of something that has them slipping in and out of waking',
]
const DOOM_FATES = [
  'they are to be put to the sword',
  'they are to be sold to the slavers when the ship sails',
  'they are to be given to the bog as an offering',
  'the wound they took is festering, and without a healer it will take them',
  'they are to be hanged for a crime they did not do',
  'they are to be sacrificed to seal an old and hungry pact',
]
const DOOM_WHENS = [
  'by the next dawn',
  'when the tide turns at dusk',
  'before three days are out',
  'at the dark of the moon, two nights hence',
  'before the market fair breaks',
]
// WHY the second captive's plight pulls at you — kept SITUATIONAL (not a fresh identity), so it reads
// true of whatever named commoner is flagged: no one else is coming for them, the people here cannot
// lose them, they will die without help, they beg you to take the other first.
const FELLOW_PLIGHTS = [
  'taken in the same raid, with no one else coming for them',
  'held in the next cell and all but out of time',
  'someone the people here cannot afford to lose',
  'a stranger to you, who will die without your help',
  'marked to die for a crime they did not do',
  'begging you to take the other first, and plainly meaning it',
]
// what a sealed/ruined place CONCEALS — the payoff a discovery quest is built to reach. Typed, so the
// reveal forks coherently: a buried TRUTH, a SEALED danger best left undisturbed, a long-lost SOUL,
// or a great HOARD. The prose grounds the find; the kind colours the choice of what to do with it.
const REVELATIONS: ReadonlyArray<readonly [string, string]> = [
  ['lost-truth', 'a buried record that rewrites who really betrayed the marches in the old war'],
  ['lost-truth', 'proof that the ruling house’s claim was founded on a murder long covered up'],
  ['sealed-danger', 'a thing sealed here on purpose, stirring now, that was never meant to wake'],
  ['sealed-danger', 'a font of old power that warps all who drink of it — sealed for good reason'],
  ['lost-soul', 'a hermit-scholar walled in here for a lifetime, still alive, still waiting'],
  ['lost-soul', 'the last survivor of the expedition that vanished into this place a generation ago'],
  ['great-hoard', 'a king’s ransom in old treasure, untouched since the place was sealed'],
  ['great-hoard', 'the lost archive of a vanished order, worth more than gold to the right buyer'],
]

// ============================================================================
// HUGE WORLD — a much larger, procedurally-GROWN world for stress-testing the matcher (≥500 nodes).
// Settlements are SEEDED by a resource (an iron mine, good farmland, a fishery) and GROW by an
// age/development predicate: an old, resource-rich place sprawls into a town with many buildings and
// folk; a young or poor one stalls after a handful. Dungeons are grown room-by-room with the GRAPH
// GRAMMAR ENGINE. It all emits the SAME vocab the quests use, so the existing matcher + quest binder
// run unchanged against the big graph. This is the DEFAULT for quest generation; pass
// `generateWorld(seed, { huge: false })` or set env `SMALL_WORLD` for the compact fixed Marches.
// ============================================================================

// What an abundant resource pulls a growing settlement toward — extra, themed workplaces layered on top
// of the kind's base venues, so an iron town bristles with forges and a fishing town with quays.
const RESOURCE_VENUES: Record<ResourceKind, ReadonlyArray<{ suffix: string; job: string; patron?: boolean }>> = {
  iron: [
    { suffix: 'ore-works', job: 'mine-captain', patron: true },
    { suffix: 'great forge', job: 'master-smith', patron: true },
    { suffix: 'ironmonger', job: 'ironmonger' },
  ],
  farmland: [
    { suffix: 'granary', job: 'reeve', patron: true },
    { suffix: 'tithe-barn', job: 'bailiff', patron: true },
    { suffix: 'brewhouse', job: 'brewer' },
  ],
  fishery: [
    { suffix: 'fish-quay', job: 'harbourmaster', patron: true },
    { suffix: 'salt-house', job: 'salter' },
    { suffix: 'net-loft', job: 'netwright' },
  ],
  timber: [
    { suffix: 'sawpit', job: 'sawyer' },
    { suffix: 'carpenter’s yard', job: 'carpenter' },
    { suffix: 'charcoal camp', job: 'collier' },
  ],
  stone: [
    { suffix: 'quarry-works', job: 'quarrymaster', patron: true },
    { suffix: 'mason’s lodge', job: 'mason' },
  ],
  coal: [
    { suffix: 'coal-pit', job: 'pit-captain', patron: true },
    { suffix: 'coke-yard', job: 'collier' },
  ],
  trade: [
    { suffix: 'exchange', job: 'factor', patron: true },
    { suffix: 'caravanserai', job: 'caravan-master', patron: true },
    { suffix: 'counting-house', job: 'banker', patron: true },
  ],
  none: [],
}

// ---- the generator -----------------------------------------------------------
export function generateWorld(seed: number, opts: WorldOpts = {}): World {
  const r = rng(seed)
  // The generation-control dials, so the WORLD-CHARACTER drama rolls below (grudges, coveting,
  // tragic ties, secrets, revelations) read the same `drama`/group multipliers as the quest twists.
  // At DEFAULT_CONTROL `dramaP` returns each base probability unchanged → byte-stable.
  const ctl: ControlConfig = { ...DEFAULT_CONTROL, ...(opts.control ?? {}) }
  // The large grammar-grown MEGA WORLD is the DEFAULT substrate for quest generation. An explicit
  // `{ huge: false }` or the env `SMALL_WORLD` opts back to the compact fixed Marches (faster; for
  // quick local runs and the lightweight unit fixtures).
  const huge = opts.huge ?? !process.env.SMALL_WORLD
  const hugeOpts = { settlements: opts.settlements ?? 28, dungeons: opts.dungeons ?? 8 }

  // Locations + base actors. DEFAULT: the fixed Marches map (perturbed access). HUGE: a procedurally
  // grown world of resource-seeded, development-tiered settlements, wilds, and dungeons.
  let locations: WLocation[]
  let hugeBase: WActor[] = []
  if (huge) {
    // the shared world content the village generator draws on is injected, so village.ts stays a leaf.
    const built = buildHugeWorld(r, hugeOpts, {
      factions: FACTIONS,
      desires: DESIRES,
      folkDesires: FOLK_DESIRES,
      rollTraits,
      workerNames: WORKER_NAMES,
      perils: PERILS,
    })
    locations = built.locations
    hugeBase = built.baseActors
  } else {
    locations = MAP.map((m) => {
      let access = m.access
      if (access === 'open' && chance(r, 0.25)) access = 'guarded'
      else if (access === 'guarded' && chance(r, 0.25)) access = 'locked'
      const leadsTo = [...m.near]
      const loc: WLocation = { id: m.id, name: m.name, kind: m.kind, access, leadsTo }
      // dangerous terrain carries a SPECIFIC, typed peril (a storm / flood / rockfall / …) so
      // crossing it is a concrete, choosable hazard rather than generic "hard country".
      const pool = PERILS[m.kind]
      if (pool) {
        const [type, name] = pick(r, pool)
        loc.perilType = type
        loc.peril = name
      }
      return loc
    })
  }
  // make adjacency symmetric so the map is a real undirected graph
  for (const l of locations) {
    for (const n of l.leadsTo) {
      const other = locations.find((x) => x.id === n)
      if (other && !other.leadsTo.includes(l.id)) other.leadsTo.push(l.id)
    }
  }
  const locById = new Map(locations.map((l) => [l.id, l]))
  const routeFrom = (start: string, steps: number): string[] => {
    const route = [start]
    let cur = start
    for (let i = 0; i < steps; i++) {
      const opts = locById.get(cur)?.leadsTo.filter((x) => !route.includes(x)) ?? []
      if (!opts.length) break
      cur = pick(r, opts)
      route.push(cur)
    }
    return route
  }

  // Actors: people + foes, each with a desire (by their faction's bent) and a route
  // (foes roam/flee through the map; settled folk mostly stay home).
  const factionBent = (f: string) => FACTIONS.find((x) => x.id === f)?.bent ?? 'order'
  // HUGE: the base population grown alongside the map (patrons/commoners per settlement + dungeon/wild
  // foes), given roaming routes here. DEFAULT: the fixed cast.
  const actors: WActor[] = huge
    ? hugeBase.map((a) => (a.kind === 'foe' ? { ...a, route: routeFrom(a.at, int(r, 1, 3)) } : a))
    : [
        ...NPCS.map((n): WActor => ({
          id: n.id,
          name: n.name,
          kind: 'npc',
          station: n.station,
          at: n.home,
          faction: n.faction,
          // commoners get mundane wants; patrons (faction heads) keep the grand faction-bent desire.
          desire: pick(r, n.station === 'commoner' ? FOLK_DESIRES : DESIRES[factionBent(n.faction)]),
          route: chance(r, 0.4) ? routeFrom(n.home, 1) : [n.home],
          affinity: int(r, 15, 75),
          traits: rollTraits(r),
        })),
        ...FOE_ACTORS.map((n): WActor => ({
          id: n.id,
          name: n.name,
          kind: 'foe',
          at: n.home,
          faction: n.faction,
          desire: pick(r, DESIRES[factionBent(n.faction)]),
          route: routeFrom(n.home, int(r, 1, 3)),
          traits: rollTraits(r),
        })),
      ]
  // SAFETY + resident FOLK. A place is THREATENED when a foe is at it or beside it; the
  // ordinary people who live there are then in peril (low safety) — they are who makes a
  // PLEA and whom an "establish the scene" beat finds caught up in it. Patrons are secure.
  const foeLocs = new Set(actors.filter((a) => a.kind === 'foe').flatMap((a) => [a.at, ...a.route]))
  const threatened = (locId: string) =>
    foeLocs.has(locId) || (locations.find((x) => x.id === locId)?.leadsTo.some((n) => foeLocs.has(n)) ?? false)
  const safetyAt = (locId: string) => (threatened(locId) ? int(r, 8, 35) : int(r, 50, 95))
  // The concrete MENACE behind a threatened place: a foe at it, or failing that one beside it.
  // Recorded on each unsafe commoner so a plea grounds in a named threat, not a bare low number.
  const foeAtOrBeside = (locId: string): string | undefined => {
    const foes = actors.filter((a) => a.kind === 'foe')
    const here = foes.find((f) => f.at === locId || f.route.includes(locId))
    if (here) return here.id
    const beside = locations.find((x) => x.id === locId)?.leadsTo ?? []
    return foes.find((f) => beside.includes(f.at) || f.route.some((n) => beside.includes(n)))?.id
  }
  for (const a of actors)
    if (a.kind === 'npc') {
      a.safety = a.station === 'patron' ? int(r, 70, 95) : safetyAt(a.at)
      if (a.station === 'commoner' && threatened(a.at)) a.menacedBy = foeAtOrBeside(a.at)
    }
  // every inhabited place gets 1–2 resident folk (ordinary people with a face and a stake).
  const inhabited = locations.filter((l) => ['village', 'town', 'keep', 'hall', 'crossing', 'shore'].includes(l.kind))
  let folkId = 0
  for (const loc of inhabited) {
    for (let j = int(r, 1, 2); j > 0; j--) {
      actors.push({
        id: `folk${folkId++}`,
        name: pick(r, FOLK),
        kind: 'npc',
        station: 'commoner',
        at: loc.id,
        faction: pick(r, FACTIONS).id,
        desire: pick(r, FOLK_DESIRES),
        route: [loc.id],
        affinity: int(r, 20, 70),
        safety: safetyAt(loc.id),
        traits: rollTraits(r),
        ...(threatened(loc.id) ? { menacedBy: foeAtOrBeside(loc.id) } : {}),
      })
    }
  }

  // SETTLEMENT INTERIORS. Each settlement is fleshed out with a few WORKPLACES — a bakery, a smithy,
  // a market — sub-locations that sit `within` the settlement and are off the travel map (no
  // `leadsTo`), so they add texture without bloating any route. Each is staffed by a job NPC who
  // LIVES at the settlement (their `at` is the parent, so quest routing still walks to the town, not
  // into the bakery) but WORKS at the venue. This is the bulk of the variety the bigger world adds:
  // dozens more grounded folk + places for the binder to draw on, in jobs the party actually meets.
  let venId = 0
  let workerId = 0
  const usedNames = new Set<string>()
  const nextName = (): string => {
    for (let tries = 0; tries < WORKER_NAMES.length; tries++) {
      const n = pick(r, WORKER_NAMES)
      if (!usedNames.has(n)) {
        usedNames.add(n)
        return n
      }
    }
    return pick(r, WORKER_NAMES) // pool exhausted: allow a repeat rather than loop forever
  }
  // How many buildings a settlement grows, by DEVELOPMENT tier (the age/resource predicate): a tier-0
  // hamlet stalls at ~3, a tier-5 city sprawls to ~14. (Default world: the old 2–4.)
  const BUILD_CAP = [3, 4, 6, 8, 11, 14]
  const ORDINALS = ['second', 'third', 'fourth', 'fifth', 'sixth', 'seventh', 'eighth']
  for (const loc of locations.filter((l) => VENUES[l.kind])) {
    const base = [...VENUES[loc.kind]!]
    // an abundant resource layers themed workplaces on top (an iron town's forges, a port's quays).
    const resourceVenues = huge && loc.resource ? RESOURCE_VENUES[loc.resource] : []
    const pool = [...base, ...resourceVenues]
    const count =
      huge && loc.development != null
        ? Math.max(2, BUILD_CAP[loc.development] + int(r, -1, 1))
        : Math.min(pool.length, int(r, 2, 4))
    const usedSuffix = new Map<string, number>()
    for (let c = 0; c < count; c++) {
      if (!pool.length && !huge) break // default world: stop when the distinct pool is spent
      // draw without replacement until the pool is spent, then WITH replacement (a big town has two
      // smithies) — repeats get an ordinal so the place names stay distinct.
      const v = pool.length ? pool.splice(int(r, 0, pool.length - 1), 1)[0] : pick(r, [...base, ...resourceVenues])
      const seen = usedSuffix.get(v.suffix) ?? 0
      usedSuffix.set(v.suffix, seen + 1)
      const venName =
        seen === 0
          ? `the ${v.suffix} in ${loc.name}`
          : `the ${ORDINALS[Math.min(seen - 1, ORDINALS.length - 1)]} ${v.suffix} in ${loc.name}`
      const vid = `ven${venId++}`
      locations.push({
        id: vid,
        name: venName,
        kind: 'venue',
        access: 'open',
        leadsTo: [],
        within: loc.id,
      })
      const fac = pick(r, FACTIONS).id
      actors.push({
        id: `worker${workerId++}`,
        name: `${nextName()} the ${v.job}`,
        kind: 'npc',
        station: v.patron ? 'patron' : 'commoner',
        at: loc.id, // lives at the settlement → routing walks here, not into the venue
        worksAt: vid,
        job: v.job,
        faction: fac,
        desire: pick(r, FOLK_DESIRES), // an ordinary worker/guard/specialist — mundane wants, not grand
        route: [loc.id],
        affinity: int(r, 15, 75),
        safety: v.patron ? int(r, 70, 95) : safetyAt(loc.id),
        traits: rollTraits(r),
        ...(!v.patron && threatened(loc.id) ? { menacedBy: foeAtOrBeside(loc.id) } : {}),
      })
    }
  }

  // Relationships, with scores. NPCs are NEUTRAL to one another BY DEFAULT — we do NOT record a
  // relation on every pair. The BROAD enmity lives at the FACTION level: two factions are at war
  // (HOSTILE → an `at_war_with` edge, emitted in worldToGraph), and any member of one opposes any
  // member of the other WITHOUT a per-NPC edge. Likewise foes are enemies of the realm in general,
  // so no NPC needs an explicit `enemy` edge to a foe. A `bond` between two named figures is recorded
  // ONLY when it is SPECIFIC and personal — sworn allies, kin/beloved, a debt owed, a personal
  // rivalry, or a tragic tie to a foe. Those are the relationships worth surfacing, and the ones the
  // quest twists actually MATCH; the rest is read from faction membership + the faction war.
  // ── FACTION RANKS + UNALIGNED FOLK ────────────────────────────────────────────
  // Give the social world VERTICAL structure and not-everyone-is-sworn variety. A solid share of folk are
  // UNALIGNED (faction '' → no `member_of` edge) — INCLUDING some PATRONS, who are then INDEPENDENT
  // commissioners (a lone merchant, a village quartermaster, a freelance fixer) rather than faction officers.
  // An unaligned giver has no factional rival and no faction enemies, so their quests carry no whose-side
  // betrayal or rival-operative politics — exactly right for a humble economic errand. Within each faction
  // one named NPC LEADS it, other patrons are OFFICERS, the rest rank-and-file MEMBERS.
  const rankNpcs = actors.filter((a) => a.kind === 'npc')
  // ~30% of folk and ~22% of patrons stand sworn to none (was 15% of non-patrons, 0% of patrons — the world
  // read as "everyone belongs to a faction", the patron especially always an officer).
  for (const a of rankNpcs) if (chance(r, a.station === 'patron' ? 0.22 : 0.3)) a.faction = '' // sworn to none
  for (const facId of new Set(rankNpcs.map((a) => a.faction).filter(Boolean))) {
    const mem = rankNpcs.filter((a) => a.faction === facId)
    const heads = mem.filter((a) => a.station === 'patron')
    const leaderId = (heads.length ? pick(r, heads) : pick(r, mem)).id
    for (const a of mem) a.factionRank = a.id === leaderId ? 'leader' : a.station === 'patron' ? 'officer' : 'member'
  }

  const relationships: WRel[] = []
  // Dedupe by (from,to,KIND), not (from,to): a pair can hold MORE THAN ONE relation
  // at once — e.g. `beloved` AND `enemy`, which is precisely the "my kin, now my foe"
  // tragedy the villain-is-loved twist matches. (The engine is a multigraph.)
  const addRel = (from: string, to: string, kind: RelKind, score: number, note?: string, secret?: boolean) => {
    if (from !== to && !relationships.some((x) => x.from === from && x.to === to && x.kind === kind))
      relationships.push({ from, to, kind, score, ...(note ? { note } : {}), ...(secret ? { secret: true } : {}) })
  }
  // A FEW deliberate SWORN-ALLY bonds among same-faction named figures, so `ally` still appears in a
  // world — but rarely and meaningfully (a chosen comrade), never slapped on every shared-faction
  // pair. Resident folk are excluded: they are background residents, not faction players.
  const swornPool = actors.filter((a) => a.kind === 'npc' && !a.id.startsWith('folk'))
  for (let n = 0; n < 2; n++) {
    const a = pick(r, swornPool)
    const mates = a ? swornPool.filter((x) => x.id !== a.id && x.faction === a.faction) : []
    if (!mates.length) continue
    const b = pick(r, mates)
    addRel(a.id, b.id, 'ally', int(r, 55, 85))
    addRel(b.id, a.id, 'ally', int(r, 55, 85))
  }
  // seeded cross-cutting bonds (the interesting, quest-shaping ones)
  const npcIds = actors.filter((a) => a.kind === 'npc').map((a) => a.id)
  const patronIds = actors.filter((a) => a.kind === 'npc' && a.station === 'patron').map((a) => a.id)
  const foeIds = actors.filter((a) => a.kind === 'foe').map((a) => a.id)
  // a tragic bond: some PATRON (a potential quest-giver) shares a personal TIE with some foe — kin,
  // a former love, the mentor who trained them, a war-comrade, an oathmate, the one who once saved
  // them — carrying the remembered moment as a `note`. So a slay/hunt they hand out can reveal the foe
  // is no stranger but someone they knew, and the twist varies beyond "blood or love".
  if (chance(r, dramaP(ctl, 0.6, 'twistRelationship'))) {
    const g = pick(r, patronIds)
    const f = pick(r, foeIds)
    const [kind, note] = pick(r, TRAGIC_TIES)
    addRel(g, f, kind, int(r, 75, 100), note)
    addRel(f, g, kind, int(r, 60, 95), note)
  }
  // a debt and a rivalry among the living
  for (const [kind, lo, hi] of [
    ['owes', -20, 25],
    ['rival', -70, -30],
  ] as const) {
    const pair = shuffle(r, npcIds).slice(0, 2)
    if (pair.length === 2) addRel(pair[0], pair[1], kind, int(r, lo, hi))
  }
  // A GRUDGE — a remembered WRONG that justifies vengeance. The memory of a prior interaction lives
  // in the world: an aggrieved patron carries a grudge against a FOE who once wronged them, with the
  // specific deed recorded. A slay/hunt commission from them becomes a REVENGE, grounded in that
  // memory rather than a bare "kill the monster". Probabilistic (not every world), so it stays a
  // special, surprising premise. The `severity` colours how absolute the reckoning runs.
  if (patronIds.length && foeIds.length && chance(r, dramaP(ctl, 0.45, 'twistRelationship'))) {
    const aggrieved = pick(r, patronIds)
    const wrongdoer = pick(r, foeIds)
    const severity = chance(r, 0.5) ? 'grave' : 'bitter'
    addRel(aggrieved, wrongdoer, 'grudge', -int(r, 70, 100), pick(r, WRONGS))
    // record severity on the aggrieved so a reckoning beat can read how far the vengeance runs
    const an = actors.find((a) => a.id === aggrieved)
    if (an)
      an.traits = { ...(an.traits ?? rollTraits(r)), temper: severity === 'grave' ? int(r, 70, 100) : int(r, 45, 70) }
  }
  // PROTECTIVE BONDS — some named NPCs SHIELD another, for a reason that may be public or hidden:
  //   • kin — their own blood (public);
  //   • faction — a sworn subordinate they cover for (public);
  //   • affection — one they SECRETLY love (a hidden bond → leverage; knowing it is power over them).
  // Emitted as a `protects` edge carrying the reason (note) + a `secret` flag, so a quest can match a
  // protector to defend, or a SECRET to wield as blackmail.
  // PUBLIC protections (kin / a faction subordinate they cover for) among random named figures.
  const PUBLIC_PROTECT: ReadonlyArray<string> = [
    'their own blood',
    'a sworn subordinate of their faction they cover for',
  ]
  for (let n = 0; n < 2; n++) {
    const pair = shuffle(r, npcIds).slice(0, 2)
    if (pair.length < 2) continue
    addRel(pair[0], pair[1], 'protects', int(r, 60, 95), pick(r, PUBLIC_PROTECT))
  }
  // SECRET affections — a PATRON who secretly loves/shields another, a thing they would be ruined to have
  // known. Seeded on patrons (so a negotiate counterpart can carry one) and stamped on the patron as a
  // matchable `secretBond` — the world-state a BLACKMAIL beat wields as leverage. ~22% of patrons.
  for (const pid of patronIds) {
    if (!chance(r, dramaP(ctl, 0.22, 'twistRelationship'))) continue
    const beloved = actors.find(
      (a) =>
        a.id ===
        pick(
          r,
          npcIds.filter((x) => x !== pid),
        ),
    )
    if (!beloved) continue
    addRel(pid, beloved.id, 'protects', int(r, 70, 100), `secretly loves ${beloved.name}`, true)
    const pn = actors.find((a) => a.id === pid)
    if (pn) {
      pn.secretBond = true
      pn.secretBondNote = `secretly loves ${beloved.name} — a thing they would be ruined to have known`
    }
  }
  // CIVIC ASPIRATIONS — a few patrons DREAM of raising a public venue in their own town, to better the
  // place and leave a mark: a playhouse, a library, an arena. A WORLD-EXPANDING hook — a quest such a
  // patron hands out can, at its close, FOUND the venue (the settlement they hold gains it and grows).
  // Dedicated stream (a late draw on the shared rng biases rare rolls — see the omen/world-event lesson).
  const VENUE_DREAMS: ReadonlyArray<string> = [
    'a playhouse',
    'a public theatre',
    'a great library',
    'a fighting-arena',
    'a music-hall',
    'a public bath-house',
    'a guild-hall',
    'an almshouse for the poor',
  ]
  const aspRng = rng((seed * 0x9e3b + 0x5151) >>> 0)
  for (const pid of patronIds) {
    if (!chance(aspRng, dramaP(ctl, 0.14, 'twistPlace'))) continue
    const pn = actors.find((a) => a.id === pid)
    if (pn) pn.aspiresVenue = pick(aspRng, VENUE_DREAMS)
  }

  // Access tokens: every LOCKED place needs one. Sometimes a PHYSICAL KEY — grounded
  // either stored at a place or wielded by an actor. Otherwise a SECRET (passphrase /
  // sigil) with NO single location: it is attainable several ways at once — wrung from
  // an enemy who knows it, READ off a document placed in the world, or DIVINED by
  // magic — so a locked way opens via any of multiple matched routes.
  const items: WItem[] = []
  const openPlaces = locations.filter((l) => l.access !== 'locked')
  const foes = actors.filter((a) => a.kind === 'foe')
  let k = 0
  for (const loc of locations.filter((l) => l.access === 'locked')) {
    if (chance(r, 0.5)) {
      const item: WItem = { id: `it${k++}`, name: `the iron key to ${loc.name}`, kind: 'key', opens: loc.id }
      if (chance(r, 0.5)) item.at = pick(r, openPlaces).id
      else item.heldBy = pick(r, actors).id
      item.acquire = [{ via: 'take', from: item.heldBy ?? item.at }]
      items.push(item)
    } else {
      const kind: ItemKind = pick(r, ['passphrase', 'sigil'])
      const knower = (foes.length ? pick(r, foes) : pick(r, actors)).id
      const doc: WItem = { id: `it${k++}`, name: pick(r, DOCS), kind: 'document', at: pick(r, openPlaces).id }
      items.push(doc)
      const acquire: WAcquire[] = [
        { via: 'interrogate', from: knower },
        { via: 'read', from: doc.id },
      ]
      if (chance(r, 0.5)) acquire.push({ via: 'divine' })
      items.push({ id: `it${k++}`, name: `the ${kind} that opens ${loc.name}`, kind, opens: loc.id, acquire })
    }
  }
  // Notable relics — candidate quest targets, each grounded (stored at a place or
  // wielded by an actor; often held by a foe, which makes it a heist/slay tangle).
  for (const name of shuffle(r, RELICS).slice(0, 3)) {
    const it: WItem = { id: `it${k++}`, name, kind: 'relic' }
    if (chance(r, 0.45)) it.at = pick(r, locations).id
    else it.heldBy = pick(r, actors).id
    items.push(it)
  }

  // DUNGEONS: flesh out each dungeon/ruin Location into a small run of ROOMS connected
  // in a spine (with the odd branch). Each dungeon's resident world-foe holds an inner
  // room; some rooms gain a hazard and/or a minor lurking foe; the deepest room caches a
  // reward. The dungeon Location keeps its lock/key (assigned above), so getting IN reuses
  // the access mechanism, while getting THROUGH is the room run. This is what quest beats
  // traverse and what grounds dungeon options concretely.
  const rooms: WRoom[] = []
  let rmId = 0
  const dungeonList = locations.filter((l) => l.kind === 'prison' || l.kind === 'ruin')
  // a default-world dungeon (no explicit type) gets one derived from its kind: a ruin is a natural
  // cave/crypt; a prison is a built fortress/lair.
  const deriveType = (dun: WLocation): DungeonType =>
    dun.dungeonType ??
    (dun.kind === 'prison'
      ? pick(r, ['fortress', 'lair'] as DungeonType[])
      : pick(r, ['cave', 'crypt', 'warren'] as DungeonType[]))
  for (let di = 0; di < dungeonList.length; di++) {
    const dun = dungeonList[di]
    const dungeonType = deriveType(dun)
    dun.dungeonType = dungeonType
    // Rooms shaped by the dungeon's TYPE (organic cave/warren via the grammar engine; handmade
    // lair/fortress/crypt to a functional blueprint with multiple entrances). Already bidirectional.
    const dRooms = growDungeonRooms(dungeonType, seed * 131 + di * 977 + 17, dun.id, () => `rm${rmId++}`)
    // the dungeon's resident named foe holds the BOSS room (the throne / sanctum / deep chamber); a
    // boss room with no named resident gets the apex monster of its kind instead.
    const bossRoom = dRooms.find((rm) => BOSS_ROOMTYPES.has(rm.roomType ?? '')) ?? dRooms[dRooms.length - 1]
    const resident = actors.find((a) => a.kind === 'foe' && a.at === dun.id)
    if (bossRoom) {
      if (resident) bossRoom.foe = resident.id
      else {
        const M = DUNGEON_MONSTERS[dungeonType]
        bossRoom.denizens = {
          kind: pick(r, chance(r, 0.5) ? M.huge : M.large),
          size: chance(r, 0.5) ? 'huge' : 'large',
          count: 1,
        }
      }
    }
    // hazards (traps / cave-ins / wards) in the inner rooms — never the threshold.
    for (const rm of dRooms) {
      if (rm.depth === 0) continue
      if (chance(r, 0.4)) {
        const [hn, hd] = pick(r, ROOM_HAZARDS)
        rm.hazard = { name: hn, difficulty: hd }
      }
    }
    // the prize is cached in the TREASURY (if the dungeon was built with one), else the deepest room.
    const deepest = dRooms.reduce((a, b) => (b.depth > a.depth ? b : a), dRooms[0])
    const rewardRoom = dRooms.find((rm) => rm.roomType === 'treasury') ?? deepest
    if (rewardRoom) {
      const reward: WItem = { id: `it${k++}`, name: pick(r, DUNGEON_REWARDS), kind: 'relic', at: rewardRoom.id }
      items.push(reward)
      rewardRoom.reward = reward.id
    }
    rooms.push(...dRooms)
  }

  // KNOWLEDGE: a few NPCs hold a secret (a password / a place / a hidden identity) behind
  // a GATE — enough party affinity with the holder, or a skill check. Each carries a
  // resolution mode (pure lore / an easier path / a hard requirement) the quest layer
  // keys off. Holders are random NPCs; the subject is drawn from the pool by kind.
  const knowledge: WKnowledge[] = []
  const npcPool = actors.filter((a) => a.kind === 'npc')
  const KINDS: KnowledgeKind[] = ['password', 'location', 'identity']
  const MODES: WKnowledge['mode'][] = ['lore', 'shortcut', 'required']
  let kn = 0
  for (const holder of shuffle(r, npcPool).slice(0, int(r, 2, 4))) {
    const kind = pick(r, KINDS)
    const gate: WKnowledge['gate'] = chance(r, 0.6)
      ? { kind: 'affinity', threshold: int(r, 60, 90) } // earn enough standing
      : { kind: 'skill', threshold: 1, skill: pick(r, KNOWLEDGE_SKILLS) } // or wring it loose with a skill
    knowledge.push({
      id: `kn${kn++}`,
      kind,
      about: pick(r, KNOWLEDGE_SUBJECTS[kind]),
      knownBy: holder.id,
      gate,
      mode: pick(r, MODES),
    })
  }

  // ── HEIST VAULTS (the architecture a heist is built around) ───────────────────
  // Some settlements hold a SECURED STRONGROOM — a locked sub-location `within` the town keeping a
  // prize. A vault is reached three ways, each a real heist approach the quest layer branches on:
  //   • the FRONT LOCK   — cracked by a recruited LOCKSMITH (a vault has no loose physical key),
  //   • a HIDDEN PASSAGE — a covert way in, known only to whoever holds its secret (a Knowledge
  //                        `about` the vault, behind an affinity/skill gate),
  //   • a BRIBED GUARD   — a low-honour guard on the vault, bought for quiet entry.
  // The prize sits `at` the vault, so bindQuest's heist binds to it and the vault is the target site.
  const vaultHosts = shuffle(
    r,
    locations.filter((l) => ['town', 'keep'].includes(l.kind)),
  ).slice(0, int(r, 1, 2))
  let vIdx = 0
  let gIdx = 0
  for (const host of vaultHosts) {
    const vid = `vault${vIdx++}`
    const innerVenues = locations.filter((l) => l.within === host.id)
    const vault: WLocation = {
      id: vid,
      name: `${pick(r, VAULT_NAMES)} beneath ${host.name}`,
      kind: 'vault',
      access: 'locked',
      leadsTo: [],
      within: host.id,
      vault: true,
      hiddenFrom: (innerVenues.length ? pick(r, innerVenues) : host).id, // a secret way in
    }
    locations.push(vault)
    // the prize kept in the vault (its own distinct name pool)
    items.push({ id: `it${k++}`, name: pick(r, VAULT_PRIZES), kind: 'relic', at: vid })
    // 1–2 guards ON the vault; the FIRST is deliberately low-honour, so a heist can bribe them in.
    for (let g = 0, n = int(r, 1, 2); g < n; g++) {
      const traits = rollTraits(r)
      if (g === 0) traits.honor = int(r, 5, 28) // the bribable one
      const fac = pick(r, FACTIONS).id
      actors.push({
        id: `guard${gIdx++}`,
        name: `${nextName()} the guard`,
        kind: 'npc',
        station: 'commoner',
        at: host.id, // lives at the settlement (routing), guards the vault within it
        worksAt: vid,
        guardsLoc: vid,
        job: 'guard',
        faction: fac,
        desire: pick(r, FOLK_DESIRES), // an ordinary worker/guard/specialist — mundane wants, not grand
        route: [host.id],
        affinity: int(r, 15, 55),
        safety: int(r, 55, 90),
        traits,
      })
    }
    // passage-knowledge: a local (not one of the guards) knows the hidden way in, behind a gate.
    const localPool = actors.filter((a) => a.kind === 'npc' && a.at === host.id && a.job !== 'guard')
    const knower = localPool.length ? pick(r, localPool) : pick(r, npcPool)
    if (knower)
      knowledge.push({
        id: `kn${kn++}`,
        kind: 'location',
        about: `the hidden way into ${vault.name}`,
        aboutLoc: vid,
        knownBy: knower.id,
        gate: chance(r, 0.5)
          ? { kind: 'affinity', threshold: int(r, 55, 85) }
          : { kind: 'skill', threshold: 1, skill: 'Investigation' },
        mode: 'shortcut',
      })
  }
  // SPECIALISTS FOR HIRE — a LOCKSMITH (cracks a vault's front lock) and a FENCE (moves stolen goods).
  // Seeded once at a town whenever the world has a vault, so a heist always has an expert to recruit.
  if (vaultHosts.length) {
    const home = locations.find((l) => l.kind === 'town') ?? vaultHosts[0]
    for (const [job, title] of [
      ['locksmith', 'the locksmith'],
      ['fence', 'the fence'],
    ] as const) {
      const fac = pick(r, FACTIONS).id
      actors.push({
        id: `spec-${job}`,
        name: `${nextName()} ${title}`,
        kind: 'npc',
        station: 'commoner',
        at: home.id,
        job,
        faction: fac,
        desire: pick(r, FOLK_DESIRES), // an ordinary worker/guard/specialist — mundane wants, not grand
        route: [home.id],
        affinity: int(r, 30, 70),
        safety: int(r, 55, 90),
        traits: rollTraits(r),
      })
    }
  }

  // ── COVETOUS DESIRES (greed-driven quest intent) ──────────────────────────────
  // Patrons covet specific relics, weighted by GREED — a greedy patron almost always hankers
  // after something, a generous one rarely does. This is the real motive a fetch/heist quest
  // binds to. A relic coveted by TWO patrons is CONTESTED — the hook for a double-cross.
  const covetings: WCovet[] = []
  const relicItems = items.filter((it) => it.kind === 'relic')
  const patronList = actors.filter((a) => a.kind === 'npc' && a.station === 'patron')
  if (relicItems.length) {
    for (const p of patronList)
      if (chance(r, (p.traits?.greed ?? 50) / 100)) covetings.push({ who: p.id, item: pick(r, relicItems).id })
    // ensure a CONTESTED relic can arise: aim a second patron at an already-coveted relic.
    if (
      covetings.length &&
      patronList.length >= 2 &&
      chance(r, dramaP(ctl, ctl.contestedRelicChance, 'twistDilemma'))
    ) {
      const target = pick(r, covetings).item
      const free = patronList.filter((p) => !covetings.some((c) => c.who === p.id && c.item === target))
      if (free.length) covetings.push({ who: pick(r, free).id, item: target })
    }
  }

  // ── RIGHTFUL CLAIM (prize-ownership dilemma) ──────────────────────────────────
  // Some coveted relic was someone's BEFORE a patron set their heart on it — looted from their kin,
  // forged by their people, their village's sacred trust. Seed a sympathetic NON-patron (a commoner by
  // preference) with a just `claims` on a coveted relic (~45%), so that when a fetch/heist binds that
  // relic as its prize, recovering it becomes a no-clean-option choice: deliver it to the patron who
  // merely wants it, or return it to the one with a true right to it. The claimant is never the coveter
  // and never a foe — they have a claim, not a grudge to make them the villain.
  const claims: WClaim[] = []
  const claimPool = actors.filter((a) => a.kind === 'npc' && a.station !== 'patron')
  const covetedItems = [...new Set(covetings.map((c) => c.item))]
  for (const itemId of covetedItems) {
    if (!chance(r, dramaP(ctl, 0.45, 'twistDilemma'))) continue
    const eligible = claimPool.filter((a) => !covetings.some((c) => c.who === a.id && c.item === itemId))
    if (!eligible.length) continue
    // prefer a commoner (a wronged folk reads more sympathetically than another power-player)
    const commoners = eligible.filter((a) => a.station === 'commoner')
    const claimant = pick(r, commoners.length ? commoners : eligible)
    claims.push({ who: claimant.id, item: itemId, basis: pick(r, CLAIM_BASES) })
  }

  // ── THE PLAYER'S PAST (a memory of the protagonist) ───────────────────────────
  // A few named NPCs knew the player before this quest and have not forgotten — a wrong the player did
  // them (now a grudge AGAINST the player) or a debt they owe. Seeded on the ACTOR (the Player node is
  // minted per-quest at bind time, where the `remembers` edge is wired up). Rare and capped at two so
  // a world is not full of the player's history; loose-coupled, so it only surfaces when such an NPC
  // also lands a quest role. The player's past catching up — different every world.
  const memoryPool = shuffle(
    r,
    actors.filter((a) => a.kind === 'npc' && !a.id.startsWith('folk')),
  )
  let memos = 0
  for (const a of memoryPool) {
    if (memos >= 2) break
    if (!chance(r, dramaP(ctl, 0.14, 'twistRelationship'))) continue
    a.remembersPlayer = chance(r, 0.5)
      ? { deed: pick(r, WRONGED_BY_PLAYER), sentiment: 'wronged' }
      : { deed: pick(r, INDEBTED_TO_PLAYER), sentiment: 'indebted' }
    memos++
  }

  // ── PROTECTIVE BOND (escort / defend intent) ──────────────────────────────────
  // A patron who LOVES a commoner — a parent over a child, a lord over a ward — is the natural
  // commissioner of an escort ("see my daughter safe") or a defence ("hold the place she's in").
  // Seeded as a `beloved`/`kin` bond patron→commoner so the existing relationship machinery reads
  // it too; bindQuest's escort/defend prefer it.
  const commonerList = actors.filter((a) => a.kind === 'npc' && a.station === 'commoner')
  if (patronList.length && commonerList.length && chance(r, dramaP(ctl, 0.7, 'twistRelationship'))) {
    addRel(pick(r, patronList).id, pick(r, commonerList).id, chance(r, 0.5) ? 'beloved' : 'kin', int(r, 80, 100))
  }

  // ── SEEKING (explore-escort intent) ───────────────────────────────────────────
  // A curious soul — a scholar, a chronicler — wishes to reach a SEALED place and study it.
  // Weighted toward the clever (high intellect), it is reason enough for an escort: keep them
  // alive while they look. Seeded as a `seeks` desire (NPC → a locked/hidden Location).
  const seekings: WSeek[] = []
  const sealedPlaces = locations.filter((l) => l.access === 'locked' || l.access === 'hidden')
  const curious = actors.filter((a) => a.kind === 'npc' && (a.traits?.intellect ?? 0) >= 55)
  if (sealedPlaces.length && curious.length && chance(r, dramaP(ctl, 0.6, 'twistRelationship')))
    seekings.push({ who: pick(r, curious).id, place: pick(r, sealedPlaces).id })

  // ── DEPENDENCY (the no-clean-option dilemma) ──────────────────────────────────
  // A commoner whose survival hangs on a thing the quest might be sent to take or destroy: a relic
  // that is their family's whole livelihood, or a "monster" that is really the only thing warding
  // their valley from something worse. When that thing becomes the quest TARGET, completing the job
  // costs them everything — a dilemma with no clean answer. Probabilistic, so it stays a rare, sharp
  // premise; bindQuest prefers a depended-on target so the stakes actually collide.
  const dependencies: WDependency[] = []
  const dependants = actors.filter((a) => a.kind === 'npc' && a.station === 'commoner')
  if (dependants.length) {
    if (relicItems.length && chance(r, dramaP(ctl, 0.4, 'twistDilemma')))
      dependencies.push({ who: pick(r, dependants).id, on: pick(r, relicItems).id, stake: pick(r, ITEM_STAKES) })
    const foeActors = actors.filter((a) => a.kind === 'foe')
    if (foeActors.length && chance(r, dramaP(ctl, 0.5, 'twistDilemma')))
      dependencies.push({ who: pick(r, dependants).id, on: pick(r, foeActors).id, stake: pick(r, FOE_STAKES) })
  }

  // ── REVELATIONS (what sealed places conceal — the explore payoff) ──────────────
  // Sealed/ruined/hidden places often hold something worth the danger of reaching it: a buried truth,
  // a thing best left sealed, a long-lost soul, or a great hoard. An explore quest binds to such a
  // place and its climax reveals this; what the party does with it forks the ending.
  for (const loc of locations)
    if (
      (['ruin', 'prison'].includes(loc.kind) || loc.access === 'locked' || loc.access === 'hidden') &&
      chance(r, dramaP(ctl, 0.55, 'twistPlace'))
    ) {
      const [kind, desc] = pick(r, REVELATIONS)
      loc.revelationKind = kind
      loc.revelation = desc
    }

  return {
    seed,
    region: REGION,
    locations,
    factions: [...FACTIONS],
    actors,
    items,
    relationships,
    rooms,
    knowledge,
    covetings,
    seekings,
    dependencies,
    claims,
  }
}

// ---- inspection --------------------------------------------------------------
export function renderWorld(w: World): string {
  const out: string[] = [`WORLD: ${w.region}  (seed ${w.seed})`, '', 'MAP (place [access] → connects to):']
  for (const l of w.locations)
    out.push(
      `  ${l.name} [${l.access}]${l.leadsTo.length ? ' → ' + l.leadsTo.map((id) => w.locations.find((x) => x.id === id)?.name ?? id).join(', ') : ''}`,
    )
  out.push('', 'FACTIONS (bent · at war with):')
  for (const f of w.factions) {
    const wars = HOSTILE.filter(([x, y]) => x === f.id || y === f.id)
      .map(([x, y]) => w.factions.find((z) => z.id === (x === f.id ? y : x))?.name ?? '?')
      .filter((n) => n !== '?')
    out.push(`  ${f.name} [${f.bent}]${wars.length ? ' — at war with ' + wars.join(', ') : ' — at peace'}`)
  }
  out.push('', 'PEOPLE (at · faction · desire · route):')
  const nm = (id: string) =>
    w.actors.find((a) => a.id === id)?.name ??
    w.locations.find((l) => l.id === id)?.name ??
    w.rooms.find((rm) => rm.id === id)?.name ??
    w.items.find((it) => it.id === id)?.name ??
    (id.startsWith('room-foe:') ? id.slice(9) : id)
  for (const a of w.actors)
    out.push(
      `  ${a.name} [${a.kind}${a.station ? '/' + a.station : ''}] — at ${nm(a.at)} · ${w.factions.find((f) => f.id === a.faction)?.name} · wants ${a.desire}${a.affinity != null ? ` · affinity ${a.affinity}` : ''}${a.safety != null ? ` · safety ${a.safety}` : ''}${a.route.length > 1 ? ' · route: ' + a.route.map(nm).join(' → ') : ''}`,
    )
  out.push('', 'RELATIONSHIPS (from —kind(score)→ to):')
  for (const rel of w.relationships)
    out.push(`  ${nm(rel.from)} —${rel.kind}(${rel.score > 0 ? '+' : ''}${rel.score})→ ${nm(rel.to)}`)
  out.push('', 'ITEMS (kind · where · opens · how to attain):')
  const acqStr = (a: WAcquire) => (a.via === 'divine' ? 'divine it' : `${a.via} ${nm(a.from ?? '?')}`)
  for (const it of w.items) {
    const where = it.at ? `at ${nm(it.at)}` : it.heldBy ? `held by ${nm(it.heldBy)}` : 'unfixed'
    const opens = it.opens ? ` · opens ${nm(it.opens)}` : ''
    const how =
      it.acquire && it.acquire.some((a) => a.via !== 'take')
        ? ` · attain by: ${it.acquire.map(acqStr).join(' / ')}`
        : ''
    out.push(`  ${it.name} [${it.kind}] — ${where}${opens}${how}`)
  }
  const dungeons = w.locations.filter((l) => l.kind === 'prison' || l.kind === 'ruin')
  if (dungeons.length) {
    out.push('', 'DUNGEONS (room [depth] → leads to · foe · hazard · reward):')
    for (const dun of dungeons) {
      out.push(`  ${dun.name} [${dun.access}]:`)
      for (const rm of w.rooms.filter((rm) => rm.dungeon === dun.id)) {
        const leads = rm.leadsTo.length ? ' → ' + rm.leadsTo.map(nm).join(', ') : ''
        const foe = rm.foe ? ` · foe: ${nm(rm.foe)}` : ''
        const haz = rm.hazard ? ` · hazard: ${rm.hazard.name} (${rm.hazard.difficulty})` : ''
        const rwd = rm.reward ? ` · reward: ${nm(rm.reward)}` : ''
        out.push(`    ${rm.name} [${rm.depth}]${leads}${foe}${haz}${rwd}`)
      }
    }
  }
  if (w.knowledge.length) {
    out.push('', 'KNOWLEDGE (secret · held by · gate · mode):')
    for (const kw of w.knowledge) {
      const gate = kw.gate.kind === 'affinity' ? `affinity ≥ ${kw.gate.threshold}` : `${kw.gate.skill} check`
      out.push(`  ${kw.about} [${kw.kind}] — held by ${nm(kw.knownBy)} · ${gate} · ${kw.mode}`)
    }
  }
  return out.join('\n')
}

// ---- emit as an engine GRAPH (nodes + edges) — same shape as the quest samples,
// so a generated world can be opened/inspected in the workbench. Relationship kinds
// (kin/beloved/ally/enemy/owes/rival) and world relations (at / member_of / leads_to /
// moves_to / opens / held_by / interrogate / read) become edge labels.
export function worldToGraph(w: World): Graph {
  const nodes: GNode[] = []
  const edges: GEdge[] = []
  const pos = new Map<string, { x: number; y: number }>()
  let ei = 0
  const edge = (
    source: string,
    target: string,
    label: string,
    props: Record<string, unknown> = {},
    directed = true,
  ) => {
    edges.push({ id: `we${ei++}`, source, target, label, directed, props } as unknown as GEdge)
  }
  const add = (id: string, label: string, props: Record<string, unknown>, x: number, y: number) => {
    pos.set(id, { x, y })
    // `wid` (= the world id) is a STABLE, matchable handle on each world node, so the
    // quest spine axiom can MATCH the selected giver/home/target world entity (by wid)
    // and stamp quest roles onto it — rather than minting a duplicate beside the world.
    nodes.push({ id, label, props: { wid: id, ...props }, x, y } as unknown as GNode)
  }

  // locations on a grid. `wild` flags dangerous open country (wilds / ruin / mire / …) so a
  // rough-passage complication can match the terrain itself — a grounded, non-actor obstacle.
  const WILD_KINDS = new Set(['wilds', 'ruin', 'mire', 'drowned', 'wood', 'wastes', 'marsh', 'swamp', 'crossing'])
  // settlements first, on a grid; venues (a `within` sub-location) are placed beside their parent so
  // the `within`/`works_at` edges stay short and the interiors cluster around the town they belong to.
  const venueCount = new Map<string, number>()
  w.locations.forEach((l, i) => {
    const props = {
      name: l.name,
      access: l.access,
      kind: l.kind,
      ...(WILD_KINDS.has(l.kind) ? { wild: true } : {}),
      ...(l.peril ? { peril: l.peril, perilType: l.perilType } : {}),
      ...(l.vault ? { vault: true } : {}),
      ...(l.revelation ? { revelation: l.revelation, revelationKind: l.revelationKind } : {}),
    }
    if (l.within) {
      const base = pos.get(l.within) ?? { x: 500, y: 500 }
      const c = venueCount.get(l.within) ?? 0
      venueCount.set(l.within, c + 1)
      add(l.id, 'Location', props, base.x - 90 + (c % 2) * 60, base.y - 70 - Math.floor(c / 2) * 44)
    } else {
      add(l.id, 'Location', props, 140 + (i % 4) * 240, 140 + Math.floor(i / 4) * 220)
    }
  })
  for (const l of w.locations) for (const n of l.leadsTo) if (l.id < n) edge(l.id, n, 'leads_to', {}, false)
  // workplaces sit INSIDE their settlement (off the travel map) — a `within` edge, like dungeon rooms.
  for (const l of w.locations) if (l.within) edge(l.id, l.within, 'within')
  // a vault's HIDDEN PASSAGE — a covert way in from an outer place (the secret a heist can match).
  for (const l of w.locations) if (l.hiddenFrom) edge(l.hiddenFrom, l.id, 'hidden_passage')

  // factions in a column on the right
  w.factions.forEach((f, i) => add(f.id, 'Faction', { name: f.name, bent: f.bent }, 1140, 160 + i * 150))
  // FACTION WARS — the broad enmity, recorded once at the faction level. Any member of one faction
  // opposes any member of the other by default, so no per-NPC enemy edge is needed (or seeded).
  for (const [x, y] of HOSTILE) if (pos.has(x) && pos.has(y)) edge(x, y, 'at_war_with', {}, false)

  // actors clustered near where they are; an actor's route is its habitual movement path
  // (`roams`), kept DISTINCT from the party's quest-travel `moves_to` (Step → Location) so
  // the two don't collide — these are world flavor (e.g. a foe that patrols a leg), not the
  // party's journey. Several actors may share a leg (→ parallel `roams` edges, one per actor).
  const nearCount = new Map<string, number>()
  for (const a of w.actors) {
    const base = pos.get(a.at) ?? { x: 500, y: 500 }
    const c = nearCount.get(a.at) ?? 0
    nearCount.set(a.at, c + 1)
    // the per-individual ability scores + personality axes are spread on FLAT (so beats can
    // match `valor lte 30`, `greed gte 70`, `constitution lte 25`, … against a literal).
    add(
      a.id,
      a.kind === 'foe' ? 'Foe' : 'NPC',
      {
        name: a.name,
        desire: a.desire,
        kind: a.kind,
        ...(a.station ? { station: a.station } : {}),
        ...(a.job ? { job: a.job } : {}),
        ...(a.affinity != null ? { affinity: a.affinity } : {}),
        ...(a.safety != null ? { safety: a.safety } : {}),
        ...(a.factionRank ? { factionRank: a.factionRank } : {}),
        ...(a.secretBond ? { secretBond: true, secretBondNote: a.secretBondNote } : {}),
        ...(a.aspiresVenue ? { aspires: true, aspiresVenue: a.aspiresVenue } : {}),
        ...(a.kind === 'npc' && !a.faction ? { unaligned: true } : {}),
        ...(a.traits ?? {}),
      },
      base.x + 50 + (c % 2) * 70,
      base.y + 80 + Math.floor(c / 2) * 48,
    )
    edge(a.id, a.at, 'at')
    if (a.worksAt) edge(a.id, a.worksAt, 'works_at')
    if (a.guardsLoc) edge(a.id, a.guardsLoc, 'guards') // a guard on a vault (low-honour ones bribable)
    if (a.faction) edge(a.id, a.faction, 'member_of') // unaligned NPCs (faction '') get no membership
    if (a.factionRank === 'leader' && a.faction) edge(a.id, a.faction, 'leads') // the head of their bloc
    if (a.menacedBy) edge(a.id, a.menacedBy, 'menaced_by')
    for (let i = 0; i < a.route.length - 1; i++)
      edge(a.route[i], a.route[i + 1], 'roams', { actor: a.id, step: i }, false)
  }

  // relationships (scored, multi-kind); a grudge also carries the remembered WRONG as `note`.
  for (const rel of w.relationships)
    edge(rel.from, rel.to, rel.kind, {
      score: rel.score,
      ...(rel.note ? { note: rel.note } : {}),
      ...(rel.secret ? { secret: true } : {}),
    })
  // dependencies: a commoner whose life/livelihood hangs on a target (item or actor) — the `stake`
  // names what they lose if the quest takes it. Drives the no-clean-option dilemma.
  for (const dep of w.dependencies) edge(dep.who, dep.on, 'depends_on', { stake: dep.stake })

  // dungeon ROOMS: each is a sub-Location `within` its dungeon, joined to its siblings by
  // `leads_to`. A guarding foe (a world actor, or a minor foe minted here) and any hazard
  // `guards` the room; a cached reward Item is laid `at` it by the items pass below.
  for (const rm of w.rooms) {
    const dpos = pos.get(rm.dungeon) ?? { x: 500, y: 900 }
    add(
      rm.id,
      'Location',
      {
        name: rm.name,
        kind: 'room',
        depth: rm.depth,
        ...(rm.roomType ? { roomType: rm.roomType } : {}),
        ...(rm.entrance ? { entrance: true } : {}),
      },
      dpos.x - 120 + rm.depth * 96,
      dpos.y + 150 + (rm.depth % 2) * 72,
    )
    edge(rm.id, rm.dungeon, 'within')
    // monsters that congregate here — a single Foe node carrying the pack's size + count.
    if (rm.denizens) {
      const did = `den-${rm.id}`
      add(
        did,
        'Foe',
        { name: rm.denizens.kind, kind: 'denizens', size: rm.denizens.size, count: rm.denizens.count },
        dpos.x - 78 + rm.depth * 96,
        dpos.y + 216 + (rm.depth % 2) * 72,
      )
      edge(did, rm.id, 'guards')
    }
    for (const n of rm.leadsTo) {
      // mutual passage → one UNDIRECTED edge (dedup by id order); one-way drop → DIRECTED
      const mutual = w.rooms.find((x) => x.id === n)?.leadsTo.includes(rm.id)
      if (mutual) {
        if (rm.id < n) edge(rm.id, n, 'leads_to', {}, false)
      } else edge(rm.id, n, 'leads_to', {}, true)
    }
    if (rm.hazard) {
      const hid = `hz-${rm.id}`
      add(
        hid,
        'Hazard',
        { name: rm.hazard.name, difficulty: rm.hazard.difficulty },
        dpos.x - 162 + rm.depth * 96,
        dpos.y + 216 + (rm.depth % 2) * 72,
      )
      edge(hid, rm.id, 'guards')
    }
    if (rm.foe) {
      if (rm.foe.startsWith('room-foe:')) {
        const fid = `rf-${rm.id}`
        add(
          fid,
          'Foe',
          { name: rm.foe.slice(9), kind: 'minor' },
          dpos.x - 44 + rm.depth * 96,
          dpos.y + 216 + (rm.depth % 2) * 72,
        )
        edge(fid, rm.id, 'guards')
      } else edge(rm.foe, rm.id, 'guards') // a world actor holds this room
    }
  }

  // KNOWLEDGE: a secret node `known_by` the NPC who holds it, carrying its gate and mode
  // as props the quest gate beats match on. `gateOpen` resolves the affinity gate at
  // generation (seeded standing vs threshold) — because the engine compares a prop to a
  // LITERAL, not across nodes; a "win favour" beat can flip a closed affinity gate open
  // in-quest. Skill gates stay open-ended (resolved by a skill-check beat at reveal time).
  for (const kw of w.knowledge) {
    const hp = pos.get(kw.knownBy) ?? { x: 500, y: 420 }
    const holder = w.actors.find((a) => a.id === kw.knownBy)
    const gateOpen = kw.gate.kind === 'affinity' && (holder?.affinity ?? 0) >= kw.gate.threshold
    add(
      kw.id,
      'Knowledge',
      {
        name: kw.about,
        kind: kw.kind,
        about: kw.about,
        gateKind: kw.gate.kind,
        gateThreshold: kw.gate.threshold,
        gateOpen,
        mode: kw.mode,
        // The vault's hidden-passage secret (the only secret that `about`s a Location) is HEIST
        // architecture with its own dedicated beats — flag it so the generic knowledge layer leaves it
        // alone and it never leaks into a hunt/slay/fetch as an off-theme "treasury-passage secret".
        ...(kw.aboutLoc ? { passageSecret: true } : {}),
        ...(kw.gate.skill ? { gateSkill: kw.gate.skill } : {}),
      },
      hp.x + 30,
      hp.y - 64,
    )
    edge(kw.id, kw.knownBy, 'known_by')
    if (kw.aboutLoc) edge(kw.id, kw.aboutLoc, 'about') // the place this secret concerns (a vault)
  }

  // items near their grounding; opens / held_by / at + acquisition edges
  const itCount = new Map<string, number>()
  for (const it of w.items) {
    const anchor = it.at ?? it.heldBy ?? it.opens ?? ''
    const base = pos.get(anchor) ?? { x: 500, y: 760 }
    const c = itCount.get(anchor) ?? 0
    itCount.set(anchor, c + 1)
    const props: Record<string, unknown> = { name: it.name, kind: it.kind }
    if (it.acquire?.some((a) => a.via === 'divine')) props.divinable = true
    add(it.id, 'Item', props, base.x - 70 - (c % 2) * 50, base.y + 50 + Math.floor(c / 2) * 44)
    if (it.at) edge(it.id, it.at, 'at')
    if (it.heldBy) edge(it.id, it.heldBy, 'held_by')
    if (it.opens) edge(it.id, it.opens, 'opens')
    for (const acq of it.acquire ?? []) if (acq.from) edge(it.id, acq.from, acq.via) // interrogate/read/take/steal → the source entity
  }

  // covetous desires (actor → relic) and seekings (actor → sealed place) — the relational
  // wants that drive quest intent (a patron who covets the prize; a scholar who seeks the ruin).
  for (const c of w.covetings) edge(c.who, c.item, 'covets')
  // a rightful claim (NPC → coveted relic), carrying WHY the claim is just as the edge `basis`.
  for (const c of w.claims) edge(c.who, c.item, 'claims', { basis: c.basis })
  for (const s of w.seekings) edge(s.who, s.place, 'seeks')

  return { nodes, edges } as Graph
}

/**
 * The shortest path through the world MAP from the quest's ORIGIN (home) to the location
 * the quest's TARGET actually sits at — the real road the party must travel. Resolves an
 * NPC/Foe/Item target to the location it is `at`/`heldBy`; a Location target is itself the
 * destination. Returns the ordered location ids [home, …, destination], or [] when there is
 * no journey (already there, or an unresolved/minted target like the unknown culprit).
 */
export function questRoute(w: World, homeId?: string, targetId?: string): string[] {
  if (!homeId || !targetId) return []
  let dest: string | undefined
  if (w.locations.some((l) => l.id === targetId)) dest = targetId
  else {
    const a = w.actors.find((x) => x.id === targetId)
    if (a) dest = a.at
    else {
      const it = w.items.find((x) => x.id === targetId)
      dest = it?.at ?? (it?.heldBy ? w.actors.find((x) => x.id === it.heldBy)?.at : undefined)
    }
  }
  if (!dest || dest === homeId) return []
  // BFS shortest path home → dest through the (undirected) leadsTo adjacency.
  const adj = new Map(w.locations.map((l) => [l.id, l.leadsTo]))
  const prev = new Map<string, string>()
  const queue = [homeId]
  const seen = new Set([homeId])
  while (queue.length) {
    const cur = queue.shift()!
    if (cur === dest) break
    for (const n of adj.get(cur) ?? [])
      if (!seen.has(n)) {
        seen.add(n)
        prev.set(n, cur)
        queue.push(n)
      }
  }
  if (!seen.has(dest)) return []
  const path = [dest]
  let c = dest
  while (c !== homeId) {
    const p = prev.get(c)
    if (!p) return []
    path.unshift(p)
    c = p
  }
  return path
}

/**
 * The GENERATION CONTROL config — the dials a developer turns to steer how much a
 * quest is elaborated, seeded as props on a single injectable `Control` node in the
 * start substrate (see `controlNode`). The values here are the project DEFAULT;
 * other developers override them per-world by passing `control` to `questWorldStart`
 * (or by editing this constant). Rules MATCH the Control node and read/decrement its
 * props during generation, rather than the behaviour being hard-coded into the rules.
 */
export interface ControlConfig {
  // ── COMPLICATION DENSITY (rule-live) ─────────────────────────────────────────
  // These two are read by GENERATED grammar rules AT MATCH TIME (complicationFloorNac /
  // complicationTally in kit.ts read the Control node's `required`/`room` countdowns), so
  // changing them needs ZERO rule regeneration — the policy lives on the node, not the rules.
  /** Floor: every quest must weave in AT LEAST this many coherent complications
   *  before its rising action can resolve (guaranteed, even with no road to travel). */
  minComplications: number
  /** Ceiling: complications stop being ADDED once this many have accrued, so a long
   *  road doesn't pick up a setback at every single place. THIS is the "amount of
   *  complications along the route" dial. */
  maxComplications: number
  /** Ceiling on HARD-FORK branches (rule-live): at most this many branches that DIVERGE to their
   *  own separate ending may fire on one quest. The many rare fork-branches (a double-cross, a
   *  spreading blight, a rival's claim, a deadline, a cruel choice, …) thus appear ACROSS runs
   *  for variety, without piling 6–8 endings onto a single quest (the sprawl the judge reads as
   *  incoherent). Seeds the Control node's `divergeRoom` countdown, which `branchMatchBeat` reads
   *  + decrements per diverging beat — so a quest caps at `maxDivergeBranches + 1` endings. */
  maxDivergeBranches: number

  // ── ROUTE AMOUNT (worldgen-config) ───────────────────────────────────────────
  /** Hard cap on the number of travelled legs scaffolded onto the map. 0 = no cap
   *  (today's behaviour: the whole shortest-path route is walked). >0 truncates the
   *  scaffolded route to this many legs, so fewer travel beats fire and the journey is
   *  shorter — without touching the map or the rules. */
  maxRouteLegs: number

  // ── AFTERMATH FORCING (worldgen-config) ──────────────────────────────────────
  // The user's "always a dramatic aftermath" knob. Today every success stamps its lasting
  // world-change flag UNCONDITIONALLY (delivered/rescued/charted/recovered/unveiled/held/…).
  /** Probability a successful quest leaves a concrete world-change aftermath at all.
   *  1 = ALWAYS (today's behaviour); <1 lets a quest close having left no dramatic mark. */
  aftermathChance: number
  /** A freed lair's folk move back in (sub-effect of a cleared lair). Already probabilistic. */
  reclaimedChance: number
  /** The player earns a lasting epithet for a notable deed. Already probabilistic. */
  epithetChance: number

  // ── TWIST INTENSITY (worldgen-config) ────────────────────────────────────────
  // The ~30 dramatic twists (a grudge, a defector, a deadline, a deception, a legend, …) are
  // each rolled against a fixed probability. `drama` scales them ALL at once — the single
  // top-level "how dramatic" knob; the per-family multipliers scale a coherent group; a few
  // headline twists keep their own base dial. Every roll's effective chance is
  // `dramaP(cfg, base, group) = clamp01(base × drama × group)`, so at the defaults below it
  // equals today's literal exactly (and consumes the SAME single RNG draw → byte-stable).
  /** GLOBAL twist multiplier. 1 = today; 0 = a calm, twist-free world; >1 = a melodrama. */
  drama: number
  /** patron↔foe ties, grudges, secret bonds, kin reveals, a remembered past, a life-debt. */
  twistRelationship: number
  /** a patron's hidden purpose, a planted agent, a fixed contest, a guilty secret. */
  twistVillainy: number
  /** a legendary or desperate quarry, an avenging kin, a stalker, a keeper of the prize. */
  twistMonster: number
  /** an event at the home, a catastrophe / deep peril / numinous bargain at the destination. */
  twistPlace: number
  /** a contested prize, a rightful claimant, a dependant's stake, a rescue clock / cruel choice. */
  twistDilemma: number
  /** legendary quarry (slay/hunt) — its own base, still scaled by drama × twistMonster. */
  legendaryChance: number
  /** the quest is a deception (low-honour patron's true intent) — base × drama × twistVillainy. */
  trueCommissionChance: number
  /** a second patron covets the same prize (→ double-cross) — base × drama × twistDilemma. */
  contestedRelicChance: number
  /** a deadline hangs over the captive (rescue) — base × drama × twistDilemma. */
  rescueDeadlineChance: number

  /** How many optional branch/path beats a quest may take on. Seeded for the optional
   *  layers to read; not yet wired into a consumer (a dev knob for future use). */
  maximumOptionalPaths: number
}

export const DEFAULT_CONTROL: ControlConfig = {
  // complication density — rule-live, UNCHANGED
  minComplications: 3,
  maxComplications: 6,
  // hard-fork ceiling — at most 3 diverge-to-own-ending branches per quest (→ ≤4 endings); the rare
  // fork-branches still vary ACROSS runs, but one quest no longer piles up 6–8 incoherent endings.
  maxDivergeBranches: 3,
  // route amount — 0 = no cap (today)
  maxRouteLegs: 0,
  // aftermath forcing — 1 = always-on (today)
  aftermathChance: 1,
  reclaimedChance: 0.4,
  epithetChance: 0.3,
  // twist intensity — every multiplier neutral (1) and every base = today's literal,
  // so DEFAULT_CONTROL reproduces current generation byte-for-byte.
  drama: 1,
  twistRelationship: 1,
  twistVillainy: 1,
  twistMonster: 1,
  twistPlace: 1,
  twistDilemma: 1,
  legendaryChance: 0.3,
  trueCommissionChance: 0.45,
  contestedRelicChance: 0.6,
  rescueDeadlineChance: 0.5,
  // future knob — UNCHANGED
  maximumOptionalPaths: 2,
}

/**
 * Scale a twist's BASE probability by the global `drama` knob and an optional per-family
 * multiplier, clamped to [0,1]. Pure arithmetic — it does NOT draw from any RNG stream (the
 * caller's single `chance(stream, …)` makes the one draw), so at the defaults (drama = 1,
 * group = 1) it returns `base` unchanged and the draw sequence is identical to before this
 * helper existed. That invariant is what keeps generation byte-stable until a dial is moved.
 */
export function dramaP(cfg: ControlConfig, base: number, group: keyof ControlConfig = 'drama'): number {
  const g = group === 'drama' ? 1 : (cfg[group] as number)
  return Math.max(0, Math.min(1, base * cfg.drama * g))
}

/**
 * Build the single `Control` knob node seeded into every quest's start substrate.
 * Because engine predicates compare a prop only against a LITERAL (never against
 * another prop), the human-facing dials (`min/maxComplications`) each seed a private
 * COUNTDOWN that the rules gate on with a `>= 1` literal test:
 *   - `required` counts down from `minComplications` — while it is `>= 1` the rising
 *     stage cannot close (the floor is not yet met).
 *   - `room` counts down from `maxComplications` — while it is `>= 1` there is still
 *     headroom to ADD a complication.
 * `complications` counts UP as the running tally (the legible total a reader sees).
 * Adjust by editing `DEFAULT_CONTROL` or passing overrides — the node, not the rules,
 * carries the policy.
 */
export function controlNode(cfg: ControlConfig = DEFAULT_CONTROL): GNode {
  return makeNode(
    'Control',
    {
      kind: 'Control',
      complications: 0,
      minComplications: cfg.minComplications,
      maxComplications: cfg.maxComplications,
      maximumOptionalPaths: cfg.maximumOptionalPaths,
      required: cfg.minComplications,
      room: cfg.maxComplications,
      // The hard-fork budget: `branchMatchBeat` matches `divergeRoom >= <count>` and decrements it per
      // diverging beat (rule-live, like the complication tally), so a quest caps at maxDivergeBranches forks.
      divergeRoom: cfg.maxDivergeBranches,
      // The drama/aftermath/route dials are stamped here too, so the single Control node is the
      // one legible record of how this quest was tuned (a ledger a reader/test can inspect). The
      // complication countdowns above are read by rules at match time; these are read by worldgen.
      maxRouteLegs: cfg.maxRouteLegs,
      aftermathChance: cfg.aftermathChance,
      drama: cfg.drama,
    },
    80,
    120,
  )
}

/** The world location the quest TARGET sits at — a Location target is itself; an
 *  actor/item target resolves to where it is (`at`/`heldBy`'s `at`). Undefined when the
 *  target is unminted/placeless (e.g. the unknown investigate culprit). Mirrors the dest
 *  resolution in `questRoute`, exposed so the start substrate can mark the goal's place. */
function targetLocationOf(w: World, targetId?: string): string | undefined {
  if (!targetId) return undefined
  if (w.locations.some((l) => l.id === targetId)) return targetId
  const a = w.actors.find((x) => x.id === targetId)
  if (a) return a.at
  const it = w.items.find((x) => x.id === targetId)
  return it?.at ?? (it?.heldBy ? w.actors.find((x) => x.id === it.heldBy)?.at : undefined)
}

/**
 * The quest's START SUBSTRATE: the full world graph PLUS a lone `Start` node and the
 * injectable `Control` knob node, with the JOURNEY scaffolded onto the real map — the
 * route's locations chained by `next_leg` edges and the origin marked `reached`, so a
 * travel beat can walk the actual road from home to the target's location (movement as
 * a grounded, functional part of the quest).
 *
 * `anchors` (the quest's home + target) lets the substrate flag the quest's own places
 * with `questSite: true` — the home, the target's location, and every route place. The
 * grounded complication beats site their setbacks ONLY at `questSite` places, so a setback
 * reads as an obstacle on the path to the goal (a foe at the destination, a sealed way en
 * route) rather than a tangent at some unrelated corner of the world.
 */
export function questWorldStart(
  w: World,
  route: string[] = [],
  control: Partial<ControlConfig> = {},
  anchors: { homeId?: string; targetId?: string; giverId?: string; pattern?: string; sourceFoeId?: string } = {},
): Graph {
  const g = worldToGraph(w)
  const byId = new Map(g.nodes.map((n) => [n.id, n]))
  // The merged generation-control dials — computed ONCE here so every twist roll and aftermath
  // stamp below reads the same `ctl` (and the Control node is built from it at the end). At the
  // DEFAULT_CONTROL values this changes nothing; a dev override (per-archetype or per-world) re-steers.
  const ctl: ControlConfig = { ...DEFAULT_CONTROL, ...control }
  // "Does this quest leave a lasting DRAMATIC AFTERMATH?" — decided ONCE per quest from the
  // `aftermathChance` dial. At the default (1) the `>= 1` short-circuits BEFORE any draw, so the
  // dedicated `afterRng` stream is never touched and the whole generation stays byte-identical to
  // before this dial existed. Only when a dev dials it below 1 does it draw (from an isolated
  // stream that perturbs no other), letting some successful quests close having left no mark.
  const afterRng = rng((w.seed * 2654435761 + 0x9e37) >>> 0)
  const leaveMark = ctl.aftermathChance >= 1 || chance(afterRng, ctl.aftermathChance)
  // ADVERSARY flag — a named figure of ANOTHER faction than the patron, who is NOT themselves a
  // victim (no menace at their door). These are the only NPCs a "rival operative in the way" beat
  // (ri-rival-agenda) may match, so it can never again cast the patron's own people, or a menaced
  // bystander, as an antagonist — only someone whose faction's aims plausibly cut across the job.
  const giverFaction = w.actors.find((a) => a.id === anchors.giverId)?.faction
  // An adversary is an operative whose FACTION IS AT WAR with the giver's (not merely a different
  // faction) — enmity is read through the faction war, so a neutral third faction's people are not
  // cast as antagonists. A menaced bystander or a resident folk is never an adversary.
  const atWarWith = (f?: string) =>
    !!giverFaction &&
    !!f &&
    HOSTILE.some(([x, y]) => (x === giverFaction && y === f) || (y === giverFaction && x === f))
  if (giverFaction) {
    for (const a of w.actors) {
      if (a.kind === 'npc' && atWarWith(a.faction) && !a.menacedBy && !a.id.startsWith('folk')) {
        const n = byId.get(a.id) as (GNode & { props: Record<string, unknown> }) | undefined
        if (n) n.props.adversary = true
      }
    }
    // Flag the PATRON'S OWN faction so "a faction moves against you" (ri-faction-move) never casts the
    // giver's own bloc as opposing the quest the giver commissioned — an obvious incoherence.
    const gf = byId.get(giverFaction) as (GNode & { props: Record<string, unknown> }) | undefined
    if (gf) gf.props.patronFaction = true
  }

  // ── A DISAFFECTED ADVERSARY (a foe who might TURN) ─────────────────────────────
  // Rarely one of the rival-faction operatives set against you is sick of their masters — passed over for
  // command, sick of the bloodshed, nursing a grudge against their own captain, or simply hungry for coin —
  // and so RIPE TO TURN. Flag ONE adversary `disaffected` + a `disaffectReason`; a `tr-the-defector` branch
  // then lets you win them over to your side, use them once, or refuse the turncoat. The inverse of the
  // planted traitor (an enemy who JOINS you, not a friend who betrays). Dedicated stream. Rare; combat/
  // infiltration archetypes where a rival operative is plausibly in the field.
  if (DEFECTOR_PATTERNS.has(anchors.pattern ?? '')) {
    const advs = w.actors.filter((a) => {
      if (a.id.startsWith('folk')) return false
      const n = byId.get(a.id) as (GNode & { props: Record<string, unknown> }) | undefined
      return n?.props?.adversary === true
    })
    const dz = rng((w.seed * 2902111939 + 211) >>> 0)
    if (advs.length && chance(dz, dramaP(ctl, 0.22, 'twistVillainy'))) {
      const n = byId.get(pick(dz, advs).id) as (GNode & { props: Record<string, unknown> }) | undefined
      if (n) {
        n.props.disaffected = true
        n.props.disaffectReason = pick(dz, DEFECTOR_REASONS)
      }
    }
  }

  // ── A NEMESIS in the contest (compete) ────────────────────────────────────────
  // One rival in the field is sometimes PERSONAL — an adversary (a rival-faction figure) who bested you
  // once and has worn the memory ever since, so this contest is a rematch. Flagged `nemesis` + a remembered
  // `nemesisDeed`; a `co-the-nemesis` branch makes facing them a choice. Memories→revenge, in a sporting key.
  // Dedicated stream (per the omen lesson). Rare — only when the world offers a real rival to cast.
  if (anchors.pattern === 'compete') {
    const ph = [...'compete'].reduce((a, c) => a + c.charCodeAt(0), 0)
    const nr = rng((w.seed * 2246822519 + ph * 277 + 53) >>> 0)
    const rivals = w.actors.filter((a) => {
      if (a.kind !== 'npc' || a.id === anchors.giverId || a.id.startsWith('folk')) return false
      const n = byId.get(a.id) as (GNode & { props: Record<string, unknown> }) | undefined
      return n?.props?.adversary === true
    })
    if (rivals.length && chance(nr, dramaP(ctl, 0.28, 'twistRelationship'))) {
      const nem = byId.get(pick(nr, rivals).id) as (GNode & { props: Record<string, unknown> }) | undefined
      if (nem) {
        nem.props.nemesis = true
        nem.props.nemesisDeed = pick(nr, NEMESIS_DEEDS)
      }
    }
  }

  // Cap the SCAFFOLDED journey to `maxRouteLegs` legs (0 = no cap → the whole shortest-path route,
  // today's behaviour). When capped, keep the true endpoint and drop intermediate legs, so the
  // destination still reads coherently (a shorter road to the same place) — fewer travel beats fire
  // and fewer route places carry setbacks, without touching the map or any rule.
  const walked =
    ctl.maxRouteLegs > 0 && route.length > ctl.maxRouteLegs + 1
      ? [...route.slice(0, ctl.maxRouteLegs), route[route.length - 1]]
      : route
  if (walked.length > 1) {
    walked.forEach((id, i) => {
      const n = byId.get(id) as (GNode & { props: Record<string, unknown> }) | undefined
      if (n) {
        n.props.onRoute = true
        if (i === 0) n.props.reached = true
        // Tag the journey's END so a destination-payoff homeward beat can MATCH it
        // (role:'route-end'). The origin is role:'home' (stamped by the axiom); the
        // dest is otherwise unrolled, so this is the one place that names it.
        if (i === walked.length - 1) {
          n.props.role = 'route-end'
          n.props['role:route-end'] = true
        }
      }
      if (i < walked.length - 1)
        g.edges.push({
          id: `leg${i}`,
          source: id,
          target: walked[i + 1],
          label: 'next_leg',
          directed: true,
          props: { leg: i },
        } as unknown as GEdge)
    })
  }
  // Flag the quest's OWN places so grounded complications site on the path to the goal.
  const sites = new Set<string>(walked)
  if (anchors.homeId) sites.add(anchors.homeId)
  const tloc = targetLocationOf(w, anchors.targetId)
  if (tloc) sites.add(tloc)
  for (const id of sites) {
    const n = byId.get(id) as (GNode & { props: Record<string, unknown> }) | undefined
    if (n) n.props.questSite = true
  }
  g.nodes.push(makeNode('Start', { kind: 'Start' }, 80, 40))
  // The injectable generation-control knob — a single Control node carrying the
  // complexity dials. Rules match it (not a hard-coded constant) to decide how far to
  // elaborate the quest, and decrement its counters as they spend the budget.
  g.nodes.push(controlNode(ctl))

  // ── THE PLAYER ────────────────────────────────────────────────────────────────
  // The protagonist's own state, as a matchable node, so beats can gate on WHO THE PLAYER IS — not
  // just on the world. Rolled per quest from a seed-derived stream so successive quests of the same
  // type VARY (novelty by probability, never "always"). Stats:
  //   • luck           — high luck rolls in beneficial encounters at generation time.
  //   • patronStanding — the player's standing with the patron; low standing PRIMES a betrayal.
  //   • knowsSecretWays — the player already knows hidden passages → a covert option opens for free.
  //   • renown         — how CELEBRATED the player is; high renown opens doors their name has earned.
  //   • infamy         — how FEARED the player is; high infamy lets them cow the wary by reputation.
  const pr = rng((w.seed * 2246822519) >>> 0) // independent player-state stream
  const luck = int(pr, 0, 100)
  const patronStanding = int(pr, 0, 100)
  const knowsSecretWays = chance(pr, 0.25)
  const renown = int(pr, 0, 100)
  const infamy = int(pr, 0, 100)
  // A LUCKY BOON — a fortunate player (high luck) sometimes rolls a beneficial encounter. Carried as
  // a Player FLAG (not a free node) so it stays attached to the player and a luck-gated beat can spend
  // it (e.g. a roving warband at a defence). Probabilistic: only the lucky tail, and only sometimes.
  const boonAvailable = luck >= LUCK_BOON_THRESHOLD && chance(pr, 0.6)
  const playerNode = makeNode(
    'Player',
    {
      kind: 'Player',
      luck,
      patronStanding,
      knowsSecretWays,
      renown,
      infamy,
      ...(boonAvailable ? { boonAvailable: true } : {}),
    },
    80,
    200,
  )
  g.nodes.push(playerNode)

  // THE PLAYER'S PAST — wire any seeded memory of the player (an NPC who knew them before) to the
  // Player node as a `remembers` edge carrying the deed + sentiment, so a beat can MATCH a role-bearing
  // NPC who has a history with the protagonist (a grudge to answer for, or a debt that buys their aid).
  for (const a of w.actors) {
    if (!a.remembersPlayer) continue
    const n = byId.get(a.id) as (GNode & { props: Record<string, unknown> }) | undefined
    if (!n) continue
    // Mirror the sentiment onto the NPC node as a flag — the match DSL filters on node props, not edge
    // props, so a beat matches `NPC[recallsPlayer eq 'wronged'|'indebted']`; the edge carries the deed
    // text for reify to surface.
    n.props.recallsPlayer = a.remembersPlayer.sentiment
    g.edges.push({
      id: `mem-${a.id}`,
      source: n.id,
      target: playerNode.id,
      label: 'remembers',
      directed: true,
      props: { deed: a.remembersPlayer.deed, sentiment: a.remembersPlayer.sentiment },
    } as unknown as GEdge)
  }

  // Pre-resolve the cross-node BETRAYAL gate HERE (the engine compares a prop only to a literal, never
  // across nodes): on a RETURN-TO-PATRON quest (fetch/heist) the patron may spring an ambush at the
  // hand-over rather than pay. TWO dynamic triggers, each a real-world condition (so the betrayal reads
  // as PREPARED-FOR, not arbitrary — `betrayReason` is surfaced to the judge):
  //   • GREED — a grasping, faithless patron (high greed + low honour) never meant to honour the
  //     bargain; they will turn the moment the prize is in reach, whatever your standing.
  //   • STANDING — you gave them cause (low player↔patron standing): there is no loyalty between you to
  //     stay their hand.
  // Limited to fetch/heist so a quest of another kind doesn't lose its reward to a beat not loaded there.
  const giverNode = anchors.giverId
    ? (byId.get(anchors.giverId) as (GNode & { props: Record<string, unknown> }) | undefined)
    : undefined
  if (giverNode && RETURN_TO_PATRON.has(anchors.pattern ?? '')) {
    const greedy = Number(giverNode.props.greed ?? 50) >= 70
    const faithless = Number(giverNode.props.honor ?? 50) <= 30
    const graspingType = greedy && faithless // the sort who never meant to pay — always primed
    const lowStanding = patronStanding < BETRAY_STANDING_THRESHOLD // you gave them cause
    if (graspingType || lowStanding) {
      giverNode.props.willBetray = true
      giverNode.props.betrayStanding = patronStanding
      giverNode.props.betrayReason = graspingType ? 'greed' : 'standing'
    }
  }

  // ── THE TRUE COMMISSION (the quest itself is a deception) ─────────────────────
  // A rare, specific scenario: a LOW-HONOUR patron's stated objective masks a darker true purpose, and
  // you are their unwitting instrument. Discovered mid-quest, it forces a reckoning. Seeded ONLY on a
  // dishonourable giver and only for archetypes where the patron RECEIVES/uses what you bring (so the
  // dark `trueIntent` is coherent: a fetched relic to be wielded as a weapon, a "rescue" target to be
  // silenced, proof to damn an innocent…). Probabilistic + honour-gated → uncommon, never every quest.
  // ONE villainy per patron: a patron who will spring the hand-over betrayal does NOT also get a hidden
  // commission (else fetch/heist stack betrayal + true-commission + the prize twists into a nested tower).
  if (
    giverNode &&
    !giverNode.props.willBetray &&
    TRUE_INTENTS[anchors.pattern ?? ''] &&
    Number(giverNode.props.honor ?? 50) <= 40 &&
    chance(pr, dramaP(ctl, ctl.trueCommissionChance, 'twistVillainy'))
  ) {
    giverNode.props.trueIntent = pick(pr, TRUE_INTENTS[anchors.pattern!])
  }

  // ── THE PATRON DOES NOT LIVE TO SEE IT DONE ──────────────────────────────────
  // Rarely the giver dies while you are away on their errand — you return to a dead employer and an
  // orphaned commission. A concrete structural twist (the real giver, dead, with a concrete cause), gated
  // OFF a patron who will betray or is deceiving you (one fate per patron). Dedicated stream (per the omen lesson).
  if (giverNode && !giverNode.props.willBetray && !giverNode.props.trueIntent) {
    const ph = [...(anchors.pattern ?? '')].reduce((a, c) => a + c.charCodeAt(0), 0)
    const dr = rng((w.seed * 3014898611 + ph * 167 + 19) >>> 0)
    if (chance(dr, dramaP(ctl, 0.12, 'twistVillainy'))) {
      giverNode.props.perished = true
      giverNode.props.patronFate = pick(dr, PATRON_FATES)
    }
  }

  // ── A CROOKED CONTEST (compete) ───────────────────────────────────────────────
  // Rarely a compete quest's contest is FIXED against you — flagged on the prize as `crookedContest` + a
  // `crookKind` (bought judges, a fouling favourite, a stacked draw, a bought crowd). A `cc-the-fix-is-in`
  // branch turns the otherwise-flat "win the contest" into intrigue: expose it, beat it, or out-cheat it.
  if (anchors.pattern === 'compete' && anchors.targetId) {
    const cr = rng((w.seed * 3266132113 + 71) >>> 0)
    const prize = byId.get(anchors.targetId) as (GNode & { props: Record<string, unknown> }) | undefined
    if (prize && chance(cr, dramaP(ctl, 0.3, 'twistVillainy'))) {
      prize.props.crookedContest = true
      prize.props.crookKind = pick(cr, CROOK_KINDS)
    }
  }

  // ── A WORLD EVENT (the quest coincides with a notable state of the world) ─────
  // Rarely, the home settlement is gripped by something specific — a festival, a plague, an ill omen —
  // that the quest happens to unfold against. A world-matched flavour event, each gating its own beat
  // (see 8-structure/world-events.ts), so the SAME quest plays out very differently against it.
  if (anchors.homeId) {
    const homeNode = byId.get(anchors.homeId) as (GNode & { props: Record<string, unknown> }) | undefined
    // a DEDICATED stream for the event roll — the shared `pr` stream, drawn at this deep position after
    // every other seeding block, correlates away from the third option (omen never came up); a fresh
    // stream (seeded by world + pattern) makes the kind choice uniform AND varied per archetype.
    const ph = [...(anchors.pattern ?? '')].reduce((a, c) => a + c.charCodeAt(0), 0)
    const er = rng((w.seed * 2654435761 + ph * 97 + 17) >>> 0)
    if (homeNode && EVENT_HOME_KINDS.has(String(homeNode.props.kind)) && chance(er, dramaP(ctl, 0.25, 'twistPlace'))) {
      const ev = pick(er, WORLD_EVENTS)
      homeNode.props.worldEvent = ev.kind
      homeNode.props.worldEventNote = ev.note
    }
  }

  // ── A LIFE-DEBT held over the negotiation counterpart ──────────────────────────
  // The person you are now set against across the table sometimes OWES YOU THEIR LIFE — a soul you saved in
  // the past, who has never forgotten it. Flagged on the counterpart (anchors.targetId) as `lifeDebt` + the
  // remembered `lifeDebtDeed`, with an `owes` edge counterpart → Player, so an `ng-call-the-life-debt` branch
  // can leverage it (call it in for the terms / hold it for a greater need / forgive it to win a friend). The
  // player's past mercy paying off — "sent against the very soul who owes you their life." Dedicated stream.
  if (anchors.pattern === 'negotiate' && anchors.targetId) {
    const ph = [...'negotiate'].reduce((a, c) => a + c.charCodeAt(0), 0)
    const dr = rng((w.seed * 2971215073 + ph * 281 + 59) >>> 0)
    const cp = byId.get(anchors.targetId) as (GNode & { props: Record<string, unknown> }) | undefined
    if (cp && cp.label === 'NPC' && chance(dr, dramaP(ctl, 0.12, 'twistRelationship'))) {
      cp.props.lifeDebt = true
      cp.props.lifeDebtDeed = pick(dr, LIFE_DEBT_DEEDS)
      g.edges.push({
        id: `lifedebt_${cp.id}`,
        source: cp.id,
        target: playerNode.id,
        label: 'owes',
        directed: true,
        props: {},
      } as unknown as GEdge)
    }
  }

  // ── A LEGEND (the quarry is a named legend, not a generic foe) ────────────────
  // On a slay/hunt, the quarry is SOMETIMES a creature of dread renown — flagged `legendary` and carrying
  // a specific `legend` deed (slain a dozen, razed a village, cursed against steel). A face-the-legend beat
  // (8-structure/legend.ts) matches the flag and lets the player choose how to meet it. A dedicated stream
  // (per the omen lesson) keeps the deed choice uniform. Rare — most quarries are still ordinary monsters.
  if ((anchors.pattern === 'slay' || anchors.pattern === 'hunt') && anchors.targetId) {
    const ph = [...(anchors.pattern ?? '')].reduce((a, c) => a + c.charCodeAt(0), 0)
    const lr = rng((w.seed * 40503 + ph * 131 + 7) >>> 0)
    const quarry = byId.get(anchors.targetId) as (GNode & { props: Record<string, unknown> }) | undefined
    if (quarry && quarry.label === 'Foe' && chance(lr, dramaP(ctl, ctl.legendaryChance, 'twistMonster'))) {
      quarry.props.legendary = true
      quarry.props.legend = pick(lr, LEGEND_DEEDS)
      quarry.props.threat = 'high'
    }
    // ── A BLOOD-FEUD: the quarry has surviving KIN who will avenge it ───────────
    // A named avenger + their tie, stamped on the quarry. Reify forges the feud ONLY on the killing
    // (gated on the slay/hunt kill action), so sparing the quarry leaves no sworn enemy. Dedicated stream.
    const fr = rng((w.seed * 2057744759 + ph * 149 + 11) >>> 0)
    if (quarry && quarry.label === 'Foe' && chance(fr, dramaP(ctl, 0.3, 'twistMonster'))) {
      quarry.props.avenger = pick(fr, WORKER_NAMES)
      quarry.props.avengerTie = pick(fr, AVENGER_TIES)
    }
    // ── THE SPREADING BLIGHT: the quarry FOULS the land, and the rot creeps toward home ──────────
    // Rarely the quarry is not just a killer but a SOURCE — a blight festering out of its lair that, left
    // unchecked, would reach the very settlement that hired you. Stamp `blightSource` + `blightKind` + the
    // threatened home's name. Killing it contains the blight (home spared, surfaced by reify on the kill); a
    // `bl-the-festering-source` branch lets you harvest the taint instead and loose it on home. Dedicated stream.
    const bz = rng((w.seed * 2710525871 + ph * 173 + 23) >>> 0)
    const blightHome = anchors.homeId
      ? (byId.get(anchors.homeId) as (GNode & { props: Record<string, unknown> }) | undefined)
      : undefined
    if (quarry && quarry.label === 'Foe' && blightHome?.props?.name && chance(bz, dramaP(ctl, 0.18, 'twistMonster'))) {
      quarry.props.blightSource = true
      quarry.props.blightKind = pick(bz, BLIGHT_KINDS)
      quarry.props.blightThreatens = String(blightHome.props.name)
    }
    // ── A GRATEFUL SAVED SOUL (the positive mirror of the blood-feud) ──────────
    // If the quarry actually MENACES a real commoner (a `menaced_by` tie already in the world), killing
    // it FREES that soul — who is then in your debt, a concrete lasting ALLY: a `savedByPlayer` flag + an
    // `owes` edge savedFolk → Player (a real, matchable relationship a later quest could call on). Reify
    // surfaces it ONLY on the killing (gated on the slay/hunt kill action), so sparing forges no such bond.
    // The same kill can thus leave TWO concrete relations: a sworn enemy in the quarry's avenging kin, and
    // a sworn friend in the soul it had at its mercy. Grounded on the existing menacedBy — no new roll.
    if (quarry && quarry.label === 'Foe') {
      const saved = w.actors.find(
        (a) =>
          a.kind === 'npc' && a.menacedBy === anchors.targetId && a.station === 'commoner' && !a.id.startsWith('folk'),
      )
      const sn = saved ? (byId.get(saved.id) as (GNode & { props: Record<string, unknown> }) | undefined) : undefined
      if (sn && leaveMark) {
        sn.props.savedByPlayer = true
        sn.props.savedFrom = String(quarry.props.name ?? 'the menace')
        g.edges.push({
          id: `saved_${saved!.id}`,
          source: saved!.id,
          target: playerNode.id,
          label: 'owes',
          directed: true,
          props: {},
        } as unknown as GEdge)
      }
    }
    // ── A FOE'S LAIR, CLEARED (and sometimes RECLAIMED) ────────────────────────
    // When the quarry DENNED in a discrete lair — a cave, a barrow, a ruined keep, a warren — slaying it
    // durably CLEARS the place: a concrete, lasting world-state change (`clearedByPlayer` + `clearedOf` on
    // the lair Location), and SOMETIMES the folk it had driven off move back to RECLAIM it (`reclaimed`),
    // a real settlement reborn out of the deed. Reify surfaces it ONLY on the kill, so a spared quarry
    // leaves its den standing. Grounded on the quarry's own `at` lair — fires only when it has a real one.
    const LAIR_KINDS = new Set([
      'cave',
      'cavern',
      'warren',
      'crypt',
      'lair',
      'ruin',
      'hidden',
      'dungeon',
      'mine',
      'barrow',
    ])
    const quarryActor = w.actors.find((a) => a.id === anchors.targetId)
    const lairNode = quarryActor?.at
      ? (byId.get(quarryActor.at) as (GNode & { props: Record<string, unknown> }) | undefined)
      : undefined
    if (quarry && quarry.label === 'Foe' && lairNode && LAIR_KINDS.has(String(lairNode.props.kind)) && leaveMark) {
      lairNode.props.clearedByPlayer = true
      lairNode.props.clearedOf = String(quarry.props.name ?? 'its terror')
      const cr = rng((w.seed * 3343217569 + ph * 191 + 37) >>> 0)
      if (chance(cr, ctl.reclaimedChance)) lairNode.props.reclaimed = true
    }
    // ── A DESPERATE quarry that will BOLT at the brink ─────────────────────────
    // Not every quarry stands and fights to the death — an ordinary one, cornered, sometimes breaks and
    // runs for its life, turning the kill into a charged now-or-never (a `qb-the-quarry-bolts` branch with
    // a real ESCAPE failure end). NOT a legend (a creature of dread renown does not flee). Dedicated stream.
    const br = rng((w.seed * 4022871197 + ph * 173 + 23) >>> 0)
    if (quarry && quarry.label === 'Foe' && !quarry.props.legendary && chance(br, dramaP(ctl, 0.25, 'twistMonster'))) {
      quarry.props.desperate = true
    }
  }

  // ── AN EPITHET earned for a notable deed (a reward beyond coin/item/standing) ───
  // For the genuinely notable achievements — slaying a legendary or high-threat quarry, holding a wall,
  // cracking a great vault, plumbing an unknown deep, delivering a captive, taking a championship, breaking
  // free — the world comes to NAME the player for it. Stamped on the Player as `epithet` + `epithetDeed`
  // (name-derived where a real foe/place makes it specific), surfaced as a reward at the close. Gated on a
  // notable condition + a roll, so a NAME is earned, not handed out every quest. Dedicated stream.
  {
    const er = rng((w.seed * 2246822519 + 0x4ec17) >>> 0)
    const tgt = anchors.targetId
      ? (byId.get(anchors.targetId) as (GNode & { props: Record<string, unknown> }) | undefined)
      : undefined
    const placeId = targetLocationOf(w, anchors.targetId)
    const placeNode = placeId
      ? (byId.get(placeId) as (GNode & { props: Record<string, unknown> }) | undefined)
      : undefined
    const placeName = placeNode?.props?.name ? String(placeNode.props.name) : undefined
    const homeNode = anchors.homeId
      ? (byId.get(anchors.homeId) as (GNode & { props: Record<string, unknown> }) | undefined)
      : undefined
    const homeName = homeNode?.props?.name ? String(homeNode.props.name) : undefined
    const p = anchors.pattern ?? ''
    // Is the deed notable enough to earn a name?
    const notable =
      ((p === 'slay' || p === 'hunt') &&
        tgt?.label === 'Foe' &&
        (tgt.props.legendary || tgt.props.threat === 'high')) ||
      (p === 'explore' && !!(tgt?.props?.deepPeril || tgt?.props?.numinous || tgt?.props?.revelation)) ||
      p === 'defend' ||
      p === 'heist' ||
      p === 'rescue' ||
      p === 'compete' ||
      p === 'escape'
    if (notable && chance(er, ctl.epithetChance)) {
      const ep = buildEpithet(
        p,
        {
          quarry: p === 'slay' || p === 'hunt' ? (tgt?.props?.name ? String(tgt.props.name) : undefined) : undefined,
          legendary: !!tgt?.props?.legendary,
          captive: p === 'rescue' && tgt?.props?.name ? String(tgt.props.name) : undefined,
          place: p === 'escape' ? homeName : placeName,
        },
        er,
      )
      if (ep) {
        playerNode.props.epithet = ep.title
        playerNode.props.epithetDeed = ep.deed
      }
    }
  }

  // ── A CATASTROPHE waiting at the destination ──────────────────────────────────
  // The place the quest centres on is SOMETIMES primed for a disaster matched to its nature (an
  // underground vault floods/caves in, a timber hall burns, a stone keep's wall gives way). Flagged on
  // the target place as `disaster` + a kind-appropriate `disasterKind`; a `ct-the-place-comes-apart`
  // branch turns the climax into a scramble. Dedicated stream (per the omen lesson). Rare.
  const disasterTargetId = targetLocationOf(w, anchors.targetId)
  if (DISASTER_PATTERNS.has(anchors.pattern ?? '') && disasterTargetId) {
    const ph = [...(anchors.pattern ?? '')].reduce((a, c) => a + c.charCodeAt(0), 0)
    const dr = rng((w.seed * 2891336453 + ph * 211 + 29) >>> 0)
    const place = byId.get(disasterTargetId) as (GNode & { props: Record<string, unknown> }) | undefined
    const cat = place ? DISASTER_BY_KIND.find((c) => c.kinds.includes(String(place.props.kind))) : undefined
    if (place && cat && chance(dr, dramaP(ctl, 0.2, 'twistPlace'))) {
      place.props.disaster = true
      place.props.disasterKind = pick(dr, cat.disasters)
    }
  }

  // ── A DEEP, DREAD-FILLED PLACE at the destination ─────────────────────────────
  // An explore (or place-centred investigate) target is SOMETIMES the kind of unknown deep where arriving
  // is a point-of-no-return thrill, not a calm survey. Flagged `deepPeril` + a kind-appropriate
  // `deepPerilKind`; an `xp-the-deep-stirs` branch turns the discovery moment into a choice at the brink.
  // Dedicated stream (per the omen lesson). Rare, and only at qualifying deep/wild/ruin place kinds.
  const delveTargetId = targetLocationOf(w, anchors.targetId)
  if (DELVE_PATTERNS.has(anchors.pattern ?? '') && delveTargetId) {
    const ph = [...(anchors.pattern ?? '')].reduce((a, c) => a + c.charCodeAt(0), 0)
    const vr = rng((w.seed * 2718281829 + ph * 251 + 43) >>> 0)
    const place = byId.get(delveTargetId) as (GNode & { props: Record<string, unknown> }) | undefined
    const delve = place ? DELVE_BY_KIND.find((d) => d.kinds.includes(String(place.props.kind))) : undefined
    if (place && delve && chance(vr, dramaP(ctl, 0.3, 'twistPlace'))) {
      place.props.deepPeril = true
      place.props.deepPerilKind = pick(vr, delve.perils)
    }
  }

  // ── AN OTHERWORLDLY PRESENCE at the destination ───────────────────────────────
  // If the goal sits in a wild, ruined, or watery place, SOMETIMES a thing older than the realm waits
  // there with a bargain. Flagged on the target place as `numinous` + a being/boon/price matched to the
  // place's nature; an `ot-the-otherworldly-bargain` branch lets the player take it, refuse it, or try
  // to cheat it. Dedicated stream (per the omen lesson). Rare, and only at qualifying place kinds.
  const numinousTargetId = targetLocationOf(w, anchors.targetId)
  if (NUMINOUS_PATTERNS.has(anchors.pattern ?? '') && numinousTargetId) {
    const ph = [...(anchors.pattern ?? '')].reduce((a, c) => a + c.charCodeAt(0), 0)
    const sr = rng((w.seed * 3266489917 + ph * 233 + 41) >>> 0)
    const place = byId.get(numinousTargetId) as (GNode & { props: Record<string, unknown> }) | undefined
    const spirit = place ? SPIRIT_BY_KIND.find((s) => s.kinds.includes(String(place.props.kind))) : undefined
    if (place && spirit && chance(sr, dramaP(ctl, 0.22, 'twistPlace'))) {
      place.props.numinous = true
      place.props.being = spirit.being
      place.props.boonOffered = spirit.boon
      place.props.priceAsked = spirit.price
    }
  }

  // ── CONCRETE LASTING OUTCOMES for escort / survive / escape (the reset-the-world archetypes) ────────
  // Not narrative mood — a REAL, REPRESENTED world-state change the quest leaves behind, which reify then
  // states as a factual "Aftermath" line:
  //   • escort  — the charge is `delivered` AND becomes a lasting ALLY who `owesPlayer` their life (a real
  //               new relationship — a sworn friend the player can call on later, the durable gain a bare
  //               delivery lacks); represented as both a flag and an `owes` edge charge → Player.
  //   • rescue  — the freed captive is `rescued` AND `owesPlayer` their liberty (the same durable new ally,
  //               an `owes` edge captive → Player) — a rescue should leave a sworn friend, not just a body
  //               returned (eval #20: rescue impact 5.0, the lowest — it left NO concrete world-change).
  //   • survive — the deadly route is `charted` (a known-passable way now stands where none did).
  //   • escape  — a `bounty` (a concrete sum) is posted on the player's head by those they fled.
  // These are stamped on real nodes (the charge, the haven, the Player), so the change persists in the
  // graph; reify surfaces it gated on the quest actually reaching its end.
  if (anchors.pattern === 'escort' && anchors.targetId) {
    const charge = byId.get(anchors.targetId) as (GNode & { props: Record<string, unknown> }) | undefined
    if (charge && leaveMark) {
      charge.props.delivered = true
      charge.props.owesPlayer = true // the delivered charge is now sworn to you — a lasting ally
      g.edges.push({
        id: `owe_${charge.id}`,
        source: charge.id,
        target: playerNode.id,
        label: 'owes',
        directed: true,
        props: {},
      } as unknown as GEdge)
    }
  } else if (anchors.pattern === 'rescue' && anchors.targetId) {
    const captive = byId.get(anchors.targetId) as (GNode & { props: Record<string, unknown> }) | undefined
    if (captive && leaveMark) {
      captive.props.rescued = true
      captive.props.owesPlayer = true // the freed captive is now sworn to you — a lasting ally
      g.edges.push({
        id: `owe_${captive.id}`,
        source: captive.id,
        target: playerNode.id,
        label: 'owes',
        directed: true,
        props: {},
      } as unknown as GEdge)
    }
  } else if (anchors.pattern === 'survive' && anchors.targetId) {
    const haven = byId.get(anchors.targetId) as (GNode & { props: Record<string, unknown> }) | undefined
    if (haven) {
      if (leaveMark) haven.props.charted = true
      // SOMETIMES the killing country forks, and the way to the haven becomes a real road-choice — a
      // `sv-parting-of-the-ways` branch (the swift brutal way / the long sure way / turn back and live).
      // Structural variety for survive, the most fixed-sequence archetype. Dedicated stream. Rare.
      const fr = rng((w.seed * 2554416637 + 71) >>> 0)
      if (chance(fr, dramaP(ctl, 0.3, 'twistPlace'))) haven.props.crossingFork = true
    }
  } else if (anchors.pattern === 'escape') {
    const br = rng((w.seed * 668265263 + 97) >>> 0)
    if (leaveMark) {
      playerNode.props.wanted = true
      playerNode.props.bounty = int(br, 60, 480) // a concrete price, in silver
      const home = anchors.homeId
        ? (byId.get(anchors.homeId) as (GNode & { props: Record<string, unknown> }) | undefined)
        : undefined
      if (home?.props?.name) playerNode.props.wantedBy = String(home.props.name)
    }
  } else if (anchors.pattern === 'fetch' && anchors.targetId) {
    // the sought thing is RECOVERED — a thing lost or contested, now secured and out of contention.
    const item = byId.get(anchors.targetId) as (GNode & { props: Record<string, unknown> }) | undefined
    if (item && leaveMark) item.props.recovered = true
  } else if (anchors.pattern === 'explore' && anchors.targetId) {
    // the unknown place is UNVEILED — a blank on the map filled in, its ways and what it holds now known.
    const place = byId.get(anchors.targetId) as (GNode & { props: Record<string, unknown> }) | undefined
    if (place && leaveMark) place.props.unveiled = true
  } else if (anchors.pattern === 'defend' && anchors.targetId) {
    // the defended place STANDS — the assault broken and thrown back, the place secure where it might have fallen.
    const place = byId.get(anchors.targetId) as (GNode & { props: Record<string, unknown> }) | undefined
    if (place) {
      if (leaveMark) place.props.held = true
      // SOMETIMES the defence is DESPERATE — the host too strong, the walls too thin; the place may not
      // stand. Flags a `df-the-siege-dilemma` branch (hold to the last / evacuate the folk and lose the
      // place / sally out and break them). Rare; dedicated stream (per the omen lesson).
      const dr = rng((w.seed * 2364329701 + 113) >>> 0)
      if (chance(dr, dramaP(ctl, 0.25, 'twistDilemma'))) place.props.desperateDefense = true
    }
  }

  // ── RESCUE TWIST BUDGET ───────────────────────────────────────────────────────
  // A rescue draws on MANY rare twists (deadline / cruel-choice / stricken captive, plus the cross-cutting
  // catastrophe + true-commission). Each is good ALONE, but when several land on one quest it stacks into a
  // 6-ending, incoherent tower (eval #19: rescue coh 5.33 — the chronic laggard). So a single quest gets a
  // BUDGET of major optional twists: at most 2 of the rescue-specific trio, and one fewer for each
  // cross-cutting major twist already seeded this quest (a catastrophe at the destination, or a patron's
  // hidden true commission). Breadth lives ACROSS runs (which 1–2 twists you get varies), not piled onto one.
  // ONE captive-clock per rescue (was 2). Each clock (deadline / cruel-choice) can diverge to 2 endings, so
  // two of them plus the cross-cutting twists (catastrophe, traitor) stacked a 5–7-ending tail that dragged
  // rescue coherence to 6.0 (eval #21). Capping to one keeps the breadth ACROSS runs (which clock you get
  // varies) without piling four clock-endings onto a single quest.
  let rescueTwists = 1
  if (anchors.pattern === 'rescue') {
    const destId = targetLocationOf(w, anchors.targetId)
    const destNode = destId ? (byId.get(destId) as (GNode & { props: Record<string, unknown> }) | undefined) : undefined
    if (destNode?.props?.disaster) rescueTwists--
    // A dark TRUE COMMISSION (silence the captive) is a major fork in its own right and contradicts the
    // captive-clocks' "race to save them" framing — so it consumes the WHOLE clock budget: a dark-commission
    // rescue carries NO deadline / cruel-choice / stricken on top, keeping the ending-count from ballooning
    // (eval #21: rescue's 5–7-ending tail dragged coherence to 6.0).
    if (giverNode?.props?.trueIntent) rescueTwists = 0
  }

  // ── A DEADLINE (the clock on a rescue) ────────────────────────────────────────
  // A held captive sometimes has a FATE that falls at an hour (put to the sword by dawn, given to the
  // bog at the dark of the moon), turning the rescue into a RACE. Stamped on the captive so a "race the
  // clock" beat can MATCH it and reify can surface the stakes. A rare tail (doomFalls) is fated to a
  // near-miss — the clock genuinely against you — which opens a "too late" branch with failure endings
  // (a real, varied payoff, not always a clean win). Rescue-only; probabilistic, rolled per quest.
  if (
    anchors.pattern === 'rescue' &&
    anchors.targetId &&
    rescueTwists > 0 &&
    chance(pr, dramaP(ctl, ctl.rescueDeadlineChance, 'twistDilemma'))
  ) {
    const cap = byId.get(anchors.targetId) as (GNode & { props: Record<string, unknown> }) | undefined
    if (cap) {
      cap.props.doom = true
      cap.props.doomFate = pick(pr, DOOM_FATES)
      cap.props.doomWhen = pick(pr, DOOM_WHENS)
      if (chance(pr, dramaP(ctl, 0.3, 'twistDilemma'))) cap.props.doomFalls = true // the worst case: the clock may beat you
      rescueTwists--
    }
  }

  // ── A CRUELER CHOICE (save one, not both) ─────────────────────────────────────
  // Sometimes the one you were sent for is not the only soul held — a SECOND captive is in the same
  // hands, and circumstance (the alarm, the hour, the one boat out) means you can free ONE. A forced
  // sacrifice: keep the contract, or save the other (and fail it), or gamble for both. The fellow's
  // `plight` colours the choice — a child with no one coming, an old foe whose rescue sticks in the
  // throat, a healer the valley needs. Rescue-only, probabilistic; the second captive is a real world
  // commoner so the choice is grounded, not abstract.
  if (
    anchors.pattern === 'rescue' &&
    anchors.targetId &&
    rescueTwists > 0 &&
    chance(pr, dramaP(ctl, 0.4, 'twistDilemma'))
  ) {
    const other = w.actors.find(
      (a) =>
        a.kind === 'npc' &&
        a.station === 'commoner' &&
        a.id !== anchors.targetId &&
        a.id !== anchors.giverId &&
        !a.id.startsWith('folk'),
    )
    if (other) {
      const on = byId.get(other.id) as (GNode & { props: Record<string, unknown> }) | undefined
      if (on) {
        on.props.fellowCaptive = true
        on.props.plight = pick(pr, FELLOW_PLIGHTS)
        rescueTwists--
      }
    }
  }
  // ── A STRICKEN CAPTIVE (the second clock — their failing body) ─────────────────
  // Sometimes the one you came for is in a bad way: a wound gone bad, a slow poison, a gaol-fever, a
  // wasting curse. Freeing them is not enough — you must also SAVE them before the affliction does what
  // the captors could not. A second clock that grounds a cure back onto the real captive (not a generic
  // patient), and composes with the deadline into a double race. Rescue-only, probabilistic.
  if (
    anchors.pattern === 'rescue' &&
    anchors.targetId &&
    rescueTwists > 0 &&
    chance(pr, dramaP(ctl, 0.35, 'twistDilemma'))
  ) {
    const cap = byId.get(anchors.targetId) as (GNode & { props: Record<string, unknown> }) | undefined
    if (cap) {
      const a = pick(pr, AFFLICTIONS)
      cap.props.afflicted = true
      cap.props.afflictionNote = a
      rescueTwists--
    }
  }
  // ── THE HIDDEN BLOOD (rescue) ─────────────────────────────────────────────────
  // Sometimes the patron's stated reason masks a buried truth: the captive is the patron's OWN BLOOD — a
  // child given up, a sibling never owned to, a parent let to be thought dead — a thing they would not admit
  // to a hired sword. Flagged on the captive `kinToGiver` + the `kinTie`, so a `kr-the-hidden-blood` branch
  // can surface it and let the player acknowledge it / keep the secret / hold it over the patron. A DISTINCT
  // axis from the captive-clocks (a relationship reveal, not a race), so it sits OUTSIDE the twist budget;
  // kept rare so it seldom piles onto a clock-heavy rescue. Dedicated stream.
  {
    const kr = rng((w.seed * 2596688179 + 149) >>> 0)
    // XOR with the TRUE COMMISSION: a patron has ONE buried secret, not both a hidden dark purpose AND hidden
    // blood — the two reveals stacked read as incoherent (and double the patron-secret endings).
    if (
      anchors.pattern === 'rescue' &&
      anchors.targetId &&
      anchors.giverId !== anchors.targetId &&
      !giverNode?.props?.trueIntent &&
      chance(kr, dramaP(ctl, 0.13, 'twistRelationship'))
    ) {
      const cap = byId.get(anchors.targetId) as (GNode & { props: Record<string, unknown> }) | undefined
      if (cap) {
        cap.props.kinToGiver = true
        cap.props.kinTie = pick(kr, KIN_TIES)
      }
    }
  }
  // ── GUILTY SECRETS (revelation in investigation, leverage in negotiation) ─────
  // Mid-quest revelations and pressure points, so the "exposition" of a secret is not only the opening
  // brief. A NEGOTIATION counterpart sometimes harbours a guilty secret the party can press to their
  // advantage (blackmail or quiet leverage); an INVESTIGATION's scene holds folk with secrets that come
  // to light as the case unfolds (a clue — guilt of something, though not proof of THIS crime). Stamped
  // `guiltySecret` on the node so the matching beats can MATCH it; grounded on real people, probabilistic.
  if (anchors.pattern === 'negotiate' && anchors.targetId && chance(pr, dramaP(ctl, 0.45, 'twistVillainy'))) {
    const counter = byId.get(anchors.targetId) as (GNode & { props: Record<string, unknown> }) | undefined
    if (counter) counter.props.guiltySecret = pick(pr, GUILTY_SECRETS)
  }
  if (anchors.pattern === 'investigate' && anchors.homeId) {
    // folk AT the scene (not the patron/giver) who might be hiding something — flag a couple.
    const sceneNpcs = g.edges
      .filter((e) => e.label === 'at' && e.target === anchors.homeId)
      .map((e) => byId.get(e.source))
      .filter(
        (n): n is GNode & { props: Record<string, unknown> } =>
          !!n &&
          n.label === 'NPC' &&
          n.id !== anchors.giverId &&
          (n.props as Record<string, unknown>).station === 'commoner',
      )
    for (const n of sceneNpcs) {
      if (n.props.guiltySecret) continue
      if (chance(pr, dramaP(ctl, 0.4, 'twistVillainy'))) n.props.guiltySecret = pick(pr, GUILTY_SECRETS)
    }
  }
  // ── A TRAITOR IN THE PARTY (a planted companion) ──────────────────────────────
  // On the journey archetypes — where a companion may be recruited — a few capable, friendly commoners
  // are secretly in a rival's pay: planted to befriend the party and sell their movements. They are
  // flagged `secretAgent` (+ `agentForName`, the bloc they answer to). The companion-recruit beat picks
  // a willing hand at random, so SOMETIMES the one who joins is the spy — and then the betrayal beat
  // (tc-the-turn) fires. A rare, EMERGENT twist (it needs the random recruit to land on a planted one),
  // grounded on a real hostile faction. The agent must look trustworthy (high affinity — they are
  // playing a part), so they are drawn from the same recruitable pool the companion beat matches.
  if (COMPANION_PATTERNS.has(anchors.pattern ?? '')) {
    // a bloc to answer to — prefer one AT WAR with the patron (a real enemy), else any other faction.
    const enemyFac =
      w.factions.find((f) => f.id !== giverFaction && atWarWith(f.id)) ??
      w.factions.find((f) => f.id !== giverFaction) ??
      w.factions[0]
    let planted = 0
    for (const n of g.nodes) {
      if (planted >= 3) break
      const p = (n as GNode & { props: Record<string, unknown> }).props
      if (n.label !== 'NPC' || p.station !== 'commoner') continue
      if (Number(p.affinity ?? 0) < 50 || Number(p.safety ?? 0) < 50) continue // must be recruitable
      if (chance(pr, dramaP(ctl, 0.16, 'twistVillainy'))) {
        p.secretAgent = true
        if (enemyFac) p.agentForName = enemyFac.name
        planted++
      }
    }
  }

  // ── A PERILOUS PRIZE (fetch / heist) ──────────────────────────────────────────
  // A fetch/heist climax is otherwise a non-event — you simply "take up the item". Give the PRIZE teeth:
  // some prizes are not safely had — a death-ward set on them, an old curse bound in, or a living thing
  // sealed within that wakes the moment you lift it. Flag the target Item `perilous` + a `perilKind` so
  // the "the prize bites" beat can MATCH it and make the seizure a real, dangerous moment. Probabilistic.
  if (
    RETURN_TO_PATRON.has(anchors.pattern ?? '') &&
    anchors.targetId &&
    chance(pr, dramaP(ctl, 0.45, 'twistMonster'))
  ) {
    const prize = byId.get(anchors.targetId) as (GNode & { props: Record<string, unknown> }) | undefined
    if (prize && prize.label === 'Item') {
      const k = pick(pr, PERIL_KINDS)
      prize.props.perilous = true
      prize.props.perilKind = k.kind
      prize.props.perilNote = k.note
    }
  }

  // ── A KEEPER OF THE PRIZE (fetch) ─────────────────────────────────────────────
  // Where the prize does not itself bite, it is sometimes KEPT — a guardian stands over it, so the retrieval
  // is a confrontation, not a quiet lift. Flag the target Item `guarded` + a `keeperKind` (a sworn warden, a
  // bound sentinel, a beast that nests on it, a shade that suffers no thief). A `fk-the-keeper` branch then
  // makes facing it a choice (overcome it / outwit it / snatch-and-run, the keeper's wrath at your heels).
  // XOR with `perilous` (a prize bites OR is kept, not both — distinct flavours). Dedicated stream. Rare.
  if (anchors.pattern === 'fetch' && anchors.targetId) {
    const prize = byId.get(anchors.targetId) as (GNode & { props: Record<string, unknown> }) | undefined
    const kr = rng((w.seed * 2902958803 + 131) >>> 0)
    if (prize && prize.label === 'Item' && !prize.props.perilous && chance(kr, dramaP(ctl, 0.28, 'twistMonster'))) {
      prize.props.guarded = true
      prize.props.keeperKind = pick(kr, KEEPER_KINDS)
    }
  }

  // ── A STALKER IN THE KILLING COUNTRY (survive) ────────────────────────────────
  // The same deadly season that the party is enduring drives a starving predator out of the wild to
  // hunt them as prey — turning a passive endurance trek into active danger. Flag a real wilds Foe
  // (preferring one in the home region) `stalker` + high threat so the "the wild has teeth" beat can
  // MATCH it; probabilistic, so only some crossings are hunted. Grounded on a real foe, never invented.
  if (anchors.pattern === 'survive' && chance(pr, dramaP(ctl, 0.45, 'twistMonster'))) {
    const homeRegion = w.locations.find((l) => l.id === anchors.homeId)?.region
    const wildFoe = (region?: string) =>
      w.actors.find((a) => {
        if (a.kind !== 'foe') return false
        const l = w.locations.find((x) => x.id === a.at)
        return l && WILD_KIND_SET.has(l.kind) && (region === undefined || l.region === region)
      })
    const stalker = wildFoe(homeRegion) ?? wildFoe(undefined)
    if (stalker) {
      const n = byId.get(stalker.id) as (GNode & { props: Record<string, unknown> }) | undefined
      if (n) {
        n.props.stalker = true
        n.props.threat = 'high'
      }
    }
  }

  // ── A SOURCE WITH TEETH (combat-kind investigation) ───────────────────────────
  // When the investigation's "wrong" is a beast/blight rather than a culprit, a real wilds foe was
  // bound as its SOURCE. Flag that foe `role:source` + high threat so the confront-the-source branch
  // can MATCH it, and flag the scene `combatSource` so the person-mystery beats (weigh suspects /
  // accuse) gate OFF — you don't put a man on trial for what a monster did. (The investigate core
  // still mints its abstract culprit; the combatSource NAC simply suppresses the human accusation,
  // and the source branch carries the reckoning — combat WITHOUT restructuring the core.)
  if (anchors.sourceFoeId) {
    const foe = byId.get(anchors.sourceFoeId) as (GNode & { props: Record<string, unknown> }) | undefined
    if (foe) {
      foe.props['role:source'] = true
      foe.props.threat = 'high'
      foe.props.lurkingSource = true
    }
    const sceneNode = anchors.homeId
      ? (byId.get(anchors.homeId) as (GNode & { props: Record<string, unknown> }) | undefined)
      : undefined
    if (sceneNode) sceneNode.props.combatSource = true
  }

  // ── A RIVAL ON THE SAME TRAIL ─────────────────────────────────────────────────
  // For a prize-hunt, a freelance PEER is sometimes after the same objective for a reason of their own —
  // not a faction operative, not a menaced bystander, an independent competitor. Flag a capable unattached
  // NPC `rivalSeeker` + `rivalReason` + `rivalRep`; an `rl-the-rival` branch lets you outpace them, throw in
  // together, or sell them your claim for a cut (a grey ending). Dedicated stream, rare; scaled by `drama`.
  if (RIVAL_PATTERNS.has(anchors.pattern ?? '') && anchors.targetId) {
    const ph = [...(anchors.pattern ?? '')].reduce((a, c) => a + c.charCodeAt(0), 0)
    const rz = rng((w.seed * 2891336453 + ph * 193 + 29) >>> 0)
    const pool = w.actors.filter(
      (a) =>
        a.kind === 'npc' &&
        a.station !== 'patron' &&
        !a.menacedBy &&
        !a.id.startsWith('folk') &&
        a.id !== anchors.giverId &&
        a.id !== anchors.targetId,
    )
    if (pool.length && chance(rz, dramaP(ctl, 0.16, 'twistVillainy'))) {
      const rival = byId.get(pick(rz, pool).id) as (GNode & { props: Record<string, unknown> }) | undefined
      if (rival) {
        rival.props.rivalSeeker = true
        rival.props.rivalReason = pick(rz, RIVAL_REASONS)
        rival.props.rivalRep = pick(rz, RIVAL_REPS)
      }
    }
  }

  // ── THE ONE WHO CAME BEFORE ───────────────────────────────────────────────────
  // A dangerous target-place sometimes already CLAIMED a predecessor — another hand tried this very thing and
  // failed. Flag the target's LOCATION `priorAttempt` + a named `priorName`, the manner of their failure
  // (`priorFate`), and what they left behind (`priorSign`); a `pd-the-one-before` branch lets you read the
  // signs (go in forewarned), take up their cause (finish it and give them a grave), or heed the warning and
  // turn back. Recontextualises the quest — you are not the first. Dedicated stream, rare; scaled by `drama`.
  if (PRIOR_PATTERNS.has(anchors.pattern ?? '')) {
    const tloc = targetLocationOf(w, anchors.targetId)
    const placeNode = tloc ? (byId.get(tloc) as (GNode & { props: Record<string, unknown> }) | undefined) : undefined
    const ph = [...(anchors.pattern ?? '')].reduce((a, c) => a + c.charCodeAt(0), 0)
    const cz = rng((w.seed * 3636507169 + ph * 211 + 41) >>> 0)
    if (
      placeNode &&
      PRIOR_PLACE_KINDS.has(String(placeNode.props.kind)) &&
      chance(cz, dramaP(ctl, 0.15, 'twistPlace'))
    ) {
      placeNode.props.priorAttempt = true
      placeNode.props.priorName = pick(cz, WORKER_NAMES)
      placeNode.props.priorFate = pick(cz, PRIOR_FATES)
      placeNode.props.priorSign = pick(cz, PRIOR_SIGNS)
    }
  }
  return g
}

/** Quest patterns that END by returning an item to the commissioning patron — the only ones a
 *  hand-over betrayal makes sense for. */
const RETURN_TO_PATRON = new Set(['fetch', 'heist'])
/** PRIZE-HUNT patterns where a freelance RIVAL may be after the same objective (rl-the-rival). */
const RIVAL_PATTERNS = new Set(['fetch', 'heist', 'slay', 'hunt', 'explore'])
/** Patterns whose dangerous target-place may have claimed a PREDECESSOR (pd-the-one-before). */
const PRIOR_PATTERNS = new Set(['slay', 'hunt', 'fetch', 'heist', 'explore', 'rescue'])
/** Place KINDS deadly enough that a previous hand plausibly died trying — never a safe settlement. */
const PRIOR_PLACE_KINDS = new Set([
  'cave',
  'cavern',
  'warren',
  'crypt',
  'lair',
  'ruin',
  'hidden',
  'dungeon',
  'mine',
  'barrow',
  'prison',
])
/** The journey archetypes where a COMPANION may be recruited (so a planted agent can travel with you).
 *  Mirrors the cp-* / tc-the-turn registry affinity. */
const COMPANION_PATTERNS = new Set(['rescue', 'fetch', 'slay', 'hunt', 'explore', 'escape', 'escort', 'survive'])

/** Below this player↔patron standing, the patron turns on the party at the hand-over (the betrayal
 *  denouement). Rolled standing means only the low-standing tail of quests is primed — betrayal is a
 *  probabilistic surprise, not a fixture. */
const BETRAY_STANDING_THRESHOLD = 33
/** At/above this luck a player is "fortunate" enough to (sometimes) roll a beneficial encounter. */
const LUCK_BOON_THRESHOLD = 70

// ---- quest binding: pick a coherent quest premise FROM a generated world --------
export interface QuestBinding {
  giver: string
  home: string
  target: string
  /** World node ids (`wid`s) of the selected giver / home / target, so the spine axiom
   *  can MATCH the real world node and stamp the quest role onto it. `undefined` where
   *  the entity is genuinely NEW fiction (the unknown investigate culprit; the ad-hoc
   *  escape/survive giver) — there the axiom MINTS it by name as before. */
  giverId?: string
  homeId?: string
  targetId?: string
  /** World location id the JOURNEY ends at, when that differs from the quest target —
   *  e.g. an escort delivers the charge (the target) TO a destination location. When
   *  unset the route runs home → the target's own location. */
  routeDestId?: string
  /** Where the quest is paid off / wrapped up. `origin` (default) → the party returns
   *  home and reports to the giver; `destination` → paid at the journey's end (set when
   *  the commissioner travels with the party, e.g. a self-commissioned escort). */
  rewardAt?: 'origin' | 'destination'
  objective: string
  /** A free-form theme tag stamped on the target (e.g. a provision craft-theme: 'food' / 'weapon'). */
  theme?: string
  /** Extra role flags to stamp on the target, so a theme-specific layer can MATCH the right chain
   *  (e.g. a provision craft-theme role `craft-weapon` selecting the smithing chain). */
  targetRoles?: string[]
  goals: { climax: string; denouement: string }
  /** A relationship between the target/antagonist and the giver to SEED into the quest
   *  (so a twist like villain-is-loved can MATCH it instead of inventing a stranger). `note` carries
   *  the remembered moment behind the tie (a shared past), surfaced when the twist lands. */
  bond?: { kind: RelKind; score: number; note?: string }
  /** How the target location is sealed and the world's actual ways to open it — so a
   *  "breach the locked way" branch's options ARE the acquisition methods the world
   *  offers (a key, a knower to interrogate, a document to read, an omen to divine). */
  access?: { state: Access; key?: string; knower?: string; document?: string; divinable?: boolean }
  /** A rival faction that covets an item target — seeded so pt-rival-beat-you can MATCH
   *  it (the rival reached the prize first) instead of inventing one. */
  rival?: string
  /** A latent hidden truth about the situation (the party's own earlier act caused it,
   *  or the "threat" was misread) — seeded so the matching falling twist SURFACES it. */
  consequence?: { kind: 'self-caused' | 'misread' }
  /** Whether GOING LOUD is a viable option for a stealth job (heist): rolled per quest.
   *  When true the climax offers a force option (with a pursuit complication) alongside
   *  stealth; when false it is a stealth-ONLY mission where blowing the approach means
   *  getting caught. Seeds a `Prerequisite{role:'loud-allowed'}` the loud climax requires. */
  loudAllowed?: boolean
  /** A rival COLLECTOR who ALSO covets the (contested) item target — present only when two
   *  patrons covet the same relic. Seeds an `NPC{role:'collector'}` the double-cross option
   *  sells to instead of the patron who hired you (with a negotiate-the-price branch). */
  collector?: { name: string; faction?: string }
  /** Why an escort was commissioned, when it springs from a relational want: `protect` a loved
   *  one (a patron's ward), or `explore` (the charge is a curious soul who seeks a sealed place
   *  and is escorted there to study it). Undefined for an ad-hoc escort. */
  escortReason?: 'protect' | 'explore'
  /** A COMBAT-KIND investigation: the wrong has no culprit to accuse but a real wilds Foe (`foeId`)
   *  as its SOURCE. Threaded to questWorldStart so it flags the foe `role:source` (+ high threat) and
   *  the scene `combatSource` — gating the person-mystery beats off and the confront-the-source branch
   *  on. Undefined for a person whodunit. */
  investigateCombat?: { foeId: string; cause: string }
}

/**
 * Derive a quest premise for `pattern` from the world generated at `seed`: select a
 * giver, a home, and a target appropriate to the archetype, and (for foe targets)
 * PREFER a foe the world already bound kin/beloved to a giver — so the quest reifies
 * against real world facts, and a tragic-villain twist has something to match.
 */
/** Back-compat wrapper: generate the world at `seed` and bind a quest premise for
 *  `pattern`. Prefer `bindQuest(world, pattern)` when you also need the world graph
 *  (so the SAME world instance backs both the binding and the start substrate). */
export function worldBinding(pattern: string, seed: number): QuestBinding {
  return bindQuest(generateWorld(seed), pattern)
}

// charges a negotiate ADJUDICATION weighs (clean noun-phrases, so "charges X with «crime»" reads).
const NEGOTIATE_CRIMES = [
  'a killing they swear was not murder but a fair fight',
  'the theft of a season’s harvest-tithe',
  'breaking a sworn contract and ruining a rival',
  'burning a neighbour’s barn in a boundary feud',
  'passing the marshes’ secrets to a hostile bloc',
  'a debt unpaid that beggared a whole household',
]
// jobs that mark a NEGOTIATE secure-goods MERCHANT — someone whose seized wares you treat to recover.
const MERCHANT_JOBS = new Set([
  'merchant',
  'trader',
  'factor',
  'banker',
  'moneylender',
  'harbourmaster',
  'dockmaster',
  'caravan-master',
])
// what an INVESTIGATE quest is ABOUT — varied subjects beyond "the killings". All resolve to a CULPRIT
// the player unmasks with proof (the whodunit structure), so each carries `subject` (the wrong) +
// `expose` (what exposing the culprit means) + a `cause` noun for the climax/denouement.
const INVESTIGATE_KINDS: ReadonlyArray<{ subject: (scene: string) => string; cause: string }> = [
  { subject: (s) => `who is behind the killings at ${s}`, cause: 'the killings' },
  {
    subject: (s) => `what became of the folk who have vanished from ${s}, and who took them`,
    cause: 'the disappearances',
  },
  { subject: (s) => `who is bleeding ${s} dry with theft, and where the stolen goods have gone`, cause: 'the thefts' },
  { subject: (s) => `who has been sabotaging the works at ${s}, and on whose orders`, cause: 'the sabotage' },
  { subject: (s) => `who set the fire that gutted ${s}, and whether it was an accident or murder`, cause: 'the fire' },
  { subject: (s) => `who has been passing ${s}'s secrets to a hostile bloc`, cause: 'the betrayal' },
]
// dangerous open-country location kinds — where a beast/blight SOURCE can plausibly den (module-level so
// bindQuest can find a wilds foe to ground a combat-kind investigation on).
const WILD_KIND_SET = new Set(['wilds', 'ruin', 'mire', 'drowned', 'wood', 'wastes', 'marsh', 'swamp', 'crossing'])
// COMBAT-KIND investigations — the wrong has no culprit to accuse but a SOURCE with teeth: a beast or a
// blight out of the wilds. The mystery is the SAME (find what is behind it) but the reckoning is a
// confrontation, not an accusation. `subject(scene, lair)` grounds it on the real place the source lurks;
// `cause` is the noun the climax/denouement use. Picked only when a real wilds foe exists to BE the source.
const COMBAT_INVESTIGATE_KINDS: ReadonlyArray<{ subject: (scene: string, lair: string) => string; cause: string }> = [
  {
    subject: (s, l) => `what has been killing those who stray near ${s} — something is denning in ${l}`,
    cause: 'the killings',
  },
  {
    subject: (s, l) => `what is dragging folk into the dark around ${s}, and what lairs in ${l}`,
    cause: 'the vanishings',
  },
  {
    subject: (s, l) => `what unnatural blight is creeping out of ${l} to wither ${s}`,
    cause: 'the blight',
  },
  {
    subject: (s, l) => `what manner of thing has been savaging the herds of ${s} by night, out of ${l}`,
    cause: 'the maulings',
  },
]

export function bindQuest(w: World, pattern: string): QuestBinding {
  const r = rng((w.seed * 2654435761) >>> 0) // independent selection stream
  const npcs = w.actors.filter((a) => a.kind === 'npc')
  const patrons = npcs.filter((a) => a.station === 'patron') // give quests
  const commoners = npcs.filter((a) => a.station === 'commoner') // the folk a quest is ABOUT
  const foes = w.actors.filter((a) => a.kind === 'foe')
  const relics = w.items.filter((i) => i.kind === 'relic')
  const nameOf = (id: string) =>
    w.actors.find((a) => a.id === id)?.name ??
    w.locations.find((l) => l.id === id)?.name ??
    w.items.find((it) => it.id === id)?.name ??
    id
  const at = (a: WActor) => nameOf(a.at)
  const byId = (id: string) => w.actors.find((a) => a.id === id)!
  const loc = (kinds: string[]) =>
    pick(
      r,
      w.locations.filter((l) => kinds.includes(l.kind)),
    )
  const other = (pool: WActor[], not: string) => pool.filter((n) => n.id !== not)
  // the world's actual ways to open a sealed location (its access token + acquisition)
  const accessFor = (l: WLocation): QuestBinding['access'] => {
    const a: QuestBinding['access'] = { state: l.access }
    if (l.access !== 'locked') return a // hidden/guarded: just find/talk the way in
    const tok = w.items.find((it) => it.opens === l.id)
    if (!tok) return a
    if (tok.kind === 'key') {
      a.key = tok.name
      return a
    }
    for (const acq of tok.acquire ?? []) {
      if (acq.via === 'interrogate' && acq.from) a.knower = nameOf(acq.from)
      else if (acq.via === 'read' && acq.from) a.document = nameOf(acq.from)
      else if (acq.via === 'divine') a.divinable = true
    }
    return a
  }

  // a foe bound to a giver-NPC by a personal TIE — the tragic antagonist (kin / a former love / the
  // mentor / a war-comrade / an oathmate / the one who once saved them).
  const TRAGIC_KINDS = new Set<RelKind>(['kin', 'beloved', 'mentor', 'comrade', 'oathmate', 'savior'])
  const tr = w.relationships.find(
    (rel) =>
      TRAGIC_KINDS.has(rel.kind) &&
      ((foes.some((f) => f.id === rel.from) && npcs.some((n) => n.id === rel.to)) ||
        (foes.some((f) => f.id === rel.to) && npcs.some((n) => n.id === rel.from))),
  )
  const trFoe = tr ? byId(foes.some((f) => f.id === tr.from) ? tr.from : tr.to) : undefined
  const trGiver = tr ? byId(npcs.some((n) => n.id === tr.from) ? tr.from : tr.to) : undefined
  // a GRUDGE: an aggrieved patron who remembers a wrong a foe did them — a REVENGE premise. The
  // grudge edge (patron -grudge-> foe, carrying the deed as `note`) is preserved by the axiom, so a
  // vengeance beat matches it directly between role:giver and role:target.
  const gr = w.relationships.find(
    (rel) => rel.kind === 'grudge' && patrons.some((p) => p.id === rel.from) && foes.some((f) => f.id === rel.to),
  )
  const grGiver = gr ? byId(gr.from) : undefined
  const grFoe = gr ? byId(gr.to) : undefined
  const giverDefault = pick(r, patrons) // quests are GIVEN by patrons, never commoners
  // INTENT helpers — read the new relational wants (greed/covet, protect, explore).
  const greed = (a: WActor) => a.traits?.greed ?? 50
  const greediest = (pool: WActor[]) =>
    pool.length ? pool.reduce((a, b) => (greed(b) > greed(a) ? b : a)) : giverDefault
  const covetVerb = (a: WActor) => (greed(a) >= 60 ? 'covets' : 'wants')
  // a protective bond: a patron beloved/kin to a commoner (the ward) — the protect-escort/defend motive
  const protectBond = (atPlace?: string) =>
    w.relationships.find(
      (rel) =>
        (rel.kind === 'beloved' || rel.kind === 'kin') &&
        patrons.some((p) => p.id === rel.from) &&
        commoners.some((c) => c.id === rel.to && (!atPlace || c.at === atPlace)),
    )
  // a rival faction (covets an item target) + a latent hidden truth — seeded so the
  // matching falling twists MATCH real facts rather than inventing them.
  const rivalName = pick(
    r,
    w.factions.filter((f) => f.id !== giverDefault.faction),
  ).name
  const consequence = { kind: (chance(r, 0.5) ? 'self-caused' : 'misread') as 'self-caused' | 'misread' }

  switch (pattern) {
    case 'slay':
    case 'hunt': {
      // Preference order: a REVENGE grudge (aggrieved patron vs the foe who wronged them) → a foe
      // someone DEPENDS ON (the "monster" is really their protector → a dilemma) → a tragic kin/beloved
      // bond (villain-is-loved) → a plain hunt. Each reframes the hunt into something with real stakes.
      const depFoe = foes.find((f) => w.dependencies.some((d) => d.on === f.id))
      const foe = grFoe ?? depFoe ?? trFoe ?? pick(r, foes)
      const giver = grFoe ? grGiver! : trFoe ? trGiver! : pick(r, patrons)
      const bond = grFoe
        ? { kind: 'grudge' as RelKind, score: gr!.score }
        : trFoe && foe.id === trFoe.id
          ? { kind: tr!.kind, score: tr!.score, ...(tr!.note ? { note: tr!.note } : {}) }
          : undefined
      const wrong = grFoe ? gr!.note : undefined
      const t = foe.name
      const g = giver.name
      return pattern === 'slay'
        ? {
            giver: g,
            giverId: giver.id,
            home: at(giver),
            homeId: giver.at,
            target: t,
            targetId: foe.id,
            objective: wrong
              ? `avenge ${g}: ${t} ${wrong} — hunt them down and make them answer for it`
              : `hunt down and slay ${t}`,
            goals: {
              climax: wrong ? `bring ${t} to a reckoning for the wrong they did` : `bring down ${t}`,
              denouement: wrong
                ? `carry word back to ${g} that the wrong is repaid`
                : `carry word of ${t}’s fall back to ${g}`,
            },
            bond,
            consequence,
          }
        : {
            giver: g,
            giverId: giver.id,
            home: at(giver),
            homeId: giver.at,
            target: t,
            targetId: foe.id,
            objective: wrong
              ? `avenge ${g}: track down ${t}, who ${wrong}, and bring them to a reckoning`
              : `track ${t} through the wilds and bring it down`,
            goals: {
              climax: wrong ? `run ${t} to ground and settle the old wrong` : `run down and take ${t}`,
              denouement: wrong
                ? `carry word back to ${g} that the debt of blood is paid`
                : `carry ${t}’s trophy back to ${g}`,
            },
            bond,
            consequence,
          }
    }
    case 'rescue': {
      const captive = pick(r, commoners)
      const giver = pick(r, patrons) // giver (patron) ≠ captive (commoner)
      return {
        giver: giver.name,
        giverId: giver.id,
        home: at(giver),
        homeId: giver.at,
        target: captive.name,
        targetId: captive.id,
        objective: `free ${captive.name} from their captors and bring them home to ${at(giver)}`,
        goals: {
          climax: `free ${captive.name} from the camp where they are held`,
          denouement: `bring ${captive.name} safely back to ${at(giver)}`,
        },
      }
    }
    case 'escort': {
      // EXPLORE-escort: a curious soul who SEEKS a sealed place hires you to take them there and
      // keep them alive while they study it — reason enough for an escort (giver === the charge).
      const seek = w.seekings.find((s) => npcs.some((n) => n.id === s.who))
      if (seek) {
        const scholar = byId(seek.who)
        const place = w.locations.find((l) => l.id === seek.place)!
        return {
          giver: scholar.name,
          giverId: scholar.id,
          home: at(scholar),
          homeId: scholar.at,
          target: scholar.name,
          targetId: scholar.id,
          routeDestId: place.id,
          rewardAt: 'destination',
          escortReason: 'explore',
          objective: `escort ${scholar.name} to ${place.name} and guard them while they search it for what they seek`,
          goals: {
            climax: `bring ${scholar.name} through the last danger to ${place.name}`,
            denouement: `see ${scholar.name} safely into ${place.name} to study what lies within`,
          },
        }
      }
      // PROTECT-escort: a patron who LOVES a commoner sends you to see their ward safe — a
      // relational motive (a parent over a child) the world actually seeded.
      const prot = protectBond()
      if (prot) {
        const patron = byId(prot.from)
        const ward = byId(prot.to)
        const tie = prot.kind === 'kin' ? 'own kin' : 'beloved'
        const destPool = w.locations.filter((l) => ['keep', 'town', 'village'].includes(l.kind) && l.id !== ward.at)
        const dest = pick(r, destPool.length ? destPool : w.locations.filter((l) => l.id !== ward.at))
        return {
          giver: patron.name,
          giverId: patron.id,
          home: at(ward),
          homeId: ward.at,
          target: ward.name,
          targetId: ward.id,
          routeDestId: dest.id,
          rewardAt: 'origin',
          escortReason: 'protect',
          bond: { kind: prot.kind, score: prot.score },
          objective: `see ${ward.name}, ${patron.name}’s ${tie}, safely to ${dest.name}`,
          goals: {
            climax: `bring ${ward.name} through the last danger`,
            denouement: `deliver ${ward.name} safe to ${dest.name} and word to ${patron.name}`,
          },
        }
      }
      const charge = pick(r, commoners)
      // the delivery destination is a real, DIFFERENT place — the journey runs the charge's
      // home → there, so `routeDestId` carries the escort road (the target is the charge).
      const destPool = w.locations.filter((l) => ['keep', 'town', 'village'].includes(l.kind) && l.id !== charge.at)
      const dest = pick(r, destPool.length ? destPool : w.locations.filter((l) => l.id !== charge.at))
      const base = {
        home: at(charge),
        homeId: charge.at,
        target: charge.name,
        targetId: charge.id,
        routeDestId: dest.id,
        objective: `see ${charge.name} safely to ${dest.name}`,
        goals: {
          climax: `bring ${charge.name} through the last danger`,
          denouement: `deliver ${charge.name} safe to ${dest.name}`,
        },
      }
      // WHO commissioned the escort decides where the payoff lands. Self-commissioned
      // (the charge hired you, travels with you): they pay on arrival at the destination
      // (giver === the charge). On behalf of a third party: you return to the originating
      // location and report to the patron who sent you.
      if (chance(r, 0.5)) return { ...base, giver: charge.name, giverId: charge.id, rewardAt: 'destination' }
      const giver = pick(r, patrons)
      return { ...base, giver: giver.name, giverId: giver.id, rewardAt: 'origin' }
    }
    case 'provision': {
      // A patron needs something MADE or GATHERED. The product is new fiction the axiom mints
      // (targetId undefined); a `craft-<theme>` role flag on it selects which production chain runs
      // (see provision-chain.ts), and the chain stamps it role:'product' once finished, unlocking
      // the deliver-climax. The theme varies the whole job — bake bread, smith a blade, brew a
      // draught, or fill a shopping list — so provision is not always the same grain run.
      const giver = pick(r, patrons)
      const themes = [
        {
          theme: 'food',
          product: `bread for ${at(giver)}’s stores`,
          objective: `fill ${giver.name}’s stores: harvest grain, mill it to flour, bake the bread, and deliver it`,
          climax: `hand the finished bread to ${giver.name}`,
        },
        {
          theme: 'weapon',
          product: `a new blade forged for ${giver.name}`,
          objective: `arm ${giver.name}: mine the ore, smelt it to ingots, smith the blade, and deliver it`,
          climax: `put the finished blade in ${giver.name}’s hand`,
        },
        {
          theme: 'potion',
          product: `a healing draught for ${giver.name}`,
          objective: `supply ${giver.name}: gather the herbs, distil the essence, brew the draught, and deliver it`,
          climax: `hand the finished draught to ${giver.name}`,
        },
        {
          theme: 'list',
          product: `${giver.name}’s provisions order`,
          objective: `fill ${giver.name}’s order: bring in two of a meat and two of a plant, and deliver them`,
          climax: `hand ${giver.name} their filled order`,
        },
      ]
      const t = pick(r, themes)
      return {
        giver: giver.name,
        giverId: giver.id,
        home: at(giver),
        homeId: giver.at,
        target: t.product,
        targetId: undefined,
        theme: t.theme,
        targetRoles: [`craft-${t.theme}`],
        objective: t.objective,
        goals: { climax: t.climax, denouement: `see ${giver.name}’s order filled` },
      }
    }
    case 'negotiate': {
      // A negotiation is no longer ONLY a peace between warring blocs — it takes the SHAPE the world
      // offers: mediating a rift between kin, sitting as arbiter over a crime, treating to win a
      // merchant's seized goods back from a hostile bloc, or (the high-stakes fallback) brokering a
      // peace. Each binds a real giver + a real `counterpart` (the party you must win round — what the
      // ng-* beats engage); the type is chosen at random among those the world can ground.
      const factionName = (f?: string) => w.factions.find((x) => x.id === f)?.name ?? 'their faction'
      const isLiveNpc = (id: string) => {
        const a = w.actors.find((x) => x.id === id)
        return !!a && a.kind === 'npc' && !(a as { dead?: boolean }).dead
      }
      const npcRel = (kinds: string[]) =>
        w.relationships.find((rel) => kinds.includes(rel.kind) && isLiveNpc(rel.from) && isLiveNpc(rel.to))
      const candidates: Array<() => QuestBinding> = []

      // FAMILY DISPUTE — two souls bound by kin/love, now estranged; you mediate the rift.
      const kinR = npcRel(['kin', 'beloved'])
      if (kinR) {
        candidates.push(() => {
          const a = byId(kinR.from)
          const b = byId(kinR.to)
          const giver = other(patrons, a.id).find((p) => p.id !== b.id) ?? a
          const tie = kinR.kind === 'beloved' ? 'once dear to each other' : 'kin'
          return {
            giver: giver.name,
            giverId: giver.id,
            home: at(giver),
            homeId: giver.at,
            target: b.name,
            targetId: b.id,
            objective: `mediate the bitter rift between ${a.name} and ${b.name} — ${tie}, now set against each other — before it tears them, and all who depend on them, apart`,
            goals: {
              climax: `bring ${b.name} to set the quarrel with ${a.name} aside`,
              denouement: `see the rift between ${a.name} and ${b.name} mended, the household whole again`,
            },
          }
        })
      }
      // ADJUDICATE — an accuser charges another with a crime; a patron names you arbiter to judge it.
      const feudR = npcRel(['rival', 'grudge', 'owes'])
      if (feudR) {
        candidates.push(() => {
          const accuser = byId(feudR.from)
          const accused = byId(feudR.to)
          const crime = pick(r, NEGOTIATE_CRIMES)
          const giver = other(patrons, accuser.id).find((p) => p.id !== accused.id) ?? accuser
          return {
            giver: giver.name,
            giverId: giver.id,
            home: at(giver),
            homeId: giver.at,
            target: accused.name,
            targetId: accused.id,
            objective: `sit as arbiter over ${accused.name}, whom ${accuser.name} charges with ${crime} — hear both sides, weigh the truth, and hand down a judgment that will hold`,
            goals: {
              climax: `render a binding judgment in the case of ${accused.name}`,
              denouement: `see your judgment on ${accused.name} accepted by accuser and accused alike`,
            },
          }
        })
      }
      // SECURE GOODS — a merchant's wares are seized by a bloc not their own; treat for their return.
      const merchant = commoners.find((c) => MERCHANT_JOBS.has(c.job ?? ''))
      const holder = merchant
        ? (patrons.find((p) => p.faction !== merchant.faction) ?? other(patrons, merchant.id)[0])
        : undefined
      if (merchant && holder) {
        candidates.push(() => {
          const giver = patrons.find((p) => p.id !== holder.id && p.id !== merchant.id) ?? merchant
          return {
            giver: giver.name,
            giverId: giver.id,
            home: at(giver),
            homeId: giver.at,
            target: holder.name,
            targetId: holder.id,
            objective: `win back ${merchant.name}'s seized goods from ${factionName(holder.faction)} — get ${holder.name} to give them up by treaty, ransom, or guile`,
            goals: {
              climax: `get ${holder.name} to release ${merchant.name}'s goods`,
              denouement: `see ${merchant.name}'s goods returned and the matter settled without blood`,
            },
          }
        })
      }
      // PEACE (always available) — broker terms between two blocs, ideally ones at war.
      candidates.push(() => {
        const giver = pick(r, patrons)
        const atWar = (f1?: string, f2?: string) =>
          !!f1 && !!f2 && HOSTILE.some(([x, y]) => (x === f1 && y === f2) || (y === f1 && x === f2))
        const warPool = other(
          patrons.filter((p) => atWar(p.faction, giver.faction)),
          giver.id,
        )
        const diffPool = other(
          patrons.filter((p) => p.faction !== giver.faction),
          giver.id,
        )
        const counter = pick(r, warPool.length ? warPool : diffPool.length ? diffPool : other(patrons, giver.id))
        const war = atWar(counter.faction, giver.faction)
        const gF = factionName(giver.faction)
        const cF = factionName(counter.faction)
        return {
          giver: giver.name,
          giverId: giver.id,
          home: at(giver),
          homeId: giver.at,
          target: counter.name,
          targetId: counter.id,
          objective: war
            ? `broker a peace between ${gF} and ${cF}: bring ${counter.name} to terms before the war consumes them both`
            : `broker an accord with ${counter.name}`,
          goals: {
            climax: war ? `win ${counter.name} to a peace` : `win ${counter.name} to terms`,
            denouement: war
              ? `see the peace between ${gF} and ${cF} sealed`
              : `see the accord with ${counter.name} sealed`,
          },
        }
      })
      return pick(r, candidates)()
    }
    case 'investigate': {
      const giver = pick(r, patrons)
      const scene = at(giver)
      // A COMBAT-KIND investigation (a beast/blight with a SOURCE, not a culprit) is possible only when
      // the world actually holds a wilds foe to BE that source — so the escalation-to-confrontation is
      // grounded, never invented. Roll it ~40% of the time when such a foe exists; otherwise it is a
      // person-whodunit. The source foe is a roamer denning in dangerous open country.
      const wildFoes = foes.filter((f) => {
        const l = w.locations.find((x) => x.id === f.at)
        return l && WILD_KIND_SET.has(l.kind)
      })
      if (wildFoes.length && chance(r, 0.4)) {
        const source = pick(r, wildFoes)
        const lair = nameOf(source.at)
        const kind = pick(r, COMBAT_INVESTIGATE_KINDS)
        return {
          giver: giver.name,
          giverId: giver.id,
          home: scene,
          homeId: giver.at,
          target: 'the source',
          objective: `uncover ${kind.subject(scene, lair)} — then put a stop to it at its source`,
          goals: {
            climax: `find what is behind ${kind.cause} and put it down`,
            denouement: `${scene} is rid of ${kind.cause}`,
          },
          investigateCombat: { foeId: source.id, cause: kind.cause },
        }
      }
      // The SUBJECT varies — not only "the killings", but disappearances, theft, sabotage, arson, a
      // leak to a hostile bloc. All resolve to a CULPRIT the player unmasks with proof (so the mystery
      // structure — weigh suspects, then accuse — fits every one). The culprit is UNKNOWN at quest
      // start (no world node to match), so targetId is undefined and the axiom mints it.
      const kind = pick(r, INVESTIGATE_KINDS)
      return {
        giver: giver.name,
        giverId: giver.id,
        home: scene,
        homeId: giver.at,
        target: 'the culprit',
        objective: `uncover ${kind.subject(scene)}, and expose them with proof that will hold`,
        goals: {
          climax: 'expose the culprit with hard proof',
          denouement: `see the culprit answer for ${kind.cause} at ${scene}`,
        },
      }
    }
    case 'fetch':
    case 'heist':
    case 'compete': {
      // GREED-DRIVEN intent: a patron who actually COVETS a relic is the natural commissioner —
      // their greed is the real motive. Prefer the greediest coveter; the target is the relic
      // they covet. A relic TWO patrons covet is contested → seed the rival collector (a
      // double-cross). With no coveting in this world, the greediest patron wants a random relic.
      const coveters = w.covetings.filter(
        (c) => patrons.some((p) => p.id === c.who) && relics.some((rl) => rl.id === c.item),
      )
      let giver: WActor,
        relic: WItem | { name: string },
        relicId: string | undefined,
        collector: QuestBinding['collector']
      if (coveters.length) {
        const chosen = coveters.reduce((a, b) => (greed(byId(b.who)) > greed(byId(a.who)) ? b : a))
        giver = byId(chosen.who)
        relic = relics.find((rl) => rl.id === chosen.item)!
        relicId = (relic as WItem).id
        const rivalCovet = coveters.find((c) => c.item === chosen.item && c.who !== chosen.who)
        if (rivalCovet) {
          const rc = byId(rivalCovet.who)
          collector = { name: rc.name, faction: w.factions.find((f) => f.id === rc.faction)?.name }
        }
      } else {
        giver = greediest(patrons)
        relic = relics.length ? pick(r, relics) : { name: 'the sought relic' }
        relicId = relics.length ? (relic as WItem).id : undefined
      }
      // KEEP HEIST AND FETCH DISTINCT by what they target. A VAULT prize (a relic kept in a secured
      // strongroom) is heist material — cracking that vault IS the quest. A fetch is a plain retrieval
      // of something lying out in the world, so it steers AWAY from vault prizes.
      const vaultIds = new Set(
        relics.filter((rl) => rl.at && w.locations.find((l) => l.id === rl.at)?.vault).map((rl) => rl.id),
      )
      if (pattern === 'heist' && vaultIds.size && !(relicId && vaultIds.has(relicId))) {
        const vp = relics.find((rl) => vaultIds.has(rl.id))!
        relic = vp
        relicId = vp.id
      } else if (pattern === 'fetch' && relicId && vaultIds.has(relicId)) {
        const plain = relics.filter((rl) => !vaultIds.has(rl.id))
        if (plain.length) {
          relic = pick(r, plain)
          relicId = (relic as WItem).id
        }
      }
      const t = relic.name
      const g = giver.name
      const v = covetVerb(giver)
      if (pattern === 'fetch')
        return {
          giver: g,
          giverId: giver.id,
          home: at(giver),
          homeId: giver.at,
          target: t,
          targetId: relicId,
          objective: `recover ${t}, which ${g} ${v}, and return it to them`,
          goals: { climax: `lay hands on ${t}`, denouement: `return ${t} to ${g}` },
          rival: rivalName,
          collector,
        }
      if (pattern === 'heist')
        return {
          giver: g,
          giverId: giver.id,
          home: at(giver),
          homeId: giver.at,
          target: t,
          targetId: relicId,
          objective: `steal ${t}, which ${g} ${v}, and get clear`,
          goals: { climax: `lift ${t} from where it is kept`, denouement: `slip ${t} to ${g} and vanish` },
          rival: rivalName,
          loudAllowed: chance(r, 0.5),
          collector,
        }
      return {
        giver: g,
        giverId: giver.id,
        home: at(giver),
        homeId: giver.at,
        target: t,
        targetId: relicId,
        objective: `win the contest and take ${t} for ${g}, who ${v} it`,
        goals: { climax: 'win the final contest', denouement: `claim ${t}` },
        rival: rivalName,
        collector,
      }
    }
    case 'defend': {
      const place = loc(['keep', 'town', 'village'])
      // If a patron LOVES a commoner who lives at this place, THEY commission the defence — to
      // keep their ward safe, a stronger relational motive than a bare "hold the walls".
      const prot = protectBond(place.id)
      if (prot) {
        const giver = byId(prot.from)
        const ward = byId(prot.to)
        const tie = prot.kind === 'kin' ? 'own kin' : 'beloved'
        return {
          giver: giver.name,
          giverId: giver.id,
          home: place.name,
          target: place.name,
          targetId: place.id,
          escortReason: 'protect',
          bond: { kind: prot.kind, score: prot.score },
          objective: `hold ${place.name} through the coming assault and keep ${ward.name}, ${giver.name}’s ${tie}, safe`,
          goals: {
            climax: `throw back the assault on ${place.name}`,
            denouement: `secure ${place.name} and ${ward.name} once the attackers break`,
          },
          consequence,
        }
      }
      const giver =
        pick(
          r,
          patrons.filter((p) => p.at === place.id),
        ) ?? giverDefault
      // home and target are the SAME place; the axiom matches it as the protected target
      // and mints a distinct role:home staging node (one world node can't fill two roles).
      return {
        giver: giver.name,
        giverId: giver.id,
        home: place.name,
        target: place.name,
        targetId: place.id,
        objective: `hold ${place.name} through the coming assault`,
        goals: {
          climax: `throw back the assault on ${place.name}`,
          denouement: `secure ${place.name} once the attackers break`,
        },
        consequence,
      }
    }
    case 'escape': {
      const cell = loc(['prison', 'keep'])
      const exit = pick(
        r,
        w.locations.filter((l) => l.access === 'open'),
      )
      // the giver is a fellow prisoner (not a world patron) → minted; home/target are real places.
      return {
        giver: 'a fellow prisoner',
        home: cell.name,
        homeId: cell.id,
        target: exit.name,
        targetId: exit.id,
        objective: `break out of ${cell.name} and reach ${exit.name}`,
        goals: {
          climax: `slip past the last gate of ${cell.name}`,
          denouement: `vanish beyond the walls of ${cell.name}`,
        },
      }
    }
    case 'survive': {
      const wilds = loc(['wilds', 'marsh', 'shore'])
      const haven = pick(
        r,
        w.locations.filter((l) => l.kind === 'town' || l.kind === 'village' || l.kind === 'keep'),
      )
      // the giver is a dying caravan guide (not a world patron) → minted; home/target are real places.
      // the THREAT is concrete: the wilds carry a specific peril (a storm / killing cold / flood),
      // named in the objective and climax goal so "survive" has something to survive.
      const threat = wilds.peril ?? 'the killing country'
      return {
        giver: 'a dying caravan guide',
        home: wilds.name,
        homeId: wilds.id,
        target: haven.name,
        targetId: haven.id,
        objective: `survive ${wilds.name} — ${threat} — and reach ${haven.name}`,
        goals: {
          climax: `outlast ${threat} long enough to reach ${haven.name}`,
          denouement: `come through ${wilds.name} and live to tell it`,
        },
      }
    }
    case 'explore': {
      const sealed = w.locations.filter((l) => l.access === 'locked' || l.access === 'hidden')
      // PREFER a place that actually conceals something (a revelation) — the discovery is the point of
      // exploring; a place with a real secret to find makes the climax mean something.
      const withSecret = sealed.filter((l) => l.revelation)
      const unknown = pick(r, withSecret.length ? withSecret : sealed)
      const giver = giverDefault
      return {
        giver: giver.name,
        giverId: giver.id,
        home: at(giver),
        homeId: giver.at,
        target: unknown.name,
        targetId: unknown.id,
        objective: unknown.revelation
          ? `chart a way into ${unknown.name} and uncover what it conceals`
          : `chart a way into ${unknown.name} and return with what lies within`,
        goals: {
          climax: `breach and map ${unknown.name}`,
          denouement: `bring ${unknown.name}’s secrets back to ${giver.name}`,
        },
        access: accessFor(unknown),
      }
    }
    default: {
      const g = giverDefault
      return {
        giver: g.name,
        giverId: g.id,
        home: at(g),
        homeId: g.at,
        target: 'the objective',
        objective: 'see the task through',
        goals: { climax: 'achieve the goal', denouement: 'return and report' },
      }
    }
  }
}

/** A COUNTER-OFFER for a quest: a patron of a RIVAL faction (different from the giver's)
 *  who would pay for the OPPOSITE outcome. Deterministic per (seed, giver), present ~55%
 *  of the time a rival patron exists — so a faction-backed quest can become two-sided (a
 *  counter-start), while ephemeral-giver quests (escape/survive) never get one. Returns
 *  the rival patron + their faction, or undefined when there is no counter to offer. */
export function counterOffer(w: World, giverId?: string): { patron: string; faction: string } | undefined {
  if (!giverId) return undefined
  const giver = w.actors.find((a) => a.id === giverId)
  if (!giver || giver.kind !== 'npc') return undefined
  // An UNALIGNED giver (an independent commissioner, no faction) has no factional rival, so no counter-offer
  // — their quest carries no whose-side betrayal.
  if (!giver.faction) return undefined
  const rivals = w.actors.filter(
    (a) => a.kind === 'npc' && a.station === 'patron' && a.faction !== giver.faction && a.id !== giverId,
  )
  if (!rivals.length) return undefined
  const seedHash = (w.seed >>> 0) * 2654435761 + [...giverId].reduce((s, c) => s + c.charCodeAt(0), 0)
  const r = rng(seedHash >>> 0)
  if (!chance(r, 0.55)) return undefined
  const patron = rivals[Math.floor(r() * rivals.length)]
  return { patron: patron.name, faction: w.factions.find((f) => f.id === patron.faction)?.name ?? patron.faction }
}
