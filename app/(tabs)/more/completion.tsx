import { Stack } from 'expo-router'
import { useMemo } from 'react'
import { ScrollView, Text, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAthleteState, useRefreshOnFocus } from '@/context/AthleteStateContext'
import type { TrainingSession } from '@/lib/types'
import { colors, space, tint } from '@/lib/theme'
import { Screen, LoadingScreen, Card, Muted } from '@/components/ui'
import { Ring } from '@/components/Ring'
import { sessionState, localTodayISO } from '@/lib/session-state'

const DISCIPLINES: { key: 'swim' | 'bike' | 'run'; label: string; color: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'swim', label: 'Swim', color: colors.swim, icon: 'water' },
  { key: 'bike', label: 'Bike', color: colors.bike, icon: 'bicycle' },
  { key: 'run', label: 'Run', color: colors.run, icon: 'walk' },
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
  // Not done, and how many of those the athlete has never explained. The server keeps
  // the same split (buildComplianceContext) because they are different facts: a skip
  // the athlete asked for is reconciled and needs nothing further, while a silent
  // no-show is an open question. Both are work that did not happen.
  missedCount: number
  unexplainedCount: number
}
function emptyAgg(): DiscAgg {
  return { doneMins: 0, totalMins: 0, doneCount: 0, totalCount: 0, missedCount: 0, unexplainedCount: 0 }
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
    const today = localTodayISO()

    return starts.map((start, i) => {
      const startIso = isoDate(start)
      const end = new Date(start)
      end.setDate(end.getDate() + 6)
      const byDisc: Record<string, DiscAgg> = { swim: emptyAgg(), bike: emptyAgg(), run: emptyAgg() }

      // A SKIPPED SESSION STAYS IN THE DENOMINATOR. This loop began `if (s.skipped)
      // continue`, which deleted the prescription along with the session: an athlete who
      // was given four rides and did two, skipping the other two, was shown 100%. That is
      // not a rounding error, it is the gauge reporting the opposite of what happened —
      // and it disagreed with the coach, who counts every session whose day has passed
      // (buildComplianceContext) and separates the reason from the fact. Work that was
      // prescribed and not done belongs in the total; only the numerator is for work done.
      //
      // The denominator is the WHOLE week's prescribed volume, including sessions still
      // ahead of today, because that is what this gauge says it shows: the share of the
      // week's plan completed so far. It therefore fills up as the current week does.
      for (const s of sessions) {
        const key = String(s.discipline)
        if (!byDisc[key]) continue // only swim/bike/run
        if (isoDate(mondayOf(s.date)) !== startIso) continue
        const d = sessionState(s, today)
        // Nothing was prescribed by these rows: an archived session is invisible
        // everywhere, a session moved to another day is counted on the day it moved TO,
        // and a race event row is the event whose legs are the sessions.
        if (d.state === 'ARCHIVED' || d.state === 'MOVED_AWAY' || d.state === 'RACE_EVENT') continue
        const mins = s.durationMinutes ?? 0
        const agg = byDisc[key]
        agg.totalMins += mins
        agg.totalCount += 1
        if (d.countsAsDone) {
          agg.doneMins += mins
          agg.doneCount += 1
        } else if (d.countsAsMissed) {
          agg.missedCount += 1
          if (d.needsResolution) agg.unexplainedCount += 1
        }
        // Anything else is still to come — in the denominator, not yet in either count.
      }

      const overall = emptyAgg()
      for (const k of Object.keys(byDisc)) {
        overall.doneMins += byDisc[k].doneMins
        overall.totalMins += byDisc[k].totalMins
        overall.doneCount += byDisc[k].doneCount
        overall.totalCount += byDisc[k].totalCount
        overall.missedCount += byDisc[k].missedCount
        overall.unexplainedCount += byDisc[k].unexplainedCount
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
        {/* Legend — tinted icon squares matching the web design */}
        <View style={{ flexDirection: 'row', gap: 16, marginBottom: 14, alignItems: 'center', flexWrap: 'wrap' }}>
          {DISCIPLINES.map((d) => (
            <View key={d.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
              <View
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 6,
                  backgroundColor: tint(d.color, 0.13),
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Ionicons name={d.icon} size={12} color={d.color} />
              </View>
              <Text style={{ fontSize: 12, color: colors.ink2 }}>{d.label}</Text>
            </View>
          ))}
          <Text style={{ fontSize: 11, color: colors.ink3, marginLeft: 'auto' }}>gauge = % of planned volume</Text>
        </View>

        {weeks.map((w, i) => {
          const overallPct = Math.round(frac(w.overall) * 100)
          const hasData = w.overall.totalCount > 0
          const complete = hasData && overallPct >= 100
          const isThisWeek = i === 0
          const doneHrs = (w.overall.doneMins / 60).toFixed(1)
          // Status pill: COMPLETE (green) · this-week % (cyan) · else % (grey).
          const pill = complete
            ? { bg: tint(colors.good, 0.13), fg: colors.good, border: tint(colors.good, 0.35), text: 'COMPLETE' }
            : isThisWeek
            ? { bg: colors.accentSoft, fg: colors.accent, border: colors.accentBorder, text: `${overallPct}%` }
            : { bg: colors.bgElevated, fg: colors.ink3, border: colors.line, text: hasData ? `${overallPct}%` : '—' }
          return (
            <Card key={i} style={{ marginBottom: 12 }} accent={isThisWeek ? colors.accent : undefined}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <View>
                  <Text style={{ fontSize: 14, fontWeight: '800', color: colors.ink }}>{w.label}</Text>
                  <Text style={{ fontSize: 11.5, color: colors.ink3, marginTop: 1 }}>{w.range}</Text>
                </View>
                <View
                  style={{
                    backgroundColor: pill.bg,
                    borderColor: pill.border,
                    borderWidth: 1,
                    borderRadius: 999,
                    paddingHorizontal: 10,
                    paddingVertical: 3,
                  }}
                >
                  <Text style={{ fontSize: 11, fontWeight: '800', letterSpacing: 0.4, color: pill.fg }}>{pill.text}</Text>
                </View>
              </View>

              {/* Gauges: discipline icon centred, % underneath (web ring design) */}
              <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
                {DISCIPLINES.map((d) => {
                  const agg = w.byDisc[d.key]
                  const f = frac(agg)
                  const pct = agg.totalCount > 0 ? Math.round(f * 100) : null
                  return (
                    <View key={d.key} style={{ alignItems: 'center', gap: 5 }}>
                      <Ring size={58} thickness={6.5} progress={f} color={d.color}>
                        <Ionicons name={d.icon} size={18} color={d.color} />
                      </Ring>
                      <Text style={{ fontSize: 11.5, color: colors.ink2, fontWeight: '700' }}>
                        {pct == null ? '–' : `${pct}%`}
                      </Text>
                    </View>
                  )
                })}
              </View>

              {/* Hours completed this week */}
              <Text
                style={{
                  fontSize: 12.5,
                  fontWeight: '800',
                  marginTop: 10,
                  textAlign: 'center',
                  color: complete ? colors.good : isThisWeek ? colors.ink : colors.ink2,
                }}
              >
                {doneHrs}h{complete ? ' ✓' : ''}
              </Text>

              {/* What did not happen, and how much of it is still unexplained. The two
                  are separate facts — a skip the athlete asked for is settled, an
                  unexplained one is the coach's next question — and neither of them
                  used to be visible here at all. */}
              {w.overall.missedCount > 0 ? (
                <Text style={{ fontSize: 11.5, marginTop: 3, textAlign: 'center', color: colors.ink3 }}>
                  {w.overall.missedCount} not done
                  {w.overall.unexplainedCount > 0 ? ` · ${w.overall.unexplainedCount} not yet explained` : ''}
                </Text>
              ) : null}
            </Card>
          )
        })}

        <Muted style={{ marginTop: space.sm }}>
          Each gauge shows the share of that week's planned volume you completed, by discipline. A session you skipped
          still counts toward the week's plan, so the figure is what you did against what was asked for — the same way
          your coach counts it.
        </Muted>
      </ScrollView>
    </Screen>
  )
}
