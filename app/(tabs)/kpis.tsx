import { ScrollView, Text, TouchableOpacity, View } from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useAthleteState, useRefreshOnFocus } from '@/context/AthleteStateContext'
import type { KPITargetMetric } from '@/lib/types'
import { formatPace, formatSwimPace } from '@/lib/units'
import { colors, space, tnum, tint } from '@/lib/theme'
import { Screen, ScreenTitle, Card, LoadingScreen, Muted } from '@/components/ui'

// Pick the athlete's headline metric: the master metric inside the highest-
// priority category, falling back to any master metric, then the first metric of the
// first category. Returns null when no targets exist.
//
// Both halves of this were reading words the server does not use. The priority the
// server writes is `primary_focus`, so it scored -1 here — sorting ahead of the ranked
// values by accident rather than by rank, and taking every unrecognised category with
// it. And a master metric is stored as `is_master_metric`, so the search never matched
// and the headline was simply whichever metric happened to come first.
function primaryMetric(categories: { priority: string; metrics: KPITargetMetric[] }[]): KPITargetMetric | null {
  const order = ['primary_focus', 'build', 'maintain', 'protect']
  // A word this build does not know goes LAST, never first: it is not evidence of
  // importance, only of a vocabulary that has moved on.
  const rank = (p: string) => {
    const i = order.indexOf(String(p ?? '').toLowerCase())
    return i === -1 ? order.length : i
  }
  const sorted = [...categories].sort((a, b) => rank(a.priority) - rank(b.priority))
  for (const c of sorted) {
    const master = c.metrics.find((m) => m.is_master_metric ?? m.isMasterMetric)
    if (master) return master
  }
  return sorted[0]?.metrics[0] ?? null
}

// Parse a plain numeric value (rejects pace like "4:00" and anything with
// letters) so a progress bar is only drawn when the ratio is meaningful.
function num(v: string | null): number | null {
  if (!v) return null
  const s = v.trim()
  if (/[:a-z]/i.test(s)) return null
  const n = parseFloat(s)
  return Number.isFinite(n) ? n : null
}

function KpiCard({
  label,
  value,
  unit,
  caption,
  icon,
  accent,
}: {
  label: string
  value: string
  unit?: string
  caption?: string
  icon: keyof typeof Ionicons.glyphMap
  accent: string
}) {
  return (
    <Card style={{ flex: 1 }} accent={accent}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 7 }}>
        <View
          style={{
            width: 22,
            height: 22,
            borderRadius: 7,
            backgroundColor: tint(accent, 0.13),
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Ionicons name={icon} size={12} color={accent} />
        </View>
        <Text style={{ fontSize: 11.5, color: colors.ink2, fontWeight: '600', flex: 1 }} numberOfLines={1}>
          {label}
        </Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 3 }}>
        <Text style={[{ fontSize: 23, fontWeight: '800', color: colors.ink, letterSpacing: -0.4 }, tnum]}>{value}</Text>
        {unit ? <Text style={{ fontSize: 12, fontWeight: '600', color: colors.ink2 }}>{unit}</Text> : null}
      </View>
      {caption ? <Text style={{ fontSize: 10.5, color: colors.ink3, marginTop: 6 }}>{caption}</Text> : null}
    </Card>
  )
}

export default function KpisScreen() {
  const { state, loading } = useAthleteState()
  useRefreshOnFocus()
  const router = useRouter()

  if (loading || !state) return <LoadingScreen />

  const { kpis } = state
  const unit = state.profile?.unitPreference ?? 'metric'

  // Real headline metric, derived from the athlete's saved targets (no more
  // hardcoded placeholder). Progress bar shows only when both current & target
  // are plain numbers so the ratio is meaningful.
  const master = primaryMetric(state.targets?.categories ?? [])
  const cur = num(master?.current ?? null)
  const tgt = num(master?.target ?? null)
  const progressPct = master && cur != null && tgt && tgt > 0 ? Math.max(0, Math.min(100, Math.round((cur / tgt) * 100))) : null

  return (
    <Screen edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: space.lg }}>
        <ScreenTitle>KPIs</ScreenTitle>

        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 10 }}>
          <KpiCard
            label="Run LTHR"
            value={kpis?.runLthr ? String(kpis.runLthr) : '—'}
            unit={kpis?.runLthr ? 'bpm' : undefined}
            caption="lactate threshold HR"
            icon="heart"
            accent={colors.run}
          />
          <KpiCard
            label="Run threshold"
            value={kpis?.runThresholdPace ? formatPace(kpis.runThresholdPace, unit) : '—'}
            caption="threshold pace"
            icon="walk"
            accent={colors.run}
          />
        </View>
        <View style={{ flexDirection: 'row', gap: 10, marginBottom: 20 }}>
          <KpiCard
            label="Bike FTP"
            value={kpis?.bikeFtpWatts ? String(kpis.bikeFtpWatts) : '—'}
            unit={kpis?.bikeFtpWatts ? 'W' : undefined}
            caption="functional threshold power"
            icon="bicycle"
            accent={colors.bike}
          />
          <KpiCard
            label="Swim CSS"
            value={kpis?.swimCssPer100m ? formatSwimPace(kpis.swimCssPer100m, unit) : '—'}
            caption="critical swim speed"
            icon="water"
            accent={colors.swim}
          />
        </View>

        {master ? (
          <TouchableOpacity activeOpacity={0.8} onPress={() => router.push('/(tabs)/more/targets')}>
            <Card>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8 }}>
                <Ionicons name="star" size={12} color={colors.warn} />
                <Text style={{ fontSize: 12, color: colors.ink2, letterSpacing: 0.3, flex: 1 }}>
                  Primary KPI · {master.name}
                </Text>
                <Ionicons name="chevron-forward" size={14} color={colors.ink3} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginBottom: progressPct != null ? 10 : 0 }}>
                <Text style={[{ fontSize: 22, fontWeight: '800', color: colors.ink }, tnum]}>{master.current ?? '—'}</Text>
                <Muted size={12}>
                  target {master.target ?? '—'}
                  {master.unit ? ` ${master.unit}` : ''}
                </Muted>
              </View>
              {progressPct != null ? (
                <View style={{ height: 8, backgroundColor: colors.bgElevated, borderRadius: 4, overflow: 'hidden' }}>
                  <View style={{ width: `${progressPct}%`, height: '100%', backgroundColor: colors.accent, borderRadius: 4 }} />
                </View>
              ) : null}
            </Card>
          </TouchableOpacity>
        ) : (
          <Card>
            <Muted size={13}>
              No performance targets set yet. Ask Kai to establish your targets, then your headline metric shows here.
            </Muted>
          </Card>
        )}

        <TouchableOpacity onPress={() => router.push('/(tabs)/more/kpi-history')}>
          <Muted style={{ marginTop: space.lg }}>Trend history is in More → KPI history ›</Muted>
        </TouchableOpacity>
      </ScrollView>
    </Screen>
  )
}
