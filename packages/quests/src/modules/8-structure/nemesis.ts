import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE NEMESIS — compete's flat "win the contest" made PERSONAL. Worldgen sometimes flags a real rival-faction
// figure in the field `nemesis` + a `nemesisDeed` (the remembered defeat they handed you and have worn ever
// since: a final lost at the last games, an eye taken in a bout, a championship cost by a foul). This contest
// is the rematch, and how you go at them is a choice the player owns:
//   • out-think them (wits) — study their game cold and beat them clean, no luck to it → rejoin, the win earned.
//   • get in their head (presence) — work the old wound, rattle them into the mistake → rejoin.
//   • settle it apart (DIVERGE) — call them to a side-wager outside the main contest, the grudge for its own
//     stake → its own ending: you may not take the prize, but you take HIM, and the score is settled at last.
// Whatever the road, facing them down humbles a rival who has lorded the old win — a concrete, lasting world
// change (`humbled` stamped on the nemesis). Matched on the `nemesis` flag, so it fires only on the rare
// primed run, grounded in a real adversary the world handed you. Rising stage: the reckoning builds toward
// the contest's height. The user's "memories of a prior defeat → a grudge" theme, in a sporting key.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'co-the-nemesis',
    title: 'An old score in the field',
    stage: 'rising',
    uncapped: true,
    weight: 8,
    description:
      'One rival in the contest is personal — they bested you once and have worn it ever since. Out-think them, get in their head, or call them to a side-wager and settle the grudge apart from the prize. Matches a contest rival flagged as your nemesis.',
    prompt:
      'one rival here is no stranger — they beat you once and have lorded it since; this is your rematch — how do you take them?',
    match: {
      nodes: [
        { id: 'rival', label: 'NPC', where: [{ key: 'nemesis', op: 'eq', value: true }], set: { humbled: lit(true) } },
      ],
    },
    about: { to: 'rival', label: 'involves' },
    options: [
      {
        step: {
          action: 'out-think-the-nemesis',
          objective: 'study their game cold, learn the trick that beat you once, and take them clean this time',
          completion:
            'you read them like a book they did not know they had written, and beat them with nothing left to chance',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('wits'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to beat the one who beat you on skill alone, so there can be no excuse this time',
          toward: 'rival',
        },
      },
      {
        step: {
          action: 'rattle-the-nemesis',
          objective: 'work the old wound between you until the memory itself rattles them into the mistake',
          completion:
            'you put the past in their head at the worst moment, and watch the old certainty drain out of them',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('presence'), difficulty: lit('hard') }, edge: 'check' },
        motivation: {
          drive: 'to turn the very memory they have lorded over you into the thing that undoes them',
          toward: 'rival',
          shift: true,
        },
      },
      {
        step: {
          action: 'settle-it-apart',
          objective:
            'call them out to a side-wager away from the judges — the grudge for its own stake, just the two of you',
          completion:
            'you face them with the prize forgotten and the old score on the line, and this time you are the one who walks away the winner',
          interaction: 'decision',
        },
        diverge: {
          ending: {
            outcome: 'the score settled at last',
            objective:
              'you may have let the laurel go, but you took the one thing you came for — you beat the rival who beat you, in front of everyone, and the old debt is paid',
          },
        },
        motivation: {
          drive: 'to care more about beating this one person than about any prize they happen to stand near',
          toward: 'rival',
          shift: true,
        },
      },
    ],
  }),
]
