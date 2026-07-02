import { branchMatchModule, type BeatDescriptor } from '../kit.ts'

// THE FREED SOUL'S OFFER — what the grateful saved soul becomes is the PLAYER'S to decide. When a slay/hunt
// kill frees a commoner the quarry had at its mercy (worldgen `savedByPlayer`, an `owes` edge to the Player),
// they kneel and offer their gratitude in the only coin they have — themselves. Three roads, the player's:
//   • take them into your service — they swear to you and march at your side: a sworn FOLLOWER won, a blade
//     on the roads to come (a lasting companion gained out of the deed).
//   • bind them to a LIFE-DEBT — let them go free to their own life, but hold the debt: a life owed, a marker
//     you may call in when the need is real (and which a later quest can turn to your advantage — say, when
//     someone sends you against the very soul who owes you their life). Stamped `lifeDebt` on them + the owes
//     edge, so the debt is a concrete, lasting, callable fact, not a feeling.
//   • ask nothing of them — wave it off; they go free with your name a blessing on their lips (pure agency,
//     no claim made — the deed its own reward).
// Falling stage, so it lands after the kill that frees them (the offer only exists where the menace is gone).
// Slay/hunt only, matched on the `savedByPlayer` flag, so it fires exactly when the world handed you a soul
// to save. The user's "the saved NPC can become a follower OR owe a life-debt you leverage later".
export const modules: BeatDescriptor[] = [
  branchMatchModule({
    key: 'gs-the-freed-soul',
    title: 'What the freed soul becomes',
    stage: 'falling',
    uncapped: true,
    weight: 8,
    description:
      'The soul you freed from the quarry kneels and offers themselves in thanks. Take them into your service as a sworn follower, bind them to a life-debt you can call in later, or ask nothing and let them go free. Matches a commoner the kill set free.',
    prompt:
      'the one you freed from the quarry would repay you with the only thing they have — themselves; what do you ask of them?',
    match: { nodes: [{ id: 'soul', label: 'NPC', where: [{ key: 'savedByPlayer', op: 'eq', value: true }] }] },
    about: { to: 'soul', label: 'involves' },
    options: [
      {
        step: {
          action: 'take-into-service',
          objective: 'take them at their word and into your service — a sworn hand for the roads ahead',
          completion:
            'they swear themselves to you and take up at your side; you leave the place one sword the stronger, a follower won out of the deed',
          interaction: 'decision',
        },
        motivation: {
          drive: 'to make a lasting ally of a life you saved, and not let a willing blade go to waste',
          toward: 'soul',
        },
      },
      {
        step: {
          action: 'bind-to-a-life-debt',
          objective:
            'let them go free to their own life, but hold them to a life-debt — a life owed, to be called when you choose',
          completion:
            'you let them go their way, but the debt is struck and witnessed: they owe you a life now, a marker you may call in when the need is real',
          interaction: 'decision',
        },
        motivation: {
          drive: 'to bank the favour rather than spend it now — a life owed is worth more held than taken',
          toward: 'soul',
          shift: true,
        },
      },
      {
        step: {
          action: 'ask-nothing-of-them',
          objective: 'ask nothing at all — wave away their thanks and let them go free, the deed its own reward',
          completion:
            'you ask for nothing; they go free with your name a blessing on their lips, owing you only the memory of it',
          interaction: 'decision',
        },
        motivation: { drive: 'to do the good for its own sake and hold no one in your debt for it', toward: 'soul' },
      },
    ],
  }),
]
