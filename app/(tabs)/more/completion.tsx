import { Stack } from 'expo-router'
import { useMemo } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { useAthleteState, useRefreshOnFocus } from '@/context/AthleteStateContext'
import type { TrainingSession } from '@/lib/types'
import { colors, space } from '@/lib/theme'
import { Screen, LoadingScreen, Card, Muted } from '@/components/ui'
import { Ring } from '@/components/Ring'

const DISCIPLINES: { key: 'swim' | 'bike' | 'run'; label: string; color: string }[] = [
  { key: 'swim', label: 'Swim', color: colors.swim },
  { key: 'bike', label: 'Bike', color: colors.bike },
  { key: 'run', label: 'Run', color: colors.run },
]

function mondayOf(dateIso: string): Date {
  const d = new Date(dateIso + 'T12:00:00')
  const off = (d.getDay() + 6) % 7
  d.setHours(0, 0, 0, 0)
  d.setDate(d.getDate() - off)
  return d
}
function isoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

interface DiscAgg {
  doneMins: number
  totalMins: number
  doneCount: number
  totalCount: number
}
function emptyAgg(): DiscAgg {
  return { doneMins: 0, totalMins: 0, doneCount: 0, totalCount: 0 }
}
function frac(a: DiscAgg): number {
  if (a.totalMins > 0) return Math.min(1, a.doneMins / a.totalMins)
  if (a.totalCount > 0) return Math.min(1, a.doneCount / a.totalCount)
  return 0
}

export default function CompletionScreen() {
  const { state, loading } = useAthleteState()
  useRefreshOnFocus()

  const weeks = useMemo(() => {
    const now = new Date()
    const thisMonday = mondayOf(isoDate(now))
    // Four week-start dates, newest first.
    const starts = Array.from({ length: 4 }, (_, i) => {
      const d = new Date(thisMonday)
      d.setDate(d.getDate() - i * 7)
      return d
    })
    const sessions: TrainingSession[] = state?.sessions ?? []

    return starts.map((start, i) => {
      const startIso = isoDate(start)
      const end = new Date(start)
      end.setDate(end.getDate() + 6)
      const byDisc: Record<string, DiscAgg> = { swim: emptyAgg(), bike: emptyAgg(), run: emptyAgg() }

      for (const s of sessions) {
        if (s.skipped) continue
        const key = String(s.discipline)
        if (!byDisc[key]) continue // only swim/bike/run
        if (isoDate(mondayOf(s.date)) !== startIso) continue
        const mins = s.durationMinutes ?? 0
        const done = !s.isPlanned // completed (not still planned)
        const agg = byDisc[key]
        agg.totalMins += mins
        agg.totalCount += 1
        if (done) {
          agg.doneMins += mins
          agg.doneCount += 1
        }
      }

      const overall = emptyAgg()
      for (const k of Object.keys(byDisc)) {
        overall.doneMins += byDisc[k].doneMins
        overall.totalMins += byDisc[k].totalMins
        overall.doneCount += byDisc[k].doneCount
        overall.totalCount += byDisc[k].totalCount
      }

      const label = i === 0 ? 'This week' : i === 1 ? 'Last week' : `${i} weeks ago`
      const range = `${start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${end.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}`
      return { label, range, byDisc, overall }
    })
  }, [state?.sessions])

  if (loading || !state) return <LoadingScreen />

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Last 4 weeks' }} />
      <ScrollView contentContainerStyle={{ padding: space.lg }}>
        {/* Legend */}
        <View style={{ flexDirection: 'row', gap: 16, marginBottom: 14 }}>
          {DISCIPLINES.map((d) => (
            <View key={d.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: d.color }} />
              <Text style={{ fontSize: 12, color: colors.ink2 }}>{d.label}</Text>
            </View>
          ))}
        </View>

        {weeks.map((w, i) => {
          const overallPct = Math.round(frac(w.overall) * 100)
          const hasData = w.overall.totalCount > 0
          return (
            <Card key={i} style={{ marginBottom: 12 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <View>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: colors.ink }}>{w.label}</Text>
                  <Text style={{ fontSize: 11.5, color: colors.ink3, marginTop: 1 }}>{w.range}</Text>
                </View>
                <Text style={{ fontSize: 13, fontWeight: '700', color: hasData ? colors.accent : colors.ink3 }}>
                  {hasData ? `${overallPct}% done` : 'No sessions'}
                </Text>
              </View>

              <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
                {DISCIPLINES.map((d) => {
                  const agg = w.byDisc[d.key]
                  const f = frac(agg)
                  const center = agg.totalCount > 0 ? `${agg.doneCount}/${agg.totalCount}` : '–'
                  return (
                    <View key={d.key} style={{ alignItems: 'center', gap: 6 }}>
                      <Ring size={62} thickness={7} progress={f} color={d.color} label={center} />
                      <Text style={{ fontSize: 11.5, color: colors.ink2, fontWeight: '600' }}>{d.label}</Text>
                    </View>
                  )
                })}
              </View>
            </Card>
          )
        })}

        <Muted style={{ marginTop: space.sm }}>
          Each ring shows sessions completed vs planned that week, by discipline. Skipped sessions are excluded; the
          centre shows done / total.
        </Muted>
      </ScrollView>
    </Screen>
  )
}
