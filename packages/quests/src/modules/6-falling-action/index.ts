import { type BeatDescriptor } from '../kit.ts'
import { PLOT_TWISTS } from './plots.ts'
import faImmediateAftermath from './fa-immediate-aftermath.ts'
import faEscapeOrWithdraw from './fa-escape-or-withdraw.ts'
import faLooseEnds from './fa-loose-ends.ts'
import faRipplesOutward from './fa-ripples-outward.ts'
import ptDoubleCross from './pt-double-cross.ts'
import ptBrokerPeace from './pt-broker-peace.ts'

// FALLING-ACTION layer — how the climax's consequences unfold: the immediate
// aftermath, a withdrawal, tying off loose ends, the ripples through the world.
// Atomic beats; some introduce a Consequence and what it `affects`. One generic
// beat per file (./fa-*.ts); the match-driven plot twists stay grouped in ./plots.ts.
export const modules: BeatDescriptor[] = [
  faImmediateAftermath,
  faEscapeOrWithdraw,
  faLooseEnds,
  faRipplesOutward,
  ptDoubleCross,
  // genuinely BRANCHING forks — an option that diverges to its own separate ending (a betrayal
  // delivery, an early-peace masterstroke) rather than rejoining the one spine.
  ptBrokerPeace,
  ...PLOT_TWISTS,
]
