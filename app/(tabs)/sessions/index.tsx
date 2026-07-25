import { useRouter } from 'expo-router'
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { useAthleteState, useRefreshOnFocus } from '@/context/AthleteStateContext'
import type { TrainingSession } from '@/lib/types'

function SessionRow({ session, onPress }: { session: TrainingSession; onPress: () => void }) {
  const skipped = session.skipped === true
  const likelySkip = !skipped && session.skipIntent === true
  const done = !skipped && (!session.isPlanned || session.completedAsPlanned !== null)
  return (
    <TouchableOpacity
      onPress={onPress}
      style={{
        backgroundColor: '#f9fafb',
        borderRadius: 10,
        padding: 12,
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        marginBottom: 8,
        opacity: skipped ? 0.65 : likelySkip ? 0.8 : 1,
      }}
    >
      {/* flex:1 + numberOfLines keeps long titles from pushing the
          badge/checkmark off-screen (seen live: "Morning Run — Düsseldorf…") */}
      <View style={{ flex: 1, marginRight: 10 }}>
        <Text style={{ fontSize: 14 }} numberOfLines={1} ellipsizeMode="tail">
          {session.title ?? session.discipline}
        </Text>
        <Text style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>
          {new Date(session.date + 'T12:00:00').toDateString()}
        </Text>
      </View>
      {skipped ? (
        <Text style={{ fontSize: 11, color: '#6b7280', borderWidth: 1, borderColor: '#d1d5db', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, flexShrink: 0 }}>
          Skipped
        </Text>
      ) : likelySkip ? (
        <Text style={{ fontSize: 11, color: '#b45309', borderWidth: 1, borderColor: '#f59e0b', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2, flexShrink: 0 }}>
          Likely skip
        </Text>
      ) : done ? (
        <Ionicons name="checkmark" size={18} color="#16a34a" />
      ) : (
        <Ionicons name="chevron-forward" size={16} color="#9ca3af" />
      )}
    </TouchableOpacity>
  )
}

export default function SessionsScreen() {
  const { state, loading } = useAthleteState()
  useRefreshOnFocus()
  const router = useRouter()

  if (loading || !state) {
    return (
      <SafeAreaView style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <ActivityIndicator />
      </SafeAreaView>
    )
  }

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
    <SafeAreaView style={{ flex: 1, backgroundColor: '#fff' }}>
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Text style={{ fontSize: 22, fontWeight: '500', marginBottom: 20 }}>Sessions</Text>

        <Text style={{ fontSize: 12, color: '#9ca3af', marginBottom: 8, textTransform: 'uppercase' }}>
          Upcoming
        </Text>
        {upcoming.map((s) => (
          <SessionRow key={s.id} session={s} onPress={() => router.push(`/(tabs)/sessions/${s.id}`)} />
        ))}

        <Text style={{ fontSize: 12, color: '#9ca3af', marginTop: 16, marginBottom: 8, textTransform: 'uppercase' }}>
          Past
        </Text>
        {completed.map((s) => (
          <SessionRow key={s.id} session={s} onPress={() => router.push(`/(tabs)/sessions/${s.id}`)} />
        ))}

        <Text style={{ fontSize: 12, color: '#9ca3af', marginTop: 16 }}>
          Full calendar and manual edits are in More.
        </Text>
      </ScrollView>
    </SafeAreaView>
  )
}