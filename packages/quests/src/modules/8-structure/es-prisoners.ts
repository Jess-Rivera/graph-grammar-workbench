import { lit, rn, re, incProp } from 'graph-grammar'
import { beatModule, matchModule, branchMatchModule, type BeatDescriptor } from '../kit.ts'

// ESCAPE — an escape doubles as an ESCORT: the prisoners you free come WITH you, and keeping them
// whole is its own problem. A freed fellow carries a `health` counter; the rough road wounds them,
// and if they are brought too low they can no longer forge ahead. That triggers a real fork with a
// DIFFERENT ending: carry them yourselves and finish the planned break-out, OR — too hurt to make
// the rendezvous — hand them to a KNOWN ACCOMPLICE of the one who set the escape, ending the quest
// at a safehouse short of the exit, with someone other than the quest-giver. Scoped to escape.
export const modules: BeatDescriptor[] = [
  // FREE A FELLOW — a prisoner you free comes along; they carry a `health` the road can wear down.
  beatModule({
    key: 'es-free-fellow',
    title: 'Free a fellow prisoner',
    stage: 'rising',
    // escapes double as escorts — the freed come along; seed a fellow reliably so it is the norm.
    mandatory: true,
    description:
      'Free a fellow prisoner who throws in with the break-out — a person to get out, not just a place to reach. They carry a health the rough road can wear down.',
    step: {
      action: 'free',
      objective: 'free a fellow prisoner and bring them along on the break-out',
      completion: 'another soul is loose and counting on you to get them clear',
      interaction: 'stealth',
      check: { skill: 'stealth', difficulty: 'moderate' },
    },
    nodes: [
      rn('fellow', 'NPC', {
        setProps: {
          role: lit('freed-prisoner'),
          'role:freed-prisoner': lit(true),
          name: lit('a freed fellow prisoner'),
          health: lit(3),
        },
      }),
    ],
    edges: [re('e_fellow', 'm', 'fellow', { label: 'involves', directed: true })],
  }),
  // HURT — the hard road takes its toll on the freed prisoner (repeatable; wears `health` down).
  matchModule({
    key: 'es-prisoner-hurt',
    title: 'The prisoner takes a hurt',
    stage: 'rising',
    weight: 3,
    uncapped: true,
    repeatable: true,
    description:
      'A freed prisoner takes a fresh hurt on the hard road out — a fall, a blade, the pace itself. Wears their health down; brought low enough, they can no longer forge ahead.',
    step: {
      action: 'wound',
      objective: 'get the freed prisoner through a stretch that costs them — they take a fresh hurt',
      completion: 'they are hurt worse and slowing; how much more can they take?',
      interaction: 'skillcheck',
      check: { skill: 'survival', difficulty: 'moderate' },
    },
    match: {
      nodes: [
        {
          id: 'fellow',
          label: 'NPC',
          where: [
            { key: 'role:freed-prisoner', op: 'eq', value: true },
            { key: 'health', op: 'gte', value: 2 },
          ],
          set: { health: incProp('fellow', 'health', -1) },
        },
      ],
    },
    links: [{ to: 'fellow', label: 'involves' }],
  }),
  // FALTERS — once a freed prisoner is too hurt to go on (health ≤ 1): a real fork with two endings.
  branchMatchModule({
    key: 'es-prisoner-falters',
    title: 'The prisoner can go no further',
    stage: 'falling',
    weight: 7,
    uncapped: true,
    description:
      'A freed prisoner is too badly hurt to forge ahead to the exit. Carry them and finish the planned break-out the hard way, OR — too far gone for the rendezvous — make for a known accomplice of the one who set the escape, ending it at a safehouse short of the exit. Fires only when a prisoner is brought low.',
    prompt: 'a freed prisoner is too hurt to go on — carry them to the exit, or get them to the accomplice',
    match: {
      nodes: [
        {
          id: 'fellow',
          label: 'NPC',
          where: [
            { key: 'role:freed-prisoner', op: 'eq', value: true },
            { key: 'health', op: 'lte', value: 1 },
            { key: 'faltered', op: 'absent' },
          ],
          set: { faltered: lit(true) },
        },
      ],
    },
    about: { to: 'fellow', label: 'involves' },
    options: [
      {
        step: {
          action: 'carry',
          objective: 'take up the failing prisoner and carry them the last hard miles to the exit yourselves',
          completion: 'it costs you dearly, but the prisoner is borne through to the planned way out',
          interaction: 'combat',
        },
        motivation: { drive: 'to leave no one behind, whatever it costs to carry them', toward: 'fellow' },
      },
      {
        step: {
          action: 'divert-to-accomplice',
          objective:
            'the prisoner cannot make the exit — turn for a safehouse and a known accomplice of the one who set the escape',
          completion: 'the plan is abandoned; you make instead for hands that can take the wounded in',
          interaction: 'travel',
        },
        diverge: {
          steps: [
            {
              action: 'reach-safehouse',
              objective: 'slip the failing prisoner to the accomplice’s safehouse, off the planned route entirely',
              completion: 'the accomplice takes the wounded prisoner in and asks no questions',
              interaction: 'stealth',
              check: { skill: 'stealth', difficulty: 'moderate' },
            },
          ],
          ending: {
            outcome: 'ended at the accomplice’s safehouse, not the exit',
            objective:
              'the wounded prisoner is in the hands of the quest-giver’s known accomplice, safe but short of the planned exit — the escape ends here, with someone other than the one who set it',
          },
        },
        motivation: {
          drive: 'to get the wounded to hands that can save them, even if it means abandoning the planned way out',
          toward: 'fellow',
        },
      },
    ],
  }),
]
