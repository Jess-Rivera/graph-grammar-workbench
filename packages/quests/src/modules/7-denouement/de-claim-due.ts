import { pn, rn, re, lit } from 'graph-grammar'
import { beatModule, subSlotLabel } from '../kit.ts'

// SETTLEMENT — the reckoning, as a real ACTION rather than a passive coda. The old settlement
// beats ("see how the world has settled", "reflect on what the victory cost") asked the player to
// do nothing — that observation happens through play anyway. This replaces them with the one thing
// the player actually DOES at the end: collect what they are owed. It mints STRUCTURED reward
// nodes a game can read directly —
//   • Reward{kind:'coin'}     — the MAGNITUDE of the monetary payout (a tier a game scales).
//   • Reward{kind:'item'}     — the ITEM handed over (the promised boon).
//   • Reward{kind:'standing'} — a FACTION-ALIGNMENT gain, `affects`-linked to the patron (whose
//                               faction the standing rises with).
// So the denouement pays out in coin, goods, and reputation, all as inspectable graph nodes.
export default beatModule({
  key: 'de-claim-due',
  title: 'Claim your due',
  stage: 'denouement',
  slotLabel: subSlotLabel('denouement', 'settlement'),
  // Mandatory: collecting the due is the payoff every patron quest earns, so it reliably fills the
  // settlement slot (it always matches — the giver is always present).
  mandatory: true,
  description:
    'The player collects what the work earned — the agreed coin, the promised item, and a rise in standing with the patron’s faction — as structured Reward nodes a consuming game pays out.',
  step: {
    action: 'collect',
    objective: 'collect what the patron owes for the work — the coin, the promised boon, and the goodwill earned',
    completion: 'the debt is settled: coin in hand, the boon handed over, and a patron who now owes you favour',
    interaction: 'acquisition',
  },
  // Suppressed when the patron is primed to BETRAY (low player standing): the betrayal denouement
  // (de-patron-betrayal) takes the settlement slot instead — you don't collect a due from a patron
  // who springs an ambush rather than pay.
  nac: [
    {
      nodes: [
        pn('betrayer', 'NPC', {
          predicates: [
            { key: 'role:giver', op: 'eq', value: true },
            { key: 'willBetray', op: 'eq', value: true },
          ],
        }),
      ],
      edges: [],
    },
  ],
  refs: [{ label: 'NPC', role: 'giver', edge: 'involves' }],
  nodes: [
    rn('coin', 'Reward', { setProps: { kind: lit('coin'), amount: lit('a substantial purse'), tier: lit('high') } }),
    rn('token', 'Reward', { setProps: { kind: lit('item'), name: lit('the boon the patron promised') } }),
    rn('favour', 'Reward', { setProps: { kind: lit('standing'), name: lit('a rise in standing') } }),
  ],
  edges: [
    re('e_coin', 'm', 'coin', { label: 'rewards', directed: true }),
    re('e_token', 'm', 'token', { label: 'rewards', directed: true }),
    re('e_favour', 'm', 'favour', { label: 'rewards', directed: true }),
    // the standing gain is WITH the patron's faction — link it to the patron (ref0) so a game (and
    // reify) can resolve which faction's alignment rises.
    re('e_favaffects', 'favour', 'ref0', { label: 'affects', directed: true }),
  ],
})
