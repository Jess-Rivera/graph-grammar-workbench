import { lit } from 'graph-grammar'
import { matchModule, gatedBranchModule, type BeatDescriptor } from '../kit.ts'

// GROUNDED / ENGAGING INCITING — the call to action, tied to the REAL world and made a
// DECISION rather than a flat step. The base hooks (./index.ts) mint a throwaway "contact"
// and move on; these instead match the actual patron and offer a meaningful choice in how
// the party takes the job — so the hook engages the player, not just advances the spine.
export const modules: BeatDescriptor[] = [
  // A PLEA FOR HELP — from a REAL person in peril, and grounded in WHO imperils them: the beat
  // matches a low-safety commoner WITH a `menaced_by` edge to the actual foe at (or beside) their
  // home, so it fires ONLY when the desperation has a concrete cause. Reify surfaces that cause
  // ("menaced by the marsh-wight"), and the motive states why the party can't walk away. (Was: it
  // fired on bare low safety, so the prose claimed "everything to lose" with nothing behind it.)
  matchModule({
    key: 'in-plea-for-help',
    title: 'A plea for help',
    stage: 'inciting',
    weight: 3,
    description:
      'A commoner the world has actually put in peril — low safety, with a named foe at their door — begs the party to act, giving the stakes a face and a cause.',
    step: {
      action: 'hear-plea',
      objective:
        'hear out the desperate plea of someone the menace at their door has left with everything to lose, and agree to act',
      completion: 'the party commits — the stakes now wear a face',
      interaction: 'dialogue',
    },
    match: {
      nodes: [
        {
          id: 'pleader',
          label: 'NPC',
          where: [
            { key: 'station', op: 'eq', value: 'commoner' },
            { key: 'safety', op: 'lte', value: 40 },
          ],
          set: { pleaded: lit(true) },
        },
        { id: 'menace', label: 'Foe', where: [] },
      ],
      edges: [{ from: 'pleader', to: 'menace', label: 'menaced_by' }],
    },
    links: [{ to: 'pleader', label: 'involves' }],
    motivation: {
      drive: 'to not leave someone with everything to lose to the mercy of what hunts them',
      toward: 'pleader',
    },
  }),
  // AN OFFER OF REWARD — made BY the real patron (grounded in who pays and why). The
  // Reward type/value stays an abstract placeholder the consuming game fills. (Was: a
  // faceless "boon" minted from nowhere.)
  matchModule({
    key: 'in-offer-of-reward',
    title: 'An offer of reward',
    stage: 'inciting',
    weight: 2,
    description:
      'The patron names the reward they are offering for the work — the bargain grounded in the one actually paying for it.',
    step: {
      action: 'negotiate',
      objective: 'settle the terms and the reward the patron is offering for the work',
      completion: 'a price is agreed with the one who hired you',
      interaction: 'dialogue',
    },
    match: { nodes: [{ id: 'giver', label: 'NPC', where: [{ key: 'role:giver', op: 'eq', value: true }] }] },
    links: [{ to: 'giver', label: 'involves' }],
  }),
  // The commission from the real patron's own hand (grounded in who is asking).
  matchModule({
    key: 'in-the-commission',
    title: 'The commission',
    stage: 'inciting',
    weight: 3,
    description:
      'The patron lays the commission before the party in their own words — the hook grounded in who is asking and why, not a generic call.',
    step: {
      action: 'commission',
      objective: 'take the commission from the patron’s own hand and weigh what they are really asking',
      completion: 'the party knows the shape of the job and exactly who wants it done',
      interaction: 'dialogue',
    },
    match: { nodes: [{ id: 'giver', label: 'NPC', where: [{ key: 'role:giver', op: 'eq', value: true }] }] },
    links: [{ to: 'giver', label: 'involves' }],
  }),
  // A rival stirs — word a rival faction is moving on the same matter (urgency, stakes).
  matchModule({
    key: 'in-rival-stirs',
    title: 'A rival stirs',
    stage: 'inciting',
    weight: 2,
    description:
      'Word reaches the party that a rival faction is already moving on the same matter — the clock is now running.',
    step: {
      action: 'learn',
      objective: 'take word that a rival faction is already moving on the same matter',
      completion: 'the party knows they are racing someone to it',
      interaction: 'dialogue',
    },
    match: { nodes: [{ id: 'faction', label: 'Faction', where: [{ key: 'bent', op: 'exists' }] }] },
    links: [{ to: 'faction', label: 'involves' }],
  }),
  // HOW the party takes the commission — a real decision at the call to action.
  ...gatedBranchModule({
    key: 'sb-take-commission',
    title: 'How to take the commission',
    stage: 'inciting',
    weight: 4,
    description: 'The commission is on the table; how the party takes it sets the tone and what they go in with.',
    prompt: 'how to take the commission',
    fallback: {
      title: 'Take it at face value',
      step: {
        action: 'accept',
        objective: 'take the commission on its face and get straight to work',
        completion: 'the party is committed, no questions asked',
        interaction: 'dialogue',
      },
    },
    options: [
      {
        key: 'press',
        title: 'Press for the whole truth',
        requires: ['Speech'],
        step: {
          action: 'press',
          objective: 'press the patron for what they are not telling you before committing',
          completion: 'the patron lets slip more than they meant to',
          interaction: 'dialogue',
        },
      },
      {
        key: 'haggle',
        title: 'Haggle the price up',
        requires: ['Speech'],
        step: {
          action: 'haggle',
          objective: 'haggle the patron up to a price worth the risk',
          completion: 'a better price is struck',
          interaction: 'dialogue',
        },
        aux: { label: 'Reward', props: {}, edge: 'rewards' },
      },
      {
        key: 'wary',
        title: 'Take it, but hedge your bets',
        step: {
          action: 'hedge',
          objective: 'take the work but quietly set your own terms and a way out',
          completion: 'the party commits, but on its guard',
          interaction: 'decision',
        },
      },
      {
        key: 'demand',
        title: 'Demand answers or walk (risky)',
        weight: 1,
        step: {
          action: 'demand',
          objective: 'refuse to lift a finger until the patron comes clean',
          completion: 'the gamble is made',
          interaction: 'dialogue',
        },
        fail: {
          mode: 'patron-walks',
          reason: 'the patron took offence and the commission nearly collapsed on the spot',
        },
      },
    ],
  }),
]
