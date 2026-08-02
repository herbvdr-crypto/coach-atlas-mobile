import { useAuth } from '@clerk/expo'
import { Stack, useRouter } from 'expo-router'
import { useEffect, useMemo, useState } from 'react'
import { ActivityIndicator, ScrollView, Text, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { fetchSessionsRange } from '@/lib/api'
import type { TrainingSession } from '@/lib/types'
import { colors, space, disciplineColor } from '@/lib/theme'
import { Screen, SectionLabel, Card, Muted } from '@/components/ui'
import { athleteBadge, sessionState } from '@/lib/session-state'

const WEEKDAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

function iso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// The 42-cell (6×7) Monday-aligned grid covering a given month.
function monthGrid(year: number, month: number): Date[] {
  const first = new Date(year, month, 1)
  const offset = (first.getDay() + 6) % 7 // days since Monday
  const start = new Date(year, month, 1 - offset)
  return Array.from({ length: 42 }, (_, i) => new Date(start.getFullYear(), start.getMonth(), start.getDate() + i))
}

export default function CalendarScreen() {
  const { getToken } = useAuth()
  const router = useRouter()

  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth())
  const [selected, setSelected] = useState<string>(iso(now))
  const [sessions, setSessions] = useState<TrainingSession[]>([])
  const [loading, setLoading] = useState(true)

  const grid = useMemo(() => monthGrid(year, month), [year, month])
  const todayIso = iso(now)

  useEffect(() => {
    let alive = true
    setLoading(true)
    const from = iso(grid[0])
    const to = iso(grid[grid.length - 1])
    fetchSessionsRange(() => getToken(), from, to)
      .then((s) => {
        if (alive) setSessions(s)
      })
      .catch(() => {
        if (alive) setSessions([])
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [year, month])

  // date (YYYY-MM-DD) -> sessions that day
  const byDate = useMemo(() => {
    const map: Record<string, TrainingSession[]> = {}
    for (const s of sessions) {
      ;(map[s.date] ??= []).push(s)
    }
    return map
  }, [sessions])

  function shift(delta: number) {
    const d = new Date(year, month + delta, 1)
    setYear(d.getFullYear())
    setMonth(d.getMonth())
  }

  const selectedSessions = byDate[selected] ?? []

  return (
    <Screen edges={['bottom']}>
      <Stack.Screen options={{ title: 'Calendar' }} />
      <ScrollView contentContainerStyle={{ padding: space.lg }}>
        {/* Month header */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <TouchableOpacity onPress={() => shift(-1)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Previous month">
            <Ionicons name="chevron-back" size={22} color={colors.accent} />
          </TouchableOpacity>
          <Text style={{ fontSize: 17, fontWeight: '800', color: colors.ink }}>
            {MONTHS[month]} {year}
          </Text>
          <TouchableOpacity onPress={() => shift(1)} hitSlop={12} accessibilityRole="button" accessibilityLabel="Next month">
            <Ionicons name="chevron-forward" size={22} color={colors.accent} />
          </TouchableOpacity>
        </View>

        {/* Weekday header */}
        <View style={{ flexDirection: 'row', marginBottom: 4 }}>
          {WEEKDAYS.map((w, i) => (
            <Text key={i} style={{ flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '700', color: colors.ink3 }}>
              {w}
            </Text>
          ))}
        </View>

        {/* Grid */}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', opacity: loading ? 0.5 : 1 }}>
          {grid.map((d) => {
            const dIso = iso(d)
            const inMonth = d.getMonth() === month
            const isToday = dIso === todayIso
            const isSel = dIso === selected
            const dayS = byDate[dIso] ?? []
            const discs = [...new Set(dayS.map((s) => s.discipline))].slice(0, 4)
            return (
              <TouchableOpacity
                key={dIso}
                onPress={() => setSelected(dIso)}
                activeOpacity={0.7}
                accessibilityRole="button"
                accessibilityLabel={`${d.toDateString()}${dayS.length ? `, ${dayS.length} session${dayS.length === 1 ? '' : 's'}` : ''}`}
                accessibilityState={{ selected: isSel }}
                style={{
                  width: `${100 / 7}%`,
                  aspectRatio: 1,
                  alignItems: 'center',
                  justifyContent: 'center',
                  paddingTop: 4,
                }}
              >
                <View
                  style={{
                    width: 30,
                    height: 30,
                    borderRadius: 15,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: isSel ? colors.accent : isToday ? colors.card : 'transparent',
                    borderWidth: isToday && !isSel ? 1 : 0,
                    borderColor: colors.accentBorder,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 13,
                      fontWeight: isToday || isSel ? '800' : '500',
                      color: isSel ? '#08131F' : inMonth ? colors.ink : colors.ink3,
                    }}
                  >
                    {d.getDate()}
                  </Text>
                </View>
                <View style={{ flexDirection: 'row', gap: 2, height: 6, marginTop: 3 }}>
                  {discs.map((disc) => (
                    <View key={disc} style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: disciplineColor(disc) }} />
                  ))}
                </View>
              </TouchableOpacity>
            )
          })}
        </View>

        {loading ? (
          <View style={{ paddingVertical: 16, alignItems: 'center' }}>
            <ActivityIndicator color={colors.accent} />
          </View>
        ) : null}

        {/* Selected day */}
        <SectionLabel style={{ marginTop: space.lg, marginBottom: 10 }}>
          {new Date(selected + 'T12:00:00').toDateString()}
        </SectionLabel>
        {selectedSessions.length === 0 ? (
          <Muted size={13} style={{ marginBottom: 4 }}>
            Nothing scheduled this day.
          </Muted>
        ) : (
          selectedSessions.map((s) => {
            const disc = disciplineColor(s.discipline)
            // DECISION #2: the athlete sees the collapsed badge, never the rich coach label.
            const badge = athleteBadge(sessionState(s, todayIso))
            return (
              <TouchableOpacity
                key={s.id}
                activeOpacity={0.7}
                onPress={() => router.push(`/(tabs)/sessions/${s.id}`)}
                accessibilityRole="button"
                accessibilityLabel={`${s.title ?? s.discipline}, ${badge}`}
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 9,
                  backgroundColor: colors.card,
                  borderWidth: 1,
                  borderColor: colors.line,
                  borderLeftWidth: 3,
                  borderLeftColor: disc,
                  borderRadius: 12,
                  padding: 12,
                  marginBottom: 8,
                }}
              >
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: disc }} />
                <Text style={{ fontSize: 14, color: colors.ink, fontWeight: '600', flex: 1 }} numberOfLines={1}>
                  {s.title ?? s.discipline}
                </Text>
                {/* The derived label, not a guess from one boolean. `isPlanned ? …`
                    printed "Done" for every row that was not still planned — including
                    a session that was skipped, missed or moved to another day. */}
                <Text style={{ fontSize: 11.5, color: colors.ink3 }}>{badge}</Text>
                <Ionicons name="chevron-forward" size={14} color={colors.ink3} />
              </TouchableOpacity>
            )
          })
        )}

        <Card style={{ marginTop: space.md }}>
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start' }}>
            <Ionicons name="add-circle-outline" size={18} color={colors.accent} style={{ marginTop: 1 }} />
            <Text style={{ fontSize: 12.5, color: colors.ink2, flex: 1, lineHeight: 18 }}>
              To add or change a training plan, use the Kaidenz web app — plan management isn't available on mobile yet.
              You can also ask Kai in chat to schedule or move sessions.
            </Text>
          </View>
        </Card>
      </ScrollView>
    </Screen>
  )
}
