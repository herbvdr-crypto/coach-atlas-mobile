import { useAuth, useUser } from '@clerk/expo'
import { Stack } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, Alert, Text, TextInput, TouchableOpacity, View } from 'react-native'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import Constants from 'expo-constants'
import * as Application from 'expo-application'
import { useAthleteState } from '@/context/AthleteStateContext'
import { updateUnitPreference, deleteAccount } from '@/lib/api'
import type { UnitPreference } from '@/lib/types'
import { colors, space } from '@/lib/theme'
import { buildLabel } from '@/lib/build-identity'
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
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [deleteConfirmText, setDeleteConfirmText] = useState('')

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

  const deleteReady = deleteConfirmText.trim().toUpperCase() === 'DELETE' && !deleting

  async function runDelete() {
    if (!deleteReady) return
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
      {/* KeyboardAwareScrollView so the "type DELETE" field and its buttons —
          which sit at the bottom of the page — scroll above the keyboard and
          stay reachable when it opens (swipe down dismisses it). */}
      <KeyboardAwareScrollView
        contentContainerStyle={{ padding: space.lg }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        bottomOffset={24}
      >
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
          {/*
            This row used to print the marketing version alone, which is "1.0.1" on build
            9, build 10 and build 11 alike - so when the live listing and the record
            disagreed about which build was attached (ops.queue 180), the app on the phone
            could not break the tie. The native build version is the number App Store
            Connect prints in its Build column, and it is the only thing here that
            identifies the binary. See lib/build-identity.ts.
          */}
          <DetailRow
            label="App version"
            value={buildLabel(Constants.expoConfig?.version, Application.nativeBuildVersion)}
          />
        </Card>

        <SectionLabel style={{ marginTop: space.xl, marginBottom: 10 }}>Danger zone</SectionLabel>
        {!confirmingDelete ? (
          <>
            <TouchableOpacity
              onPress={() => setConfirmingDelete(true)}
              activeOpacity={0.8}
              style={{
                alignSelf: 'flex-start',
                borderWidth: 1,
                borderColor: '#3A2530',
                borderRadius: 10,
                paddingVertical: 9,
                paddingHorizontal: 15,
              }}
            >
              <Text style={{ color: '#EF6B6B', fontWeight: '600', fontSize: 13 }}>Delete account</Text>
            </TouchableOpacity>
            <Muted size={11} style={{ marginTop: 8 }}>
              Permanently deletes your account and all your data. This can&apos;t be undone.
            </Muted>
          </>
        ) : (
          <Card style={{ borderColor: 'rgba(239,68,68,0.35)' }}>
            <Text style={{ fontSize: 14, fontWeight: '700', color: colors.ink, marginBottom: 4 }}>
              Permanently delete your account?
            </Text>
            <Text style={{ fontSize: 12.5, color: colors.ink2, lineHeight: 18, marginBottom: 12 }}>
              This erases your profile, sessions, plans, KPIs and chat history. It cannot be undone. Type DELETE to confirm.
            </Text>
            <TextInput
              value={deleteConfirmText}
              onChangeText={setDeleteConfirmText}
              placeholder="DELETE"
              placeholderTextColor={colors.ink3}
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!deleting}
              style={{
                borderWidth: 1,
                borderColor: colors.line,
                backgroundColor: colors.bg,
                color: colors.ink,
                borderRadius: 10,
                paddingHorizontal: 12,
                paddingVertical: 10,
                marginBottom: 12,
              }}
            />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TouchableOpacity
                onPress={() => { setConfirmingDelete(false); setDeleteConfirmText('') }}
                disabled={deleting}
                style={{ flex: 1, borderWidth: 1, borderColor: colors.line, borderRadius: 10, paddingVertical: 11, alignItems: 'center' }}
              >
                <Text style={{ color: colors.ink2, fontWeight: '600' }}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={runDelete}
                disabled={!deleteReady}
                style={{ flex: 1, borderRadius: 10, paddingVertical: 11, alignItems: 'center', backgroundColor: deleteReady ? colors.danger : '#3A2530' }}
              >
                {deleting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={{ color: deleteReady ? '#fff' : '#7A5560', fontWeight: '700' }}>Delete forever</Text>
                )}
              </TouchableOpacity>
            </View>
          </Card>
        )}

        <Muted style={{ marginTop: space.xl }}>
          Subscription management and notification preferences aren't available on mobile yet — manage those from the
          web app for now.
        </Muted>
      </KeyboardAwareScrollView>
    </Screen>
  )
}
