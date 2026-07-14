// Title card, in the Kiberon Labs house style (near-black, violet glow, faint
// grid — the "purplish Linear" look). Two beats:
//
//   1. Brand: the official crystal mark + "Kiberon Labs" + what the company is,
//      centered — then the lockup docks to a compact top badge.
//   2. Product: the graph-grammar title springs in over the animated rewrite
//      motif — the engine's hello-world (three connected A's become a B chain),
//      morphing from triangle to chain as the voice lands on "replace it".
//
// The crystal is the real logo asset (public/brand/kiberon-mark.svg, background
// disc stripped), not a recreation.
import { AbsoluteFill, Easing, Img, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig } from 'remotion'
import { theme } from '../../theme.ts'

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const
// Kiberon Labs DS violet (canonical --primary), used for the intro's brand glow.
const KL_VIOLET = '#7b5dcd'

// Triangle layout → chain layout, per node.
const NODES = [
  { from: { x: 360, y: 120 }, to: { x: 200, y: 200 } },
  { from: { x: 520, y: 120 }, to: { x: 360, y: 200 } },
  { from: { x: 440, y: 260 }, to: { x: 520, y: 200 } },
]
const TRIANGLE_EDGES: Array<[number, number]> = [
  [0, 1],
  [1, 2],
  [2, 0],
]
const CHAIN_EDGES: Array<[number, number]> = [
  [0, 1],
  [1, 2],
]

export function Intro() {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const t = (s: number) => s * fps

  // --- beat 1: brand card, then dock to a top badge -------------------------
  const brandIn = spring({ frame, fps, config: { damping: 200 } })
  const dock = interpolate(frame, [t(4.2), t(5.4)], [0, 1], {
    ...clamp,
    easing: Easing.inOut(Easing.cubic),
  })
  const brandY = interpolate(dock, [0, 1], [330, 34])
  const brandScale = interpolate(dock, [0, 1], [1, 0.38])
  const blurb = 1 - dock // company descriptor fades as the lockup docks

  // --- beat 2: product title + rewrite motif ---------------------------------
  const titleIn = spring({ frame: Math.max(0, frame - t(5.2)), fps, config: { damping: 200 } })
  const taglineIn = interpolate(frame, [t(5.9), t(6.8)], [0, 1], clamp)
  const creditIn = interpolate(frame, [t(6.6), t(7.5)], [0, 1], clamp)
  const motifIn = interpolate(frame, [t(6.4), t(7.4)], [0, 1], clamp)
  const morph = interpolate(frame, [t(9), t(11)], [0, 1], {
    ...clamp,
    easing: Easing.inOut(Easing.cubic),
  })

  const positions = NODES.map((n) => ({
    x: interpolate(morph, [0, 1], [n.from.x, n.to.x]),
    y: interpolate(morph, [0, 1], [n.from.y, n.to.y]),
  }))
  const nodeFill = morph < 0.5 ? theme.accent : theme.good
  const label = morph < 0.5 ? 'A' : 'B'

  return (
    <AbsoluteFill
      style={{
        color: theme.text,
        backgroundColor: '#0a0912',
        backgroundImage: [
          // violet halo bleeding in from above, Linear-style
          `radial-gradient(ellipse 62% 46% at 50% -10%, ${KL_VIOLET}4d, transparent)`,
          // faint blueprint grid
          `linear-gradient(${KL_VIOLET}12 1px, transparent 1px)`,
          `linear-gradient(90deg, ${KL_VIOLET}12 1px, transparent 1px)`,
        ].join(', '),
        backgroundSize: 'auto, 72px 72px, 72px 72px',
      }}
    >
      {/* vignette so the grid dies out toward the edges */}
      <AbsoluteFill
        style={{ background: 'radial-gradient(ellipse 75% 65% at 50% 45%, transparent 55%, #0a0912 100%)' }}
      />

      {/* brand lockup: centered card that docks to a top badge */}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: brandY,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 20,
          opacity: brandIn,
          transform: `scale(${brandScale})`,
          transformOrigin: 'top center',
        }}
      >
        <Img
          src={staticFile('brand/kiberon-mark.svg')}
          style={{ width: 170, height: 170, filter: `drop-shadow(0 0 42px ${KL_VIOLET}66)` }}
        />
        <div style={{ fontSize: 76, fontWeight: 700, letterSpacing: -1.5, textShadow: `0 0 46px ${KL_VIOLET}80` }}>
          Kiberon Labs
        </div>
        <div style={{ fontSize: 30, color: theme.muted, opacity: blurb, textAlign: 'center', lineHeight: 1.5 }}>
          AI &amp; DevSecOps consulting — engineering-led, security-minded, outcome-driven.
          <br />
          The tools we build for our own work, given back to the community.
        </div>
      </div>

      {/* product title + rewrite motif */}
      <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'center', paddingTop: 60 }}>
        <svg width={720} height={380} viewBox="0 0 720 380" style={{ opacity: motifIn }}>
          {TRIANGLE_EDGES.map(([a, b]) => (
            <line
              key={`t${a}${b}`}
              x1={positions[a].x}
              y1={positions[a].y}
              x2={positions[b].x}
              y2={positions[b].y}
              stroke={theme.muted}
              strokeWidth={3}
              opacity={1 - morph}
            />
          ))}
          {CHAIN_EDGES.map(([a, b]) => (
            <line
              key={`c${a}${b}`}
              x1={positions[a].x}
              y1={positions[a].y}
              x2={positions[b].x}
              y2={positions[b].y}
              stroke={theme.accentSoft}
              strokeWidth={3}
              opacity={morph}
            />
          ))}
          {positions.map((p, i) => (
            <g key={i}>
              <circle cx={p.x} cy={p.y} r={30} fill={nodeFill} stroke={theme.accentSoft} strokeWidth={2} />
              <text
                x={p.x}
                y={p.y + 9}
                textAnchor="middle"
                fill="#fff"
                fontSize={26}
                fontWeight={700}
                fontFamily={theme.font}
              >
                {label}
              </text>
            </g>
          ))}
        </svg>
        <div
          style={{
            fontSize: 110,
            fontWeight: 800,
            letterSpacing: -2,
            transform: `scale(${0.9 + titleIn * 0.1})`,
            opacity: titleIn,
            textShadow: `0 0 60px ${KL_VIOLET}59`,
          }}
        >
          graph<span style={{ color: theme.accent }}>-</span>grammar
        </div>
        <div style={{ fontSize: 38, color: theme.muted, marginTop: 18, opacity: taglineIn }}>
          Grow and transform graphs with rewrite rules
        </div>
        <div style={{ fontSize: 24, color: theme.muted, marginTop: 26, opacity: creditIn * 0.85 }}>
          Free &amp; open source · MIT · a Kiberon Labs project
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  )
}
