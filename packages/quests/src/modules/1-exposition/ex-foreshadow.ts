import { lit } from 'graph-grammar'
import { matchModule } from '../kit.ts'

// FORESHADOW — a small wrongness that hints at trouble to come. This only means something if
// there IS a concealed trouble to hint AT: the beat matches the world-seeded hidden-truth
// `Consequence` (the latent twist a later falling-stage `pt-` reversal surfaces — a misread
// danger, or one the party's own earlier act set in motion) and marks it `foreshadowed`. So the
// unease is planted on a REAL thread that pays off, and when no hidden truth was seeded the beat
// simply doesn't fire (no foreshadowing of nothing). The `triggers` link lets reify say what the
// party half-senses. (Was: an unconditional beat that "noticed a sign" with no referent at all.)
export default matchModule({
  key: 'ex-foreshadow',
  title: 'Foreshadow the trouble',
  stage: 'exposition',
  description:
    'An early wrongness hints at the concealed trouble the quest will turn on — planted on the real hidden truth so it pays off later, not a free-floating omen.',
  step: {
    // Catching a wrongness is a perception call — a check grounds it (something to roll) rather
    // than a locationless auto-advance, since it is planted on a truth, not spoken with an NPC.
    action: 'notice',
    objective: 'catch a small sign that the matter is not what it seems',
    completion: 'the party senses a deeper trouble brewing beneath the obvious one',
    interaction: 'dialogue',
    check: { skill: 'insight', difficulty: 'easy' },
  },
  match: {
    nodes: [
      {
        id: 'truth',
        label: 'Consequence',
        where: [
          { key: 'role:hidden-truth', op: 'eq', value: true },
          { key: 'foreshadowed', op: 'absent' },
        ],
        set: { foreshadowed: lit(true) },
      },
    ],
  },
  links: [{ to: 'truth', label: 'triggers' }],
})
