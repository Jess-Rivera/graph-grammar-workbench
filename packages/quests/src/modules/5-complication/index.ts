import { type BeatDescriptor } from '../kit.ts'
import coCombatAmbush from './co-combat-ambush.ts'
import coSkillGate from './co-skill-gate.ts'
import coMoralChoice from './co-moral-choice.ts'

// COMPLICATION layer — the HANG-OFF layer. A beat that opts in (complication:true)
// emits a ComplicationSlot; each module here matches ONLY that slot and rewires
// the owning beat's `slot` edge into the right relation (attachSlot). Unfired
// slots are dropped by the core. `requires` is the per-module manifest.
// One complication per file (./co-*.ts).
export const modules: BeatDescriptor[] = [coCombatAmbush, coSkillGate, coMoralChoice]
