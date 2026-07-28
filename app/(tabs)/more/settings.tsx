import { useAuth, useUser } from '@clerk/expo'
import { Stack } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Alert, ScrollView, Text, TouchableOpacity, View } from 'react-native'
import Constants from 'expo-constants'
import { useAthleteState } from '@/context/AthleteStateContext'
import { updateUnitPreference, deleteAccount } from '@/lib/api'
import type { UnitPreference } from '@/lib/types'
import { colors, space } from '@/lib/theme'
import { Screen, SectionLabel, Card, DetailRow, Muted } from '@/components/ui'

function Segmented({
  value,
  onChange,
  disabled,
}: {
  value: UnitPreference
  onChange: (u: UnitPreference) => void
  disabled?: boolean
}) {
  const opts: { key: UnitPreference; label: string; sub: string }[] = [
    { key: 'metric', label: 'Metric', sub: 'km · min/km · kg' },
    { key: 'imperial', label: 'Imperial', sub: 'mi · min/mi · lb' },
  ]
  return (
    <View style={{ flexDirection: 'row', gap: 8, opacity: disabled ? 0.6 : 1 }}>
      {opts.map((o) => {
        const on = value === o.key
        return (
          <TouchableOpacity
            key={o.key}
            disabled={disabled}
            activeOpacity={0.8}
            onPress={() => onChange(o.key)}
            style={{
              flex: 1,
              borderWidth: 1,
              borderColor: on ? colors.accent : colors.line,
              backgroundColor: on ? 'rgba(0,200,255,0.09)' : colors.card,
              borderRadius: 12,
              paddingVertical: 12,
              alignItems: 'center',
            }}
          >
            <Text style={{ fontSize: 14, fontWeight: '800', color: on ? colors.accent : colors.ink }}>{o.label}</Text>
            <Text style={{ fontSize: 11, color: colors.ink3, marginTop: 2 }}>{o.sub}</Text>
          </TouchableOpacity>
        )
      })}
    </View>
  )
}

export default function SettingsScreen() {
  const { user } = useUser()
  const { getToken, signOut } = useAuth()
  const { state, refresh } = useAthleteState()

  const [unit, setUnit] = useState<UnitPreference>('metric')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (state?.profile?.unitPreference) setUnit(state.profile.unitPreference)
  }, [state?.profile?.unitPreference])

  async function choose(next: UnitPreference) {
    if (next === unit || saving) return
    setUnit(next) // optimistic
    setSaving(true)
    try {
      await updateUnitPreference(() => getToken(), next)
      await refresh() // re-hydrate so every screen + the coach pick up the new unit
    } catch {
      setUnit(unit) // revert on failure
    } finally {
      setSaving(false)
    }
  }

  function confirmDelete() {
    Alert.alert(
      'Delete account?',
      'This permanently deletes your account and all your data — profile, sessions, plans, KPIs and chat history. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: runDelete },
      ],
    )
  }

  async function runDelete() {
    setDeleting(true)
    try {
      await deleteAccount(() => getToken())
      // Data + auth are gone server-side; sign out locally so AuthGate sends
      // the user back to the sign-in screen.
      await signOut()
    } catch {
      setDeleting(false)
      Alert.alert('Could not delete account', 'Something went wrong. Please try again, or email support@kaidenz.ai.')
    }
  }

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Settings' }} />
      <ScrollView contentContainerStyle={{ padding: space.lg }}>
        <SectionLabel style={{ marginBottom: 10 }}>Preferences</SectionLabel>
        <Card>
          <Text style={{ fontSize: 13, color: colors.ink2, marginBottom: 10 }}>Units</Text>
          <Segmented value={unit} onChange={choose} disabled={saving} />
          <Muted size={11} style={{ marginTop: 10 }}>
            Changes distances, paces, weight, elevation and temperature everywhere — and how Kai talks to you. Your
            stored data is always metric; this only changes what you see.
          </Muted>
        </Card>

        <SectionLabel style={{ marginTop: space.xl, marginBottom: 10 }}>Account</SectionLabel>
        <Card>
          <DetailRow label="Email" value={user?.primaryEmailAddress?.emailAddress ?? '—'} />
        </Card>

        <SectionLabel style={{ marginTop: space.xl, marginBottom: 10 }}>About</SectionLabel>
        <Card>
          <DetailRow label="App version" value={Constants.expoConfig?.version ?? '—'} />
        </Card>

        <SectionLabel style={{ marginTop: space.xl, marginBottom: 10 }}>Danger zone</SectionLabel>
        <TouchableOpacity
          onPress={confirmDelete}
          disabled={deleting}
          activeOpacity={0.8}
          style={{
            borderWidth: 1,
            borderColor: colors.danger,
            borderRadius: 14,
            padding: 16,
            backgroundColor: 'rgba(239,68,68,0.06)',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 8,
          }}
        >
          {deleting ? (
            <ActivityIndicator color={colors.danger} />
          ) : (
            <Text style={{ color: colors.danger, fontWeight: '700', fontSize: 14 }}>Delete account</Text>
          )}
        </TouchableOpacity>
        <Muted size={11} style={{ marginTop: 8 }}>
          Permanently deletes your account and all your data. This can&apos;t be undone.
        </Muted>

        <Muted style={{ marginTop: space.xl }}>
          Subscription management and notification preferences aren't available on mobile yet — manage those from the
          web app for now.
        </Muted>
      </ScrollView>
    </Screen>
  )
}
