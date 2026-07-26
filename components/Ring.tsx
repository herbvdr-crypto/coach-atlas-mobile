// ─────────────────────────────────────────────────────────────────────────────
// Pure-View circular progress ring (donut). No react-native-svg dependency, so
// it renders in the existing build with no native rebuild.
//
// Technique: a track circle, then the progress is drawn as a "pie" using two
// clipped half-discs that rotate about the circle's centre (0–180° in the right
// half, 180–360° in the left half). A concentric surface-coloured circle is
// overlaid to punch the hole, turning the pie into a ring.
// ─────────────────────────────────────────────────────────────────────────────

import { ReactNode } from 'react'
import { Text, View } from 'react-native'
import { colors } from '@/lib/theme'

export function Ring({
  size = 60,
  thickness = 7,
  progress = 0,
  color = colors.accent,
  track = colors.line,
  holeColor = colors.card,
  label,
  children,
}: {
  size?: number
  thickness?: number
  progress?: number // 0..1
  color?: string
  track?: string
  holeColor?: string
  label?: string
  children?: ReactNode
}) {
  const A = Math.max(0, Math.min(1, progress)) * 360
  const half = size / 2
  const r1 = Math.min(A, 180) // right-half sweep
  const r2 = Math.max(0, A - 180) // left-half sweep
  const holeSize = size - thickness * 2

  const leftSemi = {
    width: half,
    height: size,
    backgroundColor: color,
    borderTopLeftRadius: half,
    borderBottomLeftRadius: half,
  } as const
  const rightSemi = {
    position: 'absolute' as const,
    right: 0,
    width: half,
    height: size,
    backgroundColor: color,
    borderTopRightRadius: half,
    borderBottomRightRadius: half,
  }

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {/* Track */}
      <View style={{ position: 'absolute', width: size, height: size, borderRadius: half, backgroundColor: track }} />

      {/* Right half (0–180°) */}
      <View style={{ position: 'absolute', width: half, height: size, left: half, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', left: -half, width: size, height: size, transform: [{ rotate: `${r1}deg` }] }}>
          <View style={leftSemi} />
        </View>
      </View>

      {/* Left half (180–360°) */}
      <View style={{ position: 'absolute', width: half, height: size, left: 0, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', width: size, height: size, transform: [{ rotate: `${r2}deg` }] }}>
          <View style={rightSemi} />
        </View>
      </View>

      {/* Hole → donut */}
      <View style={{ position: 'absolute', width: holeSize, height: holeSize, borderRadius: holeSize / 2, backgroundColor: holeColor }} />

      {/* Centre content */}
      {label != null ? (
        <Text style={{ fontSize: size * 0.24, fontWeight: '800', color: colors.ink }}>{label}</Text>
      ) : (
        children
      )}
    </View>
  )
}
