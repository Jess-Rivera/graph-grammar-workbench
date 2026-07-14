import { lit } from 'graph-grammar'
import { matchModule, branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE HUNT — give `hunt` its OWN identity instead of reading like a slay with travel. A hunt is a
// PURSUIT: you run the quarry down across wild country, and a clever beast leads you a chase. Two
// hunt-only beats build that:
//   • RUN THE TRAIL (rising) — pick up the prey's sign and run it down; the chase, grounded on the
//     actual quarry, that distinguishes a hunt from a stand-up slay.
//   • THE CUNNING PREY (rising) — a quarry with WITS does not simply flee: it doubles back, lays
//     false trails, leads you on. Out-think it, wear it down, or bait it into the open — player
//     expression through different checks in a cat-and-mouse. Gated on a cunning prey, so it is the
//     clever beasts that earn the chase.
// Hunt only; matched on the quarry (role:prey).
export const modules: BeatDescriptor[] = [
  matchModule({
    key: 'ht-run-the-trail',
    title: 'Run the trail',
    stage: 'rising',
    uncapped: true,
    weight: 5,
    requires: ['Survival'],
    description:
      'A hunt is a pursuit, not a stand-up fight: pick up the quarry’s sign and run it down across the wild country, closing the distance kill by kill of ground. Matches the quarry being hunted.',
    step: {
      action: 'track',
      objective: 'pick up the quarry’s trail and run it down across the wild country, closing the distance',
      completion: 'the trail is hot and the quarry is near; the pursuit has its teeth in',
      interaction: 'skillcheck',
      check: { skill: 'survival', difficulty: 'moderate' },
    },
    match: {
      nodes: [{ id: 'prey', label: 'Foe', where: [{ key: 'role:prey', op: 'eq', value: true }] }],
    },
    links: [{ to: 'prey', label: 'targets' }],
    motivation: { drive: 'to close the gap before the trail goes cold', toward: 'prey' },
  }),

  branchMatchModule({
    key: 'ht-cunning-prey',
    title: 'The cunning prey',
    stage: 'rising',
    // Uncapped, but gated on a high-WITS quarry (~1 in 3) — when the beast is clever the cat-and-mouse
    // IS the hunt, so let it happen rather than be starved by the fill-cap; the wits gate keeps it rare.
    uncapped: true,
    weight: 7,
    requires: ['Survival'],
    description:
      'A quarry with wits does not simply run — it doubles back, lays false trails, and turns the chase against the hunter. Out-think it, wear it down by relentless pursuit, or bait it into the open. Matches a cunning (high-wits) quarry.',
    prompt: 'the quarry is too clever to simply run it down — how do you out-hunt it?',
    match: {
      nodes: [
        {
          id: 'prey',
          label: 'Foe',
          where: [
            { key: 'role:prey', op: 'eq', value: true },
            { key: 'wits', op: 'gte', value: 60 },
          ],
        },
      ],
    },
    about: { to: 'prey', label: 'involves' },
    options: [
      {
        step: {
          action: 'out-think',
          objective: 'read the quarry’s mind — anticipate the double-back and the false trail before it lays them',
          completion: 'you stop thinking like a hunter and start thinking like the quarry; its tricks stop working',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('wits'), difficulty: lit('hard') }, edge: 'check' },
        motivation: { drive: 'to beat a clever beast at its own game', toward: 'prey' },
      },
      {
        step: {
          action: 'wear-down',
          objective: 'give up cleverness for sheer relentlessness — run the quarry until it can run no more',
          completion: 'you never let up; the quarry tires before you do and the chase is yours',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('constitution'), difficulty: lit('hard') }, edge: 'check' },
        motivation: { drive: 'to be the one thing in the wild that simply never stops coming', toward: 'prey' },
      },
      {
        step: {
          action: 'bait-it',
          objective: 'stop chasing and set a lure the quarry’s own nature cannot refuse — let it come to you',
          completion: 'the bait tells; the quarry walks into the open on its own',
          interaction: 'decision',
        },
        motivation: { drive: 'to turn the quarry’s own hungers into the trap that takes it', toward: 'prey' },
      },
    ],
  }),
]
