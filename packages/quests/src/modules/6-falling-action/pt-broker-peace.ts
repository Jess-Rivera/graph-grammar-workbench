import { lit } from 'graph-grammar'
import { branchMatchModule } from '../kit.ts'

// WARRING-CLANS EARLY PEACE — a GENUINELY BRANCHING fork for the negotiate archetype (matches the
// `NPC{role:'counterpart'}`, the other side of the feud; only fires there). The dispute could be
// ended HERE with one masterstroke of diplomacy, or left to run its bloody course:
//   • let it run  → REJOINS the spine: the feud plays out the long way, through all the quest's
//                   complications, to the normal hard-won accord at the climax (the main End).
//   • masterstroke → DIVERGES (a LEGENDARY oratory check): succeed and the feud is settled on the
//                   spot, ending the quest at its OWN distinct "feud ended at a stroke" terminal —
//                   the rest of the quest (the skirmishes, the climax) never happens.
// A rising-stage off-ramp, so the diverging path genuinely skips the later complications + climax.
export default branchMatchModule({
  key: 'pt-broker-peace',
  title: 'Broker the peace at a stroke',
  stage: 'rising',
  requires: ['Speech'],
  weight: 6,
  description:
    'The feud could be ended here with one masterstroke, or left to run its course. A LEGENDARY appeal forks the quest into separate endings: succeed and it is settled at once (its own ending); otherwise the dispute plays out the long way to the normal accord.',
  prompt: 'end the feud here with a masterstroke, or let the dispute run its course',
  match: {
    nodes: [{ id: 'counterpart', label: 'NPC', where: [{ key: 'role:counterpart', op: 'eq', value: true }] }],
  },
  about: { to: 'counterpart', label: 'involves' },
  options: [
    {
      step: {
        action: 'let-run',
        objective: 'let the dispute run its course and settle it the hard way',
        completion: 'the matter is left to play out toward a reckoning',
        interaction: 'decision',
      },
    },
    {
      step: {
        action: 'masterstroke',
        objective: 'attempt a legendary appeal to end the feud here and now',
        completion: 'against all odds, both sides are brought to the table at once',
        interaction: 'skillcheck',
      },
      aux: { label: 'SkillCheck', props: { skill: lit('oratory'), difficulty: lit('legendary') }, edge: 'check' },
      diverge: {
        steps: [
          {
            action: 'seal',
            objective: 'seal the peace while the moment holds',
            completion: 'the feud is ended, the accord struck on the spot',
            // Narrative bridge into this fork's own "feud ended at a stroke" ending — auto-advances.
            interaction: 'system',
          },
        ],
        ending: {
          outcome: 'feud ended at a stroke',
          objective: 'a legendary appeal ended the feud on the spot — no blood, no long road',
        },
      },
    },
  ],
})
