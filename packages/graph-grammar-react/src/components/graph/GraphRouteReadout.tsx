import type { GraphRoutes } from '../../graphRenderer.ts'
import type { Route } from '../../routes.ts'

const steps = (r: Route) => `${r.steps} ${r.steps === 1 ? 'step' : 'steps'}`

/** Bottom-left readout for the highlighted routes: the two selected nodes
 *  (click one, Ctrl+click another) and Start to Gym (toolbar toggle). */
export function GraphRouteReadout({ routes }: { routes: GraphRoutes }) {
  const { measure, gym } = routes
  if (measure === undefined && gym === undefined) return null
  return (
    <div className="graph-routes">
      {gym !== undefined && (
        <div className="gr-row">
          <span className="gr-swatch gym" />
          <span className="gr-name">Start to Gym</span>
          <span className="gr-val">{gym ? steps(gym) : 'no route'}</span>
        </div>
      )}
      {measure !== undefined && (
        <div className="gr-row">
          <span className="gr-swatch measure" />
          <span className="gr-name">Selected 2</span>
          <span className="gr-val">{measure ? steps(measure) : 'not connected'}</span>
        </div>
      )}
    </div>
  )
}
