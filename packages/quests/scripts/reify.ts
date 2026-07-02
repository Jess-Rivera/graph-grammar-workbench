import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

// ============================================================================
// reify — turn a generated quest sample graph into a single LINEAR STORY.
//
// Walks the spine (begins/then), inlining gated/branch choices as EITHER/OR
// option sets (with their failure branches) and parallel AND-forks as MEANWHILE
// blocks, converging back on the spine each time. Pure / offline — this is the
// human- and LLM-readable rendering the judge harness (judge-quests.ts) scores.
//
// CRUCIALLY, the linear story is NOT just the chain of step objectives — it also
// surfaces the NODE-LEVEL RELATIONSHIPS each beat acts on, because that is what
// makes a quest legibly coherent. A beat links to world entities via `targets` /
// `involves` / `triggers` / `requires` edges; each such entity is described with
// its quest role, its relationship to the patron (kin/beloved/rival/…, drawn from
// the world `bond` edges), and its MOTIVATION (the world `desire`). So when a
// match-driven beat fires, the story says WHO and WHY — "concede the prize to the
// Saltreach Guild (your rival; wants to corner the trade of the coast)" — not a
// bare "a rival beat you to it". A CAST block up front states the same relations
// once, so the judge can tell a substantive, intriguing story from a generic one.
//
//   pnpm --filter graph-grammar-quests reify          # print every quest
// ============================================================================

interface GNode {
  id: string
  label: string
  props?: Record<string, unknown>
}
interface GEdge {
  source: string
  target: string
  label: string
}
interface Graph {
  nodes: GNode[]
  edges: GEdge[]
}

// How a quest `role` reads in prose (what this entity IS to the party). For NAMED
// world entities the phrase is a qualifier ("Caul the Red (the quarry; …)"); for
// the UNNAMED facts a quest mints (a levy, intel, a clue) the phrase IS the noun
// ("the force you raised"), so every relationship reads as a real story element.
const ROLE_PHRASE: Record<string, string> = {
  // the world-grounded principals
  giver: 'the patron who sent you',
  quarry: 'the quarry',
  prey: 'the quarry',
  captive: 'the captive you came to save',
  charge: 'the one in your charge',
  culprit: 'the culprit',
  counterpart: 'your counterpart',
  protected: 'the place you defend',
  rival: 'your rival',
  'counter-giver': 'a rival faction’s patron',
  'hidden-truth': 'a hidden truth',
  exit: 'the way out',
  haven: 'the safe haven',
  discovery: 'the unknown place',
  home: 'your base',
  'route-end': 'the destination',
  objective: 'the prize',
  prize: 'the prize',
  trophy: 'the prize',
  // foes a goal materialises
  captor: 'the captor',
  guardian: 'the guardian',
  attacker: 'the attackers',
  guard: 'the guards',
  guards: 'the guards',
  jailer: 'the jailer',
  'gate-guard': 'the gate-guard',
  'door-guard': 'the door-guard',
  hijacker: 'the hijacker',
  enforcer: 'the enforcer',
  antagonist: 'the antagonist',
  'sub-obstacle': 'this leg’s obstacle',
  gatekeeper: 'the gatekeeper',
  // access to a sealed way (world-seeded for explore)
  'access-key': 'the key to the way in',
  'way-knower': 'one who knows the way',
  'way-document': 'a document holding the way',
  omen: 'an omen of the way',
  inner: 'the inner way',
  warden: 'the gate-warden',
  runner: 'the runner',
  // prerequisite facts a quest establishes then spends (still minted — see Step B)
  leverage: 'the leverage you secured',
  ally: 'an ally you won over',
  companion: 'your companion',
  'forced-contact': 'a contact you forced',
  evidence: 'the evidence you gathered',
  key: 'the key you obtained',
  intel: 'the intelligence you gathered',
  lore: 'the lore you uncovered',
  levy: 'the force you raised',
  cure: 'the cure you prepared',
  token: 'the passage-token you secured',
  witness: 'a witness you found',
  operation: 'the operation you run',
  guesswork: 'a hunch you acted on',
  conscripts: 'the conscripts you pressed',
  hearsay: 'hearsay you leaned on',
  'brute-force': 'main force',
  gift: 'a gift offered',
  contact: 'a contact made',
  gear: 'the gear you acquired',
  shortcut: 'a shortcut found',
  bait: 'the bait you set',
  host: 'the host',
  subject: 'the subject',
  patient: 'the stricken one',
  detour: 'a detour',
  // inciting-hook premise entities
  informant: 'an informant',
  clue: 'a clue',
  accuser: 'your accuser',
  conveyance: 'the conveyance',
  commander: 'the commander',
  'strange-place': 'a strange place',
  handler: 'your handler',
  'surveillance-target': 'the mark you watch',
  phenomenon: 'the phenomenon',
  'aftermath-scene': 'the scene of the deed',
}
// Labels that name a real participant (vs control/scaffolding the story should skip).
const ENTITY_LABELS = new Set(['Foe', 'NPC', 'Item', 'Location', 'Faction', 'Consequence', 'Hazard', 'Knowledge'])

// WHY a patron springs the hand-over ambush — the CONDITION worldgen pre-resolved (`betrayReason`),
// surfaced at the branch so the judge reads the betrayal as a dynamic, gated trigger (it fires only
// when this condition holds), not an arbitrary turn.
const BETRAY_WHY: Record<string, string> = {
  greed: 'sprung only because this patron is a grasping, faithless sort who never meant to honour the bargain',
  standing: 'sprung only because your standing with them sank too low for any loyalty to stay their hand',
}

/** True when a role qualifier would just restate the entity's name (e.g. name "the
 *  captors" vs role "the captor") — so we can drop the redundant parenthetical and
 *  keep "the captors" instead of "the captors (the captor)". Matches on substring or
 *  a shared content word (articles/pronouns ignored). */
const STOP = new Set([
  'the',
  'a',
  'an',
  'of',
  'you',
  'your',
  'to',
  'that',
  'one',
  'who',
  'came',
  'save',
  'is',
  'in',
  'on',
])
function restatesName(name: string, phrase: string): boolean {
  const norm = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  const a = norm(name)
  const b = norm(phrase)
  if (a.includes(b) || b.includes(a)) return true
  const words = (s: string) =>
    new Set(
      norm(s)
        .split(' ')
        .filter((w) => w && !STOP.has(w)),
    )
  const wb = words(phrase)
  for (const w of words(name)) if (wb.has(w)) return true
  return false
}
// World actor↔actor relationship edge labels (the seeded `bond` carries its kind on
// the node's `bondKind`); used to say how a participant relates to the patron.
const REL_LABELS = new Set([
  'kin',
  'beloved',
  'ally',
  'enemy',
  'rival',
  'owes',
  'grudge',
  'mentor',
  'comrade',
  'oathmate',
  'savior',
])

export interface ReifiedQuest {
  key: string
  goal: string
  beats: number
  story: string
}

const QUESTS_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'data', 'quests')

export function reifyQuest(file: string, dir: string = QUESTS_DIR): ReifiedQuest {
  const g: Graph = JSON.parse(readFileSync(join(dir, file), 'utf8'))
  return reifyGraph(g, file.replace('.sample.graph.json', ''))
}

/** Reify an in-memory quest graph into its linear story (the shared core used by
 *  reifyQuest and by gen-eval-set, which has the graph in hand already). */
export function reifyGraph(g: Graph, key: string): ReifiedQuest {
  const byId = new Map(g.nodes.map((n) => [n.id, n]))
  const outE = new Map<string, GEdge[]>()
  for (const n of g.nodes) outE.set(n.id, [])
  for (const e of g.edges) outE.get(e.source)?.push(e)
  const edgesOf = (id: string, label: string) => (outE.get(id) ?? []).filter((e) => e.label === label)
  const firstThen = (id: string) => edgesOf(id, 'then')[0]?.target ?? null
  const objOf = (n: GNode) => (n.props?.objective as string) ?? (n.props?.action as string) ?? n.label

  // ---- entity description: name + role + relationship-to-patron + motivation ----
  const giverNode = g.nodes.find((n) => (n.props?.role as string) === 'giver') ?? null
  const giverName = giverNode ? String(giverNode.props?.name ?? 'the patron') : 'the patron'
  /** How a node relates to the patron (kin/beloved/rival/…), drawn from the seeded
   *  `bond` edge (kind on the node) or a world relationship edge to the giver. */
  const relToGiver = (n: GNode): string | null => {
    if (!giverNode || n.id === giverNode.id) return null
    if (
      n.props?.bondKind &&
      g.edges.some(
        (e) =>
          e.label === 'bond' &&
          ((e.source === n.id && e.target === giverNode.id) || (e.source === giverNode.id && e.target === n.id)),
      )
    ) {
      // surface the remembered moment behind the tie, when one was seeded (the "memory" of the bond).
      const note = n.props.bondNote ? `: ${String(n.props.bondNote)}` : ''
      return `${String(n.props.bondKind)}${note}`
    }
    for (const e of g.edges) {
      if (
        REL_LABELS.has(e.label) &&
        ((e.source === n.id && e.target === giverNode.id) || (e.source === giverNode.id && e.target === n.id))
      ) {
        // a grudge carries the remembered WRONG — surface the deed, not a bare "grudge".
        const note = (e as unknown as { props?: { note?: string } }).props?.note
        return e.label === 'grudge' && note ? `grudge: they ${note}` : e.label
      }
    }
    return null
  }
  /** A compact prose descriptor: `Name (role; rel to patron; wants …)`. For a NAMED
   *  world entity the role is a qualifier; for an UNNAMED minted fact the role-noun
   *  IS the name (so it reads "the force you raised", not "NPC (levy)"). */
  const describe = (n: GNode): string => {
    const p = n.props ?? {}
    const roleKey = p.role != null ? String(p.role) : null
    const rolePhrase = roleKey ? (ROLE_PHRASE[roleKey] ?? roleKey) : null
    const named = p.name != null
    const name = named ? String(p.name) : (rolePhrase ?? n.label)
    const bits: string[] = []
    // Add the role as a qualifier only when the node has its OWN name AND the role
    // says something the name does not (else it stutters: "the captors (the captor)").
    if (named && rolePhrase && !restatesName(name, rolePhrase)) bits.push(rolePhrase)
    // a slain figure — flag it so a beat that acts on what they left behind (the death /
    // reorientation arc) doesn't read as though they were still alive to help.
    if (p.dead === true) bits.push('slain')
    const rel = relToGiver(n)
    if (rel && roleKey !== 'giver') bits.push(`${rel} to ${giverName}`)
    // Faction allegiance — the power bloc whose interest a meddler acts on (the WHY behind
    // "their designs cross the quest"); also grounds foes/NPCs in a named bloc and its bent.
    if (n.label === 'NPC' || n.label === 'Foe') {
      const fe = g.edges.find((e) => e.label === 'member_of' && e.source === n.id)
      const fac = fe ? byId.get(fe.target) : null
      if (fac?.props?.name) {
        // Surface RANK — a leader/officer reads as a far weightier figure than a rank-and-file member.
        const rank = String(n.props?.factionRank ?? '')
        const lead =
          rank === 'leader'
            ? `who leads ${String(fac.props.name)}`
            : rank === 'officer'
              ? `an officer of ${String(fac.props.name)}`
              : `of ${String(fac.props.name)}`
        bits.push(`${lead}${fac.props?.bent ? `, ${String(fac.props.bent)}` : ''}`)
      } else if (n.props?.unaligned && n.props?.name) {
        // an NPC sworn to NO faction (worldgen-flagged) — beholden to no bloc.
        bits.push('beholden to no faction')
      }
    }
    if (p.desire) bits.push(`wants ${String(p.desire)}`)
    else if (n.label === 'Faction' && p.stance) bits.push(String(p.stance))
    else if (n.label === 'Consequence' && p.kind)
      bits.push(String(p.kind) === 'self-caused' ? 'set in motion by your own earlier act' : 'a danger you misread')
    else if (n.label === 'Location' && p.access && p.access !== 'open') bits.push(`${String(p.access)}`)
    // a place's natural PERIL — names the specific danger of the terrain (a storm / flood / …)
    // so crossing it, or enduring it, reads as a concrete threat, not generic "hard country".
    if (n.label === 'Location' && p.peril) bits.push(`beset by ${String(p.peril)}`)
    // a threatened commoner's named MENACE — the concrete foe behind their peril, so a plea
    // for help reads with a cause ("menaced by the marsh-wight") not a bare "someone unsafe".
    const menE = (outE.get(n.id) ?? []).find((e) => e.label === 'menaced_by')
    const menacer = menE ? byId.get(menE.target) : null
    if (menacer?.props?.name) bits.push(`menaced by ${String(menacer.props.name)}`)
    return bits.length ? `${name} (${bits.join('; ')})` : name
  }
  // The relationship edges a beat surfaces, and how each reads as a clause head.
  const REL_PHRASE: Array<[string, string]> = [
    ['targets', 'targeting'],
    ['involves', 'with'],
    ['triggers', 'revealing'],
    ['requires', 'needing'],
    ['moves_to', 'heading to'],
    ['at', 'at'],
  ]
  /** The participants/relationships a step acts on — the node-level facts that make
   *  the beat coherent (who, and why). Empty when a step touches no entity. */
  const participantClause = (stepId: string): string => {
    const clauses: string[] = []
    const seen = new Set<string>()
    for (const [lab, head] of REL_PHRASE) {
      const ds: string[] = []
      for (const e of edgesOf(stepId, lab)) {
        const t = byId.get(e.target)
        if (!t || seen.has(t.id) || !ENTITY_LABELS.has(t.label)) continue
        seen.add(t.id)
        ds.push(describe(t))
      }
      if (ds.length) clauses.push(`${head} ${ds.join(', ')}`)
    }
    return clauses.length ? '  — ' + clauses.join('; ') : ''
  }
  // The WHY behind a beat: its `motivated-by` Motivation node — the drive, optionally `toward` a
  // named character, flagged "(shifted)" when the motive has CHANGED from an earlier stance toward
  // the same subject. Rendered as its own indented block under the step, so a quest reads with
  // motive — and with motive evolving over its course — not just a chain of actions. Returns a
  // newline-prefixed line (caller controls indent) or '' when the beat has no motivation node.
  const motivationLine = (stepId: string, indent: string): string => {
    const me = edgesOf(stepId, 'motivated-by')[0]
    const m = me ? byId.get(me.target) : null
    if (!m || m.label !== 'Motivation') return ''
    const drive = String(m.props?.drive ?? '').trim()
    if (!drive) return ''
    const te = edgesOf(m.id, 'toward')[0]
    const subj = te ? byId.get(te.target) : null
    const towardTxt = subj?.props?.name ? ` (toward ${String(subj.props.name)})` : ''
    const shifted = m.props?.shift === true ? ' (shifted)' : ''
    return `\n${indent}      ↳ WHY${shifted}${towardTxt}: ${drive}`
  }
  // The structured PAYOUT a settlement beat hands over: each `rewards`-linked Reward node by kind —
  // the monetary magnitude (coin), the item handed over, and the faction-alignment gain (standing,
  // whose faction is resolved through the Reward's `affects` edge to the patron). Surfaced so the
  // denouement reads as collecting a concrete reward, not a vague "the reward is handed over".
  const rewardClause = (stepId: string): string => {
    const rewards = edgesOf(stepId, 'rewards')
      .map((e) => byId.get(e.target))
      .filter((n): n is GNode => !!n && n.label === 'Reward')
    if (!rewards.length) return ''
    const parts: string[] = []
    for (const rw of rewards) {
      const kind = String(rw.props?.kind ?? '')
      if (kind === 'coin') parts.push(String(rw.props?.amount ?? 'a purse of coin'))
      else if (kind === 'item') parts.push(String(rw.props?.name ?? 'a promised boon'))
      else if (kind === 'standing') {
        const aff = edgesOf(rw.id, 'affects')[0]
        const patron = aff ? byId.get(aff.target) : null
        const fe = patron ? (outE.get(patron.id) ?? []).find((e) => e.label === 'member_of') : null
        const fac = fe ? byId.get(fe.target) : null
        parts.push(fac?.props?.name ? `rising standing with ${String(fac.props.name)}` : 'a rise in standing')
      } else parts.push(String(rw.props?.name ?? 'a reward'))
    }
    return parts.length ? `  → REWARD: ${parts.join('; ')}` : ''
  }

  const start = g.nodes.find((n) => n.label === 'Start')!
  const goal = (start.props?.objective as string) ?? '(none stated)'
  const lines: string[] = [`GOAL: ${goal}`]
  // CAST — the salient quest entities and how they relate, stated once up front so
  // the relationships are explicit before the beats reference them.
  const cast: string[] = []
  if (giverNode) cast.push(`Patron — ${describe(giverNode)}`)
  const objRoles = [
    'quarry',
    'prey',
    'captive',
    'charge',
    'culprit',
    'counterpart',
    'protected',
    'exit',
    'haven',
    'discovery',
    'objective',
    'prize',
    'trophy',
  ]
  const objNode = g.nodes.find((n) => objRoles.includes(String(n.props?.role)))
  if (objNode) cast.push(`Objective — ${describe(objNode)}`)
  // a DEPENDANT whose life/livelihood hangs on the objective — the heart of the dilemma; surfaced so
  // the cost of completing the quest is plain up front.
  if (objNode) {
    const dep = g.edges.find((e) => e.label === 'depends_on' && e.target === objNode.id)
    const who = dep ? byId.get(dep.source) : null
    const stake = dep ? (dep as unknown as { props?: { stake?: string } }).props?.stake : null
    if (who && stake) cast.push(`At stake — ${describe(who)} depends on it: ${stake}`)
  }
  // a RIGHTFUL CLAIMANT — someone with a true, prior right to the prize the patron merely covets; the
  // heart of the claim dilemma, surfaced up front so the cost of simply delivering it is plain. Only
  // named when the dilemma ACTUALLY fires this run (an rc-rightful-claim option is present) — otherwise
  // the claim is just a latent world fact and advertising it up front would dangle a thread that never
  // pays off (the relic is often the bound prize on only some paths).
  if (objNode) {
    const claimAction = new Set(['deliver-as-commissioned', 'return-to-owner', 'broker-a-settlement'])
    const dilemmaFired = g.nodes.some((n) => claimAction.has(n.props?.action as string))
    const claim = dilemmaFired ? g.edges.find((e) => e.label === 'claims' && e.target === objNode.id) : null
    const who = claim ? byId.get(claim.source) : null
    const basis = claim ? (claim as unknown as { props?: { basis?: string } }).props?.basis : null
    if (who && basis) cast.push(`Rightful claimant — ${describe(who)} has a claim to it: ${basis}`)
  }
  // THE PLAYER'S PAST — an NPC who remembers the protagonist from before this quest (a wrong the player
  // did them, or a debt owed). Surfaced as a cast line ONLY when the matching beat fires this run (an
  // old-score or old-debt step is present), so a latent memory never dangles an unpaid thread.
  {
    const remEdge = g.edges.find((e) => e.label === 'remembers')
    if (remEdge) {
      const sentiment = (remEdge as unknown as { props?: { sentiment?: string; deed?: string } }).props
      const wrongedFired = g.nodes.some((n) =>
        new Set(['make-amends', 'face-them-down', 'turn-to-use']).has(n.props?.action as string),
      )
      const debtFired = g.nodes.some((n) => (n.props?.action as string) === 'old-debt-repaid')
      const who = byId.get(remEdge.source)
      const deed = sentiment?.deed
      const fired = sentiment?.sentiment === 'wronged' ? wrongedFired : debtFired
      if (who && deed && fired) {
        const gloss = sentiment?.sentiment === 'wronged' ? 'a wrong you did them' : 'a debt they owe you'
        cast.push(`Remembered by — ${describe(who)} (${gloss}): ${deed}`)
      }
    }
  }
  // A TRAITOR — a recruited companion who was a planted enemy agent. Surfaced ONLY when the betrayal
  // beat fires this run (a turn step is present), so an un-recruited or un-turned agent never dangles.
  // Names the bloc they answered to, when known, so the treachery is grounded in a real rivalry.
  {
    const turnFired = g.nodes.some((n) =>
      new Set(['cut-down-traitor', 'saw-it-coming', 'turn-the-traitor']).has(n.props?.action as string),
    )
    const turned = turnFired
      ? g.nodes.find((n) => (n.props?.['role:companion'] as boolean) && n.props?.secretAgent)
      : null
    if (turned) {
      const bloc = turned.props?.agentForName as string | undefined
      cast.push(
        `Planted agent — ${describe(turned)} travelled at your side as a spy in ${bloc ? bloc + '’s' : 'a rival’s'} pay`,
      )
    }
  }
  // A PERILOUS PRIZE — a fetch/heist target with teeth (a ward, a curse, a living thing sealed within).
  // Surfaced ONLY when the "prize bites" beat fires this run (a master/pay/leave step is present), so a
  // latent peril never dangles. Names the concrete danger so the seizure's stakes read up front.
  if (objNode) {
    const bitesFired = g.nodes.some((n) =>
      new Set(['master-the-prize', 'pay-the-price', 'leave-the-prize']).has(n.props?.action as string),
    )
    const note = objNode.props?.perilNote as string | undefined
    if (bitesFired && objNode.props?.perilous && note) cast.push(`The prize has teeth — ${note}`)
    // A KEEPER over the prize — a guardian makes the retrieval a confrontation. Shown ONLY when the keeper
    // beat fires (a face/outwit/snatch step is present), naming the guardian so the stakes read concrete.
    const keptFired = g.nodes.some((n) =>
      new Set(['face-the-keeper', 'outwit-the-keeper', 'snatch-and-run']).has(n.props?.action as string),
    )
    const keeper = objNode.props?.keeperKind as string | undefined
    if (keptFired && objNode.props?.guarded && keeper) cast.push(`Kept — the prize is held by ${keeper}`)
  }
  // A GUILTY SECRET — surfaced as a clue (investigation) or pressed as leverage (negotiation). Shown ONLY
  // when the matching beat fires this run, so a latent secret never dangles; names the secret + who holds
  // it so the stakes (a motive, or a knife at the parley) are concrete.
  {
    const leverageFired = g.nodes.some((n) =>
      new Set(['press-the-secret', 'wield-it-quietly', 'keep-it-buried']).has(n.props?.action as string),
    )
    const surfaceFired = g.nodes.some((n) => (n.props?.action as string) === 'uncover-secret')
    if (leverageFired) {
      const counter = g.nodes.find((n) => (n.props?.['role:counterpart'] as boolean) && n.props?.guiltySecret)
      if (counter)
        cast.push(
          `Leverage — ${describe(counter)} harbours a secret you can hold over them: ${counter.props?.guiltySecret}`,
        )
    }
    if (surfaceFired) {
      const hider = g.nodes.find((n) => n.props?.guiltySecret && (n.props?.role as string) === undefined)
      if (hider) cast.push(`A buried secret — ${describe(hider)} has been hiding: ${hider.props?.guiltySecret}`)
    }
  }
  // A WORLD EVENT — the home settlement is gripped by a festival / plague / ill omen the quest unfolds
  // against. Surfaced ONLY when one of the event beats fires this run, so a latent condition never
  // dangles; names the condition so the world-state the quest plays out in is concrete.
  {
    const eventFired = g.nodes.some((n) =>
      new Set([
        'slip-the-crowd',
        'work-the-revel',
        'press-past-the-fair',
        'skirt-the-sickness',
        'brave-the-streets',
        'lend-aid-to-the-sick',
        'heed-the-omen',
        'consult-an-augur',
        'defy-the-omen',
      ]).has(n.props?.action as string),
    )
    const place = eventFired ? g.nodes.find((n) => (n.props?.['role:home'] as boolean) && n.props?.worldEvent) : null
    if (place) cast.push(`The world astir — ${describe(place)}: ${place.props?.worldEventNote}`)
  }
  // THE TRUE COMMISSION — the patron's stated job masked a darker purpose. Surfaced ONLY when the
  // reckoning beat fires this run (an honour/refuse/turn step is present), so a latent intent never
  // dangles; names the real purpose so the betrayal of trust is concrete.
  {
    const commissionFired = g.nodes.some((n) =>
      new Set(['honour-the-coin', 'refuse-the-deed', 'turn-it-against-them']).has(n.props?.action as string),
    )
    const patron = commissionFired
      ? g.nodes.find((n) => (n.props?.['role:giver'] as boolean) && n.props?.trueIntent)
      : null
    if (patron) cast.push(`The true commission — your patron's real purpose: ${patron.props?.trueIntent}`)
  }
  // A LEGEND — the quarry is a creature of dread renown with a specific notorious deed. Surfaced ONLY
  // when the face-the-legend beat fires this run (a study/challenge/snare step is present), so the deed
  // never dangles; names the deed so the quarry reads as a SPECIFIC legend, not a generic high-threat foe.
  {
    const legendFired = g.nodes.some((n) =>
      new Set(['study-the-legend', 'challenge-it-openly', 'lay-a-snare-for-it']).has(n.props?.action as string),
    )
    const beast = legendFired ? g.nodes.find((n) => n.props?.legendary && n.props?.legend) : null
    if (beast) cast.push(`A legend — ${String(beast.props?.name ?? 'the quarry')} ${beast.props?.legend}`)
  }
  // A BLOOD-FEUD — a slain quarry's surviving kin swears vengeance on the PLAYER. Surfaced ONLY when the
  // killing actually happened (a slay/hunt KILL action is present — sparing the quarry leaves no feud);
  // names the avenger, their tie, and the slain, so the new sworn enemy reads as a concrete, lasting fact.
  {
    const killed = g.nodes.some((n) => new Set(['slay', 'corner']).has(n.props?.action as string))
    const slain = killed ? g.nodes.find((n) => n.label === 'Foe' && n.props?.avenger && n.props?.avengerTie) : null
    if (slain)
      cast.push(
        `Blood-feud — ${String(slain.props!.avenger)}, ${String(slain.props!.avengerTie)} to ${String(slain.props?.name ?? 'the slain')}, has sworn vengeance on you for this killing; the reckoning will come in its own time`,
      )
    // THE GRATEFUL SAVED — the positive mirror: a soul the quarry had at its mercy is FREED by the kill and
    // is in your debt now (a concrete `savedByPlayer` + an `owes` edge to the Player). Surfaced ONLY on the
    // killing (the same gate), so sparing leaves no such bond; names them and what they were saved from.
    const saved = killed ? g.nodes.find((n) => n.label === 'NPC' && n.props?.savedByPlayer && n.props?.savedFrom) : null
    if (saved)
      cast.push(
        `A friend made — ${String(saved.props?.name ?? 'one the quarry menaced')}, whom ${String(saved.props!.savedFrom)} held in terror, is freed by your hand and in your debt now: a sworn friend who will answer when you call`,
      )
    // THE LAIR CLEARED — the quarry denned in a real place, and the kill durably clears it (a concrete
    // `clearedByPlayer` on the Location), sometimes reborn as the folk it drove off move back to reclaim it.
    // Surfaced ONLY on the kill (the same gate), so a spared quarry leaves its den standing.
    const lair = killed
      ? g.nodes.find((n) => n.label === 'Location' && n.props?.clearedByPlayer && n.props?.clearedOf)
      : null
    if (lair)
      cast.push(
        `Aftermath — ${String(lair.props?.name ?? 'the lair')}, ${String(lair.props!.clearedOf)}'s den, is cleared by your hand; ${lair.props?.reclaimed ? 'the folk it had driven off are already moving back to reclaim it' : 'it stands empty and safe now, the country around it breathing easier'}`,
      )
    // THE SPREADING BLIGHT — the quarry fouled the land with a rot creeping toward the named home that hired
    // you (a concrete INTER-PLACE stake). Two legible cases, mutually exclusive on whether the
    // `bl-the-festering-source` choice fired (its `harvest-the-taint` option present):
    //   • choice FIRED → name the fork's concrete stakes (burn it out → the town spared / harvest it → the
    //     town falls), so the diverge's short "loosed for coin" label is grounded in WHICH settlement falls.
    //   • choice DID NOT fire (a plain kill) → the blight is contained automatically; the town is spared.
    const harvestPresent = g.nodes.some((n) => n.props?.action === 'harvest-the-taint')
    const blightFoe = g.nodes.find((n) => n.label === 'Foe' && n.props?.blightSource && n.props?.blightThreatens)
    if (blightFoe && harvestPresent)
      cast.push(
        `A blight at the source — ${String(blightFoe.props!.blightKind ?? 'a rot')} is festering out of ${String(blightFoe.props?.name ?? 'the quarry')}'s lair, and left unchecked it would reach ${String(blightFoe.props!.blightThreatens)}: burning it out at the source spares the town, but harvesting the taint for coin looses it on ${String(blightFoe.props!.blightThreatens)} — its folk stricken`,
      )
    else if (blightFoe && killed)
      cast.push(
        `Aftermath — ${String(blightFoe.props!.blightKind ?? 'a blight')} was festering out of ${String(blightFoe.props?.name ?? 'the quarry')}'s lair toward ${String(blightFoe.props!.blightThreatens)}; killing it at the source burns the rot out, and ${String(blightFoe.props!.blightThreatens)} is spared the spread`,
      )
  }
  // A LIFE-DEBT ACROSS THE TABLE — the negotiation counterpart is a soul you once saved, who owes you their
  // life. Surfaced ONLY when the leverage beat fires (a call/hold/forgive-the-life-debt step is present),
  // naming who owes you and the past deed that forged it, so the leverage reads as a concrete, earned fact.
  {
    const fired = g.nodes.some((n) =>
      new Set(['call-in-the-life-debt', 'hold-the-life-debt', 'forgive-the-life-debt']).has(n.props?.action as string),
    )
    const debtor = fired
      ? g.nodes.find(
          (n) => n.label === 'NPC' && n.props?.['role:counterpart'] && n.props?.lifeDebt && n.props?.lifeDebtDeed,
        )
      : null
    if (debtor)
      cast.push(
        `A life owed — ${String(debtor.props?.name ?? 'your counterpart')} owes you their very life: ${String(debtor.props!.lifeDebtDeed)}; the debt is yours to call in across this table`,
      )
  }
  // THE PATRON DID NOT LIVE TO SEE IT DONE — the giver died while you were away. Surfaced ONLY when the
  // quest reaches its close (a report/collect/acquisition denouement is present), so the orphaned
  // commission reads as a concrete end-state: a named death, a cause, and your due settled by the estate.
  {
    const closed = g.nodes.some((n) => new Set(['report', 'collect', 'acquisition']).has(n.props?.action as string))
    const patron = closed ? g.nodes.find((n) => (n.props?.role as string) === 'giver' && n.props?.perished) : null
    if (patron)
      cast.push(
        `The patron is dead — ${String(patron.props?.name ?? 'the one who sent you')} did not live to see it done: ${patron.props?.patronFate}. Your due is settled now from their estate, not their hand`,
      )
  }
  // THE MANNER OF THE KILLING — a revenge-slay where the patron dictated HOW the wrongdoer dies. Surfaced
  // as a CALLBACK to the patron only when the demanded manner was actually carried out (a fulfil action is
  // present — the defy paths diverge to their own ends), so the patron's specific wish reads as honoured.
  {
    const honour = g.nodes.some((n) =>
      new Set(['challenge-openly', 'meet-them-at-arms']).has(n.props?.action as string),
    )
    const cruel = g.nodes.some((n) => new Set(['poison-them', 'take-them-in-the-dark']).has(n.props?.action as string))
    if (honour || cruel)
      cast.push(
        `Word to ${giverName} — the wrong is answered, and it was done as they demanded: ${honour ? 'openly, in fair combat, the wrongdoer knowing whose hand and why' : 'by poison and the dark, made to suffer for what they did'}`,
      )
  }
  // A CROOKED CONTEST — the compete contest was rigged against you. Surfaced ONLY when the fix beat fires
  // (an expose/beat/out-cheat/walk-out step is present), naming the concrete way the game was fixed.
  {
    const fixFired = g.nodes.some((n) =>
      new Set(['expose-the-fix', 'beat-it-anyway', 'out-cheat-them', 'walk-out-and-expose']).has(
        n.props?.action as string,
      ),
    )
    const prize = fixFired
      ? g.nodes.find((n) => n.label === 'Item' && n.props?.crookedContest && n.props?.crookKind)
      : null
    if (prize) cast.push(`The fix is in — the contest for ${describe(prize)} is rigged: ${prize.props?.crookKind}`)
  }
  // THE HEART'S HOSTAGE — the counterpart secretly loves another, and you have learned it. Surfaced ONLY
  // when the leverage beat fires (an expose/pledge/keep-secret step is present), and bound to THIS quest's
  // counterpart (role:counterpart + secretBond), naming the secret love so the leverage reads concrete.
  {
    const blFired = g.nodes.some((n) =>
      new Set(['expose-the-bond', 'pledge-discretion', 'keep-their-secret']).has(n.props?.action as string),
    )
    const mark = blFired
      ? g.nodes.find(
          (n) => n.label === 'NPC' && n.props?.['role:counterpart'] && n.props?.secretBond && n.props?.secretBondNote,
        )
      : null
    if (mark)
      cast.push(
        `A heart held hostage — ${String(mark.props?.name ?? 'your counterpart')} ${mark.props?.secretBondNote}`,
      )
  }
  // A CATASTROPHE at the destination — the place gives way at the climax. Surfaced ONLY when the comes-
  // apart beat fires this run (a flee/press/turn-back step is present), so the flag never dangles; names
  // the disaster so the scramble reads as a concrete, place-specific event.
  {
    const disasterFired = g.nodes.some((n) =>
      new Set(['flee-the-collapse', 'press-through-it', 'turn-back-for-another']).has(n.props?.action as string),
    )
    const site = disasterFired ? g.nodes.find((n) => n.props?.disaster && n.props?.disasterKind) : null
    if (site) cast.push(`Catastrophe — ${describe(site)}: ${site.props?.disasterKind}`)
  }
  // THE DEEP — the discovery is a place of dread, and reaching its heart is a point of no return. Surfaced
  // ONLY when the deep-stirs beat fires (a press/read/withdraw step is present), so the flag never dangles;
  // names the dread so the brink reads as a concrete, place-specific thrill.
  {
    const delveFired = g.nodes.some((n) =>
      new Set(['press-into-the-deep', 'read-the-deep', 'withdraw-from-the-deep']).has(n.props?.action as string),
    )
    const deep = delveFired ? g.nodes.find((n) => n.props?.deepPeril && n.props?.deepPerilKind) : null
    if (deep) cast.push(`The deep — ${describe(deep)}: ${deep.props?.deepPerilKind}`)
  }
  // THE NEMESIS — a personal rival in a contest, the memory of an old defeat between you. Surfaced ONLY when
  // the rematch beat fires (an out-think/rattle/settle step is present), naming the rival and the remembered
  // deed so the grudge reads concrete; facing them down leaves a lasting `humbled` mark on the rival.
  {
    const nemFired = g.nodes.some((n) =>
      new Set(['out-think-the-nemesis', 'rattle-the-nemesis', 'settle-it-apart']).has(n.props?.action as string),
    )
    const nem = nemFired ? g.nodes.find((n) => n.label === 'NPC' && n.props?.nemesis && n.props?.nemesisDeed) : null
    if (nem)
      cast.push(
        `Old score — ${String(nem.props?.name ?? 'a rival')} ${nem.props?.nemesisDeed}; this contest is the rematch, and you mean to humble them`,
      )
  }
  // A DEFECTOR — a rival operative set against you is disaffected and ripe to turn. Surfaced ONLY when the
  // defector beat fires (a win/use/refuse step is present), naming them and their reason so the offer reads
  // concrete (and grounding which side they would be leaving).
  {
    const defFired = g.nodes.some((n) =>
      new Set(['win-the-defector-over', 'use-the-defector-once', 'refuse-the-turncoat']).has(n.props?.action as string),
    )
    const foe = defFired
      ? g.nodes.find((n) => n.label === 'NPC' && n.props?.disaffected && n.props?.disaffectReason)
      : null
    if (foe) {
      const fe = (outE.get(foe.id) ?? []).find((e) => e.label === 'member_of')
      const fac = fe ? byId.get(fe.target) : null
      const of = fac?.props?.name ? ` of ${String(fac.props.name)}` : ''
      cast.push(
        `A foe ripe to turn — ${String(foe.props?.name ?? 'a rival operative')}${of} is ${String(foe.props!.disaffectReason)}, and would come over to your side`,
      )
    }
  }
  // A RIVAL ON THE SAME TRAIL — a freelance peer after the same prize, with a face and a motive of their own.
  // Surfaced ONLY when the rl-the-rival beat fires (an outpace/common-cause/sell step is present), naming them,
  // how they are known (rivalRep), and why they want it (rivalReason) — a recurring-rival foil, not faction politics.
  {
    const rivFired = g.nodes.some((n) =>
      new Set(['outpace-the-rival', 'make-common-cause', 'sell-the-claim']).has(n.props?.action as string),
    )
    const rival = rivFired
      ? g.nodes.find((n) => n.label === 'NPC' && n.props?.rivalSeeker && n.props?.rivalReason)
      : null
    if (rival)
      cast.push(
        `A rival on the same trail — ${String(rival.props?.name ?? 'a freelance peer')}, ${String(rival.props?.rivalRep ?? 'a competitor')}, is after the same prize ${String(rival.props!.rivalReason)}; you can outrun them, throw in together, or sell them your claim`,
      )
  }
  // THE ONE WHO CAME BEFORE — a predecessor already tried this deadly place and failed. Surfaced ONLY when the
  // pd-the-one-before beat fires (a read/take-up/heed step is present), naming them, their fate, and what they
  // left — so "you are not the first" reads concrete. Framed as the THREE-way choice (not asserting any one as
  // the outcome), since the options fork (taking up their cause gives them a grave; heeding the warning turns
  // back and leaves them) — the concrete close of each path lives in its own option text, not a flat cast fact.
  {
    const pdActions = new Set(['read-the-signs', 'take-up-their-cause', 'heed-the-warning'])
    const pdFired = g.nodes.some((n) => pdActions.has(n.props?.action as string))
    const place = pdFired
      ? g.nodes.find((n) => n.label === 'Location' && n.props?.priorAttempt && n.props?.priorName)
      : null
    if (place)
      cast.push(
        `One came before — ${String(place.props!.priorName)} tried this and ${String(place.props!.priorFate ?? 'did not come back')}, leaving ${String(place.props!.priorSign ?? 'little but a warning')}; you can read the signs they left and go in forewarned, take up their cause and give them a grave at last, or heed the warning and turn back`,
      )
  }
  // FACTION FALLOUT — bringing down a faction's champion durably weakened their bloc. Surfaced ONLY when
  // the fallout beat fires (a `reckon-the-fallout` step is present), naming the fallen foe, the weakened
  // bloc, and — if that bloc is at war — the rival who now gains, so the lasting world-change reads concrete.
  {
    const fired = g.nodes.some((n) => n.props?.action === 'reckon-the-fallout')
    const bloc = fired ? g.nodes.find((n) => n.label === 'Faction' && n.props?.powerShift) : null
    if (bloc) {
      const champEdge = g.edges.find((e) => e.label === 'member_of' && e.target === bloc.id)
      const champ = champEdge ? byId.get(champEdge.source) : null
      const warEdge = g.edges.find((e) => e.label === 'at_war_with' && (e.source === bloc.id || e.target === bloc.id))
      const rival = warEdge ? byId.get(warEdge.source === bloc.id ? warEdge.target : warEdge.source) : null
      const blocName = bloc.props?.name ? String(bloc.props.name) : 'the bloc'
      const champLead = champ?.props?.name ? `${String(champ.props.name)} lies dead and ` : ''
      cast.push(
        `Aftermath — ${champLead}the power of ${blocName} in the region is broken` +
          (rival?.props?.name ? `, and ${String(rival.props.name)} rises to take their place` : ''),
      )
    }
  }
  // CIVIC ASPIRATION — a quest from a patron with a civic dream FOUNDS a public venue in their own town at
  // the close, GROWING the world. Surfaced ONLY when the founding beat fires (a `found-the-venue` step is
  // present), naming the specific venue (the giver's `aspiresVenue`) and the town it now stands in, so the
  // world-expanding change reads as a concrete fact (the settlement node carries `gainedVenue` hereafter).
  {
    const fired = g.nodes.some((n) => n.props?.action === 'found-the-venue')
    const giver = fired
      ? g.nodes.find((n) => n.label === 'NPC' && n.props?.['role:giver'] && n.props?.aspiresVenue)
      : null
    const town = fired ? g.nodes.find((n) => n.label === 'Location' && n.props?.gainedVenue && n.props?.name) : null
    if (giver && town)
      cast.push(
        `The town grows — ${String(giver.props!.name ?? 'the patron')} has long meant to raise ${String(giver.props!.aspiresVenue)} in ${String(town.props!.name)}; the fruits of this errand found it, and ${String(town.props!.name)} now has ${String(giver.props!.aspiresVenue)} where there was none`,
      )
  }
  // LASTING OUTCOME — escort/survive/escape otherwise leave the world unchanged, so worldgen stamps a
  // CONCRETE world-state change on a real node (the charge `delivered`, the route `charted`, a `bounty` on
  // the player). These report it as a factual "Aftermath" line, gated on the quest REACHING its end (the
  // reliable terminal beat: deliver / arrive / vanish) — a real thing that happened, not narrative mood.
  {
    const acts = new Set(g.nodes.map((n) => String(n.props?.action ?? '')))
    const dest = g.nodes.find((n) => n.label === 'Location' && n.props?.['role:route-end'] === true)
    const destName = dest?.props?.name ? String(dest.props.name) : 'the destination'
    // escort — the charge is delivered AND is now a sworn ally who owes you their life (a durable gain).
    // Gated on the escort reaching its SUCCESS close: the dedicated delivery beat (`deliver`) OR the generic
    // patron-reward denouement (`collect`/`report`) — only ONE wins the denouement slot, and the escort one
    // lost it ~2/3 of the time, silently dropping the impact (the failure/betrayal diverges reach none of
    // these, so this stays success-gated). The `delivered`+`owesPlayer` charge flags are escort-only.
    if (acts.has('deliver') || acts.has('collect') || acts.has('report')) {
      const charge = g.nodes.find(
        (n) => n.label === 'NPC' && n.props?.delivered && n.props?.owesPlayer && n.props?.name,
      )
      if (charge)
        cast.push(
          `Aftermath — ${String(charge.props!.name)} reaches ${destName} safe and is sworn to you now: a lasting ally who owes you their life and will answer when you call`,
        )
      // rescue — the freed captive, brought home, owes you their liberty: the same durable new ally, so a
      // rescue leaves a sworn friend on the board, not just a body returned. `rescued`+`owesPlayer` are
      // rescue-only, and the death / save-the-other diverges reach no collect/report, so a captive who did
      // NOT make it home never renders this. SUPPRESSED when the patron's TRUE COMMISSION is to SILENCE the
      // captive (a `trueIntent` giver): then "brought safe and sworn to you" would directly contradict the
      // "the one you bring back is to be silenced" cast line (the honour-the-coin path collects the reward
      // for doing the deed), so the freed-ally outcome is contested and must not be pre-declared.
      const darkRescue = g.nodes.some((n) => n.props?.['role:giver'] && n.props?.trueIntent)
      const freed = darkRescue
        ? null
        : g.nodes.find((n) => n.label === 'NPC' && n.props?.rescued && n.props?.owesPlayer && n.props?.name)
      if (freed)
        cast.push(
          `Aftermath — ${String(freed.props!.name)} is brought safe out of captivity by your hand and is sworn to you now: a freed soul who owes you their liberty and will answer when you call`,
        )
      // fetch — the sought thing is RECOVERED: a thing lost or contested, now out of contention and secured.
      const recovered = g.nodes.find((n) => n.label === 'Item' && n.props?.recovered && n.props?.name)
      if (recovered)
        cast.push(
          `Aftermath — ${String(recovered.props!.name)} is recovered and borne back into safe keeping now: a thing long out of reach (or fought over) secured at last, and out of other hands for good`,
        )
      // explore — the unknown place is UNVEILED: a blank on the map filled in, matchable hereafter as known.
      const unveiled = g.nodes.find((n) => n.label === 'Location' && n.props?.unveiled && n.props?.name)
      if (unveiled)
        cast.push(
          `Aftermath — ${String(unveiled.props!.name)}, unknown until your coming, is charted and known now: a blank place on the map filled in, its ways and what it holds no longer a mystery to any who follow`,
        )
      // defend — the defended place STANDS: the assault broken and thrown back, the place secure.
      const held = g.nodes.find((n) => n.label === 'Location' && n.props?.held && n.props?.name)
      if (held)
        cast.push(
          `Aftermath — ${String(held.props!.name)} stands: the assault is broken and thrown back, and the place holds secure where it might have fallen`,
        )
    }
    // survive — a deadly route is charted, now a known-passable way.
    if (acts.has('arrive')) {
      const place = g.nodes.find((n) => n.label === 'Location' && n.props?.charted)
      const placeName = place?.props?.name ? String(place.props.name) : destName
      if (place)
        cast.push(`Aftermath — the way to ${placeName} is charted now: a known-passable route stands where none was`)
    }
    // escape — a concrete bounty is posted on the player by those they fled.
    if (acts.has('vanish')) {
      const pl = g.nodes.find((n) => n.label === 'Player' && n.props?.wanted)
      if (pl)
        cast.push(
          `Aftermath — a bounty of ${String(pl.props?.bounty ?? '')} silver now hangs on your head, posted by ${pl.props?.wantedBy ? String(pl.props.wantedBy) : 'those whose hold you broke'}`,
        )
    }
  }
  // AN OTHERWORLDLY PRESENCE — a thing older than the realm waits at a numinous destination with a
  // bargain. Surfaced ONLY when the bargain beat fires this run (accept/refuse/outwit step is present),
  // so the flag never dangles; names the being and its offered boon-for-price so the choice reads concrete.
  {
    const bargainFired = g.nodes.some((n) =>
      new Set(['accept-the-bargain', 'refuse-the-bargain', 'outwit-the-spirit']).has(n.props?.action as string),
    )
    const haunt = bargainFired ? g.nodes.find((n) => n.props?.numinous && n.props?.being) : null
    if (haunt)
      cast.push(
        `A presence — ${describe(haunt)}: ${haunt.props?.being}, offering ${haunt.props?.boonOffered} for ${haunt.props?.priceAsked}`,
      )
  }
  // A STRICKEN CAPTIVE — the rescued one is dying of a wound/poison/fever/curse (a second clock).
  // Surfaced ONLY when the "save the stricken" beat fires this run (a race/tend/remedy step is present),
  // so a latent affliction never dangles. Names the affliction so the second race's stakes are concrete.
  {
    const strickenFired = g.nodes.some((n) =>
      new Set(['race-to-a-healer', 'tend-them-yourself', 'desperate-remedy']).has(n.props?.action as string),
    )
    const captive = strickenFired
      ? g.nodes.find((n) => (n.props?.['role:captive'] as boolean) && n.props?.afflicted)
      : null
    const note = captive?.props?.afflictionNote as string | undefined
    if (captive && note) cast.push(`Stricken — the captive is failing: ${note}`)
  }
  // THE HIDDEN BLOOD — the one you freed is secretly the patron's own kin, a tie the patron buried. Surfaced
  // ONLY when the reveal beat fires (an acknowledge/keep-secret/hold-it-over step is present), naming the
  // captive, the patron, and the kind of blood, so the twist reads as a concrete, weighed thing.
  {
    const bloodFired = g.nodes.some((n) =>
      new Set(['acknowledge-the-blood', 'keep-their-secret', 'hold-it-over-them']).has(n.props?.action as string),
    )
    const kin = bloodFired
      ? g.nodes.find((n) => n.props?.['role:captive'] && n.props?.kinToGiver && n.props?.kinTie)
      : null
    if (kin)
      cast.push(
        `Hidden blood — ${String(kin.props?.name ?? 'the one you freed')} is ${giverName}'s ${String(kin.props!.kinTie)} — a truth the patron buried, and now yours to keep or spend`,
      )
  }
  // A STALKER — a starving wilds predator driven out by the killing season to hunt a survive party.
  // Surfaced ONLY when the "wild has teeth" beat fires this run (a stand/drive/flee step is present),
  // so a latent stalker never dangles. Names the beast so the danger at the party's back is concrete.
  {
    const teethFired = g.nodes.some((n) =>
      new Set(['stand-and-fight', 'drive-it-off', 'cut-loose-and-run']).has(n.props?.action as string),
    )
    const beast = teethFired ? g.nodes.find((n) => n.props?.stalker) : null
    if (beast) cast.push(`Stalked by — ${describe(beast)}, driven out of the wild by the same killing season`)
  }
  // A DEADLINE — a captive whose fate falls at an hour, turning the rescue into a race. Surfaced as a
  // cast line ONLY when a clock beat fires this run (a race or too-late step is present), so a latent
  // deadline never dangles. The fate + the hour make the stakes concrete.
  {
    const doomed = g.nodes.find((n) => n.props?.doom && (n.props?.role as string) === 'captive')
    const clockAction = new Set([
      'punishing-pace',
      'risky-shortcut',
      'steady-pace',
      'drive-on',
      'too-late-avenge',
      'too-late-salvage',
    ])
    const clockFired = g.nodes.some((n) => clockAction.has(n.props?.action as string))
    if (doomed && clockFired) {
      const fate = String(doomed.props?.doomFate ?? '')
      const when = String(doomed.props?.doomWhen ?? '')
      if (fate && when) cast.push(`Deadline — ${fate}, ${when}`)
    }
  }
  // A SECOND CAPTIVE — held alongside the one you were sent for, the heart of a save-one dilemma.
  // Surfaced only when the choice beat fires this run, so a latent fellow captive never dangles.
  {
    const fellow = g.nodes.find((n) => n.props?.fellowCaptive)
    const choiceAction = new Set(['keep-contract', 'save-the-other', 'gamble-for-both'])
    const choiceFired = g.nodes.some((n) => choiceAction.has(n.props?.action as string))
    const plight = fellow?.props?.plight
    if (fellow && plight && choiceFired) cast.push(`Also held — ${describe(fellow)}: ${String(plight)}`)
  }
  // an EXPLORE target that conceals something — name the discovery up front so the reveal lands.
  if (objNode?.props?.revelation) cast.push(`What it hides — ${String(objNode.props.revelation)}`)
  const rivalNode = g.nodes.find((n) => (n.props?.role as string) === 'rival')
  if (rivalNode) cast.push(`Rival — ${describe(rivalNode)}`)
  const consNode = g.nodes.find((n) => (n.props?.role as string) === 'hidden-truth')
  if (consNode) cast.push(`Hidden truth — ${describe(consNode)}`)
  // YOU — surface the player's STATE, but only the standout axes (so most quests add no bland line);
  // these are what the reputation/luck/hidden-way beats react to, made legible to a reader/judge.
  const playerNode = g.nodes.find((n) => n.label === 'Player')
  if (playerNode) {
    const pp = playerNode.props ?? {}
    const num = (k: string) => Number(pp[k] ?? 0)
    const traits: string[] = []
    if (num('renown') >= 70) traits.push('renowned')
    if (num('infamy') >= 70) traits.push('feared')
    if (num('luck') >= 70) traits.push('fortune-favoured')
    if (pp.knowsSecretWays) traits.push('versed in hidden ways')
    if (traits.length) cast.push(`You — ${traits.join(', ')}`)
    // AN EPITHET earned — a NAME the world gives the player for this quest's notable deed (a reward beyond
    // coin/item/standing: worldgen stamps `epithet` + `epithetDeed` on the Player only for a notable
    // achievement). A concrete, lasting identity gain, matchable hereafter; surfaced as the reward it is.
    if (pp.epithet)
      cast.push(
        `A name earned — they will call you ${String(pp.epithet)} now, ${String(pp.epithetDeed ?? 'for this deed')}`,
      )
  }
  if (cast.length) {
    lines.push('CAST:')
    for (const c of cast) lines.push(`   · ${c}`)
  }
  // Count distinct endings (the axiom's End + any divergent-branch Ends). A quest that forks into
  // genuinely separate conclusions has >1 — surfaced up front so a judge can see real branching.
  const endCount = g.nodes.filter((n) => n.label === 'End').length
  if (endCount > 1) lines.splice(1, 0, `ENDINGS: ${endCount}  (the quest forks into ${endCount} separate conclusions)`)

  const seen = new Set<string>()
  let i = 0
  const act = (o: GNode) => (o.props?.interaction ? `[${String(o.props.interaction)}] ` : '')
  // a HIDDEN, player-exclusive way to progress (open only because of who the player is — a secret they
  // already know, a knack they have). Flagged so it reads as an optional alternative, not the norm.
  const hiddenTag = (o: GNode) => (o.props?.hidden ? '⊕ HIDDEN WAY (open to you alone) — ' : '')
  // LOOP COLLAPSE — the quantified gameplay loops (clear N ranks, hold N waves, chart N reaches,
  // wound the prisoner N times, fight N tournament bouts) are mechanically N beats but read as
  // monotonous repetition. Count them up front so the FIRST occurrence renders once with a "(×N)"
  // tally and the rest are suppressed — the mechanic is preserved, the prose stops repeating. The
  // mechanical `proceed` branch-join connector is dropped entirely.
  // `travel` is the grounded route-walk ("press on to the next place") — a real journey of N legs
  // that reads as filler when spelled out leg by leg, so it collapses to one journey line too.
  const LOOP_STEP_ACTIONS = new Set(['cull', 'repel-wave', 'chart', 'wound', 'travel'])
  const SUPPRESS_ACTIONS = new Set(['proceed'])
  const stepActCount = new Map<string, number>()
  const choiceNameCount = new Map<string, number>()
  for (const n of g.nodes) {
    const a = String(n.props?.action ?? '')
    if (n.label === 'Step' && LOOP_STEP_ACTIONS.has(a)) stepActCount.set(a, (stepActCount.get(a) ?? 0) + 1)
    if (n.label === 'Choice') {
      const nm = String(n.props?.name ?? '')
      choiceNameCount.set(nm, (choiceNameCount.get(nm) ?? 0) + 1)
    }
  }
  const renderedLoop = new Set<string>()
  // The journey's END (worldgen stamps role:route-end on it) — named in the collapsed travel line so
  // the journey stays GROUNDED ("…down the road to the Sunken Vault") rather than generic.
  const routeEnd = g.nodes.find((n) => n.label === 'Location' && n.props?.['role:route-end'] === true)
  const routeEndName = routeEnd?.props?.name ? String(routeEnd.props.name) : 'the objective'

  // OPTIONAL SETUP → LATER PAYOFF — make the causal line legible. A "fact" node that one EARLIER step
  // PRODUCES (an outgoing targets/affords/provides edge) and a LATER step CONSUMES (an outgoing requires
  // edge) is an optional-prep→payoff arc: the prep beat is a genuine fork (low-weight, fires only some
  // runs), and the gated payoff exists ONLY on the runs where the prep was taken. The shared node is the
  // precise signal — the quarry/objective is targeted but never required, so it is not mistaken for a
  // boon. Mark the prep "⊙ OPTIONAL" and the payoff "↪ opened by the optional step", so a reader (and the
  // judge) sees a direct earlier-choice → later-consequence line rather than two unrelated beats.
  const FACT_LABELS = new Set(['Item', 'NPC', 'Foe', 'Location', 'Faction'])
  const PROVIDE_EDGES = new Set(['targets', 'affords', 'provides'])
  const providerOf = new Map<string, string>() // factId -> the step that produced it
  const requirerOf = new Map<string, string>() // factId -> the step that consumes it
  for (const n of g.nodes) {
    // step-LIKE nodes only (plain steps AND choice options — both carry an action/objective). This
    // matters because some payoffs ARE a choice option that exists only when the boon was secured
    // ("walk in openly using the leverage you hold"), which is exactly the "an option opens up if you
    // have it" case. Facts (role-only Items) and the quarry/objective carry no action, so are excluded.
    if (!(n.props?.action || n.props?.objective)) continue
    for (const e of outE.get(n.id) ?? []) {
      const t = byId.get(e.target)
      if (!t || !FACT_LABELS.has(t.label)) continue
      if (e.label === 'requires') requirerOf.set(e.target, n.id)
      else if (PROVIDE_EDGES.has(e.label)) providerOf.set(e.target, n.id)
    }
  }
  const optionalSetupSteps = new Set<string>()
  const payoffSteps = new Set<string>()
  for (const [factId, provStep] of providerOf) {
    const reqStep = requirerOf.get(factId)
    if (reqStep && reqStep !== provStep) {
      optionalSetupSteps.add(provStep)
      payoffSteps.add(reqStep)
    }
  }
  const optionalTag = (n: GNode) => (optionalSetupSteps.has(n.id) ? '⊙ OPTIONAL — ' : '')
  const payoffTag = (id: string) =>
    payoffSteps.has(id) ? '  ↪ open to you only because you took that optional step earlier' : ''

  // DUNGEON-DELVE COLLAPSE — a quest into a dungeon fires one beat PER feature (every guarded room,
  // every hazard, every cache). On the large world a handmade dungeon has many of each, so spelled out
  // it reads as a monotonous, back-tracking grind ("fight past the foe… heading to «room»" ×8, the same
  // rooms recurring). Collapse the whole delve into ONE grounded line — how many rooms fought through,
  // hazards braved, caches lifted, and the notable rooms (its barracks, reliquary, sanctum) — pressing
  // to the deepest. The mechanic is preserved; the prose stops grinding.
  const DUNGEON_ACTIONS = new Set(['fight-through', 'get-past', 'loot'])
  const dungeonInfo = (() => {
    const steps = g.nodes.filter((n) => n.label === 'Step' && DUNGEON_ACTIONS.has(String(n.props?.action ?? '')))
    if (!steps.length) return null
    let foeN = 0
    let hazN = 0
    let cacheN = 0
    const roomsSeen = new Map<string, GNode>()
    for (const s of steps) {
      const a = String(s.props?.action ?? '')
      if (a === 'fight-through') foeN++
      else if (a === 'get-past') hazN++
      else cacheN++
      const rid = edgesOf(s.id, 'moves_to')[0]?.target
      const room = rid ? byId.get(rid) : null
      if (room) roomsSeen.set(room.id, room)
    }
    const rooms = [...roomsSeen.values()]
    const dungeonId = rooms.length ? edgesOf(rooms[0].id, 'within')[0]?.target : null
    const dungeonName = dungeonId ? String(byId.get(dungeonId)?.props?.name ?? 'the depths') : 'the depths'
    const deepest = rooms.reduce<GNode | null>(
      (best, rm) => (best && Number(best.props?.depth ?? 0) >= Number(rm.props?.depth ?? 0) ? best : rm),
      null,
    )
    const FUNCTIONAL = new Set([
      'barracks',
      'armory',
      'treasury',
      'reliquary',
      'sanctum',
      'throne',
      'boss-crypt',
      'assembly',
      'infirmary',
      'oratory',
      'storeroom',
    ])
    const notable = rooms
      .filter((rm) => FUNCTIONAL.has(String(rm.props?.roomType ?? '')))
      .map((rm) => String(rm.props?.name ?? '').replace(/^the /, '')) // "the armoury" → "armoury" (reads after "its")
      .filter(Boolean)
      .slice(0, 3)
    return {
      foeN,
      hazN,
      cacheN,
      dungeonName,
      deepestName: deepest ? String(deepest.props?.name ?? '') : '',
      notable,
      stage: String(steps[0].props?.stage ?? 'rising'),
    }
  })()
  // Walk a `then`-chain, rendering beats. A Choice whose options all REJOIN is rendered inline
  // (one continuation). A Choice with DIVERGING options — each leading to its OWN End, never
  // rejoining — is a HARD BRANCH: each branch is walked recursively to its distinct ending.
  const walk = (cur: string | null, indent: string): void => {
    while (cur && !seen.has(cur)) {
      seen.add(cur)
      const n = byId.get(cur)!
      const p = n.props ?? {}
      if (n.label === 'End') {
        lines.push(`${indent}END (${p.outcome ?? ''})`)
        return
      }
      if (n.label === 'Choice') {
        // Surface the OBSTACLE the choice is up against (its non-spine, non-option edge
        // → a Prerequisite/Location/Foe) so the decision reads with stakes, not in a vacuum.
        const obsE = (outE.get(cur) ?? []).find((e) => e.label !== 'then' && e.label !== 'choice')
        const obs = obsE && ENTITY_LABELS.has(byId.get(obsE.target)?.label ?? '') ? byId.get(obsE.target)! : null
        // A patron's ambush is a CONDITIONAL trigger — surface WHY it fired (a grasping/faithless
        // patron, or low standing), so the judge reads it as a dynamic, prepared-for interaction that
        // only fires when its condition holds, not an arbitrary one.
        const betrayWhy =
          obs?.props?.willBetray && obs.props?.betrayReason
            ? ` — ${BETRAY_WHY[String(obs.props.betrayReason)] ?? ''}`
            : ''
        const head = `${p.name ?? ''}${obs ? ` (blocked by ${describe(obs)})` : ''}${betrayWhy}`
        const opts = edgesOf(cur, 'choice').map((ce) => byId.get(ce.target)!)
        // a DIVERGING option continues by `then` to its own ending and never rejoins/fails.
        const diverging = opts.filter(
          (o) => edgesOf(o.id, 'then').length && !edgesOf(o.id, 'rejoin').length && !edgesOf(o.id, 'fails_to').length,
        )
        if (!diverging.length) {
          // SOFT choice — every option rejoins the one spine (inline; existing behaviour).
          // Compute the join (continuation) first, so a repeated loop-choice can be SUPPRESSED.
          let join = firstThen(cur) // gated branch anchor: Choice -then-> join
          for (const opt of opts) {
            const rj = edgesOf(opt.id, 'rejoin')[0]
            if (rj) join = rj.target
          }
          const cname = String(p.name ?? '')
          const ctotal = choiceNameCount.get(cname) ?? 1
          if (ctotal > 1 && renderedLoop.has(`c:${cname}`)) {
            cur = join ? firstThen(join) : null // a repeat of a loop-choice already tallied — suppressed
            continue
          }
          if (ctotal > 1) renderedLoop.add(`c:${cname}`)
          const xN = ctotal > 1 ? `  (×${ctotal})` : ''
          lines.push(`${indent}${String(++i).padStart(2)}. CHOICE — ${head}${xN}:`)
          for (const opt of opts) {
            const fail = edgesOf(opt.id, 'fails_to')[0]
            lines.push(
              `${indent}      • ${act(opt)}${objOf(opt)}${participantClause(opt.id)}${payoffTag(opt.id)}${fail ? `  → FAILS: ${byId.get(fail.target)!.props?.reason ?? ''}` : ''}${motivationLine(opt.id, indent + '   ')}`,
            )
          }
          cur = join ? firstThen(join) : null
          continue
        }
        // HARD BRANCH — a genuine fork: the rejoining options carry the main spine on to its
        // End; each diverging option runs its own little path to its OWN, different End.
        const rejoining = opts.filter((o) => edgesOf(o.id, 'rejoin').length)
        lines.push(`${indent}${String(++i).padStart(2)}. ⎇ HARD BRANCH — ${head} — forks into separate endings:`)
        if (rejoining.length) {
          lines.push(`${indent}   ┌─ stay the course:`)
          for (const opt of rejoining)
            lines.push(
              `${indent}   │   • ${act(opt)}${objOf(opt)}${participantClause(opt.id)}${payoffTag(opt.id)}${motivationLine(opt.id, indent + '   │')}`,
            )
          const join = edgesOf(rejoining[0].id, 'rejoin')[0]?.target ?? null
          walk(join ? firstThen(join) : null, `${indent}   │   `)
        }
        for (const opt of diverging) {
          lines.push(
            `${indent}   ├─ DIVERGE — ${act(opt)}${objOf(opt)}${participantClause(opt.id)}${payoffTag(opt.id)}:${motivationLine(opt.id, indent + '   │')}`,
          )
          walk(firstThen(opt.id), `${indent}   │   `)
        }
        return
      }
      if (n.label === 'Step' && p.action === 'split') {
        lines.push(`${indent}${String(++i).padStart(2)}. MEANWHILE (in parallel): ${p.objective ?? ''}`)
        for (const ce of edgesOf(cur, 'choice'))
          lines.push(`${indent}      ∥ ${objOf(byId.get(ce.target)!)}${participantClause(ce.target)}`)
        lines.push(`${indent}      ⇒ regroup once all are done`)
        const regroup = firstThen(cur) // fork -then-> regroup (barrier)
        cur = regroup ? firstThen(regroup) : null
        continue
      }
      if (n.label === 'Step') {
        const a = String(p.action ?? '')
        if (a === 'transition') {
          lines.push(`${indent}·  (scene shifts) ${p.objective ?? ''}`)
          cur = firstThen(cur)
          continue
        }
        if (SUPPRESS_ACTIONS.has(a)) {
          cur = firstThen(cur) // a mechanical branch-join connector — omitted
          continue
        }
        if (LOOP_STEP_ACTIONS.has(a)) {
          if (renderedLoop.has(`s:${a}`)) {
            cur = firstThen(cur) // a repeat of a loop already tallied — suppressed
            continue
          }
          renderedLoop.add(`s:${a}`)
          const total = stepActCount.get(a) ?? 1
          // A multi-leg JOURNEY collapses to ONE line for the whole road (no per-stop "heading to X",
          // which would name only the first leg) — "press on … (×N legs)".
          if (a === 'travel' && total > 1) {
            lines.push(
              `${indent}${String(++i).padStart(2)}. [${p.stage}/travel] press on down the road to ${routeEndName}  (×${total} legs)`,
            )
            cur = firstThen(cur)
            continue
          }
          const xN = total > 1 ? `  (×${total})` : ''
          lines.push(
            `${indent}${String(++i).padStart(2)}. [${p.stage}/${p.interaction}] ${p.objective}${participantClause(cur)}${xN}${motivationLine(cur, indent)}`,
          )
          cur = firstThen(cur)
          continue
        }
        // DUNGEON DELVE — the whole room-by-room crawl collapses to ONE grounded line (see pre-pass).
        if (DUNGEON_ACTIONS.has(a) && dungeonInfo) {
          if (renderedLoop.has('dungeon-delve')) {
            cur = firstThen(cur) // a later delve beat already folded into the summary — suppressed
            continue
          }
          renderedLoop.add('dungeon-delve')
          const di = dungeonInfo
          const parts: string[] = []
          if (di.foeN) parts.push(`fight past ${di.foeN} guarded room${di.foeN > 1 ? 's' : ''}`)
          if (di.hazN) parts.push(`brave ${di.hazN} hazard${di.hazN > 1 ? 's' : ''}`)
          if (di.cacheN) parts.push(`lift ${di.cacheN} cache${di.cacheN > 1 ? 's' : ''}`)
          const notable = di.notable.length ? ` (its ${di.notable.join(', ')})` : ''
          const dest = di.deepestName ? `, pressing through to ${di.deepestName}` : ''
          lines.push(
            `${indent}${String(++i).padStart(2)}. [${di.stage}/combat] delve ${di.dungeonName}${notable} — ${parts.join(', ')}${dest}`,
          )
          cur = firstThen(cur)
          continue
        }
        lines.push(
          `${indent}${String(++i).padStart(2)}. [${p.stage}/${p.interaction}] ${optionalTag(n)}${hiddenTag(n)}${p.objective}${participantClause(cur)}${payoffTag(cur)}${rewardClause(cur)}${motivationLine(cur, indent)}`,
        )
        cur = firstThen(cur)
        continue
      }
      cur = firstThen(cur)
    }
  }
  walk(edgesOf(start.id, 'begins')[0]?.target ?? firstThen(start.id), '')
  const beats = g.nodes.filter((n) => n.label === 'Step' && n.props?.action !== 'transition').length
  return { key, goal, beats, story: lines.join('\n') }
}

export function reifyAll(dir: string = QUESTS_DIR): ReifiedQuest[] {
  return readdirSync(dir)
    .filter((f) => f.endsWith('.sample.graph.json'))
    .sort()
    .map((f) => reifyQuest(f, dir))
}

// CLI: print every reified quest.
if (process.argv[1] && fileURLToPath(import.meta.url) === join(process.argv[1])) {
  for (const q of reifyAll()) console.log(`\n===== ${q.key.toUpperCase()} (${q.beats} beats) =====\n${q.story}`)
}
