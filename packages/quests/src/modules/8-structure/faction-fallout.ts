import { lit } from 'graph-grammar'
import { matchModule, type BeatDescriptor } from '../kit.ts'

// FACTION FALLOUT — a quest should not leave the world exactly as it found it. When the party brings down
// a high-threat foe who BELONGS TO a faction (a champion, a warband captain, a cult's hand), that faction
// is durably the weaker for it: this falling-stage beat matches the foe's `member_of` faction and stamps a
// lasting `powerShift` on the faction node itself (a real, matchable world-state change, not just prose).
// Reify then closes on what changed — and, if that faction is `at_war_with` another, names the rival who
// now seizes the advantage, so the deed visibly moves the balance of power. Self-gated: fires ONLY when the
// quest's principal foe actually has a faction to weaken, so it is grounded, never generic. (Targets the
// IMPACT dimension — the lasting mark a quest leaves on the world.)
export const modules: BeatDescriptor[] = [
  matchModule({
    key: 'fa-faction-fallout',
    title: 'The bloc is the weaker for it',
    // Falling (not the refined denouement) so it reliably lands after the climax, like fa-deeds-catch-up.
    stage: 'falling',
    uncapped: true,
    weight: 5,
    description:
      'Bringing down the foe costs the bloc behind them: their power in the region durably wanes (a lasting `powerShift` stamped on the faction), and a faction they are at war with gains the upper hand. Matches a high-threat foe who belongs to a faction.',
    step: {
      action: 'reckon-the-fallout',
      objective: 'reckon what bringing down their champion has cost the bloc that stood behind them',
      completion:
        'word runs ahead of you that the bloc is the weaker for this day; their grip on the region loosens, and those who hate them take note',
      interaction: 'report',
    },
    match: {
      nodes: [
        // Stamp the champion DEAD and the bloc's power BROKEN — two concrete, represented world-state
        // changes (not mood), which reify then states as fact.
        { id: 'foe', label: 'Foe', where: [{ key: 'threat', op: 'eq', value: 'high' }], set: { dead: lit(true) } },
        { id: 'bloc', label: 'Faction', set: { powerShift: lit('broken') } },
      ],
      edges: [{ from: 'foe', to: 'bloc', label: 'member_of' }],
    },
    links: [
      { to: 'bloc', label: 'involves' },
      { to: 'foe', label: 'involves' },
    ],
  }),
]
