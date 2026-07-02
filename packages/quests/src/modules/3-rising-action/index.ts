import type { BeatDescriptor } from '../kit.ts'
import riTravelLeg from './ri-travel-leg.ts'
import riFoeAmbush from './ri-foe-ambush.ts'
import riSealedWay from './ri-sealed-way.ts'
import riRivalAgenda from './ri-rival-agenda.ts'
import { perilBranches } from './ri-cross-peril.ts'
import riHazard from './ri-hazard.ts'
import riFolkInPeril from './ri-folk-in-peril.ts'
import riRivalClaimant from './ri-rival-claimant.ts'
import riDebtCalled from './ri-debt-called.ts'
import riFactionMove from './ri-faction-move.ts'
import riCrossHazard from './ri-cross-hazard.ts'
import riGatherAllies from './ri-gather-allies.ts'
import riScoutAhead from './ri-scout-ahead.ts'
import { typedGear } from './ri-typed-gear.ts'
import riBargainPassage from './ri-bargain-passage.ts'

// RISING-ACTION layer — the approach: travel, prepare, and overcome obstacles on
// the way to the objective. Atomic beats (one step each); several can chain to
// lengthen the middle of the quest. Every action is sited at / moves to a place.
// The hazard is a BRANCH: the party chooses how to get past it (optional paths).
//
// One rule per file (see ./ri-*.ts); this barrel just lists them in load order.
export const modules: BeatDescriptor[] = [
  riTravelLeg,
  // grounded, varied BRANCHING complications — the party chooses how to handle each world-
  // matched obstacle (a foe, a sealed way ahead, a faction's agent), sited on the path to the
  // goal (incl. route stops). Two place-grounded linear fallbacks guarantee the floor.
  riFoeAmbush,
  riSealedWay,
  riRivalAgenda,
  // typed terrain perils — one branch per hazard kind (storm / flood / rockfall / …), each with
  // ways across specific to that danger (replaces the old generic "hard country" rough-passage).
  ...perilBranches,
  riHazard,
  riFolkInPeril,
  riRivalClaimant,
  riDebtCalled,
  // grounded floor-filler (replaces the old generic "press through a setback" fallbacks): a real
  // faction throws its weight against the quest, only when no richer grounded obstacle remains.
  riFactionMove,
  riCrossHazard,
  riGatherAllies,
  riScoutAhead,
  // objective-typed gear: optional prep matched to the job (a weapon for the quarry, tools for the
  // vault) + a falling payoff GATED on having taken it — skip the prep and the easier path is locked.
  ...typedGear,
  riBargainPassage,
]
