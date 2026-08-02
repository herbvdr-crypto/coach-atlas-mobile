import { useRouter } from 'expo-router'
import { ScrollView, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAthleteState, useRefreshOnFocus } from '@/context/AthleteStateContext'
import type { TrainingSession } from '@/lib/types'
import { colors, space, disciplineColor, statusStyle } from '@/lib/theme'
import { Screen, ScreenTitle, LoadingScreen, SectionLabel, Muted, Pill } from '@/components/ui'
import { athleteBadge, sessionState, sessionUiStatus, isStillToCome, hasHappened, localTodayISO } from '@/lib/session-state'

function SessionRow({ session, today, onPress }: { session: TrainingSession; today: string; onPress: () => void }) {
  // ONE derivation, shared with the coach — see lib/session-state.ts. This row used to
  // read done as `!isPlanned || completedAsPlanned !== null` while the four-week
  // completion screen read it as `!isPlanned` and the calendar as a bare `isPlanned`:
  // three rules for one question, so the same session could be a green tick here and
  // uncounted there. The derived state also distinguishes what those flags cannot —
  // "Logged (modified)" from "Logged", "Missed" from "Skipped", a moved session from an
  // abandoned one.
  const derived = sessionState(session, today)
  const status = sessionUiStatus(derived)
  const likelySkip = derived.state === 'LIKELY_SKIP'
  const disc = disciplineColor(session.discipline)
  // DECISION #2: the athlete sees the collapsed badge, never the rich coach label.
  const badge = athleteBadge(derived)
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={`${session.title ?? session.discipline}, ${new Date(session.date + 'T12:00:00').toDateString()}, ${badge}`}
      style={{
        backgroundColor: colors.card,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: colors.line,
        borderLeftWidth: 3,
        borderLeftColor: disc,
        padding: 12,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
        // A missed session keeps full weight: it is the one row on this screen that
        // still needs something from the athlete, so it must not fade into history.
        opacity: status === 'skipped' ? 0.55 : likelySkip ? 0.75 : 1,
      }}
    >
      {/* flex:1 + numberOfLines keeps long titles from pushing the
          badge/checkmark off-screen (seen live: "Morning Run — Düsseldorf…") */}
      <View style={{ flex: 1, marginRight: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: disc }} />
          <Text style={{ fontSize: 14, color: colors.ink, fontWeight: '600', flex: 1 }} numberOfLines={1} ellipsizeMode="tail">
            {session.title ?? session.discipline}
          </Text>
        </View>
        <Text style={{ fontSize: 12, color: colors.ink2, marginTop: 3, marginLeft: 14 }}>
          {new Date(session.date + 'T12:00:00').toDateString()}
        </Text>
      </View>
      {/* The badge says what the derived state says, in the derived state's own words.
          "Missed" carries the warning style because it is unresolved and the coach will
          ask about it; a settled skip is history and reads neutral. */}
      {status === 'completed' ? (
        <Ionicons name="checkmark-circle" size={20} color={colors.good} />
      ) : status === 'missed' ? (
        <Pill label={badge} fg={statusStyle.warning.fg} bg={statusStyle.warning.bg} border={statusStyle.warning.border} />
      ) : status === 'skipped' ? (
        <Pill label={badge} fg={statusStyle.neutral.fg} bg={statusStyle.neutral.bg} border={statusStyle.neutral.border} />
      ) : likelySkip ? (
        <Pill label={badge} fg={statusStyle.warning.fg} bg={statusStyle.warning.bg} border={statusStyle.warning.border} />
      ) : (
        <Ionicons name="chevron-forward" size={16} color={colors.ink3} />
      )}
    </TouchableOpacity>
  )
}

export default function SessionsScreen() {
  const { state, loading } = useAthleteState()
  useRefreshOnFocus()
  const router = useRouter()

  if (loading || !state) return <LoadingScreen />

  // Device-LOCAL calendar day — the UTC version put early-morning sessions on the
  // wrong side of Upcoming/Past for any athlete east of UTC (F10.4 family).
  const today = localTodayISO()
  // DATE-FIRST bucketing (Set 24): a session's section follows its DATE, never
  // its status. A future-dated session stays under its date (Upcoming) whatever
  // its flags; only what has actually happened (completed / skipped today or
  // earlier) sits in Past. Fixes the "future skip shown in Past" defect.
  // What "has actually happened" means is the derived state's call, not this screen's.
  const completed = state.sessions
    .filter((s) => {
      if (s.date < today) return true                              // any past date -> Past
      if (s.date === today) return hasHappened(sessionState(s, today))  // done or skipped today
      return false                                                 // future never Past
    })
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 8)
  const upcoming = state.sessions
    .filter((s) => {
      if (s.date < today) return false                             // yesterday is never upcoming
      // Still ahead of them: not done, not missed, not moved away, not archived.
      // A likely-skip stays here — it is reversible until its day passes.
      return isStillToCome(sessionState(s, today))
    })
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(0, 8)

  return (
    <Screen edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: space.lg }}>
        <ScreenTitle>Sessions</ScreenTitle>

        <SectionLabel style={{ marginBottom: 10 }}>Upcoming</SectionLabel>
        {upcoming.length === 0 ? (
          <Muted style={{ marginBottom: 8 }}>Nothing scheduled yet.</Muted>
        ) : (
          upcoming.map((s) => (
            <SessionRow key={s.id} session={s} today={today} onPress={() => router.push(`/(tabs)/sessions/${s.id}`)} />
          ))
        )}

        <SectionLabel style={{ marginTop: space.lg, marginBottom: 10 }}>Past</SectionLabel>
        {completed.map((s) => (
          <SessionRow key={s.id} session={s} today={today} onPress={() => router.push(`/(tabs)/sessions/${s.id}`)} />
        ))}

        <Muted style={{ marginTop: space.lg }}>
          Full month calendar is in More → Calendar. Add or edit plans from the web app, or ask Kai in chat.
        </Muted>
      </ScrollView>
    </Screen>
  )
}
