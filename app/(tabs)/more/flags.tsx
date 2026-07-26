import { Stack } from 'expo-router'
import { ScrollView, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAthleteState, useRefreshOnFocus } from '@/context/AthleteStateContext'
import type { AthleteConcern, ConcernLevel } from '@/lib/types'
import { colors, space, statusStyle } from '@/lib/theme'
import { Screen, LoadingScreen, SectionLabel, Card, Muted } from '@/components/ui'

const LEVEL_STYLE: Record<ConcernLevel, { style: (typeof statusStyle)[keyof typeof statusStyle]; icon: keyof typeof Ionicons.glyphMap }> = {
  critical: { style: statusStyle.critical, icon: 'alert-circle' },
  warning: { style: statusStyle.warning, icon: 'warning-outline' },
  info: { style: statusStyle.info, icon: 'information-circle-outline' },
}

function ConcernCard({ concern }: { concern: AthleteConcern }) {
  const { style, icon } = LEVEL_STYLE[concern.level]
  return (
    <Card
      accent={style.fg}
      style={{ marginBottom: 10, opacity: concern.isResolved ? 0.5 : 1 }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 8 }}>
        <View
          style={{
            backgroundColor: style.bg,
            borderColor: style.border,
            borderWidth: 1,
            borderRadius: 6,
            paddingHorizontal: 8,
            paddingVertical: 3,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <Ionicons name={icon} size={12} color={style.fg} />
          <Text style={{ fontSize: 11, color: style.fg, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.4 }}>
            {concern.level}
          </Text>
        </View>
        <Text style={{ fontSize: 11, color: colors.ink3 }}>{concern.category}</Text>
        {concern.isResolved ? (
          <Text style={{ fontSize: 11, color: colors.good, marginLeft: 'auto', fontWeight: '600' }}>Resolved</Text>
        ) : null}
      </View>
      <Text style={{ fontSize: 14, color: colors.ink, marginBottom: concern.recommendedAction ? 6 : 0, lineHeight: 20 }}>
        {concern.message}
      </Text>
      {concern.recommendedAction ? (
        <Text style={{ fontSize: 13, color: colors.ink2, lineHeight: 19 }}>Suggested: {concern.recommendedAction}</Text>
      ) : null}
      {concern.seekMedicalAdvice ? (
        <Text style={{ fontSize: 12, color: '#FCA5A5', marginTop: 6, fontWeight: '600' }}>
          Consider speaking with a medical professional
        </Text>
      ) : null}
      <Text style={{ fontSize: 11, color: colors.ink3, marginTop: 8 }}>{new Date(concern.createdAt).toDateString()}</Text>
    </Card>
  )
}

export default function FlagsScreen() {
  const { state, loading } = useAthleteState()
  useRefreshOnFocus()

  if (loading || !state) return <LoadingScreen />

  const unresolved = state.concerns.filter((c) => !c.isResolved)
  const resolved = state.concerns.filter((c) => c.isResolved)
  const conflicted = state.conflictedDirectives ?? []
  const nothing = state.concerns.length === 0 && conflicted.length === 0

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Flags and concerns' }} />
      <ScrollView contentContainerStyle={{ padding: space.lg }}>
        {nothing ? (
          <Muted size={14} style={{ textAlign: 'center', marginTop: 40 }}>
            No flags — nothing for the coach to raise right now.
          </Muted>
        ) : (
          <>
            {unresolved.length > 0 && (
              <>
                <SectionLabel style={{ marginBottom: 10 }}>Open</SectionLabel>
                {unresolved.map((c) => (
                  <ConcernCard key={c.id} concern={c} />
                ))}
              </>
            )}

            {conflicted.length > 0 && (
              <>
                <SectionLabel style={{ marginTop: unresolved.length ? space.lg : 0, marginBottom: 10 }}>
                  Feedback we couldn't apply
                </SectionLabel>
                {conflicted.map((d) => (
                  <Card key={d.id} accent={colors.warn} style={{ marginBottom: 10 }}>
                    <Text style={{ fontSize: 14, color: colors.ink, marginBottom: 6, lineHeight: 20 }}>{d.directive}</Text>
                    {d.conflictReason ? (
                      <Text style={{ fontSize: 12.5, color: colors.ink2, lineHeight: 18 }}>
                        Why: {d.conflictReason}
                      </Text>
                    ) : null}
                    <Text style={{ fontSize: 11, color: colors.ink3, marginTop: 8 }}>
                      Your words: “{d.sourceText}”
                    </Text>
                  </Card>
                ))}
              </>
            )}

            {resolved.length > 0 && (
              <>
                <SectionLabel style={{ marginTop: space.lg, marginBottom: 10 }}>Resolved</SectionLabel>
                {resolved.map((c) => (
                  <ConcernCard key={c.id} concern={c} />
                ))}
              </>
            )}
          </>
        )}
      </ScrollView>
    </Screen>
  )
}
