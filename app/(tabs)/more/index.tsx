import { useAuth } from '@clerk/expo'
import { useRouter, Stack } from 'expo-router'
import { ScrollView, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAthleteState } from '@/context/AthleteStateContext'
import { colors, space } from '@/lib/theme'
import { Screen, ScreenTitle, LoadingScreen } from '@/components/ui'

function MenuRow({
  icon,
  label,
  badge,
  danger,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap
  label: string
  badge?: number
  danger?: boolean
  onPress?: () => void
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      activeOpacity={0.7}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        paddingVertical: 15,
        paddingHorizontal: 14,
        marginBottom: 8,
        backgroundColor: colors.card,
        borderWidth: 1,
        borderColor: colors.line,
        borderRadius: 12,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Ionicons name={icon} size={18} color={danger ? colors.danger : colors.accent} />
        <Text style={{ fontSize: 14, color: danger ? colors.danger : colors.ink, fontWeight: '600' }}>{label}</Text>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {badge ? (
          <View style={{ backgroundColor: 'rgba(245,158,11,0.15)', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 }}>
            <Text style={{ fontSize: 12, color: colors.warn, fontWeight: '700' }}>{badge}</Text>
          </View>
        ) : null}
        {onPress && !danger ? <Ionicons name="chevron-forward" size={16} color={colors.ink3} /> : null}
      </View>
    </TouchableOpacity>
  )
}

export default function MoreScreen() {
  const { state, loading, unresolvedConcernCount } = useAthleteState()
  const { signOut } = useAuth()
  const router = useRouter()

  if (loading || !state) return <LoadingScreen />

  return (
    <Screen edges={['top']}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScrollView contentContainerStyle={{ padding: space.lg }}>
        <ScreenTitle>More</ScreenTitle>
        <MenuRow icon="calendar-outline" label="Calendar" onPress={() => router.push('/(tabs)/more/calendar')} />
        <MenuRow icon="pulse-outline" label="Last 4 weeks" onPress={() => router.push('/(tabs)/more/completion')} />
        <MenuRow icon="ribbon-outline" label="Personal targets" onPress={() => router.push('/(tabs)/more/targets')} />
        <MenuRow
          icon="flag-outline"
          label="Flags and concerns"
          badge={unresolvedConcernCount || undefined}
          onPress={() => router.push('/(tabs)/more/flags')}
        />
        <MenuRow icon="trophy-outline" label="Races" onPress={() => router.push('/(tabs)/more/races')} />
        <MenuRow
          icon="document-text-outline"
          label="Coaching notes"
          onPress={() => router.push('/(tabs)/more/coaching-notes')}
        />
        <MenuRow icon="time-outline" label="KPI history" onPress={() => router.push('/(tabs)/more/kpi-history')} />
        <MenuRow icon="help-circle-outline" label="Help" onPress={() => router.push('/(tabs)/more/help')} />
        <MenuRow icon="settings-outline" label="Settings" onPress={() => router.push('/(tabs)/more/settings')} />
        <MenuRow icon="log-out-outline" label="Sign out" danger onPress={() => signOut()} />
      </ScrollView>
    </Screen>
  )
}
