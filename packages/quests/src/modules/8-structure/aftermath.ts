import { lit, incProp } from 'graph-grammar'
import { matchModule, type BeatDescriptor } from '../kit.ts'

// THE DEED CATCHES UP — a dark choice should not vanish the moment it is made. The moral-choice layer
// leaves a `loot` trace when the party takes the cruel road (robbing the helpless, selling out a
// bloc); this aftermath beat matches that trace and makes it COST something lasting: word of what you
// did spreads, and your name darkens for it — the Player's `infamy` rises. A real consequence that
// ties a choice back to PLAYER STATE (and which the reputation beats and the cast line then read), so
// the cruel road has a price beyond the moment. Self-gated: fires ONLY when such a deed was actually
// done (no loot, no reckoning), so it is never generic filler.
export const modules: BeatDescriptor[] = [
  matchModule({
    key: 'fa-deeds-catch-up',
    title: 'The deed catches up',
    stage: 'falling', // falling (not the refined denouement) so it reliably lands when a dark deed was done
    uncapped: true,
    weight: 5,
    requires: ['Dialogue'],
    description:
      'A dark deed does not stay buried: word of what the party did — robbing the helpless, betraying a bloc — spreads, and the player’s name darkens for it (infamy rises). Matches the `loot` such a deed leaves behind, so it fires only when one was actually done.',
    step: {
      action: 'reckon',
      objective: 'reckon with the word now spreading of what you did here, and what your name is worth after it',
      completion: 'the deed is known; your name is the darker for it, and people will remember',
      interaction: 'report',
    },
    match: {
      nodes: [
        { id: 'self', label: 'Player', where: [], set: { infamy: incProp('self', 'infamy', 20), darkened: lit(true) } },
        { id: 'loot', label: 'Item', where: [{ key: 'role:loot', op: 'eq', value: true }] },
      ],
    },
    links: [{ to: 'loot', label: 'involves' }],
  }),
]
