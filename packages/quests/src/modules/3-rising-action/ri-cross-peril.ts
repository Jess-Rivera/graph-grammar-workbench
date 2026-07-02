import { lit } from 'graph-grammar'
import { branchMatchModule, complicationTally, type BeatDescriptor, type Interaction } from '../kit.ts'

// GROUNDED, TYPED TERRAIN PERILS — one branch per kind of natural hazard the world seeds on
// dangerous country (worldgen `perilType`/`peril`). Each matches a `questSite` Location carrying
// that peril type and offers ways across SPECIFIC TO THE HAZARD: you ford or bridge or wait out a
// FLOOD; you shelter, push, or skirt a STORM; you climb, clear, or go round a ROCKFALL. So the
// complication reads "cross the flooded ford — by fording / bridge / waiting", grounded in a real,
// named danger (surfaced by reify as "beset by …"), not generic "hard country". One peril braved
// at most once; counts toward the complication ceiling. Replaces the old generic ri-rough-passage.

interface PerilOpt {
  action: string
  objective: string
  completion: string
  interaction: Interaction
  skill?: string
  difficulty?: string
}
interface PerilBranch {
  type: string
  title: string
  prompt: string
  options: PerilOpt[]
}

const PERIL_BRANCHES: PerilBranch[] = [
  {
    type: 'storm',
    title: 'Weather the storm',
    prompt: 'how to weather the storm',
    options: [
      {
        action: 'shelter',
        objective: 'find shelter and ride the storm out',
        completion: 'the storm blows itself out and the way clears',
        interaction: 'wait',
      },
      {
        action: 'push',
        objective: 'push on through the teeth of the storm',
        completion: 'battered but through, the party presses on',
        interaction: 'skillcheck',
        skill: 'survival',
        difficulty: 'hard',
      },
      {
        action: 'skirt',
        objective: 'find a lee route around the worst of it',
        completion: 'the long way spares the worst of the weather',
        interaction: 'travel',
      },
    ],
  },
  {
    type: 'cold',
    title: 'Survive the killing cold',
    prompt: 'how to survive the killing cold',
    options: [
      {
        action: 'march',
        objective: 'keep moving to stay ahead of the cold',
        completion: 'kept warm by sheer effort, the party endures',
        interaction: 'skillcheck',
        skill: 'survival',
        difficulty: 'hard',
      },
      {
        action: 'hole up',
        objective: 'hole up by a fire until the cold breaks',
        completion: 'the worst of the cold passes by the fire',
        interaction: 'wait',
      },
      {
        action: 'time it',
        objective: 'travel only in the warmer hours',
        completion: 'moving by day, the party slips the killing nights',
        interaction: 'travel',
      },
    ],
  },
  {
    type: 'flood',
    title: 'Cross the flood',
    prompt: 'how to cross the flooded way',
    options: [
      {
        action: 'ford',
        objective: 'ford the flood by main strength',
        completion: 'soaked and spent, the party wades across',
        interaction: 'skillcheck',
        skill: 'athletics',
        difficulty: 'hard',
      },
      {
        action: 'bridge',
        objective: 'find a bridge or a boat across',
        completion: 'a crossing is found and the water beaten',
        interaction: 'travel',
      },
      {
        action: 'wait',
        objective: 'wait for the waters to fall',
        completion: 'the flood drops and the ford opens',
        interaction: 'wait',
      },
    ],
  },
  {
    type: 'mire',
    title: 'Cross the mire',
    prompt: 'how to cross the sucking mire',
    options: [
      {
        action: 'test',
        objective: 'test every step and pick a path through the mire',
        completion: 'foot by careful foot, the party is across',
        interaction: 'skillcheck',
        skill: 'survival',
        difficulty: 'moderate',
      },
      {
        action: 'rope',
        objective: 'rope the party together and wade it',
        completion: 'roped as one, none are lost to the mud',
        interaction: 'skillcheck',
        skill: 'athletics',
        difficulty: 'moderate',
      },
      {
        action: 'skirt',
        objective: 'skirt the mire on firmer ground',
        completion: 'the firmer edge costs time but holds',
        interaction: 'travel',
      },
    ],
  },
  {
    type: 'rockfall',
    title: 'Get past the rockfall',
    prompt: 'how to get past the rockfall',
    options: [
      {
        action: 'climb',
        objective: 'climb over the scree and broken rock',
        completion: 'hand over hand, the party tops the fall',
        interaction: 'skillcheck',
        skill: 'athletics',
        difficulty: 'moderate',
      },
      {
        action: 'clear',
        objective: 'clear a way through the fallen rock by main force',
        completion: 'a way is hauled open through the rubble',
        interaction: 'combat',
      },
      {
        action: 'round',
        objective: 'take the long way round the slip',
        completion: 'hours lost, but the loose ground is avoided',
        interaction: 'travel',
      },
    ],
  },
  {
    type: 'chasm',
    title: 'Cross the chasm',
    prompt: 'how to cross the chasm',
    options: [
      {
        action: 'climb',
        objective: 'climb down into the chasm and up the far side',
        completion: 'down and up, the party crosses the gulf',
        interaction: 'skillcheck',
        skill: 'athletics',
        difficulty: 'hard',
      },
      {
        action: 'land-bridge',
        objective: 'find a natural land-bridge across',
        completion: 'a span of rock carries the party over',
        interaction: 'travel',
      },
      {
        action: 'rig',
        objective: 'rig a crossing over the gap',
        completion: 'a line is rigged and the chasm spanned',
        interaction: 'skillcheck',
        skill: 'engineering',
        difficulty: 'moderate',
      },
    ],
  },
  {
    type: 'thicket',
    title: 'Get through the thornwood',
    prompt: 'how to get through the pathless thornwood',
    options: [
      {
        action: 'hack',
        objective: 'hack a path through the thornwood',
        completion: 'a way is cut, blade and thorn both blunted',
        interaction: 'combat',
      },
      {
        action: 'track',
        objective: 'find the old trail through the wood',
        completion: 'a lost trail is found and followed through',
        interaction: 'skillcheck',
        skill: 'survival',
        difficulty: 'moderate',
      },
      {
        action: 'go around',
        objective: 'go the long way around the wood',
        completion: 'the open ground costs time but spares the thorns',
        interaction: 'travel',
      },
    ],
  },
  {
    type: 'collapse',
    title: 'Cross the crumbling ground',
    prompt: 'how to cross the crumbling, treacherous ground',
    options: [
      {
        action: 'pick',
        objective: 'pick a careful way across the treacherous floor',
        completion: 'tested step by step, the ground holds',
        interaction: 'skillcheck',
        skill: 'survival',
        difficulty: 'moderate',
      },
      {
        action: 'shore',
        objective: 'shore up the worst of the ground and cross',
        completion: 'braced and shored, a way is made to hold',
        interaction: 'skillcheck',
        skill: 'engineering',
        difficulty: 'moderate',
      },
      {
        action: 'reroute',
        objective: 'find a sounder way around the collapse',
        completion: 'a firmer route is found, time well spent',
        interaction: 'travel',
      },
    ],
  },
]

export const perilBranches: BeatDescriptor[] = PERIL_BRANCHES.map(({ type, title, prompt, options }) =>
  branchMatchModule({
    key: `ri-peril-${type}`,
    title,
    stage: 'rising',
    weight: 7,
    uncapped: true,
    repeatable: true,
    description: `A real stretch of country beset by ${type} on the path to the goal — the party CHOOSES how to get past this specific hazard. A grounded, typed terrain complication; each peril braved at most once.`,
    prompt,
    match: {
      nodes: [
        {
          id: 'land',
          label: 'Location',
          where: [
            { key: 'questSite', op: 'eq', value: true },
            { key: 'perilType', op: 'eq', value: type },
            { key: 'braved', op: 'absent' },
          ],
          set: { braved: lit(true) },
        },
        complicationTally('ceiling'),
      ],
    },
    about: { to: 'land', label: 'at' },
    options: options.map((o) => ({
      step: { action: o.action, objective: o.objective, completion: o.completion, interaction: o.interaction },
      ...(o.skill
        ? {
            aux: {
              label: 'SkillCheck' as const,
              props: { skill: lit(o.skill), difficulty: lit(o.difficulty ?? 'moderate') },
              edge: 'check',
            },
          }
        : {}),
    })),
  }),
)
