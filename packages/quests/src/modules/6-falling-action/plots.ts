import { lit } from 'graph-grammar'
import { bondRevealModule, matchModule, type BeatDescriptor } from '../kit.ts'

// composable reversals that land as the climax's consequences settle, NOT already
// covered by ./index.ts. Each is one atomic falling-action Step (some materialise
// the actor or Consequence the reversal turns on). Keys are prefixed 'pt-' (plot
// twist). They chain into the falling stage in random order alongside the base
// beats.
export const PLOT_TWISTS: BeatDescriptor[] = [
  // the victim was the villain — NOW MATCH-DRIVEN. Instead of minting a "supposed
  // victim", it MATCHES the very NPC the party set out to save (the seeded captive)
  // and unmasks THEM as the instigator — the existing entity, re-cast. Fires once
  // (the captive is flagged `unmasked`); can only fire in a quest that has a captive.
  matchModule({
    key: 'pt-victim-was-villain',
    title: 'The victim was the villain',
    stage: 'falling',
    weight: 4,
    uncapped: true,
    description:
      'Match the NPC the party came to save (the captive) and reveal them as the instigator — no "supposed victim" invented.',
    step: {
      // A confrontation with the unmasked NPC (involves them) — a report grounds it on that face,
      // rather than a locationless decision with nothing to roll and no one to confront.
      action: 'unmask',
      objective: 'confront the truth that the one you came to save was behind it all',
      completion: 'the party reckons with having served the real culprit',
      interaction: 'report',
    },
    match: {
      nodes: [
        {
          id: 'v',
          label: 'NPC',
          where: [
            { key: 'role:captive', op: 'eq', value: true },
            { key: 'unmasked', op: 'absent' },
          ],
          set: { unmasked: lit(true) },
        },
      ],
    },
    links: [{ to: 'v', label: 'involves' }],
  }),
  // the villain is someone you love — NOW MATCH-DRIVEN. Instead of minting a "beloved
  // stranger", it MATCHES the `bond` edge the world seeded between the antagonist Foe
  // and the giver, and reveals THAT existing relationship. Fires only when the world
  // actually bound them (see worldgen + seededSpineAxiom.bond); otherwise impossible.
  bondRevealModule({
    key: 'pt-villain-is-loved',
    title: 'The villain is someone you know',
    description:
      'Reveal the world-seeded bond: the foe the party hunts is no stranger but someone bound to the very patron who set them on the task — kin, a former love, the patron’s old mentor, a war-comrade, an oathmate, or the one who once saved their life (the exact tie + the remembered moment are surfaced in the cast). Matched from the world, not invented.',
    step: {
      // The reveal is grounded ON the foe and the patron it binds (bondRevealModule involves both) —
      // a report plays it out at those faces rather than a locationless decision with nothing to roll.
      action: 'recognise',
      objective:
        'face the revelation that the foe you hunt is bound by an old, personal tie to the patron who set you on them',
      completion: 'the party reckons with the cost of finishing the task against someone they once knew',
      interaction: 'report',
    },
  }),
  // taken off the case — MATCH-DRIVEN: the very patron (giver) who set the party on
  // the task pulls them off it. Matches the existing NPC:giver; no authority invented.
  matchModule({
    key: 'pt-taken-off-the-case',
    title: 'Taken off the case',
    stage: 'falling',
    weight: 4,
    uncapped: true,
    description: 'The patron who gave the quest revokes the party’s mandate at the worst moment, sidelining them.',
    step: {
      action: 'stand-down',
      objective: 'absorb being pulled off the matter by the very patron who set you on it',
      completion: 'the party’s mandate is withdrawn and they are left on the outside',
      interaction: 'dialogue',
    },
    match: {
      nodes: [
        {
          id: 'giver',
          label: 'NPC',
          where: [
            { key: 'role:giver', op: 'eq', value: true },
            { key: 'revoked', op: 'absent' },
          ],
          set: { revoked: lit(true) },
        },
      ],
    },
    links: [{ to: 'giver', label: 'involves' }],
  }),
  // the danger was trying to communicate — MATCH-DRIVEN: surface the latent
  // Consequence(kind:misread) the world seeded; no invented "message".
  matchModule({
    key: 'pt-danger-was-communicating',
    title: 'The danger was trying to communicate',
    stage: 'falling',
    weight: 4,
    uncapped: true,
    description: 'Surface the seeded hidden truth: what the party fought was trying to make contact, not to harm.',
    step: {
      action: 'reinterpret',
      objective: 'piece together that the danger had been trying to communicate, not to harm',
      completion: 'the party grasps the meaning they nearly destroyed',
      interaction: 'skillcheck',
      check: { skill: 'lore', difficulty: 'moderate' },
    },
    match: {
      nodes: [
        {
          id: 'cons',
          label: 'Consequence',
          where: [
            { key: 'role:hidden-truth', op: 'eq', value: true },
            { key: 'kind', op: 'eq', value: 'misread' },
            { key: 'surfaced', op: 'absent' },
          ],
          set: { surfaced: lit(true), name: lit('a message understood too late') },
        },
      ],
    },
    links: [{ to: 'cons', label: 'triggers' }],
  }),
  // (pt-take-them-alive RETIRED — it fired in the FALLING aftermath, i.e. AFTER the kill climax, so
  //  "defeat the foe" then "take it alive" contradicted itself (the judge caught it: slay coherence 5).
  //  The spare-the-foe intent is now served correctly by wq-worthy-quarry's "offer terms" option,
  //  which forks BEFORE the kill and only for an INTELLIGENT quarry — a mindless beast is simply slain.)
  // you caused this — MATCH-DRIVEN: surface the latent Consequence(kind:self-caused).
  matchModule({
    key: 'pt-you-caused-this',
    title: 'You caused this',
    stage: 'falling',
    weight: 4,
    uncapped: true,
    description: 'Surface the seeded hidden truth: the party’s own earlier act set the whole affair in motion.',
    step: {
      // Facing evidence of your own hand in it is an insight reckoning — a check grounds it (the
      // truth surfaced, not a bound NPC to report to).
      action: 'reckon',
      objective: 'reckon with evidence that the party’s own earlier act caused this',
      completion: 'the party owns their part in what unfolded',
      interaction: 'report',
      check: { skill: 'insight', difficulty: 'moderate' },
    },
    match: {
      nodes: [
        {
          id: 'cons',
          label: 'Consequence',
          where: [
            { key: 'role:hidden-truth', op: 'eq', value: true },
            { key: 'kind', op: 'eq', value: 'self-caused' },
            { key: 'surfaced', op: 'absent' },
          ],
          set: { surfaced: lit(true), name: lit('a self-inflicted reckoning') },
        },
      ],
    },
    links: [{ to: 'cons', label: 'triggers' }],
  }),
  // a rival moves on your prize — MATCH-DRIVEN: match the rival Faction the world seeded
  // as coveting the prize. Reframed to fire AFTER the climax WITHOUT contradicting it: the
  // rival, beaten to the prize, now tries to WREST it from you on the way out — a coherent
  // confrontation that follows from the win, not "they got it first" (which contradicted a
  // climax in which you had already taken it — the judge flagged exactly that on fetch/heist).
  matchModule({
    key: 'pt-rival-beat-you',
    title: 'A rival moves on your prize',
    stage: 'falling',
    weight: 4,
    uncapped: true,
    requires: ['Faction'],
    description:
      'Match the rival faction the world seeded as coveting the prize — beaten to it, they move to take it from you before you can deliver it.',
    step: {
      action: 'fend-off',
      objective: 'fend off the rival faction’s bid to seize the prize from you before you can get clear',
      completion: 'the rival is driven off and the prize stays in your hands',
      interaction: 'combat',
    },
    match: {
      nodes: [
        {
          id: 'rival',
          label: 'Faction',
          where: [
            { key: 'role:rival', op: 'eq', value: true },
            { key: 'beaten', op: 'absent' },
          ],
          set: { beaten: lit(true), stance: lit('thwarted') },
        },
      ],
    },
    links: [{ to: 'rival', label: 'involves' }],
  }),
  // the real target was someone you protect — MATCH-DRIVEN: match the very charge the
  // party is escorting and reveal THEM as the real target; no invented ward.
  matchModule({
    key: 'pt-real-target-protected',
    title: 'The real target was someone you protect',
    stage: 'falling',
    weight: 4,
    uncapped: true,
    description: 'Match the charge the party is escorting and reveal they were the real target all along.',
    step: {
      // A turn-to-the-charge realisation, grounded ON the charge (involves) — not a journey, so it
      // reads as a beat you play out at the ward's side, not a locationless travel auto-advance.
      action: 'realise',
      objective: 'realise the one you are escorting was the real target all along, and turn to shield them',
      completion: 'the party turns to shield the one they were meant to protect',
      interaction: 'report',
    },
    match: {
      nodes: [
        {
          id: 'ward',
          label: 'NPC',
          where: [
            { key: 'role:charge', op: 'eq', value: true },
            { key: 'revealed', op: 'absent' },
          ],
          set: { revealed: lit(true) },
        },
      ],
    },
    links: [{ to: 'ward', label: 'involves' }],
  }),
]
