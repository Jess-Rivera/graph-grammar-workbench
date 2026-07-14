// The video thumbnail, as a Remotion <Still> so it's reproducible and stays in
// step with the brand look: purplish Linear backdrop (as the intro), the Kiberon
// Labs crystal badge, the title + a compact triangle→chain rewrite motif on the
// left, and the REAL workbench (dungeon example, a dozen rewrites in, baked
// force layout) as an angled glowing card on the right.
//
//   pnpm --filter @graph-grammar/video thumbnail
import { useEffect, useState } from 'react'
import { AbsoluteFill, Img, staticFile } from 'remotion'
import { AppState, Workbench, buildExample } from 'graph-grammar-react'
import { bakeKeyframe } from './scenes/bakedForce.ts'
import { nodeStyle } from '../nodeStyle.ts'
import { theme } from '../theme.ts'

const KL_VIOLET = '#7b5dcd'

interface PinnableNode {
  id: string
  x?: number
  y?: number
  fx?: number | null
  fy?: number | null
}

/** The real <Workbench> frozen N rewrites into an example — same bake+pin
 *  approach as WorkbenchScene, just without a timeline. */
function WorkbenchSnap({ exampleKey, steps }: { exampleKey: string; steps: number }) {
  const [app] = useState(() => {
    const a = new AppState()
    a.loadGrammar(buildExample(exampleKey), `Thumbnail: ${exampleKey}`)
    return a
  })
  useEffect(() => {
    let kf = bakeKeyframe(app.engine.graph, null)
    for (let i = 0; i < steps; i++) {
      app.step()
      kf = bakeKeyframe(app.engine.graph, kf)
    }
    app.lastHighlight = null
    for (const n of app.engine.graph.nodes as PinnableNode[]) {
      const p = kf.positions.get(n.id)
      if (p) {
        n.x = n.fx = p.x
        n.y = n.fy = p.y
      }
    }
    app.emit('recenter')
  }, [app, steps])
  return <Workbench app={app} nodeStyle={nodeStyle} examples />
}

/** Compact before→after rewrite motif: triangle of A's ⇒ chain of B's. */
function RewriteMotif() {
  const node = (x: number, y: number, fill: string, text: string) => (
    <g key={`${x}${y}${text}`}>
      <circle cx={x} cy={y} r={19} fill={fill} stroke={theme.accentSoft} strokeWidth={1.5} />
      <text x={x} y={y + 6} textAnchor="middle" fill="#fff" fontSize={17} fontWeight={700} fontFamily={theme.font}>
        {text}
      </text>
    </g>
  )
  return (
    <svg width={520} height={130} viewBox="0 0 520 130">
      {/* triangle */}
      <g stroke={theme.muted} strokeWidth={2.5}>
        <line x1={55} y1={38} x2={125} y2={38} />
        <line x1={125} y1={38} x2={90} y2={98} />
        <line x1={90} y1={98} x2={55} y2={38} />
      </g>
      {node(55, 38, theme.accent, 'A')}
      {node(125, 38, theme.accent, 'A')}
      {node(90, 98, theme.accent, 'A')}
      {/* rewrite arrow */}
      <g stroke={KL_VIOLET} strokeWidth={5} strokeLinecap="round" fill="none">
        <line x1={185} y1={66} x2={255} y2={66} />
        <path d="M240 52 L258 66 L240 80" />
      </g>
      {/* chain */}
      <g stroke={theme.accentSoft} strokeWidth={2.5}>
        <line x1={320} y1={66} x2={400} y2={66} />
        <line x1={400} y1={66} x2={480} y2={66} />
      </g>
      {node(320, 66, theme.good, 'B')}
      {node(400, 66, theme.good, 'B')}
      {node(480, 66, theme.good, 'B')}
    </svg>
  )
}

export function Thumbnail() {
  return (
    <AbsoluteFill
      style={{
        color: theme.text,
        fontFamily: theme.font,
        backgroundColor: '#0a0912',
        backgroundImage: [
          `radial-gradient(ellipse 62% 46% at 50% -10%, ${KL_VIOLET}4d, transparent)`,
          `linear-gradient(${KL_VIOLET}12 1px, transparent 1px)`,
          `linear-gradient(90deg, ${KL_VIOLET}12 1px, transparent 1px)`,
        ].join(', '),
        backgroundSize: 'auto, 72px 72px, 72px 72px',
      }}
    >
      {/* the real workbench, angled card bleeding off the right edge */}
      <div
        style={{
          position: 'absolute',
          right: -170,
          top: 120,
          width: 1250,
          height: 850,
          transform: 'rotate(2.5deg)',
          borderRadius: 18,
          overflow: 'hidden',
          border: `1px solid ${KL_VIOLET}66`,
          boxShadow: `0 30px 90px rgba(0, 0, 0, 0.65), 0 0 90px ${KL_VIOLET}40`,
        }}
      >
        <WorkbenchSnap exampleKey="dungeon" steps={14} />
      </div>

      {/* scrim so the text side stays readable over the card */}
      <AbsoluteFill
        style={{ background: 'linear-gradient(90deg, #0a0912 30%, rgba(10, 9, 18, 0.55) 55%, transparent 72%)' }}
      />

      {/* text block */}
      <div
        style={{
          position: 'absolute',
          left: 96,
          top: 0,
          bottom: 0,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          gap: 34,
          maxWidth: 900,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <Img
            src={staticFile('brand/kiberon-mark.svg')}
            style={{ width: 62, height: 62, filter: `drop-shadow(0 0 22px ${KL_VIOLET}66)` }}
          />
          <span style={{ fontSize: 34, fontWeight: 600, color: theme.muted, letterSpacing: 0.5 }}>Kiberon Labs</span>
        </div>
        <div
          style={{
            fontSize: 128,
            fontWeight: 800,
            letterSpacing: -3,
            lineHeight: 1.02,
            textShadow: `0 0 70px ${KL_VIOLET}66`,
          }}
        >
          graph<span style={{ color: theme.accent }}>-</span>grammar
        </div>
        <div style={{ fontSize: 44, color: theme.text, fontWeight: 500 }}>
          Grow and transform graphs
          <br />
          with rewrite rules
        </div>
        <RewriteMotif />
        <div
          style={{
            alignSelf: 'flex-start',
            fontSize: 26,
            color: theme.accentSoft,
            border: `1px solid ${KL_VIOLET}55`,
            borderRadius: 999,
            padding: '10px 26px',
            background: `${KL_VIOLET}1a`,
          }}
        >
          TypeScript · embeddable React workbench · MIT
        </div>
      </div>
    </AbsoluteFill>
  )
}
