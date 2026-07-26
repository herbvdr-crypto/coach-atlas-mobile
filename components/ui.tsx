// ─────────────────────────────────────────────────────────────────────────────
// Shared UI primitives for the Kaidenz mobile app.
//
// Thin, unopinionated building blocks that bake in the design system (dark
// surface, spacing, type). Screens compose these instead of re-declaring the
// same inline styles, so the look-and-feel stays consistent everywhere.
// ─────────────────────────────────────────────────────────────────────────────

import { ReactNode } from 'react'
import {
  ActivityIndicator,
  StyleProp,
  Text,
  TextStyle,
  View,
  ViewStyle,
} from 'react-native'
import { SafeAreaView, Edge } from 'react-native-safe-area-context'
import { colors, radius, space, tnum } from '@/lib/theme'

// Full-screen dark background wrapper.
export function Screen({
  children,
  edges,
  style,
}: {
  children: ReactNode
  edges?: readonly Edge[]
  style?: StyleProp<ViewStyle>
}) {
  return (
    <SafeAreaView style={[{ flex: 1, backgroundColor: colors.bg }, style]} edges={edges}>
      {children}
    </SafeAreaView>
  )
}

// Centered loading state on the dark surface.
export function LoadingScreen() {
  return (
    <Screen style={{ alignItems: 'center', justifyContent: 'center' }}>
      <ActivityIndicator color={colors.accent} />
    </Screen>
  )
}

// Large screen title (h1).
export function ScreenTitle({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <Text
      style={[
        { fontSize: 26, fontWeight: '800', letterSpacing: -0.5, color: colors.ink, marginBottom: space.lg },
        style,
      ]}
    >
      {children}
    </Text>
  )
}

// Uppercase, letter-spaced section label (the "eyebrow" above a group).
export function SectionLabel({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) {
  return (
    <Text
      style={[
        {
          fontSize: 11.5,
          fontWeight: '700',
          letterSpacing: 1,
          textTransform: 'uppercase',
          color: colors.ink2,
        },
        style,
      ]}
    >
      {children}
    </Text>
  )
}

// Standard card surface.
export function Card({
  children,
  style,
  accent,
}: {
  children: ReactNode
  style?: StyleProp<ViewStyle>
  // Optional left accent rail colour (e.g. discipline colour).
  accent?: string
}) {
  return (
    <View
      style={[
        {
          backgroundColor: colors.card,
          borderRadius: radius.lg,
          borderWidth: 1,
          borderColor: colors.line,
          padding: space.lg,
          overflow: 'hidden',
        },
        accent ? { borderLeftWidth: 3, borderLeftColor: accent } : null,
        style,
      ]}
    >
      {children}
    </View>
  )
}

// Small rounded pill/badge. Pass fg/bg/border from statusStyle or a discipline colour.
export function Pill({
  label,
  fg,
  bg,
  border,
  style,
}: {
  label: string
  fg: string
  bg?: string
  border?: string
  style?: StyleProp<ViewStyle>
}) {
  return (
    <View
      style={[
        {
          backgroundColor: bg ?? 'transparent',
          borderColor: border ?? fg,
          borderWidth: 1,
          borderRadius: radius.pill,
          paddingHorizontal: 9,
          paddingVertical: 3,
          alignSelf: 'flex-start',
        },
        style,
      ]}
    >
      <Text style={{ fontSize: 11, fontWeight: '700', letterSpacing: 0.4, color: fg }}>{label}</Text>
    </View>
  )
}

// Hairline divider.
export function Divider({ style }: { style?: StyleProp<ViewStyle> }) {
  return <View style={[{ height: 1, backgroundColor: colors.line }, style]} />
}

// Muted secondary text.
export function Muted({
  children,
  style,
  size = 12,
}: {
  children: ReactNode
  style?: StyleProp<TextStyle>
  size?: number
}) {
  return <Text style={[{ fontSize: size, color: colors.ink2, lineHeight: size * 1.5 }, style]}>{children}</Text>
}

// A label/value row (right-aligned value) used in detail lists.
export function DetailRow({ label, value }: { label: string; value: string }) {
  if (!value) return null
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: 10,
        borderBottomWidth: 1,
        borderBottomColor: colors.line,
      }}
    >
      <Text style={{ fontSize: 13, color: colors.ink2, flexShrink: 0 }}>{label}</Text>
      <Text style={[{ fontSize: 13, color: colors.ink, flex: 1, textAlign: 'right', marginLeft: 12 }, tnum]}>
        {value}
      </Text>
    </View>
  )
}
