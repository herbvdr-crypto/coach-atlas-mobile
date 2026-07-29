import { ScrollView, Text, View } from 'react-native'
import { useAthleteState, useRefreshOnFocus } from '@/context/AthleteStateContext'
import { PERSONAS } from '@/lib/types'
import { colors, space } from '@/lib/theme'
import { Screen, ScreenTitle, Card, LoadingScreen, Muted } from '@/components/ui'

function Row({ label, value }: { label: string; value: string }) {
  return (
    <Card style={{ marginBottom: 10 }}>
      <Text style={{ fontSize: 11.5, color: colors.ink2, marginBottom: 5, letterSpacing: 0.3 }}>{label}</Text>
      <Text style={{ fontSize: 15, color: colors.ink, fontWeight: '600' }}>{value}</Text>
    </Card>
  )
}

export default function ProfileScreen() {
  const { state, loading } = useAthleteState()
  useRefreshOnFocus()

  if (loading || !state) return <LoadingScreen />

  const { profile, races } = state
  const persona = PERSONAS.find((p) => p.id === profile?.activePersonaId)
  const nextRace = races.find((r) => r.priority === 'A' && r.status === 'planned')
  const initial = (profile?.name ?? '?').trim().charAt(0).toUpperCase() || '?'

  return (
    <Screen edges={['top']}>
      <ScrollView contentContainerStyle={{ padding: space.lg }}>
        <ScreenTitle>Profile</ScreenTitle>

        {/* Identity hero */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginBottom: 18 }}>
          <View
            style={{
              width: 56,
              height: 56,
              borderRadius: 16,
              backgroundColor: colors.card,
              borderWidth: 1,
              borderColor: colors.accentBorder,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Text style={{ fontSize: 22, fontWeight: '800', color: colors.accent }}>{initial}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ fontSize: 18, fontWeight: '800', color: colors.ink }}>{profile?.name ?? '—'}</Text>
            <Muted size={13} style={{ marginTop: 2 }}>
              {persona ? `Coached by ${persona.label}` : 'No coach selected'}
            </Muted>
          </View>
        </View>

        <Row label="Coach" value={persona ? `${persona.label} · ${persona.blurb}` : '—'} />
        <Row label="Training phase" value={profile?.trainingPhase ?? '—'} />
        <Row
          label="Next A race"
          value={nextRace ? `${nextRace.name} · ${new Date(nextRace.date).toDateString()}` : 'None scheduled'}
        />

        <Muted style={{ marginTop: space.sm }}>Full profile, equipment and edit options are in More.</Muted>
      </ScrollView>
    </Screen>
  )
}
