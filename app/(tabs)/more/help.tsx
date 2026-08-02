import { useAuth } from '@clerk/expo'
import { Stack } from 'expo-router'
import { useEffect, useState } from 'react'
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { fetchHelpTopics, type HelpTopic } from '@/lib/api'
import { colors, space } from '@/lib/theme'
import { Screen, Card, Muted } from '@/components/ui'

// B9.b — the mobile face of the web help corpus. Topics come from GET /api/help,
// the same guide the coach answers from in chat, so the intro card can honestly
// point the athlete at chat as the fastest route.
export default function HelpScreen() {
  const { getToken } = useAuth()
  const [topics, setTopics] = useState<HelpTopic[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  // Bumping this re-runs the fetch effect — the retry button's whole job.
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    setLoading(true)
    setError(false)
    fetchHelpTopics(() => getToken())
      .then((t) => {
        if (alive) setTopics(t)
      })
      .catch(() => {
        if (alive) setError(true)
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [attempt])

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Help' }} />
      <ScrollView contentContainerStyle={{ padding: space.lg }}>
        <Card style={{ marginBottom: space.lg }}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <Ionicons name="chatbubble-ellipses-outline" size={18} color={colors.accent} style={{ marginTop: 1 }} />
            <Text style={{ fontSize: 13, color: colors.ink2, flex: 1, lineHeight: 19 }}>
              The fastest way to get help is to ask your coach in chat — it answers from this same guide.
            </Text>
          </View>
        </Card>

        {loading ? (
          <View style={{ paddingVertical: 24, alignItems: 'center' }}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : error ? (
          <View style={{ alignItems: 'center', paddingVertical: 16 }}>
            <Muted size={13} style={{ textAlign: 'center', marginBottom: 12 }}>
              Couldn't load help — check your connection.
            </Muted>
            <TouchableOpacity
              onPress={() => setAttempt((a) => a + 1)}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Retry loading help"
              style={{
                borderWidth: 1,
                borderColor: colors.accentBorder,
                backgroundColor: colors.accentSoft,
                borderRadius: 999,
                paddingHorizontal: 16,
                paddingVertical: 8,
              }}
            >
              <Text style={{ fontSize: 13, fontWeight: '700', color: colors.accent }}>Retry</Text>
            </TouchableOpacity>
          </View>
        ) : topics.length === 0 ? (
          <Muted size={13} style={{ textAlign: 'center', marginTop: 16 }}>
            No help topics yet.
          </Muted>
        ) : (
          topics.map((topic) => {
            const open = openId === topic.id
            return (
              <Card key={topic.id} style={{ marginBottom: 8, padding: 0 }}>
                <TouchableOpacity
                  onPress={() => setOpenId(open ? null : topic.id)}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={topic.title}
                  accessibilityState={{ expanded: open }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 10,
                    padding: space.lg,
                  }}
                >
                  <Text style={{ fontSize: 14, color: colors.ink, fontWeight: '600', flex: 1 }}>{topic.title}</Text>
                  <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={colors.ink3} />
                </TouchableOpacity>
                {open ? (
                  <Text
                    style={{
                      fontSize: 13.5,
                      lineHeight: 20,
                      color: colors.ink2,
                      paddingHorizontal: space.lg,
                      paddingBottom: space.lg,
                    }}
                  >
                    {topic.body}
                  </Text>
                ) : null}
              </Card>
            )
          })
        )}
      </ScrollView>
    </Screen>
  )
}
