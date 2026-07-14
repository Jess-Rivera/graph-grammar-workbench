// The single source of truth for the demo tour: what the voice says, which visual
// runs underneath it, and how the workbench is driven while the line plays.
//
// `pnpm voice` reads this file, synthesizes one MP3 per scene, and writes a timing
// manifest; the composition then sizes every scene to its voice line. Until the
// manifest exists, scenes fall back to `fallbackSeconds` and play silent — so the
// Remotion studio works before any TTS key is configured.

interface BaseScene {
  /** Stable id — names the MP3 file and the manifest entry. Changing it orphans old audio. */
  id: string
  /** The voiceover line for this scene. Keep it speakable: short sentences, no markup. */
  text: string
  /** Scene length (seconds) when no narration manifest has been generated yet. */
  fallbackSeconds: number
  /** Visual padding (seconds) after the voice line ends. Default 1. */
  tailSeconds?: number
}

export interface WorkbenchSceneSpec extends BaseScene {
  kind: 'workbench'
  /** Which bundled example grammar to load — a key from `graph-grammar/examples`. */
  exampleKey: string
  /** Lower-third caption shown while the scene plays. */
  caption: string
  /** Advance the engine one rewrite every N frames (omit to show a static graph). */
  stepEveryNFrames?: number
  /** Frames to hold before the first rewrite fires. Default: one second. */
  stepDelayFrames?: number
  /**
   * Layout engine for the scene. Default (force) is BAKED for smooth renders:
   * the same d3-force physics is run to convergence off-screen after each step
   * and node positions tween between the settled keyframes on the video clock
   * (see bakedForce.ts). Set 'dagre'/'elk' for a layered look instead — those
   * snap positions per step rather than tweening.
   */
  layout?: 'force' | 'dagre' | 'elk'
  /**
   * Flip the workbench between the graph canvas and the rule editor at fractions
   * (0..1) of the scene — waypoints are retiming-safe when narration is
   * regenerated. Starts on 'graph' unless the first entry says otherwise.
   */
  viewPlan?: Array<{ at: number; view: 'graph' | 'editor' }>
}

export type NarrationScene = (BaseScene & { kind: 'intro' | 'outro' }) | WorkbenchSceneSpec

export const SCENES: NarrationScene[] = [
  {
    id: 'intro',
    kind: 'intro',
    text:
      'Graphs are everywhere: networks, molecules, game worlds, stories. ' +
      'Graph grammar is an open-source engine that grows and transforms them with rewrite rules. ' +
      'Find a pattern. Replace it. Repeat. ' +
      'This is a tour of the visual workbench that ships with it.',
    fallbackSeconds: 20,
  },
  {
    id: 'workbench',
    kind: 'workbench',
    exampleKey: 'triangle',
    caption: 'Rewrite rules — visual editor or TypeScript',
    // Show the graph first, flip into the actual rule editor while the voice
    // describes it, then come back to the canvas for the closing line.
    viewPlan: [
      { at: 0, view: 'graph' },
      { at: 0.22, view: 'editor' },
      { at: 0.78, view: 'graph' },
    ],
    text:
      'Each transformation is a rewrite rule: a pattern to match, and what it becomes. ' +
      'Open the rule editor to see one — the pattern on the left, its replacement on the right, ' +
      'with wildcards, property constraints and negative conditions. ' +
      'Author rules visually here, or define exactly the same rules in TypeScript with the companion library.',
    fallbackSeconds: 16,
  },
  {
    id: 'rewrite',
    kind: 'workbench',
    exampleKey: 'plant',
    caption: 'Live rewriting',
    stepEveryNFrames: 20,
    text:
      'Press run, and the engine takes over. It matches your rules against the graph and applies them ' +
      'step by step, while the canvas keeps up in real time.',
    fallbackSeconds: 11,
  },
  {
    id: 'infection',
    kind: 'workbench',
    exampleKey: 'infection',
    caption: 'Simulation — infection spread',
    stepEveryNFrames: 12,
    text:
      'The same engine drives very different domains. Here, an infection spreading through a social ' +
      'network — susceptible, infected, recovered, each transition a rewrite rule.',
    fallbackSeconds: 12,
  },
  {
    id: 'chemistry',
    kind: 'workbench',
    exampleKey: 'diels-alder',
    caption: 'Chemistry — Diels–Alder',
    stepEveryNFrames: 25,
    text: 'Chemistry works too: atoms as nodes, bonds as edges. A Diels–Alder reaction is just a graph rewrite.',
    fallbackSeconds: 9,
  },
  {
    id: 'dungeon',
    kind: 'workbench',
    exampleKey: 'dungeon',
    caption: 'Procedural dungeons',
    stepEveryNFrames: 15,
    text:
      'And procedural content. This dungeon — a spine of rooms, branching passages, locks, ' +
      'keys and monsters — is grown rule by rule from a single seed node.',
    fallbackSeconds: 11,
  },
  {
    id: 'embed',
    kind: 'workbench',
    exampleKey: 'propp2',
    caption: 'Embeddable — one component, one CSS import',
    stepEveryNFrames: 18,
    text:
      'All of it is TypeScript. The engine is a small npm package, and this entire editor drops into ' +
      'your React app with one component and one CSS import.',
    fallbackSeconds: 11,
  },
  {
    id: 'outro',
    kind: 'outro',
    text: 'From Kiberon Labs, the engineering-led AI and DevSecOps consultancy, Graph grammar rewriting. MIT licensed, on npm and GitHub. Rewrite something today.',
    fallbackSeconds: 9,
    tailSeconds: 2,
  },
]
