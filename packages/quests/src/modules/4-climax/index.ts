import { type BeatDescriptor } from '../kit.ts'
import { modules as HEIST_CLIMAX } from './heist.ts'
import clFreeByForce from './cl-free-by-force.ts'
import clFreeByStealth from './cl-free-by-stealth.ts'
import clClaimItem from './cl-claim-item.ts'
import clWrestItem from './cl-wrest-item.ts'
import clSlayFoe from './cl-slay-foe.ts'
import clExposeCulprit from './cl-expose-culprit.ts'
import clConfrontSource from './cl-confront-source.ts'
import clConfrontCulprit from './cl-confront-culprit.ts'
import clHoldTheLine from './cl-hold-the-line.ts'
import { modules as SHEPHERD_CLIMAX } from './cl-shepherd-charge.ts'
import clBreakOut from './cl-break-out.ts'
import clFightOut from './cl-fight-out.ts'
import clEndureOrdeal from './cl-endure-ordeal.ts'
import clCornerPrey from './cl-corner-prey.ts'
import clChartUnknown from './cl-chart-unknown.ts'
import clStrikeAccord from './cl-strike-accord.ts'
import clWinContest from './cl-win-contest.ts'
import clDeliverProvisions from './cl-deliver-provisions.ts'

// CLIMAX layer — the decisive GOAL beats. The climax slot has NO resolver (see
// coreScaffold), so a goal is its ONLY consumer: a goal ALWAYS fires (the quest
// can't complete otherwise) and, because the slot is consumed not re-emitted,
// exactly ONE goal variant fires — alternative approaches (force vs stealth) are
// mutually exclusive. Each goal matches its archetype's seeded target by
// label+role; foes it confronts are materialised as nodes. `requires` is the
// per-module manifest (a non-combat approach simply omits 'Combat').
// One goal per file (./cl-*.ts); the heist stealth-or-loud climax stays in ./heist.ts.
export const modules: BeatDescriptor[] = [
  clFreeByForce,
  clFreeByStealth,
  clClaimItem,
  clWrestItem,
  clSlayFoe,
  clExposeCulprit,
  clConfrontSource,
  clConfrontCulprit,
  clHoldTheLine,
  ...SHEPHERD_CLIMAX,
  clBreakOut,
  clFightOut,
  // heist (Item role:prize) — the stealth-or-loud climax with a real failure condition
  // lives in ./heist.ts (spread below), replacing the old always-succeed stealth/grab goals.
  ...HEIST_CLIMAX,
  clEndureOrdeal,
  clCornerPrey,
  clChartUnknown,
  clStrikeAccord,
  clWinContest,
  clDeliverProvisions,
]
