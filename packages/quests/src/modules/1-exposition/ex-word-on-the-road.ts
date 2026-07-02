import { lit } from 'graph-grammar'
import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// LATER EXPOSITION, GENERALISED — exposition is not a one-time preamble. Mid-quest, as the party travels,
// the world keeps telling them things. Here travellers coming back the other way bring WORD of what waits
// on the road ahead — and because the beat MATCHES a real quest place that genuinely carries a `peril`,
// the information is true and specific (reify surfaces the place and the named danger besetting it), not a
// generic "you hear a rumour". It also gives the player something to DO with the knowledge — a choice that
// is a further step in itself:
//   • heed it           — take it to heart and go forewarned (a small edge of caution).
//   • press for the story — buy the travellers a drink and wring out the whole shape of it (mints `lore`,
//                          the fuller picture; additional information earned).
//   • pay it no mind     — dismiss roadside talk and keep your own pace.
// Gated on the DESTINATION (route-end) genuinely carrying a peril (~11% of traveling quests), so it only
// surfaces when there is a real, specific danger waiting — occasional and grounded, not filler on every
// quest. Rising stage; all options rejoin the spine.
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'ex-word-on-the-road',
    title: 'Word on the road',
    stage: 'rising',
    uncapped: true,
    weight: 4,
    description:
      'Mid-quest exposition: travellers coming back bring word of the real danger waiting at the destination ahead. Heed it, press them for the whole story (learning more), or dismiss it. Matches a destination that carries a peril.',
    prompt:
      'travellers coming back the other way bring grim word of what waits on the road ahead — what do you make of it?',
    match: {
      nodes: [
        {
          id: 'place',
          label: 'Location',
          where: [
            { key: 'peril', op: 'exists' },
            { key: 'role:route-end', op: 'eq', value: true },
          ],
        },
      ],
    },
    about: { to: 'place', label: 'at' },
    options: [
      {
        step: {
          action: 'heed-the-word',
          objective: 'take the travellers’ warning to heart and go on forewarned, watching for the danger they named',
          completion: 'you go on wary and ready, the worst of what waits no longer a surprise',
          interaction: 'decision',
        },
        motivation: { drive: 'to not walk blind into the thing that sent these others running', toward: 'place' },
      },
      {
        step: {
          action: 'press-for-the-whole-story',
          objective: 'buy the travellers a meal and press them for everything — the full shape of what waits ahead',
          completion: 'coaxed and fed, they tell you the whole of it; you set out knowing far more than you did',
          interaction: 'dialogue',
        },
        aux: {
          label: 'Item',
          props: { role: lit('lore'), 'role:lore': lit(true), name: lit('the full shape of what waits ahead') },
          edge: 'triggers',
        },
        motivation: {
          drive: 'to know exactly what you are walking into before you walk into it',
          toward: 'place',
          shift: true,
        },
      },
      {
        step: {
          action: 'pay-it-no-mind',
          objective: 'wave off the roadside talk and keep your own pace, frightened travellers or no',
          completion: 'you let the rumours blow past and press on as you meant to',
          interaction: 'decision',
        },
        motivation: { drive: 'to not let other folk’s fear set the pace of your work', toward: 'place' },
      },
    ],
  }),
]
