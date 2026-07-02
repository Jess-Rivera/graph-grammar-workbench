import { branchMatchModule } from '../kit.ts'

// ESCORT FAIL-STATE — a real gameplay failure condition: the escort can DIE, and if they do the
// quest is lost. An ambush falls on the one in your charge, and the choice is genuine: throw
// yourselves between them and the blades (rejoin the spine and go on), or press on and trust they
// keep up — which DIVERGES to its own terminal where the charge is cut down and the commission
// FAILS. Unlike a skill gate that always recovers, this branch can actually end the quest in
// failure, the way an escort mission does when the protectee falls. Matches the real `charge` NPC.
export default branchMatchModule({
  key: 'sb-escort-peril',
  title: 'The charge under the knife',
  stage: 'rising',
  requires: ['Combat'],
  weight: 6,
  description:
    'An ambush falls on the one in the party’s charge. Shield them and press on, or gamble and keep moving — the gamble can get the charge killed, which ENDS the quest in failure (an escort fails if the escort dies). Matches the actual charge.',
  prompt: 'an ambush falls on the one in your charge — shield them, or press on and risk losing them',
  match: {
    nodes: [{ id: 'charge', label: 'NPC', where: [{ key: 'role:charge', op: 'eq', value: true }] }],
  },
  about: { to: 'charge', label: 'involves' },
  options: [
    {
      step: {
        action: 'shield',
        objective: 'throw yourselves between the charge and the blades and beat the ambush back',
        completion: 'the charge is shaken but whole, and the road goes on',
        interaction: 'combat',
      },
      motivation: { drive: 'to keep alive the one life this whole commission rests on', toward: 'charge' },
    },
    {
      step: {
        action: 'press-on',
        objective: 'press on through the ambush and trust the charge to keep up',
        completion: 'the gamble is made — and the charge is a step too slow',
        interaction: 'decision',
      },
      diverge: {
        steps: [
          {
            action: 'lose-the-charge',
            objective: 'watch, too far to help, as the ambush drags the charge down',
            completion: 'the one you were sworn to protect does not get up',
            interaction: 'wait',
          },
        ],
        ending: {
          outcome: 'the charge was slain — the commission failed',
          objective:
            'the one in your charge is dead and the commission is broken; you return to the patron empty-handed',
        },
      },
    },
  ],
})
