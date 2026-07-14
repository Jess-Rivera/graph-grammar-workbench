import { rn, re, lit } from 'graph-grammar'
import { beatModule, type BeatDescriptor } from '../kit.ts'

// INCITING hooks mined from "The Big List of RPG Plots" — abstract, composable
// call-to-action beats NOT already covered by ./index.ts. Each is one atomic
// inciting Step (some materialise the actor or place that motivates it). Keys are
// prefixed 'ph-' (plot hook). They chain into the inciting stage in random order
// alongside the base hooks.
export const PLOT_HOOKS: BeatDescriptor[] = [
  // framed / wrongly-accused — an accuser pins the trouble on the party, who must
  // act to clear their name. The accuser is a real NPC the step `involves`.
  beatModule({
    key: 'ph-framed',
    title: 'Framed for the crime',
    stage: 'inciting',
    description:
      'Someone pins the trouble on the party — an accuser names them as the culprit, and clearing their name is now the task.',
    step: {
      action: 'protest',
      objective: 'face the accusation levelled at the party and resolve to clear their name',
      completion: 'the party is committed to proving their innocence',
      interaction: 'dialogue',
    },
    nodes: [
      rn('accuser', 'NPC', { setProps: { role: lit('accuser'), 'role:accuser': lit(true), name: lit('the accuser') } }),
    ],
    edges: [re('inv', 'm', 'accuser', { label: 'involves', directed: true })],
  }),
  // hijacked aboard a conveyance — the party is mid-journey when the vehicle they
  // ride is seized, stranding them in the trouble. The conveyance is a Location.
  beatModule({
    key: 'ph-hijacked-conveyance',
    title: 'Hijacked in transit',
    stage: 'inciting',
    requires: ['Travel'],
    description:
      'The party is aboard a conveyance when it is seized mid-journey, pulling them into the trouble against their will.',
    step: {
      action: 'resist',
      objective: 'react as the conveyance the party is riding is seized mid-journey',
      completion: 'the party is caught up in the hijacking with no way off',
      interaction: 'travel',
    },
    nodes: [
      rn('ride', 'Location', {
        setProps: { role: lit('conveyance'), 'role:conveyance': lit(true), name: lit('the seized conveyance') },
      }),
    ],
    edges: [re('at', 'm', 'ride', { label: 'at', directed: true })],
  }),
  // put in charge of an operation — an authority hands the party command of an
  // effort, making them responsible for its outcome. The patron is an NPC.
  beatModule({
    key: 'ph-put-in-charge',
    title: 'Put in charge',
    stage: 'inciting',
    description:
      'An authority places the party in command of an operation, making them answerable for whether it succeeds. The operation is reified as a Faction(role:operation) the party now runs — a later "run the operation" fork (sl-run-operation) requires it, so that fork only fires when this hook established something to run.',
    step: {
      action: 'take-command',
      objective: 'accept command of the operation and the responsibility that comes with it',
      completion: 'the party is in charge and answerable for the outcome',
      interaction: 'dialogue',
    },
    nodes: [
      rn('patron', 'NPC', {
        setProps: { role: lit('commander'), 'role:commander': lit(true), name: lit('the commanding authority') },
      }),
      rn('op', 'Faction', {
        setProps: { role: lit('operation'), 'role:operation': lit(true), name: lit('the operation in your charge') },
      }),
    ],
    edges: [
      re('inv', 'm', 'patron', { label: 'involves', directed: true }),
      re('aff', 'm', 'op', { label: 'affects', directed: true }),
    ],
  }),
  // transported to a strange place — the party is yanked out of the familiar into
  // an alien locale they must make sense of. The locale is a Location.
  beatModule({
    key: 'ph-transported',
    title: 'Transported somewhere strange',
    stage: 'inciting',
    requires: ['Travel'],
    description:
      'The party is wrenched from the familiar into an alien place and must orient themselves before anything else.',
    step: {
      action: 'orient',
      objective: 'get bearings after being transported into an unfamiliar place',
      completion: 'the party grasps where they are and that there is no easy way back',
      interaction: 'travel',
    },
    nodes: [
      rn('elsewhere', 'Location', {
        setProps: { role: lit('strange-place'), 'role:strange-place': lit(true), name: lit('a strange place') },
      }),
    ],
    edges: [re('to', 'm', 'elsewhere', { label: 'moves_to', directed: true })],
  }),
  // given surveillance orders — the party is tasked to watch a subject covertly
  // and report, rather than confront. The mark is an NPC the step `targets`.
  beatModule({
    key: 'ph-surveillance-orders',
    title: 'Orders to watch',
    stage: 'inciting',
    requires: ['Stealth'],
    description:
      'A handler tasks the party with covertly observing a subject and reporting back, committing them to a watching game.',
    step: {
      action: 'stake-out',
      objective: 'take up covert watch on the subject as ordered',
      completion: 'the party is in position to observe the mark unseen',
      interaction: 'stealth',
      check: { skill: 'stealth', difficulty: 'moderate' },
    },
    nodes: [
      rn('handler', 'NPC', { setProps: { role: lit('handler'), 'role:handler': lit(true), name: lit('the handler') } }),
      rn('mark', 'NPC', {
        setProps: { role: lit('surveillance-target'), 'role:surveillance-target': lit(true), name: lit('the subject') },
      }),
    ],
    edges: [
      re('giv', 'handler', 'm', { label: 'gives', directed: true }),
      re('tgt', 'm', 'mark', { label: 'targets', directed: true }),
    ],
  }),
  // a bizarre phenomenon spotted — an inexplicable event draws the party in to
  // investigate what it means. The anomaly is reified as an Item-like clue.
  beatModule({
    key: 'ph-bizarre-phenomenon',
    title: 'A bizarre phenomenon',
    stage: 'inciting',
    requires: ['Investigation'],
    description: 'An inexplicable event is sighted, and the party is drawn in to make sense of it.',
    step: {
      action: 'investigate',
      objective: 'approach the bizarre phenomenon and try to make sense of it',
      completion: 'the phenomenon proves real and demands explanation',
      interaction: 'skillcheck',
      check: { skill: 'lore', difficulty: 'moderate' },
    },
    nodes: [
      rn('anomaly', 'Item', {
        setProps: { role: lit('phenomenon'), 'role:phenomenon': lit(true), name: lit('the inexplicable phenomenon') },
      }),
    ],
    edges: [re('tgt', 'm', 'anomaly', { label: 'targets', directed: true })],
  }),
  // the bad guys already struck — the party arrives to a fait accompli and must
  // pick up a cold trail. The aftermath site is a Location the step `at`s.
  beatModule({
    key: 'ph-already-struck',
    title: 'A cold trail',
    stage: 'inciting',
    requires: ['Investigation'],
    description:
      'The party arrives after the deed is done, with only a cold trail to pick up from the scene the culprits left behind.',
    step: {
      action: 'survey',
      objective: 'survey the scene the culprits already hit and pick up their cold trail',
      completion: 'the party has a trail to follow, however faint',
      interaction: 'travel',
    },
    nodes: [
      rn('scene', 'Location', {
        setProps: {
          role: lit('aftermath-scene'),
          'role:aftermath-scene': lit(true),
          name: lit('the scene of the deed'),
        },
      }),
    ],
    edges: [re('at', 'm', 'scene', { label: 'at', directed: true })],
  }),
]
