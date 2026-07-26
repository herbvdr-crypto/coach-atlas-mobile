import { Stack } from 'expo-router'
import { ScrollView, Text, View } from 'react-native'
import { useAthleteState, useRefreshOnFocus } from '@/context/AthleteStateContext'
import type { Race } from '@/lib/types'
import { colors, space, statusStyle } from '@/lib/theme'
import { Screen, LoadingScreen, Card, Muted } from '@/components/ui'

const PRIORITY_STYLE: Record<'A' | 'B' | 'C', { bg: string; fg: string; border: string }> = {
  A: statusStyle.critical,
  B: statusStyle.warning,
  C: statusStyle.neutral,
}

function RaceCard({ race }: { race: Race }) {
  const style = PRIORITY_STYLE[race.priority]
  const past = new Date(race.date) < new Date()
  return (
    <Card accent={style.fg} style={{ marginBottom: 10, opacity: past ? 0.55 : 1 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 }}>
        <View
          style={{
            backgroundColor: style.bg,
            borderColor: style.border,
            borderWidth: 1,
            borderRadius: 6,
            width: 24,
            height: 24,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontSize: 12, color: style.fg, fontWeight: '800' }}>{race.priority}</Text>
        </View>
        <Text style={{ fontSize: 15, fontWeight: '700', color: colors.ink, flex: 1 }}>{race.name}</Text>
      </View>
      <Text style={{ fontSize: 13, color: colors.ink2 }}>
        {new Date(race.date).toDateString()} · {race.distance}
      </Text>
      {race.location ? <Text style={{ fontSize: 13, color: colors.ink2, marginTop: 2 }}>{race.location}</Text> : null}
      <Text style={{ fontSize: 12, color: colors.ink3, marginTop: 6, textTransform: 'capitalize' }}>{race.status}</Text>
    </Card>
  )
}

export default function RacesScreen() {
  const { state, loading } = useAthleteState()
  useRefreshOnFocus()

  if (loading || !state) return <LoadingScreen />

  const races = [...state.races].sort((a, b) => a.date.localeCompare(b.date))

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Races' }} />
      <ScrollView contentContainerStyle={{ padding: space.lg }}>
        {races.length === 0 ? (
          <Muted size={14} style={{ textAlign: 'center', marginTop: 40 }}>
            No races scheduled yet.
          </Muted>
        ) : (
          races.map((r) => <RaceCard key={r.id} race={r} />)
        )}
      </ScrollView>
    </Screen>
  )
}
