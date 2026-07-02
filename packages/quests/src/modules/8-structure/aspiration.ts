import { lit } from 'graph-grammar'
import { matchModule, type BeatDescriptor } from '../kit.ts'

// CIVIC ASPIRATION — a WORLD-EXPANDING aftermath. Worldgen sometimes gives a patron a `civic dream`
// (`aspires` + `aspiresVenue`: a playhouse, a library, an arena…) they mean to raise in their OWN town to
// better it. When such a patron is the one who sent you, the coin and renown the errand earns can FOUND that
// venue at the close — a concrete, represented world change, not mood: the settlement the patron holds (the
// place they are `at`) is stamped `gainedVenue` + `developed`, so the world the next quest generates on is
// materially GROWN by what the party did here. Self-gated on an aspiring giver, so it is grounded and rare.
// (Targets IMPACT — a lasting, world-building mark — and answers the "drive development" quest hook.)
export const modules: BeatDescriptor[] = [
  matchModule({
    key: 'as-found-the-venue',
    // Falling (not the refined denouement) so it reliably lands after the climax, like fa-faction-fallout.
    stage: 'falling',
    title: 'A mark left on the town',
    uncapped: true,
    weight: 5,
    description:
      'The patron who sent you means to raise a public venue in their own town; the fruits of this errand found it. The settlement they hold gains the venue and grows — a concrete, lasting world change. Matches a quest-giver who holds a civic aspiration.',
    step: {
      action: 'found-the-venue',
      objective: 'see the patron’s long-held dream for their town founded on the strength of what you brought back',
      completion:
        'the ground is broken and the work begun; where there was none, the town will have its venue, and is the greater for your part in it',
      interaction: 'report',
    },
    match: {
      nodes: [
        {
          id: 'giver',
          label: 'NPC',
          where: [
            { key: 'role:giver', op: 'eq', value: true },
            { key: 'aspires', op: 'eq', value: true },
          ],
        },
        // Stamp the patron's own settlement GROWN — two concrete, represented world-state changes that
        // reify then states as fact, and that a later quest can MATCH (the town now has its new venue).
        { id: 'town', label: 'Location', set: { gainedVenue: lit(true), developed: lit(true) } },
      ],
      edges: [{ from: 'giver', to: 'town', label: 'at' }],
    },
    links: [
      { to: 'giver', label: 'involves' },
      { to: 'town', label: 'affects' },
    ],
  }),
]
