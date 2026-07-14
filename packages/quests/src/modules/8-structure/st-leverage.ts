import { provideRequireModule } from '../kit.ts'

// Prerequisite chain: IF the party uncovers leverage in the rising action,
// THEN a "force the terms" path becomes available in the falling action.
// Without the leverage, that path simply can't fire — emergent availability.
export default provideRequireModule({
  key: 'st-leverage',
  title: 'Leverage',
  requires: ['Investigation', 'Speech'],
  provide: {
    stage: 'inciting',
    weight: 4,
    description:
      'Early on, dig up something to hold over the opposition — reified as a Leverage item that later beats (a rising infiltration bluff, a falling negotiation) can use.',
    step: {
      action: 'uncover',
      objective: 'uncover something to hold over the opposition',
      completion: 'the party holds leverage',
      interaction: 'skillcheck',
      check: { skill: 'larceny', difficulty: 'moderate' },
    },
    provides: { label: 'Item', role: 'leverage', edge: 'targets' },
  },
  require: {
    stage: 'falling',
    description: 'Spend the leverage to force better terms — only possible if leverage was uncovered earlier.',
    step: {
      // Pressing the held leverage home — an intimidation call grounds it (something to roll) since
      // the opposition here is the abstract "them", not a single bound NPC.
      action: 'leverage',
      objective: 'use the leverage to force better terms',
      completion: 'the opposition yields ground',
      interaction: 'dialogue',
      check: { skill: 'intimidation', difficulty: 'moderate' },
    },
    needs: { label: 'Item', role: 'leverage' },
  },
})
