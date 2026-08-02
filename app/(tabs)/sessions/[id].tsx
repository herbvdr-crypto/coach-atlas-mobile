import { useLocalSearchParams, useRouter, Stack } from 'expo-router'
import { ScrollView, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAthleteState } from '@/context/AthleteStateContext'
import { colors, space, disciplineColor } from '@/lib/theme'
import { formatDistance, formatPace } from '@/lib/units'
import type { UnitPreference } from '@/lib/types'
import { Screen, LoadingScreen, DetailRow, Pill, Card } from '@/components/ui'
import { athleteBadge, sessionState, localTodayISO } from '@/lib/session-state'

// Split the prose `structure` into readable steps. The coach writes it in a
// parser grammar with clauses separated by ". " (e.g. "Warm-up 15min. 8×90s
// @THRESHOLD-5 with 90s easy. Cool-down 10min.") — the same string the export
// pipeline turns into a device workout, shown here so the athlete can read the
// session on the phone.
function structureSteps(structure: string): string[] {
  return structure
    .replace(/\s+/g, ' ')
    .split(/\.\s+|\s*;\s*|\s+then\s+/i)
    .map((s) => s.replace(/\.$/, '').trim())
    .filter(Boolean)
}

// A one-line summary of the resolved numeric targets, if present.
function targetsSummary(targets: Record<string, unknown> | null | undefined, unit: UnitPreference): string | null {
  if (!targets || typeof targets !== 'object') return null
  const t = targets as Record<string, any>
  if (Array.isArray(t.powerWatts) && t.powerWatts.length === 2) return `Power ${t.powerWatts[0]}–${t.powerWatts[1]} W`
  if (typeof t.powerExpr === 'string') return `Power ${t.powerExpr}`
  if (typeof t.pacePerKm === 'string') return `Pace ${formatPace(t.pacePerKm, unit)}`
  if (typeof t.paceExpr === 'string') return `Pace ${t.paceExpr}`
  return null
}

// Key metrics arrive as a mixed bag: scalars worth showing, and bulky
// structures (lap_splits arrays, raw JSON) that must NEVER be dumped on
// screen — scalars render as-is, arrays become a one-line summary, and
// deep objects are omitted (the coach analyses them; the athlete doesn't
// need to read JSON).
function formatMetricLabel(k: string): string {
  return k.replace(/_/g, ' ')
}

function formatMetricValue(k: string, v: unknown): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'string') {
    const s = v.trim()
    if (s.startsWith('[') || s.startsWith('{')) {
      try {
        const parsed = JSON.parse(s)
        return formatMetricValue(k, parsed)
      } catch { /* fall through — treat as plain text */ }
    }
    return s.length > 80 ? s.slice(0, 77) + '…' : s
  }
  if (typeof v === 'number' || typeof v === 'boolean') return String(v)
  if (Array.isArray(v)) {
    if (k === 'lap_splits') return `${v.length} laps recorded`
    return `${v.length} entries`
  }
  return '' // deep objects: omitted by DetailRow's empty-value guard
}

export default function SessionDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { state } = useAthleteState()
  const router = useRouter()

  // No separate fetch needed — /api/athlete/state already returns the
  // last 50 sessions with keyMetrics/rawFitData, which covers this view.
  const session = state?.sessions.find((s) => s.id === id)

  if (!state) return <LoadingScreen />

  if (!session) {
    return (
      <Screen style={{ alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color: colors.ink2 }}>Session not found</Text>
      </Screen>
    )
  }

  const disc = disciplineColor(session.discipline)
  // The same derivation the list, the calendar and the coach use. Read from the raw
  // flags, this screen called every skip "deliberately not done" — including the ones
  // whose reason has never been established, which is precisely the distinction the
  // coach is going to ask the athlete about.
  const derived = sessionState(session, localTodayISO())

  const unit = state.profile?.unitPreference ?? 'metric'
  const steps = session.structure ? structureSteps(session.structure) : []
  const tgtSummary = targetsSummary(session.targets, unit)

  return (
    <Screen edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: space.lg, gap: 12 }}>
        <TouchableOpacity
          onPress={() => router.back()}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Ionicons name="chevron-back" size={24} color={colors.accent} />
        </TouchableOpacity>
        <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: disc }} />
        <Text style={{ fontSize: 17, fontWeight: '700', color: colors.ink, flex: 1 }} numberOfLines={1}>
          {session.title ?? session.discipline}
        </Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: space.lg, paddingTop: 0 }}>
        {session.sessionType ? (
          <Pill
            label={String(session.sessionType).replace(/_/g, ' ')}
            fg={disc}
            bg={colors.card}
            border={colors.line}
            style={{ marginBottom: 12 }}
          />
        ) : null}

        <DetailRow label="Date" value={new Date(session.date + 'T12:00:00').toDateString()} />
        {/* DECISION #2: the athlete sees the collapsed badge, never the rich coach label. */}
        <DetailRow label="Status" value={athleteBadge(derived)} />
        <DetailRow label="Discipline" value={session.discipline} />
        <DetailRow label="Duration" value={session.durationMinutes ? `${session.durationMinutes} min` : ''} />
        <DetailRow label="Distance" value={session.distanceKm ? formatDistance(session.distanceKm, unit) : ''} />
        <DetailRow label="RPE" value={session.rpe ? String(session.rpe) : ''} />
        <DetailRow label="Sleep" value={session.sleepHours ? `${session.sleepHours} h` : ''} />
        <DetailRow label="HRV (morning)" value={session.hrvMorning ? String(session.hrvMorning) : ''} />
        {/* Only meaningful where there WAS a prescription to compare against. On a
            session nothing was planned for, "completed as planned: Yes" is an answer to
            a question nobody asked — the same stray flag that once had the coach
            reporting a deviation from a plan that never existed. */}
        <DetailRow
          label="Completed as planned"
          value={
            derived.state === 'COMPLETED' || derived.state === 'PARTIAL'
              ? session.completedAsPlanned === false
                ? 'Partial match'
                : 'Yes'
              : ''
          }
        />

        {steps.length > 0 && (
          <>
            <Text style={{ fontSize: 12, color: colors.ink2, marginTop: 20, marginBottom: 8, letterSpacing: 0.5, textTransform: 'uppercase', fontWeight: '700' }}>
              Workout
            </Text>
            <Card accent={disc}>
              {tgtSummary ? (
                <Text style={{ fontSize: 12.5, color: disc, fontWeight: '700', marginBottom: 10 }}>{tgtSummary}</Text>
              ) : null}
              {steps.map((step, i) => (
                <View key={i} style={{ flexDirection: 'row', gap: 10, marginBottom: i < steps.length - 1 ? 9 : 0 }}>
                  <View
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: 10,
                      backgroundColor: colors.bgElevated,
                      borderWidth: 1,
                      borderColor: colors.line,
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginTop: 1,
                    }}
                  >
                    <Text style={{ fontSize: 11, color: colors.ink2, fontWeight: '700' }}>{i + 1}</Text>
                  </View>
                  <Text style={{ fontSize: 13.5, color: colors.ink, flex: 1, lineHeight: 19 }}>{step}</Text>
                </View>
              ))}
            </Card>
            <Text style={{ fontSize: 11, color: colors.ink3, marginTop: 6 }}>
              Export this workout to your device from the web app.
            </Text>
          </>
        )}

        {session.coachingNote ? (
          <>
            <Text style={{ fontSize: 12, color: colors.ink2, marginTop: 20, marginBottom: 6, letterSpacing: 0.5, textTransform: 'uppercase', fontWeight: '700' }}>
              Coach's note
            </Text>
            <Text style={{ fontSize: 14, lineHeight: 21, color: colors.ink }}>{session.coachingNote}</Text>
          </>
        ) : null}

        {Object.keys(session.keyMetrics ?? {}).length > 0 && (
          <>
            <Text style={{ fontSize: 12, color: colors.ink2, marginTop: 20, marginBottom: 4, letterSpacing: 0.5, textTransform: 'uppercase', fontWeight: '700' }}>
              Key metrics
            </Text>
            {Object.entries(session.keyMetrics).map(([k, v]) => (
              <DetailRow key={k} label={formatMetricLabel(k)} value={formatMetricValue(k, v)} />
            ))}
          </>
        )}

        {session.notes && (
          <>
            <Text style={{ fontSize: 12, color: colors.ink2, marginTop: 20, marginBottom: 6, letterSpacing: 0.5, textTransform: 'uppercase', fontWeight: '700' }}>
              Notes
            </Text>
            <Text style={{ fontSize: 14, lineHeight: 21, color: colors.ink }}>{session.notes}</Text>
          </>
        )}
      </ScrollView>
    </Screen>
  )
}
