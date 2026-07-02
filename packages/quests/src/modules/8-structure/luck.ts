import { lit } from 'graph-grammar'
import { matchModule, type BeatDescriptor } from '../kit.ts'

// LUCK — beneficial encounters that fall to a FORTUNATE player. Worldgen rolls the player's luck and,
// for the lucky tail, stamps `boonAvailable` on the Player node (a probabilistic, generation-time
// roll — it does NOT always happen, so successive quests of the same type stay novel). A luck-gated
// beat then spends that boon on a stroke of good fortune woven into the quest.
//
// The headline example: a ROVING WARBAND, drawn by the player's luck, turns up to fight alongside
// them at a defence/assault — fresh swords that turn the odds. The boon is matched on the Player and
// spent (boonSpent) so it lands once. The mechanism is reusable: any archetype-appropriate beat can
// match Player[boonAvailable] and cash it in for its own kind of lucky break.
export const modules: BeatDescriptor[] = [
  matchModule({
    key: 'lk-roving-warband',
    title: 'A roving warband lends its swords',
    stage: 'rising',
    weight: 5,
    uncapped: true,
    requires: ['Combat'],
    description:
      'A fortunate player (worldgen stamped boonAvailable on the Player) draws a stroke of luck: a roving warband happens by and throws in with them at the fight, turning the odds. Fires only on the lucky tail of quests, once.',
    step: {
      action: 'reinforce',
      objective: 'a roving warband, drawn by your good fortune, arrives to throw in with you at the fight',
      completion: 'fresh swords stand with you — the odds have turned',
      interaction: 'combat',
    },
    match: {
      nodes: [
        {
          id: 'self',
          label: 'Player',
          where: [
            { key: 'boonAvailable', op: 'eq', value: true },
            { key: 'boonSpent', op: 'absent' },
          ],
          set: { boonSpent: lit(true) },
        },
        // the place the lucky aid arrives at — a place on the quest's own path.
        { id: 'where', label: 'Location', where: [{ key: 'questSite', op: 'eq', value: true }] },
      ],
    },
    links: [{ to: 'where', label: 'moves_to' }],
    motivation: { drive: 'to seize the fortune that brought these swords to your side', toward: 'where' },
  }),
]
