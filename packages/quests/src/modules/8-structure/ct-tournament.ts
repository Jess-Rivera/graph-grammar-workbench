import { lit, rn, re, incProp } from 'graph-grammar'
import { beatModule, branchMatchModule, matchModule, type BeatDescriptor } from '../kit.ts'

// COMPETE — a real TOURNAMENT, not a one-line "win the contest". A field of rivals stands between
// the party and the prize; they fight through it BOUT BY BOUT (a quantified `rounds` counter), and
// each bout is a CHOICE of how to take it — outwit, overpower, or outpace. Optional PREP beforehand
// (train for the contest) mints an edge a later beat cashes in, so a player who put in the work has
// an easier time of it (and one who skipped it does not). Together this turns compete from "travel
// then win" into a contest with depth and a prep-vs-wing-it decision. Scoped to compete.
export const modules: BeatDescriptor[] = [
  // PREP (optional) — train hard ahead of the contest; mints the `training` edge a later beat cashes.
  beatModule({
    key: 'ct-train',
    title: 'Train for the contest',
    stage: 'rising',
    requires: ['SkillCheck'],
    weight: 4,
    description:
      'Optional preparation: put in the hours before the contest. Mints a `training` advantage a later bout cashes in — skip it and that easier path is not there.',
    step: {
      action: 'train',
      objective: 'put in the hours to train and study the field before the contest',
      completion: 'the party goes in sharp, drilled for what is coming',
      interaction: 'skillcheck',
      check: { skill: 'athletics', difficulty: 'moderate' },
    },
    nodes: [
      rn('train', 'Item', {
        setProps: {
          role: lit('training'),
          'role:training': lit(true),
          name: lit('hard-won training and study of the field'),
        },
      }),
    ],
    edges: [re('e_train', 'm', 'train', { label: 'targets', directed: true })],
  }),
  // EDGE (gated payoff) — only when the party trained: the work tells, and a bout goes the easier.
  matchModule({
    key: 'ct-edge',
    title: 'The training tells',
    stage: 'rising',
    weight: 5,
    uncapped: true,
    description:
      'The decisive payoff of training: a bout that would have been a hard-run thing is taken at a canter. Fires only when the party actually trained.',
    step: {
      action: 'apply-training',
      objective: 'let the training tell where a bout would otherwise have been a near thing',
      completion: 'preparation turns a hard bout into a clean win',
      interaction: 'skillcheck',
      check: { skill: 'athletics', difficulty: 'easy' },
    },
    match: { nodes: [{ id: 'train', label: 'Item', where: [{ key: 'role:training', op: 'eq', value: true }] }] },
    links: [{ to: 'train', label: 'requires' }],
  }),
  // STAGE the field — a sized field of rivals (rounds) to fight through before the final.
  beatModule({
    key: 'ct-stage',
    title: 'The field is set',
    stage: 'rising',
    // the contest IS the compete quest — seed the field reliably so every compete is a real tournament.
    mandatory: true,
    description:
      'The contest opens against a whole field of rivals — a sized bracket of bouts to fight through before the final. Seeds the field the bouts then grind down.',
    step: {
      action: 'enter',
      objective: 'enter the lists against the field of rivals contesting the same prize',
      completion: 'the bracket is set — several bouts stand between the party and the final',
      interaction: 'dialogue',
    },
    nodes: [
      rn('field', 'Foe', {
        setProps: { role: lit('contest'), 'role:contest': lit(true), name: lit('the field of rivals'), rounds: lit(3) },
      }),
    ],
    edges: [re('e_field', 'm', 'field', { label: 'involves', directed: true })],
  }),
  // WIN A BOUT — fight through the field one rival at a time; each bout is a CHOICE of how to win.
  branchMatchModule({
    key: 'ct-win-bout',
    title: 'Win a bout',
    stage: 'rising',
    weight: 6,
    uncapped: true,
    repeatable: true,
    description:
      'Take another bout of the tournament — and choose how: outwit the rival, overpower them, or outpace them. Repeatable; each bout grinds the field down one rival until only the final remains.',
    prompt: 'how to take this bout against the next rival',
    match: {
      nodes: [
        {
          id: 'field',
          label: 'Foe',
          where: [
            { key: 'role:contest', op: 'eq', value: true },
            { key: 'rounds', op: 'gte', value: 1 },
          ],
          set: { rounds: incProp('field', 'rounds', -1) },
        },
      ],
    },
    about: { to: 'field', label: 'involves' },
    options: [
      {
        step: {
          action: 'outwit',
          objective: 'take the bout by guile — read the rival and beat them on cleverness',
          completion: 'the rival is outthought and out',
          interaction: 'skillcheck',
        },
      },
      {
        step: {
          action: 'overpower',
          objective: 'take the bout by main strength — simply be the stronger',
          completion: 'the rival is overborne and out',
          interaction: 'combat',
        },
      },
      {
        step: {
          action: 'outpace',
          objective: 'take the bout by speed — be quicker than the rival can answer',
          completion: 'the rival is left flat-footed and out',
          interaction: 'travel',
        },
      },
    ],
  }),
  // THE FINAL — only once the field is beaten down (rounds ≤ 0): the championship bout is at hand.
  matchModule({
    key: 'ct-final-bout',
    title: 'The final bout',
    stage: 'rising',
    weight: 5,
    uncapped: true,
    description:
      'With the field fought down to one, the final bout is at hand — everything rides on it. Fires only once the rest of the field is beaten.',
    step: {
      action: 'reach-final',
      objective: 'come through the bracket to the final, where the prize is decided',
      completion: 'only the championship bout stands between the party and the prize',
      interaction: 'dialogue',
    },
    match: {
      nodes: [
        {
          id: 'field',
          label: 'Foe',
          where: [
            { key: 'role:contest', op: 'eq', value: true },
            { key: 'rounds', op: 'lte', value: 0 },
          ],
        },
      ],
    },
    links: [{ to: 'field', label: 'involves' }],
  }),
]
