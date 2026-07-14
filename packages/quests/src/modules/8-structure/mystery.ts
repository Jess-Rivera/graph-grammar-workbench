import { lit, pn } from 'graph-grammar'
import { matchModule, branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE MYSTERY — give investigate a real whodunit payoff: suspects with faces, and an ACCUSATION that
// can go right, go tragically wrong, or turn up a sympathetic truth. The culprit stays unknown until
// the end (no spoiler), but the suspects are real people at the scene, and naming one is a real,
// fallible choice — the heart of a good investigation (Disco/Pentiment/Witcher mysteries):
//   • WEIGH THE SUSPECTS (rising) — two real folk at the scene, each with means and motive to weigh.
//   • THE ACCUSATION (falling) — name them with the proof (rejoin → the expose), gamble a hasty
//     accusation (DIVERGE: you may have damned an innocent while the guilty walk), or uncover that the
//     culprit was driven to it and the real guilt lies higher (DIVERGE: expose the power behind it).
//
// A COMBAT-KIND investigation has no culprit to accuse but a SOURCE WITH TEETH — a beast/blight out of
// the wilds (worldgen flags the scene `combatSource` and binds a real high-threat wilds Foe `role:source`).
// For those, the two person-whodunit beats GATE OFF (a NAC on the combatSource scene — you don't put a
// man on trial for what a monster did) and two combat-investigation beats take their place:
//   • CUT FOR SIGN (rising) — read the kills and tracks back to where the thing dens.
//   • THE SOURCE HAS TEETH (falling) — face it: corner and slay it (rejoin → deal with the source),
//     bring word and leave it for stronger hands (DIVERGE), or seal its lair and trap it (DIVERGE).
// Investigate only; grounded in real suspects, or a real wilds foe, at the scene.

// gate: a person-whodunit beat must NOT fire when the wrong is a beast/blight (the scene is combatSource).
const notCombatSource = [
  { nodes: [pn('beast', 'Location', { predicates: [{ key: 'combatSource', op: 'eq', value: true }] })], edges: [] },
]

export const modules: BeatDescriptor[] = [
  matchModule({
    key: 'mq-weigh-suspects',
    title: 'Weigh the suspects',
    stage: 'rising',
    uncapped: true,
    weight: 5,
    requires: ['Investigation'],
    description:
      'The investigation has faces now: two folk at the scene, each with means and a motive of their own. Weigh them — the wrong one named is a life ruined. Matches two real NPCs at the scene of the crime.',
    step: {
      action: 'weigh',
      objective: 'weigh the folk at the scene who each had means and motive — which of them did it?',
      completion: 'the suspects are drawn into focus, and none of them is cleanly innocent',
      interaction: 'skillcheck',
      check: { skill: 'insight', difficulty: 'moderate' },
    },
    match: {
      nodes: [
        { id: 'scene', label: 'Location', where: [{ key: 'role:home', op: 'eq', value: true }] },
        { id: 's1', label: 'NPC', where: [{ key: 'role', op: 'absent' }] },
        { id: 's2', label: 'NPC', where: [{ key: 'role', op: 'absent' }] },
      ],
      edges: [
        { from: 's1', to: 'scene', label: 'at' },
        { from: 's2', to: 'scene', label: 'at' },
      ],
      nac: notCombatSource,
    },
    links: [
      { to: 's1', label: 'involves' },
      { to: 's2', label: 'involves' },
    ],
    motivation: { drive: 'to be sure of the guilty before a name is spoken aloud', toward: 's1' },
  }),

  branchMatchModule({
    key: 'mq-the-accusation',
    title: 'The accusation',
    stage: 'falling',
    uncapped: true,
    weight: 8,
    requires: ['Investigation'],
    description:
      'The moment of judgment: name who is responsible. Accuse with the proof in hand, gamble a hasty accusation that may damn an innocent, or uncover that the culprit was driven to it and the true guilt lies higher. Matches the culprit of the investigation.',
    prompt: 'the case comes to its reckoning — how do you name the guilty?',
    match: {
      nodes: [{ id: 'culprit', label: 'NPC', where: [{ key: 'role:culprit', op: 'eq', value: true }] }],
      nac: notCombatSource,
    },
    about: { to: 'culprit', label: 'involves' },
    options: [
      {
        step: {
          action: 'accuse-with-proof',
          objective: 'lay out the assembled proof and name the culprit beyond doubt',
          completion: 'the case is airtight; the guilty are named and cannot wriggle free',
          interaction: 'report',
        },
        motivation: { drive: 'to let the proof, not the pressure, decide who answers', toward: 'culprit' },
      },
      {
        step: {
          action: 'accuse-in-haste',
          objective: 'name your strongest suspect now on the evidence you have, sure enough to chance it',
          completion: 'you make the accusation and stake your name on it — right, or terribly wrong',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('insight'), difficulty: lit('hard') }, edge: 'check' },
        diverge: {
          ending: {
            outcome: 'a hasty accusation',
            objective:
              'you named the guilty in haste — and if you read it wrong, an innocent hangs while the guilty walk',
          },
        },
        motivation: { drive: 'to end it now rather than let the trail go cold', toward: 'culprit', shift: true },
      },
      {
        step: {
          action: 'guilt-lies-higher',
          objective: 'follow the wrong past the culprit to the one who drove them to it — the true guilt lies higher',
          completion: 'the culprit was a hand, not the will; you turn the case on the power behind them',
          interaction: 'skillcheck',
        },
        diverge: {
          ending: {
            outcome: 'the guilt lies higher',
            objective: 'the culprit was driven to it; you expose the power behind the wrong and let the hand go',
          },
        },
        motivation: {
          drive: 'to name the real author of the wrong, not just the one who held the knife',
          toward: 'culprit',
          shift: true,
        },
      },
    ],
  }),

  // A SECRET COMES TO LIGHT (rising) — mid-investigation, a guilty secret one of the folk at the scene
  // has been hiding surfaces: motive enough to darken them, though a buried sin is not proof of THIS
  // crime (a real clue, or a red herring). A revelation that arrives as the case unfolds, not only at the
  // opening brief. Person-whodunit only (gated off a beast/blight scene).
  matchModule({
    key: 'mq-secret-surfaces',
    title: 'A secret comes to light',
    stage: 'rising',
    uncapped: true,
    weight: 5,
    requires: ['Investigation'],
    description:
      'As you dig, a guilty secret one of the folk at the scene has been hiding comes to light — motive enough to darken them, though a buried sin is not proof of the crime at hand. Matches a person at the scene who harbours a guilty secret.',
    step: {
      action: 'uncover-secret',
      objective: 'pull at the thread that someone here is hiding something, and drag the guilty secret into the light',
      completion: 'a secret surfaces — it gives them a motive, but an old sin is not proof of the deed you are chasing',
      interaction: 'skillcheck',
      check: { skill: 'insight', difficulty: 'moderate' },
    },
    match: {
      nodes: [
        { id: 'scene', label: 'Location', where: [{ key: 'role:home', op: 'eq', value: true }] },
        {
          id: 'hider',
          label: 'NPC',
          where: [
            { key: 'guiltySecret', op: 'exists' },
            { key: 'role', op: 'absent' },
          ],
        },
      ],
      edges: [{ from: 'hider', to: 'scene', label: 'at' }],
      nac: notCombatSource,
    },
    links: [{ to: 'hider', label: 'involves' }],
    motivation: { drive: 'to know what everyone here would rather stayed buried', toward: 'hider' },
  }),

  // ── COMBAT-KIND INVESTIGATION (a beast/blight source, not a culprit) ──
  matchModule({
    key: 'mq-cut-for-sign',
    title: 'Cut for sign',
    stage: 'rising',
    uncapped: true,
    weight: 6,
    requires: ['Investigation'],
    description:
      'No suspects to weigh — the wrong is no work of human hands. Read the kills, the spoor, the broken ground, and follow the sign back to where the thing dens. Matches a combat-source scene and the wilds foe behind it.',
    step: {
      action: 'cut-for-sign',
      objective: 'read the kills and the tracks for what made them, and follow the sign back to its lair',
      completion: 'the pattern resolves into a single creature, and the trail points to where it dens',
      interaction: 'skillcheck',
      check: { skill: 'survival', difficulty: 'moderate' },
    },
    match: {
      nodes: [
        { id: 'scene', label: 'Location', where: [{ key: 'combatSource', op: 'eq', value: true }] },
        { id: 'source', label: 'Foe', where: [{ key: 'role:source', op: 'eq', value: true }] },
      ],
    },
    links: [{ to: 'source', label: 'involves' }],
    motivation: { drive: 'to learn what you are truly dealing with before it takes another', toward: 'source' },
  }),

  branchMatchModule({
    key: 'mq-source-has-teeth',
    title: 'The source has teeth',
    stage: 'rising',
    uncapped: true,
    weight: 9,
    requires: ['Investigation'],
    description:
      'The trail ends at a lair, and the answer is a thing with teeth — so how you face it is a choice. Go in after it (press on to the confrontation), bring word and leave the killing to stronger hands, or seal its lair and trap it for good. Matches the high-threat wilds foe behind a combat-source investigation; the confront path flows into the climax, the others end the quest their own way.',
    prompt: 'the trail ends at the lair of the thing itself — how do you face it?',
    match: {
      nodes: [{ id: 'source', label: 'Foe', where: [{ key: 'role:source', op: 'eq', value: true }] }],
    },
    about: { to: 'source', label: 'involves' },
    options: [
      {
        step: {
          action: 'go-in-after-it',
          objective: 'steel yourself, follow it into its lair, and corner the thing where it dens',
          completion: 'you run it to ground in the dark — now it is you and the thing that made the killings',
          interaction: 'travel',
        },
        motivation: { drive: 'to end the threat the only sure way — with the thing dead', toward: 'source' },
      },
      {
        step: {
          action: 'bring-word',
          objective: 'mark its lair, carry back proof of what it is, and leave the killing of it to stronger hands',
          completion: 'you name the beast and warn the scene, but the thing still lives out in the dark',
          interaction: 'report',
        },
        diverge: {
          ending: {
            outcome: 'left for stronger hands',
            objective: 'you found what it was and warned them, but the source still prowls — the danger only named',
          },
        },
        motivation: {
          drive: 'to bring the truth back alive rather than die proving it',
          toward: 'source',
          shift: true,
        },
      },
      {
        step: {
          action: 'seal-the-lair',
          objective: 'bring down the lair-mouth or ward it shut, trapping the thing where it dens',
          completion: 'the source is sealed away — not slain, but shut from the world it preyed on',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('wits'), difficulty: lit('hard') }, edge: 'check' },
        diverge: {
          ending: {
            outcome: 'the source sealed away',
            objective: 'you trapped it in its lair rather than fight it — the killing stops, but the thing endures',
          },
        },
        motivation: { drive: 'to stop the wrong without a fight you might not win', toward: 'source', shift: true },
      },
    ],
  }),
]
