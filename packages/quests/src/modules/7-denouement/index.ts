import { type BeatDescriptor } from '../kit.ts'
import deReturnAndReward from './de-return-and-reward.ts'
import deDeliverAndPaid from './de-deliver-and-paid.ts'
import deReachExit from './de-reach-exit.ts'
import deReachHaven from './de-reach-haven.ts'
import deClaimDue from './de-claim-due.ts'
import deNewStatusQuo from './de-new-status-quo.ts'
import deBittersweetCoda from './de-bittersweet-coda.ts'
import dePatronBetrayal from './de-patron-betrayal.ts'

// DENOUEMENT layer — split into its two QUEST FUNCTIONS (the morphology realized as real
// sub-slots): HOMEWARD (bear the outcome home / reach safety — the mandatory close) then
// SETTLEMENT (the reckoning). The HOMEWARD beat travels BACK to the giver and delivers the outcome
// (one-way variants end at the destination instead). SETTLEMENT is the reckoning, and every one of
// its beats is now STRONGLY MATCH-GATED so it fires for a REASON, never as generic flavour:
//   • de-claim-due       — the mandatory payout: collect coin / the promised item / faction standing.
//   • de-new-status-quo  — only when the quest STIRRED a faction: go witness the shifted balance.
//   • de-bittersweet-coda— only when an NPC DIED: go to their household and confront the cost.
// One beat per file (./de-*.ts); each names its homeward/settlement sub-slot via subSlotLabel.
export const modules: BeatDescriptor[] = [
  // HOMEWARD — the mandatory close (exactly one fires per quest; affinity picks which).
  deReturnAndReward,
  deDeliverAndPaid,
  deReachExit,
  deReachHaven,
  // SETTLEMENT — the reckoning, each beat match-gated to a real outcome.
  deClaimDue,
  deNewStatusQuo,
  deBittersweetCoda,
  // SETTLEMENT (dynamic) — a low-standing patron BETRAYS at the hand-over instead of paying; forks to
  // its own ending(s) and a fresh round of conflict. Replaces de-claim-due when willBetray is primed.
  dePatronBetrayal,
]
