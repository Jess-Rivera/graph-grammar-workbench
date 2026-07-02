import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE TABLES TURN — a late REVERSAL that injects a real low point and a comeback, the "all is lost"
// sting most generated quests lack (they tend to roll smoothly to a win). After the deed is done, an
// ADVERSARY — an operative of a faction AT WAR with the patron, and dangerous enough to pull it off
// (a real martial threat) — springs a trap and gets the drop on the party on the way out. How you
// break it is player expression with real, varied cost:
//   • cut your way free (combat)   → rejoin: you fight clear, bloodied but unbowed.
//   • slip the trap (stealth)      → rejoin: you melt away before the noose closes.
//   • buy your way clear (a price) → DIVERGE: you get out, but it costs you — coin, the haul, or a
//                                    debt that will come due.
// Matched on a real at-war adversary with the strength to turn the tables, so it fires only when the
// world actually holds such a threat — rare, grounded, and surprising. Combat-facing archetypes only.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'tn-tables-turn',
    title: 'The tables turn',
    stage: 'falling',
    // Capped (NOT uncapped): it competes for the falling slot, so even when a dangerous adversary
    // exists it only sometimes springs the trap — keeping the reversal a surprise, not a fixture.
    weight: 7,
    requires: ['Combat'],
    description:
      'With the work all but done, an at-war adversary dangerous enough to manage it springs a trap and corners the party on the way out — a genuine reversal. Break it by force, by stealth, or by paying a price to get clear. Matches a real, martial, at-war adversary.',
    prompt: 'an old enemy has sprung a trap with the work all but done — how do you break it?',
    match: {
      nodes: [
        {
          id: 'enemy',
          label: 'NPC',
          where: [
            { key: 'adversary', op: 'eq', value: true },
            { key: 'strength', op: 'gte', value: 70 }, // only a genuinely dangerous enemy can turn the tables — keeps it rare
          ],
        },
      ],
    },
    about: { to: 'enemy', label: 'involves' },
    options: [
      {
        step: {
          action: 'cut-free',
          objective: 'meet the ambush head-on and cut your way clear by main strength',
          completion: 'you break the trap by force — bloodied, but free and still holding what you came for',
          interaction: 'combat',
        },
        motivation: { drive: 'to answer the ambush with steel and walk out the way you came in', toward: 'enemy' },
      },
      {
        step: {
          action: 'slip-trap',
          objective: 'read the trap before it closes and slip away into the dark unseen',
          completion: 'you are gone before the noose draws tight; they close on empty air',
          interaction: 'stealth',
        },
        motivation: { drive: 'to deny them the fight they laid the trap for', toward: 'enemy' },
      },
      {
        step: {
          action: 'buy-clear',
          objective: 'cut a hard bargain to get clear — surrender coin, a share of the haul, or a debt owed',
          completion: 'you walk away whole, but lighter, and owing something you would rather not',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'bought your way clear',
            objective: 'you escaped the trap, but it cost you — and the one you paid will remember the leverage',
          },
        },
        motivation: { drive: 'to live and keep the prize, even if the price is steep', toward: 'enemy', shift: true },
      },
    ],
  }),
]
