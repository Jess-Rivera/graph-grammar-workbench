import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE MANNER OF THE KILLING — a contextual revenge-slay. When the quest is a vengeance (a seeded `grudge`
// edge from the patron to the quarry who wronged them), the patron does not merely want the wrongdoer
// DEAD — they have a way they want it DONE, and it is dictated by WHO THEY ARE:
//   • an HONOURABLE patron (high `honor`) will have it done RIGHT — in fair, open combat, the wrongdoer
//     knowing whose hand takes them and why (you do not murder a man for a wrong done in the open).
//   • a VICIOUS patron (low `honor`) wants the wrongdoer to SUFFER — poison, the dark, no clean end.
// The patron's demand is forced exposition (the branch prompt), and HOW you carry it out is a skill-gated
// expression — with one option always to DEFY the demand and do it your own way (a divergent end where the
// patron is not thanked for it). Matched on the giver's honor + the grudge edge, so the manner emerges from
// the actual people involved, not a roll. Slay only (the quarry is a person, not a beast). Rising stage:
// the manner is settled as you close on the kill, before the blow. Reify carries a callback to the patron.
export const modules: BeatDescriptor[] = [
  // HONOURABLE vengeance — a high-honour patron demands an open, fair killing.
  branchMatchModule({
    key: 'ck-honourable-vengeance',
    title: 'The killing must be done right',
    stage: 'rising',
    uncapped: true,
    weight: 8,
    requires: ['Combat'],
    description:
      'An honourable patron will not have their wrongdoer murdered in the dark — they demand a fair, open killing, blade to blade, the wrongdoer knowing why they die. Fulfil it by an open challenge or a meeting at arms, or defy it and do it your own way. Matches a high-honour grudge-holding patron.',
    prompt:
      'your patron is a person of honour, and they have told you plainly how this must go: the wrongdoer is to be killed FAIRLY, in open combat, knowing whose hand and what wrong — no murder in the dark. How do you give them the honest death your patron demands?',
    match: {
      nodes: [
        {
          id: 'giver',
          label: 'NPC',
          where: [
            { key: 'role:giver', op: 'eq', value: true },
            { key: 'honor', op: 'gte', value: 65 },
          ],
        },
        { id: 'foe', label: 'Foe', where: [] },
      ],
      edges: [{ from: 'giver', to: 'foe', label: 'grudge' }],
    },
    about: { to: 'foe', label: 'involves' },
    options: [
      {
        step: {
          action: 'challenge-openly',
          objective: 'call the wrongdoer out before witnesses and name the wrong, then settle it blade to blade',
          completion: 'you meet them in fair and open combat, and they fall knowing whose hand took them and why',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('valor'), difficulty: lit('hard') }, edge: 'check' },
        motivation: { drive: 'to give a wrong done in the open an answer made in the open', toward: 'foe' },
      },
      {
        step: {
          action: 'meet-them-at-arms',
          objective:
            'do not ambush them — face them squarely, on even ground, and best them at the one thing they trade in',
          completion: 'you meet them as an equal and take them clean; no one can call it murder',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('presence'), difficulty: lit('hard') }, edge: 'check' },
        motivation: { drive: 'to honour your patron’s name as much as answer the wrong', toward: 'giver', shift: true },
      },
      {
        step: {
          action: 'do-it-your-own-way',
          objective: 'pay your patron’s scruples no mind — take the wrongdoer however is surest, fair or not',
          completion: 'the wrongdoer is dead, but not as your patron wished it; you did it your way, not theirs',
          interaction: 'stealth',
        },
        diverge: {
          ending: {
            outcome: 'the deed done, but not as the patron demanded',
            objective:
              'the wrong is answered, but your patron will not thank you for the manner of it — your name is the lesser to them now',
          },
        },
        motivation: {
          drive: 'to get it done your own surest way, and let the patron grumble',
          toward: 'foe',
          shift: true,
        },
      },
    ],
  }),

  // CRUEL vengeance — a low-honour patron wants the wrongdoer to suffer.
  branchMatchModule({
    key: 'ck-cruel-vengeance',
    title: 'Make them suffer for it',
    stage: 'rising',
    uncapped: true,
    weight: 8,
    requires: ['Combat'],
    description:
      'A vicious patron has no use for fairness — they want the wrongdoer to suffer for what they did: poison, the dark, a slow and frightened end. Fulfil it covertly, or defy the cruelty and grant a clean death. Matches a low-honour grudge-holding patron.',
    prompt:
      'your patron is a vicious sort with no use for a fair fight: they have told you plainly they want the wrongdoer to SUFFER for what they did — poison, the dark, no clean or quick end. How do you give your patron the cruel death they paid for?',
    match: {
      nodes: [
        {
          id: 'giver',
          label: 'NPC',
          where: [
            { key: 'role:giver', op: 'eq', value: true },
            { key: 'honor', op: 'lte', value: 35 },
          ],
        },
        { id: 'foe', label: 'Foe', where: [] },
      ],
      edges: [{ from: 'giver', to: 'foe', label: 'grudge' }],
    },
    about: { to: 'foe', label: 'involves' },
    options: [
      {
        step: {
          action: 'poison-them',
          objective: 'get close enough to slip a slow poison into their cup, and let it do the long, ugly work',
          completion: 'the poison takes them slowly and in fear, exactly as your patron wanted it',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('larceny'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to give your patron the suffering they paid for, however it sits with you',
          toward: 'giver',
        },
      },
      {
        step: {
          action: 'take-them-in-the-dark',
          objective:
            'take them where no one will hear it — in the dark, away from help, with time enough for them to know it',
          completion: 'you take them in the dark, slow and unwitnessed; word will carry of how it was done',
          interaction: 'stealth',
        },
        motivation: {
          drive: 'to do the cruel work the patron wants done, in the cruel way they want it',
          toward: 'foe',
          shift: true,
        },
      },
      {
        step: {
          action: 'grant-a-clean-death',
          objective: 'refuse your patron’s spite — kill the wrongdoer quick and clean, whatever cruelty was demanded',
          completion: 'you give them a clean, quick end, defying the patron who wanted them to suffer',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'a clean death, against the patron’s wish',
            objective:
              'the wrongdoer is dead but spared the cruelty your patron demanded — you kept your own soul, and the patron knows you defied them',
          },
        },
        motivation: { drive: 'to not become the cruelty you were hired for', toward: 'foe', shift: true },
      },
    ],
  }),
]
