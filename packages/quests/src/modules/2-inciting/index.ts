import { type BeatDescriptor } from '../kit.ts'
import { PLOT_HOOKS } from './plots.ts'
import { modules as GROUNDED } from './grounded.ts'
import inTipOff from './in-tip-off.ts'
import inDiscoverClue from './in-discover-clue.ts'
import inWitnessThreat from './in-witness-threat.ts'

// INCITING layer — the hook / call to action: the moment that commits the party.
// Atomic beats, each one step. The plea / reward / commission hooks are GROUNDED in
// real world figures (see ./grounded.ts); the remaining base hooks are one-per-file
// below (./in-*.ts).
export const modules: BeatDescriptor[] = [
  inTipOff,
  inDiscoverClue,
  inWitnessThreat,
  ...PLOT_HOOKS,
  // grounded + engaging hooks: the real patron's commission, a rival stirring, and a
  // genuine "how do you take the job" decision.
  ...GROUNDED,
]
