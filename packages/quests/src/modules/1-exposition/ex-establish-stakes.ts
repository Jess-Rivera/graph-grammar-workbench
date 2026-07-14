import { beatModule } from '../kit.ts'

export default beatModule({
  key: 'ex-establish-stakes',
  title: 'Establish the stakes',
  stage: 'exposition',
  description: 'Take stock of the ordinary world before it is upended, so the loss to come has weight.',
  step: {
    action: 'establish',
    objective: 'take stock of the ordinary world before it is upended',
    completion: 'the setting and what is at stake are clear',
    interaction: 'dialogue',
  },
  // The stock-taking is a conversation WITH THE PATRON — grounded so a
  // consumer can play it as a talk, not an auto-advancing floating beat.
  refs: [{ label: 'NPC', role: 'giver', edge: 'involves' }],
})
