import type { GraphRoutes } from '../../graphRenderer.ts'
import type { Route } from '../../routes.ts'

const steps = (r: Route) => `${r.steps} ${r.steps === 1 ? 'step' : 'steps'}`

/** Bottom-left readout: Start to Gym and planarity (toolbar toggles) and the
 *  route through the selected nodes in click order (click one, Ctrl+click the
 *  next, and so on). */
export function GraphRouteReadout({ routes }: { routes: GraphRoutes }) {
  const { measure, measureStops, gym, planar } = routes
  if (measure === undefined && gym === undefined && planar === undefined) return null
  return (
    <div className="graph-routes">
      {gym !== undefined && (
        <div className="gr-row">
          <span className="gr-swatch gym" />
          <span className="gr-name">Start to Gym</span>
          <span className="gr-val">{gym ? steps(gym) : 'no route'}</span>
        </div>
      )}
      {planar !== undefined && (
        <div
          className="gr-row"
          title="Can the map be drawn flat with no two links crossing? Link direction is ignored."
        >
          <span className={'gr-swatch ' + (planar ? 'planar' : 'nonplanar')} />
          <span className="gr-name">Planarity</span>
          <span className="gr-val">{planar ? 'true' : 'false'}</span>
        </div>
      )}
      {measure !== undefined && (
        <div className="gr-row">
          <span className="gr-swatch measure" />
          <span className="gr-name">Selected {measureStops}</span>
          <span className="gr-val">{measure ? steps(measure) : 'not connected'}</span>
        </div>
      )}
    </div>
  )
}
