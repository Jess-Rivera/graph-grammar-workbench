import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE TRAITOR IN THE PARTY — the companion you trusted was a planted agent all along, in a rival's pay
// to befriend you and sell your movements. A celebrated twist (KOTOR's revelation, Baldur's Gate's
// Yoshimo): the knife comes from the hand that helped you on the road. Worldgen flags a few recruitable
// commoners `secretAgent`; the companion-recruit beat picks a willing hand at random, so SOMETIMES the
// one who joined is the spy — and the betrayal lands the harder for the legs they fought at your side.
//
// How you meet the turn is a real expression of how you play: you may have read the small wrongnesses
// and set your own trap (insight), be caught flat and fight free (combat), or — knowing — flip them into
// a double agent feeding their handler lies (presence). Three endings; the cost differs each way.
//
// Falling stage (the betrayal is a late-quest gut-punch, after they have earned trust via cp-aid). Fires
// only when the recruited companion is a planted agent (role:companion + secretAgent), so it is rare and
// emergent — and `cp-depart` is gated off for a secret agent, so a spy never merely "wanders off".
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'tc-the-turn',
    title: 'The companion turns',
    stage: 'falling',
    uncapped: true,
    weight: 9,
    description:
      'The companion who travelled at your side was a planted agent in a rival’s pay all along, and now they make their move. Meet it forewarned with a counter-trap, be caught flat and fight free, or flip them into a double agent. Matches a recruited companion secretly working for the enemy.',
    prompt: 'the companion you trusted draws on you — they were the enemy’s all along; how do you meet the turn?',
    match: {
      nodes: [
        {
          id: 'traitor',
          label: 'NPC',
          where: [
            { key: 'role:companion', op: 'eq', value: true },
            { key: 'secretAgent', op: 'eq', value: true },
          ],
        },
      ],
    },
    about: { to: 'traitor', label: 'involves' },
    options: [
      {
        step: {
          action: 'cut-down-traitor',
          objective: 'meet the betrayal head-on — cut the traitor down before they can finish what they started',
          completion: 'the spy is dealt with by the sword, their work for the enemy ended with them',
          interaction: 'combat',
        },
        motivation: { drive: 'to answer treachery the surest way and put the threat down for good', toward: 'traitor' },
      },
      {
        step: {
          action: 'saw-it-coming',
          objective: 'you had marked the small wrongnesses — spring the counter-trap you laid and take them alive',
          completion: 'forewarned, you turn their ambush back on them; the agent is taken and their handler exposed',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('insight'), difficulty: lit('hard') }, edge: 'check' },
        diverge: {
          ending: {
            outcome: 'you saw it coming',
            objective:
              'you read the betrayal before it fell and sprang your own trap — the spy taken alive, the bloc behind them laid bare',
          },
        },
        motivation: {
          drive: 'to have been the one step ahead all along, and take the whole web, not just the hand',
          toward: 'traitor',
          shift: true,
        },
      },
      {
        step: {
          action: 'turn-the-traitor',
          objective: 'you knew — now make them a better offer than their handler, and turn the spy to your own use',
          completion: 'the agent is flipped: they go on feeding the enemy, but every word they carry now is yours',
          interaction: 'skillcheck',
        },
        aux: { label: 'SkillCheck', props: { skill: lit('presence'), difficulty: lit('hard') }, edge: 'check' },
        diverge: {
          ending: {
            outcome: 'turned the traitor',
            objective:
              'rather than kill the spy you flipped them — a double agent now, feeding their old masters the lies you choose',
          },
        },
        motivation: {
          drive: 'to turn the enemy’s own knife into a window into their plans',
          toward: 'traitor',
          shift: true,
        },
      },
    ],
  }),
]
