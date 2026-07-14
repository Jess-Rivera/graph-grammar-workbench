// The full marketing tour: one <Sequence> per narration scene, each carrying its
// generated voice line (when `pnpm voice` has run) and the matching visual. Scene
// boundaries come from the timing manifest via calculateMetadata in Root.tsx.
import { AbsoluteFill, Audio, Sequence, staticFile } from 'remotion'
import { SCENES, type NarrationScene } from '../narration/script.ts'
import type { SceneTiming } from '../narration/timeline.ts'
import { theme } from '../theme.ts'
import { Intro } from './scenes/Intro.tsx'
import { Outro } from './scenes/Outro.tsx'
import { SceneFrame } from './scenes/SceneFrame.tsx'
import { WorkbenchScene } from './scenes/WorkbenchScene.tsx'

// A type alias (not an interface) so it satisfies Remotion's Record<string, unknown>
// props constraint — interfaces lack the implicit index signature.
export type DemoTourProps = {
  timings: SceneTiming[]
}

function SceneView({ scene, durationInFrames }: { scene: NarrationScene; durationInFrames: number }) {
  switch (scene.kind) {
    case 'intro':
      return <Intro />
    case 'outro':
      return <Outro />
    case 'workbench':
      return <WorkbenchScene scene={scene} durationInFrames={durationInFrames} />
  }
}

export function DemoTour({ timings }: DemoTourProps) {
  return (
    <AbsoluteFill style={{ background: theme.bg }}>
      {SCENES.map((scene) => {
        const timing = timings.find((t) => t.id === scene.id)
        if (!timing) return null
        return (
          <Sequence key={scene.id} name={scene.id} from={timing.from} durationInFrames={timing.durationInFrames}>
            {timing.audioFile ? <Audio src={staticFile(timing.audioFile)} /> : null}
            <SceneFrame
              durationInFrames={timing.durationInFrames}
              caption={scene.kind === 'workbench' ? scene.caption : undefined}
            >
              <SceneView scene={scene} durationInFrames={timing.durationInFrames} />
            </SceneFrame>
          </Sequence>
        )
      })}
    </AbsoluteFill>
  )
}
