import { useRouter } from 'expo-router'
import { ScrollView, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAthleteState, useRefreshOnFocus } from '@/context/AthleteStateContext'
import type { TrainingSession } from '@/lib/types'
import { colors, space, disciplineColor, statusStyle } from '@/lib/theme'
import { Screen, ScreenTitle, LoadingScreen, SectionLabel, Muted, Pill } from '@/components/ui'

function SessionRow({ session, onPress }: { session: TrainingSession; onPress: () => void }) {
  const skipped = session.skipped === true
  const likelySkip = !skipped && session.skipIntent === true
  const done = !skipped && (!session.isPlanned || session.completedAsPlanned !== null)
  const disc = disciplineColor(session.discipline)
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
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
        opacity: skipped ? 0.55 : likelySkip ? 0.75 : 1,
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
      {skipped ? (
        <Pill label="Skipped" fg={statusStyle.neutral.fg} bg={statusStyle.neutral.bg} border={statusStyle.neutral.border} />
      ) : likelySkip ? (
        <Pill label="Likely skip" fg={statusStyle.warning.fg} bg={statusStyle.warning.bg} border={statusStyle.warning.border} />
      ) : done ? (
        <Ionicons name="checkmark-circle" size={20} color={colors.good} />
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

  // Device-LOCAL calendar day (en-CA = YYYY-MM-DD) — the UTC version put
  // early-morning sessions on the wrong side of Upcoming/Past for any
  // athlete east of UTC (F10.4 family).
  const today = new Date().toLocaleDateString('en-CA')
  // DATE-FIRST bucketing (Set 24): a session's section follows its DATE, never
  // its status. A future-dated session stays under its date (Upcoming) whatever
  // its flags; only what has actually happened (completed / skipped today or
  // earlier) sits in Past. Fixes the "future skip shown in Past" defect.
  const completed = state.sessions
    .filter((s) => {
      if (s.date < today) return true                                  // any past date -> Past
      if (s.date === today) return !s.isPlanned || s.skipped === true  // done or skipped today
      return false                                                     // future never Past
    })
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 8)
  const upcoming = state.sessions
    .filter((s) => {
      if (s.skipped === true) return false             // terminal skip is history, never upcoming
      if (s.date >= today) return s.isPlanned           // future/today planned (incl. skip_intent)
      return false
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
            <SessionRow key={s.id} session={s} onPress={() => router.push(`/(tabs)/sessions/${s.id}`)} />
          ))
        )}

        <SectionLabel style={{ marginTop: space.lg, marginBottom: 10 }}>Past</SectionLabel>
        {completed.map((s) => (
          <SessionRow key={s.id} session={s} onPress={() => router.push(`/(tabs)/sessions/${s.id}`)} />
        ))}

        <Muted style={{ marginTop: space.lg }}>
          Full month calendar is in More → Calendar. Add or edit plans from the web app, or ask Kai in chat.
        </Muted>
      </ScrollView>
    </Screen>
  )
}
