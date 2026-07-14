// The heart of the tour: mounts the REAL <Workbench> (the same component the public
// demo ships) with a bundled example loaded, and drives it from the video clock:
//
// - Rewrites are keyed to Remotion frames, not wall-clock timers. On every frame we
//   compute how many steps *should* have fired by now and catch the engine up. The
//   catch-up loop (rather than one step per threshold crossing) keeps chunked
//   renders deterministic — a render worker starting cold at frame 500 replays all
//   the steps a sequential preview would have taken to get there.
// - Force scenes are BAKED: after each step we run the same d3-force physics to
//   convergence off-screen (bakedForce.ts) and tween node positions between the
//   settled keyframes, pinning them (fx/fy) so the canvas's live sim can't fight
//   the tween. Organic force-directed look, zero bouncing, deterministic.
// - Scenes with `layout: 'dagre' | 'elk'` skip baking and let the layered engine
//   snap positions instead.
// - The graph ⇄ rule-editor tab is driven through the Workbench's controlled
//   `view` prop, from scene-fraction waypoints in the narration script.
import { useEffect, useRef, useState } from 'react'
import { AbsoluteFill, Easing, interpolate, useCurrentFrame, useVideoConfig } from 'remotion'
import { AppState, Workbench, buildExample } from 'graph-grammar-react'
import type { WorkbenchSceneSpec } from '../../narration/script.ts'
import { nodeStyle } from '../../nodeStyle.ts'
import { bakeKeyframe, type Keyframe } from './bakedForce.ts'

// Pinnable view of an engine node: the canvas layouts share the engine's node
// objects, so writing x/y plus fx/fy pins them against the live force sim.
interface PinnableNode {
  id: string
  x?: number
  y?: number
  fx?: number | null
  fy?: number | null
}

export function WorkbenchScene({ scene, durationInFrames }: { scene: WorkbenchSceneSpec; durationInFrames: number }) {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const baked = !scene.layout || scene.layout === 'force'

  const [{ app, keyframes }] = useState(() => {
    const a = new AppState()
    a.loadGrammar(buildExample(scene.exampleKey), `Video: ${scene.exampleKey}`)
    if (scene.layout) a.setSettings({ layout: scene.layout })
    return { app: a, keyframes: baked ? [bakeKeyframe(a.engine.graph, null)] : ([] as Keyframe[]) }
  })

  const every = scene.stepEveryNFrames ?? 0
  const delay = scene.stepDelayFrames ?? fps
  const targetSteps = every > 0 ? Math.max(0, Math.floor((frame - delay) / every)) : 0
  const stepsTaken = useRef(0)

  // No dependency array: in Remotion every frame is a fresh render, and this
  // effect IS the per-frame animation driver.
  useEffect(() => {
    const batch = targetSteps - stepsTaken.current
    while (stepsTaken.current < targetSteps) {
      app.step()
      stepsTaken.current += 1
      if (baked) keyframes.push(bakeKeyframe(app.engine.graph, keyframes[keyframes.length - 1]))
    }
    // A multi-step batch means a cold replay (render worker starting mid-scene):
    // suppress the created/deleted glow so chunk boundaries don't flash stale
    // highlights that a sequential pass would already have faded out.
    if (batch > 1) app.lastHighlight = null

    if (!baked) {
      // Layered layouts position nodes themselves; just keep the camera on the
      // growing graph (interactive runs deliberately don't re-frame).
      if (batch > 0) app.emit('recenter')
      return
    }

    // Tween from the previous equilibrium to the latest one. New nodes start at
    // their recorded birth seed (next to their parent); departed nodes are gone
    // from the graph and simply aren't written.
    const k = Math.min(targetSteps, keyframes.length - 1)
    const to = keyframes[k]
    const from = k > 0 ? keyframes[k - 1] : to
    const tweenFrames = Math.max(1, Math.min(Math.round(every * 0.75), 20))
    const sinceStep = every > 0 ? frame - (delay + k * every) : tweenFrames
    const t =
      k === 0
        ? 1
        : interpolate(sinceStep, [0, tweenFrames], [0, 1], {
            extrapolateLeft: 'clamp',
            extrapolateRight: 'clamp',
            easing: Easing.inOut(Easing.cubic),
          })
    for (const n of app.engine.graph.nodes as PinnableNode[]) {
      const dst = to.positions.get(n.id)
      if (!dst) continue
      const src = from.positions.get(n.id) ?? to.births.get(n.id) ?? dst
      n.x = n.fx = src.x + (dst.x - src.x) * t
      n.y = n.fy = src.y + (dst.y - src.y) * t
    }
    // Re-fit every frame: guarantees a repaint of the pinned positions and keeps
    // the camera smoothly following the graph (fit() is instant, no transition).
    app.emit('recenter')
  })

  // Current view: the last waypoint at or before this frame (fractions of the
  // scene, so the plan survives narration retiming).
  let view: 'graph' | 'editor' = 'graph'
  for (const wp of scene.viewPlan ?? []) {
    if (frame >= wp.at * durationInFrames) view = wp.view
  }

  return (
    <AbsoluteFill>
      <Workbench app={app} nodeStyle={nodeStyle} examples view={view} />
    </AbsoluteFill>
  )
}
