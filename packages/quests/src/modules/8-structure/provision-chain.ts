import { rn, re, lit } from 'graph-grammar'
import { beatModule, addRoleFlag, type BeatDescriptor } from '../kit.ts'

// PROVISION CHAIN — the quantified, multi-step production a provision quest is built around, in
// SEVERAL FLAVOURS chosen by the order's `craft-<theme>` role (set by bindQuest):
//
//   food   : gather grain → mill to flour → bake the bread
//   weapon : mine ore     → smelt to ingots → smith the blade
//   potion : gather herbs → distil essence  → brew the draught
//   list   : (no craft) bring in two of a meat AND two of a plant, then fill the order
//
// Each craft step CONSUMES the previous step's output by matching it, and EVERY step also matches
// the order by its `craft-<theme>` role — so only the chain for THIS order's theme runs, and the
// craft step stamps the order `product` (the sole thing that lets the deliver-climax fire). All
// steps are `mandatory` so the chain reliably completes. Gameplay-as-graph: a real multi-stage
// requirement, varied by theme, not the same grain run every time.

/** Build a three-step gather → refine → craft chain for one theme. Every step matches the order by
 *  its `craft-<theme>` role, so exactly the right chain runs; the craft step stamps it `product`. */
function craftChain(
  theme: string,
  w: {
    resourceName: string
    intermediateName: string
    gatherObj: string
    gatherDone: string
    refineObj: string
    refineDone: string
    craftObj: string
    craftDone: string
  },
): BeatDescriptor[] {
  const themeRole = `craft-${theme}`
  return [
    beatModule({
      key: `pv-${theme}-gather`,
      title: `Gather the raw materials (${theme})`,
      stage: 'rising',
      requires: ['ItemAcquisition'],
      mandatory: true,
      description: `Gather the raw resource the ${theme} order needs (the quantified-gather step).`,
      step: { action: 'gather', objective: w.gatherObj, completion: w.gatherDone, interaction: 'acquisition' },
      refs: [{ label: 'Item', role: themeRole, edge: 'targets' }],
      nodes: [
        rn('res', 'Item', {
          setProps: { ...addRoleFlag('resource'), role: lit('resource'), name: lit(w.resourceName) },
        }),
      ],
      edges: [re('e_res', 'm', 'res', { label: 'targets', directed: true })],
    }),
    beatModule({
      key: `pv-${theme}-refine`,
      title: `Refine the materials (${theme})`,
      stage: 'rising',
      requires: ['ItemAcquisition'],
      mandatory: true,
      description: `Refine the gathered resource into a workable intermediate for the ${theme} order.`,
      step: {
        action: 'refine',
        objective: w.refineObj,
        completion: w.refineDone,
        interaction: 'skillcheck',
        check: { skill: 'intellect', difficulty: 'moderate' },
      },
      refs: [
        { label: 'Item', role: 'resource', edge: 'involves' },
        { label: 'Item', role: themeRole, edge: 'targets' },
      ],
      nodes: [
        rn('int', 'Item', {
          setProps: { ...addRoleFlag('refined'), role: lit('refined'), name: lit(w.intermediateName) },
        }),
      ],
      edges: [re('e_int', 'm', 'int', { label: 'targets', directed: true })],
    }),
    beatModule({
      key: `pv-${theme}-craft`,
      title: `Craft the product (${theme})`,
      stage: 'rising',
      requires: ['ItemAcquisition'],
      mandatory: true,
      description: `Work the intermediate into the finished ${theme} product, stamping the order \`product\`.`,
      step: {
        action: 'craft',
        objective: w.craftObj,
        completion: w.craftDone,
        interaction: 'skillcheck',
        check: { skill: 'wits', difficulty: 'moderate' },
      },
      refs: [
        { label: 'Item', role: 'refined', edge: 'involves' },
        {
          label: 'Item',
          role: themeRole,
          edge: 'targets',
          setProps: { ...addRoleFlag('product'), crafted: lit(true) },
        },
      ],
    }),
  ]
}

export const modules: BeatDescriptor[] = [
  ...craftChain('food', {
    resourceName: 'five bushels of grain',
    intermediateName: 'milled flour',
    gatherObj: 'bring in the grain the order calls for — five bushels in all',
    gatherDone: 'the harvest is in: five bushels of grain, ready to mill',
    refineObj: 'mill the gathered grain into flour',
    refineDone: 'the grain is milled — a sack of flour, ready to bake',
    craftObj: 'bake the flour into the bread the order calls for',
    craftDone: 'the order is filled — fresh bread, ready to hand over',
  }),
  ...craftChain('weapon', {
    resourceName: 'a load of raw ore',
    intermediateName: 'smelted ingots',
    gatherObj: 'mine and haul out the raw ore the blade will be forged from',
    gatherDone: 'the ore is hauled out, ready for the furnace',
    refineObj: 'smelt the ore down into workable ingots',
    refineDone: 'the ore is run off into clean ingots, ready for the anvil',
    craftObj: 'smith the ingots into the blade the order calls for',
    craftDone: 'the order is filled — a finished blade, ready to hand over',
  }),
  ...craftChain('potion', {
    resourceName: 'a basket of gathered herbs',
    intermediateName: 'a distilled essence',
    gatherObj: 'gather the herbs the draught is brewed from',
    gatherDone: 'the herbs are gathered, ready to work',
    refineObj: 'distil the gathered herbs down to their essence',
    refineDone: 'the herbs are reduced to a clean, potent essence',
    craftObj: 'brew the essence into the healing draught the order calls for',
    craftDone: 'the order is filled — a finished draught, ready to hand over',
  }),
  // LIST (shopping order) — no craft; bring in two of a MEAT and two of a PLANT, then fill the order.
  beatModule({
    key: 'pv-list-meat',
    title: 'Bring in the meat',
    stage: 'rising',
    requires: ['ItemAcquisition'],
    mandatory: true,
    description: 'Bring in the meat-based half of the shopping order (two of a meat).',
    step: {
      action: 'gather',
      objective: 'bring in two of a meat-based food the order calls for',
      completion: 'two of a meat are in the pack',
      interaction: 'acquisition',
    },
    refs: [{ label: 'Item', role: 'craft-list', edge: 'targets' }],
    nodes: [
      rn('meat', 'Item', {
        setProps: {
          ...addRoleFlag('got-meat'),
          role: lit('got-meat'),
          name: lit('two of a meat-based food'),
          quantity: lit(2),
        },
      }),
    ],
    edges: [re('e_meat', 'm', 'meat', { label: 'targets', directed: true })],
  }),
  beatModule({
    key: 'pv-list-plant',
    title: 'Bring in the plant',
    stage: 'rising',
    requires: ['ItemAcquisition'],
    mandatory: true,
    description: 'Bring in the plant-based half of the shopping order (two of a plant).',
    step: {
      action: 'gather',
      objective: 'bring in two of a plant-based food the order calls for',
      completion: 'two of a plant are in the pack',
      interaction: 'acquisition',
    },
    refs: [{ label: 'Item', role: 'craft-list', edge: 'targets' }],
    nodes: [
      rn('plant', 'Item', {
        setProps: {
          ...addRoleFlag('got-plant'),
          role: lit('got-plant'),
          name: lit('two of a plant-based food'),
          quantity: lit(2),
        },
      }),
    ],
    edges: [re('e_plant', 'm', 'plant', { label: 'targets', directed: true })],
  }),
  beatModule({
    key: 'pv-list-fill',
    title: 'Fill the order',
    stage: 'rising',
    requires: ['ItemAcquisition'],
    mandatory: true,
    description: 'With both halves of the shopping order gathered, fill it — stamps the order `product`.',
    step: {
      action: 'craft',
      objective: 'check the order off — both the meat and the plant are gathered',
      completion: 'the order is filled, packed, and ready to hand over',
      interaction: 'acquisition',
    },
    refs: [
      { label: 'Item', role: 'got-meat', edge: 'involves' },
      { label: 'Item', role: 'got-plant', edge: 'involves' },
      {
        label: 'Item',
        role: 'craft-list',
        edge: 'targets',
        setProps: { ...addRoleFlag('product'), crafted: lit(true) },
      },
    ],
  }),
]
