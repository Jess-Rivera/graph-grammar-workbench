import { lit } from 'graph-grammar'
import { matchModule, type BeatDescriptor } from '../kit.ts'

// ============================================================================
// KNOWLEDGE GATES — an OPTIONAL, loosely-coupled layer (universal; fires only when
// the world seeded a secret an NPC holds). A secret (`Knowledge`: a password, a
// place, a hidden identity) is `known_by` an NPC behind a GATE — enough party
// affinity with the holder, or a skill check. How obtaining it PAYS OFF is set by
// the secret's `mode`:
//   • lore     — completely optional; the reveal itself is the reward (flavour).
//   • shortcut — optional; the secret opens a safer / faster way (an easier path).
//   • required — the matter turns on it; a pivotal beat fires once it is in hand.
//
// The affinity gate is resolved to a boolean `gateOpen` at worldgen (the engine
// compares a prop to a LITERAL, not across nodes), and a "win favour" beat can flip
// a closed affinity gate open in-quest — so a high gate can be EARNED, not only
// pre-met. Skill gates are cleared by a skill-check reveal beat.
// ============================================================================

// The holder NPC — gated on `role exists` so a secret only comes into play when its
// holder is someone the QUEST actually involves (the giver, the captive, the
// counterpart, …), not an unrelated bystander. This is the loose coupling: a world
// brimming with secrets, but a quest only touches the ones its own cast hold.
const holder = {
  id: 'npc',
  label: 'NPC' as const,
  where: [
    { key: 'role', op: 'exists' as const },
    { key: 'dead', op: 'absent' as const },
  ],
}
const heldBy = { from: 'kw', to: 'npc', label: 'known_by' }

// The heist vault's hidden-passage secret is HEIST architecture — it has its own dedicated beats
// (`hs-learn-secret-way`, matched via the secret's `about`→vault edge) and a covert-entry payoff the
// front door never offers. This generic, universal knowledge layer must NOT also claim it, or a hunt /
// slay / fetch ends up "wresting a treasury-passage secret" out of an NPC — pure off-theme heist
// machinery in a quest that has no vault. Spread into every generic Knowledge match so the layer only
// ever touches genuine NPC-held secrets (a password, a place, a hidden identity), never the vault way.
const notPassage = { key: 'passageSecret', op: 'absent' as const }

// Roles the party is ALLIED WITH or PROTECTING — never COERCE (intimidate / bribe / seduce /
// torture) the captive you came to save, the charge you escort, or the patron who hired you.
// Coercive extraction is for the reluctant and the adversarial (a culprit, a counterpart, an
// unroled witness), not your own side. (Cooperative reveals — confide, appeal-to-honour — stay
// open to allies: an ally simply telling you is fine.) Spread into a coercive beat's `where`.
const notAllied = [
  { key: 'role:giver', op: 'absent' as const },
  { key: 'role:captive', op: 'absent' as const },
  { key: 'role:charge', op: 'absent' as const },
  { key: 'role:protected', op: 'absent' as const },
]

export const modules: BeatDescriptor[] = [
  // Win a closed affinity gate open: court the holder until they trust the party enough.
  matchModule({
    key: 'kn-win-favour',
    title: 'Win the holder’s favour',
    stage: 'rising',
    requires: ['Speech'],
    weight: 3,
    uncapped: true,
    repeatable: true,
    description:
      'Court the secret-holder’s trust until their affinity is enough to loosen their tongue (opens a closed affinity gate).',
    step: {
      action: 'court-favour',
      objective: 'win the holder over until they trust the party enough to talk',
      completion: 'the holder warms to the party',
      interaction: 'dialogue',
    },
    match: {
      nodes: [
        {
          id: 'kw',
          label: 'Knowledge',
          where: [
            { key: 'gateKind', op: 'eq', value: 'affinity' },
            { key: 'gateOpen', op: 'eq', value: false },
            { key: 'revealed', op: 'absent' },
            notPassage,
          ],
          set: { gateOpen: lit(true) },
        },
        holder,
      ],
      edges: [heldBy],
    },
    links: [{ to: 'npc', label: 'involves' }],
  }),

  // Affinity gate open (pre-met or won) → the holder confides the secret.
  matchModule({
    key: 'kn-confide',
    title: 'The holder confides',
    stage: 'rising',
    weight: 4,
    uncapped: true,
    repeatable: true,
    description: 'With enough standing, the holder confides what they know — the secret is in the party’s hands.',
    step: {
      action: 'learn',
      objective: 'hear out the secret the holder has agreed to share',
      completion: 'the secret is known',
      interaction: 'dialogue',
    },
    match: {
      nodes: [
        {
          id: 'kw',
          label: 'Knowledge',
          where: [
            { key: 'gateKind', op: 'eq', value: 'affinity' },
            { key: 'gateOpen', op: 'eq', value: true },
            { key: 'revealed', op: 'absent' },
            notPassage,
          ],
          set: { revealed: lit(true) },
        },
        holder,
      ],
      edges: [heldBy],
    },
    links: [
      { to: 'npc', label: 'involves' },
      { to: 'kw', label: 'targets' },
    ],
    motivation: { drive: 'to prove worthy of the trust they have placed in you', toward: 'npc' },
  }),

  // Skill gate → wring the secret loose with a skill check.
  matchModule({
    key: 'kn-wrest',
    title: 'Wrest out the secret',
    stage: 'rising',
    requires: ['SkillCheck'],
    weight: 4,
    uncapped: true,
    repeatable: true,
    description:
      'Pry the secret loose with a skill check — reading the holder, catching the lie, or piecing it together.',
    step: {
      action: 'discern',
      objective: 'wring the guarded secret loose by skill',
      completion: 'the secret is teased out',
      interaction: 'skillcheck',
      check: { skill: 'insight', difficulty: 'moderate' },
    },
    match: {
      nodes: [
        {
          id: 'kw',
          label: 'Knowledge',
          where: [{ key: 'gateKind', op: 'eq', value: 'skill' }, { key: 'revealed', op: 'absent' }, notPassage],
          set: { revealed: lit(true) },
        },
        holder,
      ],
      edges: [heldBy],
    },
    links: [
      { to: 'npc', label: 'involves' },
      { to: 'kw', label: 'targets' },
    ],
  }),

  // ── TRAIT-GATED EXTRACTION ──────────────────────────────────────────────────
  // Alternative ways to wrest a secret loose, each AVAILABLE only by the holder's own
  // disposition (their personality axes). They bypass the secret's normal affinity/skill
  // gate — you don't need a cowardly holder's trust if you can frighten them — so the
  // approaches that EXIST for a given secret emerge from WHO holds it. Each reveals the
  // secret directly. (See the torture path + reorientation for what happens if a holder dies.)

  // COWARDLY holder (low valor) → frighten the secret out of them.
  matchModule({
    key: 'kn-intimidate',
    title: 'Frighten out the secret',
    stage: 'rising',
    requires: ['Speech'],
    weight: 4,
    uncapped: true,
    repeatable: true,
    description:
      'A cowardly holder (low valor) can be cowed — lean on their fear until they give up what they know, no trust or skill needed.',
    step: {
      action: 'intimidate',
      objective: 'frighten the secret out of a holder with no stomach for a fight',
      completion: 'cowed, they blurt out what they know',
      interaction: 'skillcheck',
    },
    match: {
      nodes: [
        {
          id: 'kw',
          label: 'Knowledge',
          where: [{ key: 'revealed', op: 'absent' }, notPassage],
          set: { revealed: lit(true) },
        },
        {
          id: 'npc',
          label: 'NPC',
          where: [
            { key: 'role', op: 'exists' },
            { key: 'dead', op: 'absent' },
            ...notAllied,
            { key: 'valor', op: 'lte', value: 30 },
          ],
        },
      ],
      edges: [heldBy],
    },
    links: [
      { to: 'npc', label: 'involves' },
      { to: 'kw', label: 'targets' },
    ],
    motivation: { drive: 'to break their nerve before they think better of staying silent', toward: 'npc' },
  }),

  // GREEDY holder (high greed) → simply buy the secret.
  matchModule({
    key: 'kn-bribe',
    title: 'Buy the secret',
    stage: 'rising',
    requires: ['ItemAcquisition'],
    weight: 4,
    uncapped: true,
    repeatable: true,
    description: 'A greedy holder (high greed) has a price — pay it and the secret is yours, no trust or skill needed.',
    step: {
      action: 'bribe',
      objective: 'meet the greedy holder’s price for what they know',
      completion: 'coin changes hands and so does the secret',
      interaction: 'acquisition',
    },
    match: {
      nodes: [
        {
          id: 'kw',
          label: 'Knowledge',
          where: [{ key: 'revealed', op: 'absent' }, notPassage],
          set: { revealed: lit(true) },
        },
        {
          id: 'npc',
          label: 'NPC',
          where: [
            { key: 'role', op: 'exists' },
            { key: 'dead', op: 'absent' },
            ...notAllied,
            { key: 'greed', op: 'gte', value: 70 },
          ],
        },
      ],
      edges: [heldBy],
    },
    links: [
      { to: 'npc', label: 'involves' },
      { to: 'kw', label: 'targets' },
    ],
  }),

  // LUSTFUL holder (high lust) → charm / tempt the secret loose.
  matchModule({
    key: 'kn-seduce',
    title: 'Charm out the secret',
    stage: 'rising',
    requires: ['Speech'],
    weight: 4,
    uncapped: true,
    repeatable: true,
    description:
      'A holder of strong appetites (high lust) can be tempted — charm the secret loose where trust and threats would fail.',
    step: {
      action: 'tempt',
      objective: 'play on a holder’s appetites to draw the secret out',
      completion: 'beguiled, they let the secret slip',
      interaction: 'dialogue',
    },
    match: {
      nodes: [
        {
          id: 'kw',
          label: 'Knowledge',
          where: [{ key: 'revealed', op: 'absent' }, notPassage],
          set: { revealed: lit(true) },
        },
        {
          id: 'npc',
          label: 'NPC',
          where: [
            { key: 'role', op: 'exists' },
            { key: 'dead', op: 'absent' },
            ...notAllied,
            { key: 'lust', op: 'gte', value: 70 },
          ],
        },
      ],
      edges: [heldBy],
    },
    links: [
      { to: 'npc', label: 'involves' },
      { to: 'kw', label: 'targets' },
    ],
  }),

  // HONOURABLE holder (high honor) → appeal to their principles / a shared cause.
  matchModule({
    key: 'kn-appeal',
    title: 'Appeal to their honour',
    stage: 'rising',
    requires: ['Speech'],
    weight: 4,
    uncapped: true,
    repeatable: true,
    description:
      'An honourable holder (high honor) cannot be bought or cowed, but will yield the secret to a just cause — appeal to their principles.',
    step: {
      action: 'appeal',
      objective: 'appeal to an honourable holder’s principles and a cause they cannot refuse',
      completion: 'persuaded it is right, they share what they know',
      interaction: 'dialogue',
    },
    match: {
      nodes: [
        {
          id: 'kw',
          label: 'Knowledge',
          where: [{ key: 'revealed', op: 'absent' }, notPassage],
          set: { revealed: lit(true) },
        },
        {
          id: 'npc',
          label: 'NPC',
          where: [
            { key: 'role', op: 'exists' },
            { key: 'dead', op: 'absent' },
            { key: 'honor', op: 'gte', value: 70 },
          ],
        },
      ],
      edges: [heldBy],
    },
    links: [
      { to: 'npc', label: 'involves' },
      { to: 'kw', label: 'targets' },
    ],
  }),

  // ── DEATH + REORIENTATION ───────────────────────────────────────────────────
  // Something can GO WRONG: a frail holder pressed too hard dies before they talk, and the
  // quest must reorient around the loss. This is the first "the plan failed — adapt" mechanic,
  // built on the individual's `constitution` (a low score = a frail body that gives out).

  // A FRAIL holder (low constitution) leaned on too hard dies before breaking — the secret all
  // but lost with them. Low weight, so the gentler extraction paths usually win the race; this
  // is the occasional thing that goes wrong. Never the giver (the quest still ends with them).
  matchModule({
    key: 'kn-dies-under-duress',
    title: 'The holder dies under torture',
    stage: 'rising',
    requires: ['Combat'],
    weight: 3,
    uncapped: true,
    repeatable: true,
    description:
      'FAILURE CONDITION — torture a FRAIL holder (low constitution) for the secret and they die before they talk; the secret dies with them unless it can be recovered another way.',
    step: {
      action: 'lose-holder',
      objective: 'put a frail holder to torture for the secret',
      completion: 'their body gives out before they break — and the secret with them',
      interaction: 'system',
    },
    match: {
      nodes: [
        { id: 'kw', label: 'Knowledge', where: [{ key: 'revealed', op: 'absent' }, notPassage] },
        {
          id: 'npc',
          label: 'NPC',
          where: [
            { key: 'role', op: 'exists' },
            { key: 'dead', op: 'absent' },
            ...notAllied,
            { key: 'constitution', op: 'lte', value: 40 },
          ],
          set: { dead: lit(true) },
        },
      ],
      edges: [heldBy],
    },
    links: [
      { to: 'npc', label: 'involves' },
      { to: 'kw', label: 'targets' },
    ],
  }),

  // STURDY holder (high constitution) → torture WORKS: they endure, then break and talk. The
  // brutal counterpart to kn-dies-under-duress — same approach, opposite outcome, decided by the
  // holder's own resilience. (So "torture" is a real option that can succeed OR go fatally wrong.)
  matchModule({
    key: 'kn-force-talk',
    title: 'Torture out the secret',
    stage: 'rising',
    requires: ['Combat'],
    weight: 3,
    uncapped: true,
    repeatable: true,
    description:
      'A sturdy holder (high constitution) endures torture and finally breaks, giving up the secret — the brutal extraction that succeeds where a frail holder would have died.',
    step: {
      action: 'force-talk',
      objective: 'put a hardy holder to torture until they break',
      completion: 'they endure, then break, and the secret is wrung out',
      interaction: 'combat',
    },
    match: {
      nodes: [
        {
          id: 'kw',
          label: 'Knowledge',
          where: [{ key: 'revealed', op: 'absent' }, notPassage],
          set: { revealed: lit(true) },
        },
        {
          id: 'npc',
          label: 'NPC',
          where: [
            { key: 'role', op: 'exists' },
            { key: 'dead', op: 'absent' },
            ...notAllied,
            { key: 'constitution', op: 'gte', value: 45 },
          ],
          set: { tortured: lit(true) },
        },
      ],
      edges: [heldBy],
    },
    links: [
      { to: 'npc', label: 'involves' },
      { to: 'kw', label: 'targets' },
    ],
  }),

  // REORIENTATION — the holder of a REQUIRED secret is dead, so the matter cannot simply end:
  // the quest pivots to recovering the secret the hard way (what they left behind, a confidant,
  // the marks of their work). For lore/shortcut secrets there is no recovery — the death is a
  // permanent loss, which is what gives the failure teeth.
  matchModule({
    key: 'kn-recover-lost-secret',
    title: 'Recover the lost secret',
    stage: 'rising',
    requires: ['Investigation'],
    weight: 6,
    uncapped: true,
    repeatable: true,
    description:
      'REORIENTATION — when the holder of a still-needed secret (required or shortcut) has died, piece it back together the hard way so the quest can go on. A pure-lore secret is simply lost — that permanent loss is what gives the death teeth.',
    step: {
      action: 'recover',
      objective: 'with the holder dead, piece the lost secret back together the hard way',
      completion: 'salvaged from what they left behind, the secret is back in hand',
      interaction: 'skillcheck',
    },
    match: {
      nodes: [
        {
          id: 'kw',
          label: 'Knowledge',
          where: [{ key: 'mode', op: 'neq', value: 'lore' }, { key: 'revealed', op: 'absent' }, notPassage],
          set: { revealed: lit(true) },
        },
        { id: 'npc', label: 'NPC', where: [{ key: 'dead', op: 'eq', value: true }] },
      ],
      edges: [heldBy],
    },
    links: [
      { to: 'npc', label: 'involves' },
      { to: 'kw', label: 'targets' },
    ],
  }),

  // Mode SHORTCUT — the revealed secret opens a safer, faster way (an easier path).
  matchModule({
    key: 'kn-easier-path',
    title: 'A safer way opens',
    stage: 'rising',
    weight: 5,
    uncapped: true,
    repeatable: true,
    description: 'The secret (mode: shortcut) opens a safer, faster way — an easier path through the quest.',
    step: {
      // Applying a known shortcut for advantage — a wits call on the secret, not a journey; a
      // check grounds it (something to roll) rather than a locationless travel auto-advance.
      action: 'shortcut',
      objective: 'put the secret to use to take a safer, faster way',
      completion: 'an easier path lies open',
      interaction: 'skillcheck',
      check: { skill: 'wits', difficulty: 'easy' },
    },
    match: {
      nodes: [
        {
          id: 'kw',
          label: 'Knowledge',
          where: [
            { key: 'mode', op: 'eq', value: 'shortcut' },
            { key: 'revealed', op: 'eq', value: true },
            { key: 'used', op: 'absent' },
            notPassage,
          ],
          set: { used: lit(true) },
        },
      ],
    },
    links: [{ to: 'kw', label: 'requires' }],
  }),

  // Mode REQUIRED — the matter turns on the secret; a pivotal beat fires once it is in hand.
  matchModule({
    key: 'kn-pivotal',
    title: 'The secret is pivotal',
    stage: 'falling',
    weight: 6,
    uncapped: true,
    repeatable: true,
    description:
      'The secret (mode: required) is the thing the whole matter turned on — without it the trail would have gone cold.',
    step: {
      action: 'act-on',
      objective: 'act on the secret the matter turned on',
      completion: 'the way forward, shut without it, is open',
      interaction: 'decision',
    },
    match: {
      nodes: [
        {
          id: 'kw',
          label: 'Knowledge',
          where: [
            { key: 'mode', op: 'eq', value: 'required' },
            { key: 'revealed', op: 'eq', value: true },
            { key: 'used', op: 'absent' },
            notPassage,
          ],
          set: { used: lit(true) },
        },
      ],
    },
    links: [{ to: 'kw', label: 'requires' }],
  }),
]
