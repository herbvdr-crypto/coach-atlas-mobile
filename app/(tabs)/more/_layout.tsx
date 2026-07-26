import { Stack } from 'expo-router'
import { colors } from '@/lib/theme'

export default function MoreLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: true,
        headerBackTitle: 'Back',
        headerStyle: { backgroundColor: colors.bgElevated },
        headerTintColor: colors.accent,
        headerTitleStyle: { color: colors.ink, fontWeight: '700' },
        headerShadowVisible: false,
        contentStyle: { backgroundColor: colors.bg },
      }}
    />
  )
}
