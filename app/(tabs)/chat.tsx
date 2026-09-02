import { useAuth } from '@clerk/expo'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  Platform,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native'
// RN's built-in KeyboardAvoidingView is broken on Android under SDK 54's
// mandatory edge-to-edge (adjustResize no longer applies). This drop-in
// replacement tracks the keyboard natively on both platforms.
import { KeyboardAvoidingView } from 'react-native-keyboard-controller'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import { Ionicons } from '@expo/vector-icons'
import { sendChatMessage, updateActivePersona, fetchUsageStatus, postReadState } from '@/lib/api'
import { useAthleteState, useRefreshOnFocus } from '@/context/AthleteStateContext'
import { PersonaSheet } from '@/components/PersonaSheet'
import { CoachText } from '@/components/CoachText'
import { MicButton } from '@/components/MicButton'
import { PERSONAS, type AnthropicMessage, type PersonaId } from '@/lib/types'
import { isMachineTurn } from '@/lib/machine-turns'
import { firstUnreadTurnIndex, lastTurnIndex, type ReadPosition } from '@/lib/read-position'
import { settleReadPosition, writeAckedTurnIndex, postAckedTurnIndex } from '@/lib/read-position-store'
import { colors } from '@/lib/theme'

interface DisplayMessage {
  id: string
  role: 'user' | 'assistant'
  text: string
  /** R12: true for client-generated bubbles (error copy, local fallbacks). Shown in the
   *  thread but NEVER sent back to /api/chat as conversation history — an outage message
   *  posted as an assistant turn becomes something the coach believes IT said, and it
   *  will apologise for or build on a message it never produced. */
  localOnly?: boolean
  /** QUEUE 339 — CARRIED FROM THE SERVER, NEVER COMPUTED HERE. `unprompted` means the coach
   *  spoke without being spoken to: an intervals.icu ride ingested and written up by
   *  followThroughUnattended while this app was CLOSED. `turnIndex` is the position in
   *  conversation_history the read state is measured in. Both are undefined on a bubble this
   *  client made locally, and an undefined index is never marked new. */
  unprompted?: boolean
  turnIndex?: number
}

export default function ChatScreen() {
  const { getToken } = useAuth()
  const { state, refresh } = useAthleteState()
  const insets = useSafeAreaInsets()
  useRefreshOnFocus()

  const [personaId, setPersonaId] = useState<PersonaId>('kai')
  const [personaSheetOpen, setPersonaSheetOpen] = useState(false)
  // Cap UX: fair-use soft-warning (once per app session, dismissible)
  const [usageNotice, setUsageNotice] = useState<number | null>(null)
  const usageNoticeDismissed = useRef(false)
  const [usageStatus, setUsageStatus] = useState<{ pctUsed: number; isWarning: boolean; isBlocked: boolean } | null>(null)
  const [showUsagePct, setShowUsagePct] = useState(false)

  useEffect(() => {
    fetchUsageStatus(getToken)
      .then(setUsageStatus)
      .catch(() => {})
  }, [])
  const [messages, setMessages] = useState<DisplayMessage[]>([])
  // QUEUE 339. The turn index the "new" line sits above, or null for no line. Held in state
  // and deliberately NOT recomputed on render, so the marker stays put while the athlete
  // reads it — a marker that slides away as you scroll is one you can never quite catch.
  const [newSinceTurnIndex, setNewSinceTurnIndex] = useState<number | null>(null)
  const [input, setInput] = useState('')
  const [sending, setSending] = useState(false)
  const listRef = useRef<FlatList>(null)

  // ── DICTATION (ops.tasks 139) ───────────────────────────────────────────────────────────
  // The microphone writes into this composer and NOTHING ELSE. It never calls handleSend.
  // `dictationBase` is whatever was already typed when the athlete tapped the microphone, so
  // dictating after typing appends rather than wiping what they wrote. Partial results
  // rewrite the tail on every event, which is why the base has to be held separately.
  const dictationBase = useRef('')
  const handleDictationStart = useCallback(() => {
    dictationBase.current = input.trim() ? `${input.trim()} ` : ''
  }, [input])
  const handleTranscript = useCallback((text: string, isFinal: boolean) => {
    const combined = `${dictationBase.current}${text}`
    setInput(combined)
    // A final result closes that utterance: it becomes the base so the next one is appended
    // rather than overwriting it. `continuous` means several finals arrive per dictation.
    if (isFinal) dictationBase.current = combined.endsWith(' ') ? combined : `${combined} `
  }, [])
  const handleDictationError = useCallback((message: string) => {
    // R12: localOnly — this is app copy, not the coach speaking.
    setMessages((prev) => [
      ...prev,
      { id: `mic-${Date.now()}`, role: 'assistant', text: message, localOnly: true },
    ])
  }, [])

  // Hydrate from conversation_history on mount — this is what makes
  // chat continuous with whatever was last said on web.
  useEffect(() => {
    if (!state) return
    setPersonaId(state.profile?.activePersonaId ?? 'kai')
    const hydrated = state.history
      // Machine-written rows (a FIT upload, a batch upload, a plan added or removed, a
      // profile write, a [SYSTEM: …] primer) are bookkeeping, not conversation. The
      // test lives in lib/machine-turns.ts; it used to be a regex here that knew three
      // of the prefixes, so an upload notice was drawn as the athlete's own message and
      // then handed back to the coach as something they had said. Dropping them here also
      // keeps them out of the history posted to /api/chat, which is built from these
      // same messages. Empty turns go too: they render as a blank bubble and carry
      // nothing for the coach to read.
      // QUEUE 329: the WHOLE ROW goes in, not just t.content. The server already decided
      // who wrote it (display.authoredBy) and this client used to throw that away and
      // guess from a prefix list of its own — which is how 20,628 characters of the
      // coach's own instructions ended up in Herb's blue bubble on 30 August.
      // QUEUE 339: turnIndex and display.unprompted travel WITH the bubble. This map used to
      // end at { id, role, text }, which is why the phone could not draw an unread marker
      // even though the server had been answering the question on every row for days.
      .filter((t) => typeof t.content === 'string' && t.content.trim() !== '' && !isMachineTurn(t))
      .map((t) => ({
        id: t.id,
        role: t.role,
        text: t.content,
        unprompted: t.display?.unprompted === true,
        turnIndex: typeof t.turnIndex === 'number' ? t.turnIndex : undefined,
      }))
    setMessages(hydrated)

    // ── QUEUE 339 / QUEUE 349 HALF 2: WHERE THE "NEW" LINE GOES ────────────────────────
    // The shared row rode in on this same response as `state.readState`. Merge it with this
    // device's copy (highest wins — see lib/read-position.ts), heal whichever store was
    // behind, then put the line above the OLDEST unprompted coach turn the athlete has not
    // acknowledged. The merge is async because the device store is; `cancelled` stops a
    // stale settle from overwriting the marker if state refreshes while it is in flight.
    let cancelled = false
    const serverAcked: ReadPosition =
      typeof state.readState?.lastReadTurnIndex === 'number' ? state.readState.lastReadTurnIndex : null
    settleReadPosition(serverAcked, (turnIndex) => postReadState(() => getToken(), turnIndex))
      .then((ackedThrough) => {
        if (cancelled) return
        setNewSinceTurnIndex(firstUnreadTurnIndex(hydrated, ackedThrough))
      })
      .catch(() => {
        // The marker is a convenience and must never take the transcript down with it.
        if (!cancelled) setNewSinceTurnIndex(null)
      })
    return () => {
      cancelled = true
    }
  }, [state])

  const currentPersona = PERSONAS.find((p) => p.id === personaId) ?? PERSONAS[0]

  // The FlatList is `inverted` (standard chat-app pattern): index 0 renders
  // at the visual bottom, so the list opens pinned to the newest message
  // with no scroll-on-mount hacks. Data must therefore be newest-first.
  const invertedMessages = useMemo(() => [...messages].reverse(), [messages])

  const handleSend = useCallback(async (overrideText?: string) => {
    const text = (typeof overrideText === 'string' ? overrideText : input).trim()
    if (!text || sending) return

    // QUEUE 339. TYPING A REPLY IS THE STRONGEST ACKNOWLEDGEMENT THERE IS — the athlete is
    // demonstrably in the room. Note what does NOT clear it: opening the tab, the screen
    // regaining focus, or scrolling. Queue 339 rules those out by name, so a readout that
    // arrived while the phone was in a pocket is still waiting when the athlete looks.
    if (newSinceTurnIndex !== null) {
      const hi = lastTurnIndex(messages)
      setNewSinceTurnIndex(null)
      void writeAckedTurnIndex(hi) // this device, immediately
      postAckedTurnIndex((turnIndex) => postReadState(() => getToken(), turnIndex), hi) // and the laptop
    }

    const userMsg: DisplayMessage = { id: `local-${Date.now()}`, role: 'user', text }
    setMessages((prev) => [...prev, userMsg])
    setInput('')
    setSending(true)
    // Snap back to the newest message even if the user had scrolled up.
    listRef.current?.scrollToOffset({ offset: 0, animated: true })

    try {
      // Build the Anthropic-format message list from display history.
      // R12: client-generated bubbles (localOnly) never travel — see DisplayMessage.
      const anthropicMessages: AnthropicMessage[] = [...messages, userMsg]
        .filter((m) => !m.localOnly)
        .map((m) => ({
          role: m.role,
          content: m.text,
        }))

      const data = await sendChatMessage(() => getToken(), anthropicMessages, personaId)

      if ((data as any).usage?.isWarning && !usageNoticeDismissed.current) {
        setUsageNotice(Math.min(Math.round((data as any).usage.pctUsed), 100))
      }

      const textBlock = data.content?.find((b: { type: string }) => b.type === 'text')
      const replyText = textBlock?.text ?? '✓ Done'

      setMessages((prev) => [...prev, {
        id: `assistant-${Date.now()}`, role: 'assistant', text: replyText,
        // R12: the '✓ Done' fallback is app copy, not model output — display it, never
        // replay it into the model's history as words the coach said.
        localOnly: textBlock?.text == null,
      }])

      // A tool call may have changed profile/KPIs/sessions — refresh
      // the shared state so other tabs stay current.
      if (data.stop_reason === 'tool_use') {
        refresh()
      }
    } catch (e) {
      // Deliberate server blocks carry their status — surface the real
      // reason instead of a generic connection error. NOTE (Play/App Store
      // policy): the subscription message must inform, never steer to an
      // external purchase — no links, no buttons, no checkout mention.
      const status = (e as { status?: number })?.status
      // Prefer the server's crafted message (fair-use cap vs rate limit vs
      // subscription each explain themselves) — fallbacks cover offline.
      const serverMsg = (e as Error)?.message
      const text =
        (status === 402 || status === 429) && serverMsg && !serverMsg.includes('failed:')
          ? serverMsg
          : status === 402
          ? 'Your trial has ended. Manage your subscription from the Kaidenz website, then come back here — all your training data is safe.'
          : status === 429
          ? 'Easy — a few too many messages at once. Give it a moment and try again.'
          : (e as Error)?.name === 'AbortError'
          ? "That took too long and the request was cut off — the coach may still have finished and saved a reply. Pull down to refresh the conversation before resending."
          : "Couldn't reach the coach. Check your connection and try again."
      setMessages((prev) => [
        ...prev,
        // R12: localOnly — this is app copy, not the coach speaking.
        { id: `error-${Date.now()}`, role: 'assistant', text, localOnly: true },
      ])
    } finally {
      setSending(false)
    }
  }, [input, messages, personaId, sending, getToken, refresh, newSinceTurnIndex])

  // QUEUE 339. The deliberate act that settles the read position. Settles EVERYTHING loaded,
  // not just the marked turn: an athlete who says "I have seen this" has seen the messages
  // under it too, and settling only the marked one would put the line straight back on the
  // next unattended readout already below it.
  const acknowledgeNew = useCallback(() => {
    const hi = lastTurnIndex(messages)
    setNewSinceTurnIndex(null)
    void writeAckedTurnIndex(hi)
    postAckedTurnIndex((turnIndex) => postReadState(() => getToken(), turnIndex), hi)
  }, [messages, getToken])

  async function handlePersonaSelect(id: PersonaId) {
    setPersonaId(id)
    setPersonaSheetOpen(false)
    try {
      await updateActivePersona(() => getToken(), id)
    } catch {
      // Non-fatal — local persona switch still works for this session
    }
  }

  return (
    // Bottom is intentionally excluded: this screen sits inside the tab
    // navigator, whose tab bar already reserves the bottom safe-area inset.
    // Applying it here too double-spaced the input bar above the tab bar.
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.bg }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          paddingHorizontal: 16,
          paddingVertical: 10,
          borderBottomWidth: 1,
          borderBottomColor: colors.line,
          backgroundColor: colors.bgElevated,
        }}
      >
        <Text style={{ fontSize: 18, fontWeight: '700', color: colors.ink }}>{currentPersona.label}</Text>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <TouchableOpacity
            onPress={() => handleSend("I'd like to give you some feedback.")}
            disabled={sending}
            hitSlop={8}
            style={{
              flexDirection: 'row', alignItems: 'center', gap: 4,
              borderWidth: 1, borderColor: colors.line, backgroundColor: colors.card,
              borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, opacity: sending ? 0.5 : 1,
            }}
          >
            <Ionicons name="chatbox-ellipses-outline" size={13} color={colors.accent} />
            <Text style={{ fontSize: 11, fontWeight: '700', color: colors.accent }}>Feedback</Text>
          </TouchableOpacity>
          {usageStatus && (
            <TouchableOpacity
              onPress={() => setShowUsagePct((v) => !v)}
              hitSlop={10}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}
            >
              {(showUsagePct || usageStatus.isBlocked) && (
                <Text
                  style={{
                    fontSize: 11,
                    fontWeight: '600',
                    color: usageStatus.isBlocked ? colors.danger : usageStatus.isWarning ? colors.warn : colors.ink2,
                  }}
                >
                  {usageStatus.isBlocked ? 'Limit reached' : `${usageStatus.pctUsed}%`}
                </Text>
              )}
              <View
                style={{
                  width: 7,
                  height: 7,
                  borderRadius: 4,
                  backgroundColor: usageStatus.isBlocked ? colors.danger : usageStatus.isWarning ? colors.warn : colors.good,
                }}
              />
            </TouchableOpacity>
          )}
          <TouchableOpacity onPress={() => setPersonaSheetOpen(true)} hitSlop={12}>
            <Ionicons name="ellipsis-horizontal" size={20} color={colors.ink2} />
          </TouchableOpacity>
        </View>
      </View>

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior="padding"
        // Offset = the distance from the screen top to the top of this view
        // (top safe-area inset + the custom header height ≈ 44). Deriving it
        // from the real inset keeps the input correctly placed above the
        // keyboard on every iPhone size instead of a one-device magic number.
        keyboardVerticalOffset={Platform.OS === 'ios' ? insets.top + 44 : 0}
      >
        <FlatList
          ref={listRef}
          data={invertedMessages}
          inverted
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ padding: 16, gap: 10 }}
          renderItem={({ item }) => (
            <View style={{ gap: 10 }}>
            {/* ── QUEUE 339 — THE LINE THAT SAYS "THIS ARRIVED WHILE YOU WERE AWAY" ──
                Above the message, not on it, so it reads as a place in the conversation
                rather than a property of one bubble — and so a run of unattended readouts
                gets ONE line rather than a badge on each. The inverted FlatList flips the
                list and each cell, so content inside a cell still draws top-to-bottom:
                putting the line first here is what puts it ABOVE the message on screen.
                TAPPING IT is the deliberate act that settles the position; nothing about
                merely having the app open settles it. */}
            {newSinceTurnIndex !== null && item.turnIndex === newSinceTurnIndex && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2 }}>
                <View style={{ flex: 1, height: 1, backgroundColor: '#1E4D3A' }} />
                <TouchableOpacity
                  onPress={acknowledgeNew}
                  accessibilityRole="button"
                  accessibilityLabel="New message — arrived while you were away. Tap to mark as read."
                  hitSlop={8}
                  style={{
                    backgroundColor: '#08190F', borderWidth: 1, borderColor: '#1E4D3A',
                    borderRadius: 20, paddingHorizontal: 12, paddingVertical: 3, flexShrink: 0,
                  }}
                >
                  <Text style={{ fontSize: 10.5, letterSpacing: 0.6, color: '#5FD9A0', fontWeight: '700' }}>
                    NEW — ARRIVED WHILE YOU WERE AWAY
                  </Text>
                </TouchableOpacity>
                <View style={{ flex: 1, height: 1, backgroundColor: '#1E4D3A' }} />
              </View>
            )}
            <View
              style={{
                alignSelf: item.role === 'user' ? 'flex-end' : 'flex-start',
                backgroundColor: item.role === 'user' ? colors.accent : colors.card,
                borderWidth: item.role === 'user' ? 0 : 1,
                borderColor: colors.line,
                borderRadius: 16,
                paddingHorizontal: 13,
                paddingVertical: 10,
                maxWidth: '82%',
              }}
            >
              {/* ops.queue 127: the coach writes **bold** in 104 of 188 replies and this
                  bubble printed the asterisks — it is the reply in App Store screenshot 01.
                  ONLY THE COACH'S SIDE GOES THROUGH THE PARSER. The athlete's own message is
                  drawn exactly as they typed it: if someone writes **maybe** to mean they are
                  unsure, that is their sentence and the app does not restyle it. */}
              {item.role === 'assistant' ? (
                <CoachText
                  text={item.text}
                  style={{ color: colors.ink, fontSize: 14, lineHeight: 20 }}
                />
              ) : (
                <Text style={{ color: '#08131F', fontSize: 14, lineHeight: 20 }}>
                  {item.text}
                </Text>
              )}
            </View>
            </View>
          )}
        />

        {sending && (
          <View style={{ paddingHorizontal: 16, paddingBottom: 4 }}>
            <ActivityIndicator size="small" color={colors.accent} />
          </View>
        )}

        {usageNotice !== null && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10,
            marginHorizontal: 12, marginBottom: 6, backgroundColor: 'rgba(245,166,35,0.10)',
            borderWidth: 1, borderColor: 'rgba(245,166,35,0.35)', borderRadius: 10,
            paddingHorizontal: 12, paddingVertical: 8 }}>
            <Text style={{ flex: 1, fontSize: 12.5, color: '#FBBF24' }}>
              You've used about {usageNotice}% of this month's fair-use allowance — it resets on the 1st.
            </Text>
            <Text onPress={() => { usageNoticeDismissed.current = true; setUsageNotice(null) }}
              style={{ fontSize: 14, color: '#FBBF24', paddingHorizontal: 4 }}>✕</Text>
          </View>
        )}

        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            padding: 12,
            borderTopWidth: 1,
            borderTopColor: colors.line,
            backgroundColor: colors.bgElevated,
          }}
        >
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder={`Message ${currentPersona.label}`}
            placeholderTextColor={colors.ink3}
            style={{
              flex: 1,
              borderWidth: 1,
              borderColor: colors.line,
              backgroundColor: colors.card,
              color: colors.ink,
              borderRadius: 20,
              paddingHorizontal: 14,
              paddingVertical: 10,
            }}
            multiline
          />
          {/*
            ops.tasks 139. Sits BEFORE the send button on purpose: the athlete speaks, reads
            what appeared, then reaches for send. The microphone cannot send — it only writes
            into the TextInput above.
          */}
          <MicButton
            disabled={sending}
            onStart={handleDictationStart}
            onTranscript={handleTranscript}
            onError={handleDictationError}
          />
          <TouchableOpacity
            onPress={() => handleSend()}
            disabled={sending || !input.trim()}
            accessibilityRole="button"
            accessibilityLabel="Send message"
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: colors.accent,
              alignItems: 'center',
              justifyContent: 'center',
              opacity: sending || !input.trim() ? 0.4 : 1,
            }}
          >
            <Ionicons name="arrow-up" size={16} color="#08131F" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <PersonaSheet
        visible={personaSheetOpen}
        activePersonaId={personaId}
        onSelect={handlePersonaSelect}
        onClose={() => setPersonaSheetOpen(false)}
      />
    </SafeAreaView>
  )
}