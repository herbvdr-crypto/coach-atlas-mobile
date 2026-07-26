import { Stack } from 'expo-router'
import { ScrollView, Text } from 'react-native'
import { useAthleteState, useRefreshOnFocus } from '@/context/AthleteStateContext'
import { colors, space } from '@/lib/theme'
import { Screen, LoadingScreen, Card, Muted } from '@/components/ui'

export default function CoachingNotesScreen() {
  const { state, loading } = useAthleteState()
  useRefreshOnFocus()

  if (loading || !state) return <LoadingScreen />

  const notes = state.profile?.coachingNotes

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Coaching notes' }} />
      <ScrollView contentContainerStyle={{ padding: space.lg }}>
        {notes ? (
          <Card>
            <Text style={{ fontSize: 14, color: colors.ink, lineHeight: 22 }}>{notes}</Text>
          </Card>
        ) : (
          <Muted size={14} style={{ textAlign: 'center', marginTop: 40 }}>
            No standing coaching notes yet. Your coach builds these up through conversation over time.
          </Muted>
        )}
      </ScrollView>
    </Screen>
  )
}
