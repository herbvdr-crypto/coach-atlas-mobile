import { useAuth } from '@clerk/expo'
import { Stack } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, ScrollView, Text, View } from 'react-native'
import { useAthleteState, useRefreshOnFocus } from '@/context/AthleteStateContext'
import { fetchKpiHistory } from '@/lib/api'
import type { KPIHistoryEntry, UnitPreference } from '@/lib/types'
import { formatPace, formatSwimPace } from '@/lib/units'
import { colors, space, tnum } from '@/lib/theme'
import { Screen, LoadingScreen, SectionLabel, Card, Muted } from '@/components/ui'

// Metrics we chart, keyed by the server's snake_case metric_name.
const METRICS: { key: string; label: string; unit: string; color: string; lowerIsBetter: boolean }[] = [
  { key: 'bike_ftp_watts',     label: 'Bike FTP',          unit: 'W',      color: colors.bike, lowerIsBetter: false },
  { key: 'run_threshold_pace', label: 'Run threshold pace', unit: '/km',   color: colors.run,  lowerIsBetter: true },
  { key: 'swim_css_per100m',   label: 'Swim CSS',          unit: '/100m',  color: colors.swim, lowerIsBetter: true },
  { key: 'hrv_baseline',       label: 'HRV baseline',      unit: '',       color: colors.accent, lowerIsBetter: false },
  { key: 'rhr_bpm',            label: 'Resting HR',        unit: 'bpm',    color: colors.strength, lowerIsBetter: true },
]

// Pace values are "mm:ss"; convert to seconds for the bar heights. Plain
// numbers parse as-is. Returns null if unparseable.
function toNumber(v: string): number | null {
  const s = v.trim()
  // Anchored ^(\d+):(\d{2})$ matched only a bare "5:30". Real stored values carry
  // units and decimals -- "5:30/km", "1:39.5", "1:55 per 100" -- so every one of them
  // fell through to parseFloat, which reads "5:30/km" as 5 and "1:55 per 100" as 1.
  // Run threshold pace then plotted as flat across a real 5:30 -> 5:15 -> 5:30
  // movement, and the swim spark drew one spike with everything else pinned to the
  // floor. Find the mm:ss ANYWHERE in the string, and allow fractional seconds.
  const pace = s.match(/(\d+):(\d{2}(?:\.\d+)?)/)
  if (pace) return parseInt(pace[1], 10) * 60 + parseFloat(pace[2])
  const n = parseFloat(s)
  return Number.isFinite(n) ? n : null
}

// A compact pure-View sparkbar chart (oldest → newest, left → right).
function Spark({ points, color }: { points: number[]; color: string }) {
  const min = Math.min(...points)
  const max = Math.max(...points)
  const span = max - min || 1
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 40, marginTop: 8 }}>
      {points.map((p, i) => {
        const h = 6 + ((p - min) / span) * 34 // 6..40 px
        const latest = i === points.length - 1
        return (
          <View
            key={i}
            style={{
              flex: 1,
              height: h,
              backgroundColor: latest ? color : `${color}66`,
              borderRadius: 3,
              minWidth: 4,
            }}
          />
        )
      })}
    </View>
  )
}

function TrendCard({ entries, meta, unit }: { entries: KPIHistoryEntry[]; meta: (typeof METRICS)[number]; unit: UnitPreference }) {
  // Convert the displayed value to the athlete's units for pace/swim metrics
  // (the bar heights stay relative, so they're unit-independent).
  const disp = (raw: string) =>
    meta.key === 'run_threshold_pace' ? formatPace(raw, unit)
    : meta.key === 'swim_css_per100m' ? formatSwimPace(raw, unit)
    : `${raw}${meta.unit ? ' ' + meta.unit : ''}`
  // API returns newest-first; chart wants oldest-first.
  const ordered = [...entries].reverse()
  const parsed = ordered.map((e) => ({ raw: e.metricValue, n: toNumber(e.metricValue) })).filter((p) => p.n != null) as {
    raw: string
    n: number
  }[]

  if (parsed.length < 2) {
    return (
      <Card accent={meta.color} style={{ marginBottom: 10 }}>
        <Text style={{ fontSize: 13.5, color: colors.ink, fontWeight: '700', marginBottom: 2 }}>{meta.label}</Text>
        <Muted size={12}>
          {parsed.length === 1 ? `Latest ${disp(parsed[0].raw)} — ` : ''}
          not enough history yet to chart.
        </Muted>
      </Card>
    )
  }

  const first = parsed[0]
  const last = parsed[parsed.length - 1]
  const rose = last.n > first.n
  const improved = meta.lowerIsBetter ? !rose : rose
  const arrow = rose ? '▲' : last.n < first.n ? '▼' : '▬'
  const deltaColor = last.n === first.n ? colors.ink3 : improved ? colors.good : colors.danger

  return (
    <Card accent={meta.color} style={{ marginBottom: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Text style={{ fontSize: 13.5, color: colors.ink, fontWeight: '700' }}>{meta.label}</Text>
        <Text style={[{ fontSize: 15, color: colors.ink, fontWeight: '800' }, tnum]}>{disp(last.raw)}</Text>
      </View>
      <Spark points={parsed.map((p) => p.n)} color={meta.color} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 6 }}>
        <Text style={{ fontSize: 11, color: colors.ink3 }}>
          {parsed.length} points · from {disp(first.raw)}
        </Text>
        <Text style={{ fontSize: 11, color: deltaColor, fontWeight: '700' }}>
          {arrow} {improved && last.n !== first.n ? 'improving' : last.n === first.n ? 'flat' : 'declining'}
        </Text>
      </View>
    </Card>
  )
}

export default function KPIHistoryScreen() {
  const { state, loading } = useAthleteState()
  useRefreshOnFocus()
  const { getToken } = useAuth()

  const [histories, setHistories] = useState<Record<string, KPIHistoryEntry[]> | null>(null)

  useEffect(() => {
    let alive = true
    Promise.all(METRICS.map((m) => fetchKpiHistory(() => getToken(), m.key, 20).catch(() => [] as KPIHistoryEntry[]))).then(
      (results) => {
        if (!alive) return
        const map: Record<string, KPIHistoryEntry[]> = {}
        METRICS.forEach((m, i) => (map[m.key] = results[i]))
        setHistories(map)
      },
    )
    return () => {
      alive = false
    }
  }, [])

  if (loading || !state) return <LoadingScreen />

  const kpis = state.kpis
  const unit = state.profile?.unitPreference ?? 'metric'
  const anyHistory = histories && Object.values(histories).some((h) => h.length >= 2)

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'KPI history' }} />
      <ScrollView contentContainerStyle={{ padding: space.lg }}>
        <SectionLabel style={{ marginBottom: 10 }}>Trends</SectionLabel>
        {!histories ? (
          <View style={{ paddingVertical: 24, alignItems: 'center' }}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : !anyHistory ? (
          <Muted size={13} style={{ marginBottom: 4 }}>
            No trend history recorded yet. As your coach logs test results and KPI changes over time, they'll chart here.
          </Muted>
        ) : (
          METRICS.map((m) => <TrendCard key={m.key} entries={histories[m.key] ?? []} meta={m} unit={unit} />)
        )}

        <SectionLabel style={{ marginTop: space.xl, marginBottom: 10 }}>Current values</SectionLabel>
        {!kpis ? (
          <Muted size={14}>No KPIs recorded yet.</Muted>
        ) : (
          <>
            <Card>
              <KPIRow label="Swim CSS" value={kpis.swimCssPer100m ? formatSwimPace(kpis.swimCssPer100m, unit) : null} />
              <KPIRow label="Bike FTP" value={kpis.bikeFtpWatts ? `${kpis.bikeFtpWatts}W` : null} />
              <KPIRow label="Bike FTP (W/kg)" value={kpis.bikeFtpWkg} />
              <KPIRow label="Run threshold pace" value={kpis.runThresholdPace ? formatPace(kpis.runThresholdPace, unit) : null} />
              <KPIRow label="Run LTHR" value={kpis.runLthr ? `${kpis.runLthr} bpm` : null} />
              <KPIRow label="Bike LTHR" value={kpis.bikeLthr ? `${kpis.bikeLthr} bpm` : null} />
              <KPIRow label="VO2max estimate" value={kpis.vo2maxEstimate} />
              <KPIRow label="HRV baseline" value={kpis.hrvBaseline} />
              <KPIRow label="Resting HR" value={kpis.rhrBpm ? `${kpis.rhrBpm} bpm` : null} />
            </Card>
            <Muted style={{ marginTop: space.md }}>Last updated {new Date(kpis.updatedAt).toDateString()}</Muted>
          </>
        )}
      </ScrollView>
    </Screen>
  )
}

function KPIRow({ label, value }: { label: string; value: string | number | null | undefined }) {
  if (value === null || value === undefined) return null
  return (
    <View
      style={{
        flexDirection: 'row',
        justifyContent: 'space-between',
        paddingVertical: 12,
        borderBottomWidth: 1,
        borderBottomColor: colors.line,
      }}
    >
      <Text style={{ fontSize: 14, color: colors.ink2 }}>{label}</Text>
      <Text style={[{ fontSize: 14, color: colors.ink, fontWeight: '700' }, tnum]}>{value}</Text>
    </View>
  )
}
