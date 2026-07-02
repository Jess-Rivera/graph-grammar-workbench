import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE REVELATION — the payoff of an EXPLORE quest. Charting a sealed place is only as good as what it
// conceals; worldgen seeds a typed `revelation` on such places (a buried truth, a thing best left
// sealed, a long-lost soul, a great hoard). This beat fires at the heart of the place — once it is
// breached — and forks on what to do with the find, which is the real choice exploration offers:
//   • bring it to light → rejoin: carry the discovery back for all to know (the faithful close).
//   • claim it          → DIVERGE: take its worth or its power for yourself.
//   • leave it sealed   → DIVERGE: tell no one; some things are better left unfound.
// Matched on the quest's discovery-target that actually holds a revelation, so it only fires when
// there is a real find to reckon with. Explore only — central to the quest, not a bolt-on side-scene.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'xp-the-revelation',
    title: 'What the place conceals',
    stage: 'falling',
    uncapped: true,
    weight: 8,
    requires: ['SkillCheck'],
    description:
      'At the heart of the breached place, the party finds what it was sealed to hide — and must decide what to do with it: bring it to light, claim it, or seal it away again. Matches the explore target that holds a real revelation.',
    prompt: 'at the heart of the place you find what it concealed — what do you do with it?',
    match: {
      nodes: [
        {
          id: 'place',
          label: 'Location',
          where: [
            { key: 'role:discovery', op: 'eq', value: true },
            { key: 'revelation', op: 'exists' },
          ],
        },
      ],
    },
    about: { to: 'place', label: 'at' },
    options: [
      {
        step: {
          action: 'bring-to-light',
          objective: 'carry the discovery back into the light, to be known and reckoned with openly',
          completion: 'the find will not stay buried — its truth (or its danger) is the world’s to face now',
          interaction: 'dialogue',
        },
        motivation: { drive: 'to let the truth out, whatever it overturns', toward: 'place' },
      },
      {
        step: {
          action: 'claim-discovery',
          objective: 'take the discovery’s worth — or its power — for yourself rather than hand it over',
          completion: 'the find is yours alone now, for good or ill',
          interaction: 'skillcheck',
        },
        diverge: {
          ending: {
            outcome: 'claimed the discovery',
            objective: 'the find is yours and no one else’s — and what it brings with it is yours to carry too',
          },
        },
        motivation: {
          drive: 'to keep for yourself what others would only squander or fear',
          toward: 'place',
          shift: true,
        },
      },
      {
        step: {
          action: 'leave-sealed',
          objective: 'seal the place again and tell no one — some things are better left unfound',
          completion: 'the secret stays where it lay; the world is no wiser, and perhaps no worse',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'left it sealed',
            objective: 'you bury what you found and walk away; some doors are better left shut',
          },
        },
        motivation: {
          drive: 'to judge that some things should never have been sought at all',
          toward: 'place',
          shift: true,
        },
      },
    ],
  }),
]
