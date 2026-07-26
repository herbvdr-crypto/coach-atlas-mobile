import { Stack } from 'expo-router'
import { ScrollView, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAthleteState, useRefreshOnFocus } from '@/context/AthleteStateContext'
import type { KPITargetCategory, KPITargetMetric, TargetPriority, TrendDirection } from '@/lib/types'
import { colors, space, tnum } from '@/lib/theme'
import { Screen, LoadingScreen, SectionLabel, Card, Muted } from '@/components/ui'

const PRIORITY: Record<TargetPriority, { label: string; fg: string }> = {
  primary:  { label: 'Primary focus', fg: colors.accent },
  build:    { label: 'Build',         fg: colors.run },
  maintain: { label: 'Maintain',      fg: colors.swim },
  protect:  { label: 'Protect',       fg: colors.warn },
}

function TrendArrow({ trend }: { trend: TrendDirection | null }) {
  if (!trend || trend === 'flat') return null
  const up = trend === 'up'
  return <Ionicons name={up ? 'arrow-up' : 'arrow-down'} size={12} color={up ? colors.good : colors.danger} />
}

function MetricRow({ metric }: { metric: KPITargetMetric }) {
  return (
    <View style={{ paddingVertical: 10, borderTopWidth: 1, borderTopColor: colors.line }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 4 }}>
        {metric.isMasterMetric ? <Ionicons name="star" size={12} color={colors.warn} /> : null}
        <Text style={{ fontSize: 13.5, color: colors.ink, fontWeight: '600', flex: 1 }}>{metric.name}</Text>
        <TrendArrow trend={metric.trend} />
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <Text style={[{ fontSize: 15, color: colors.ink, fontWeight: '700' }, tnum]}>{metric.current ?? '—'}</Text>
        <Ionicons name="arrow-forward" size={12} color={colors.ink3} />
        <Text style={[{ fontSize: 15, color: colors.accent, fontWeight: '700' }, tnum]}>{metric.target ?? '—'}</Text>
        {metric.unit ? <Text style={{ fontSize: 12, color: colors.ink3 }}>{metric.unit}</Text> : null}
      </View>
      {metric.note ? <Text style={{ fontSize: 12, color: colors.ink2, marginTop: 4, lineHeight: 17 }}>{metric.note}</Text> : null}
    </View>
  )
}

function CategoryCard({ category }: { category: KPITargetCategory }) {
  const p = PRIORITY[category.priority] ?? PRIORITY.maintain
  return (
    <Card accent={p.fg} style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: category.summary ? 4 : 8 }}>
        <Text style={{ fontSize: 15, fontWeight: '800', color: colors.ink, flex: 1 }}>{category.label}</Text>
        <View style={{ backgroundColor: colors.bgElevated, borderColor: p.fg, borderWidth: 1, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 3 }}>
          <Text style={{ fontSize: 10, fontWeight: '800', letterSpacing: 0.5, textTransform: 'uppercase', color: p.fg }}>
            {p.label}
          </Text>
        </View>
      </View>
      {category.summary ? <Text style={{ fontSize: 12.5, color: colors.ink2, marginBottom: 4, lineHeight: 18 }}>{category.summary}</Text> : null}
      {category.metrics.map((m, i) => (
        <MetricRow key={`${m.name}-${i}`} metric={m} />
      ))}
    </Card>
  )
}

export default function TargetsScreen() {
  const { state, loading } = useAthleteState()
  useRefreshOnFocus()

  if (loading || !state) return <LoadingScreen />

  const targets = state.targets
  const categories = targets?.categories ?? []
  const guardrails = targets?.guardrails ?? []
  const gates = targets?.decisionGates ?? []

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Personal targets' }} />
      <ScrollView contentContainerStyle={{ padding: space.lg }}>
        {categories.length === 0 && guardrails.length === 0 && gates.length === 0 ? (
          <Muted size={14} style={{ textAlign: 'center', marginTop: 40 }}>
            No targets set yet. Your coach establishes these through conversation — ask Kai to set your performance
            targets.
          </Muted>
        ) : (
          <>
            {categories.map((c) => (
              <CategoryCard key={c.id} category={c} />
            ))}

            {guardrails.length > 0 && (
              <>
                <SectionLabel style={{ marginTop: space.sm, marginBottom: 10 }}>Guardrails</SectionLabel>
                <Card style={{ marginBottom: 12 }}>
                  {guardrails.map((g, i) => (
                    <View key={i} style={{ paddingVertical: 8, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.line }}>
                      <Text style={{ fontSize: 13, color: colors.ink, fontWeight: '600' }}>{g.area}</Text>
                      <Text style={{ fontSize: 12.5, color: colors.ink2, marginTop: 2, lineHeight: 18 }}>{g.description}</Text>
                    </View>
                  ))}
                </Card>
              </>
            )}

            {gates.length > 0 && (
              <>
                <SectionLabel style={{ marginTop: space.sm, marginBottom: 10 }}>Decision gates</SectionLabel>
                <Card>
                  {gates.map((g, i) => (
                    <View key={i} style={{ paddingVertical: 8, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: colors.line }}>
                      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                        <Text style={{ fontSize: 13, color: colors.ink, fontWeight: '600', flex: 1 }}>{g.name}</Text>
                        {g.targetDate ? (
                          <Text style={{ fontSize: 11.5, color: colors.accent, fontWeight: '600' }}>
                            {new Date(g.targetDate + 'T12:00:00').toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                          </Text>
                        ) : null}
                      </View>
                      <Text style={{ fontSize: 12.5, color: colors.ink2, marginTop: 2, lineHeight: 18 }}>{g.description}</Text>
                    </View>
                  ))}
                </Card>
              </>
            )}
          </>
        )}
      </ScrollView>
    </Screen>
  )
}
