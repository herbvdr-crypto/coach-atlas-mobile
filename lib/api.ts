import Constants from 'expo-constants'
import type {
  AnthropicMessage,
  AthleteState,
  ChatRequest,
  KPIHistoryEntry,
  PersonaId,
  TrainingSession,
  UnitPreference,
} from './types'

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? ''

if (!API_URL) {
  console.warn('EXPO_PUBLIC_API_URL is not set — check your .env')
}

// Every call needs a fresh Clerk session token. Pass the getToken
// function from useAuth() rather than a stored token, since tokens
// are short-lived and Clerk handles refresh internally.
type TokenGetter = () => Promise<string | null>

// Error that keeps the HTTP status and the server's athlete-facing
// message, so callers can distinguish a deliberate block (usage limit,
// rate limit, subscription gate) from a real connectivity failure.
export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

// R12: RN fetch has no default timeout, so a stalled connection hung the chat spinner
// forever while the server (300s budget) finished and persisted a reply the athlete
// never saw. Abort just past the server's own ceiling: the client never gives up on a
// turn the server is still legitimately working on, but can no longer hang indefinitely.
const REQUEST_TIMEOUT_MS = 310_000

async function authedFetch(
  path: string,
  getToken: TokenGetter,
  init: RequestInit = {}
) {
  const token = await getToken()
  if (!token) throw new Error('Not authenticated')

  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  let res: Response
  try {
    res = await fetch(`${API_URL}${path}`, {
      ...init,
      signal: controller.signal,
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
        ...init.headers,
      },
    })
  } finally {
    clearTimeout(timeout)
  }

  if (!res.ok) {
    // Deliberate blocks (429 usage/rate limit, 402 subscription gate)
    // carry an athlete-facing message crafted server-side. Preserve it
    // and the status so screens can show the real reason instead of a
    // misleading "check your connection" (F10.5 / F9.2 parity).
    let message = ''
    try {
      const body = await res.json()
      message = body?.message || body?.error || ''
    } catch {
      message = await res.text().catch(() => '')
    }
    throw new ApiError(res.status, message || `${path} failed: ${res.status}`)
  }

  return res.json()
}

// GET /api/athlete/state — profile, kpis, races, sessions, concerns,
// and the last 40 turns of conversation history. This one call hydrates
// every tab, and is what makes cross-device chat continuity free —
// mobile and web read/write the same conversation_history rows.
export function fetchAthleteState(getToken: TokenGetter): Promise<AthleteState> {
  return authedFetch('/api/athlete/state', getToken)
}

// POST /api/chat — non-streaming. Waits for the full turn (including
// any server-side tool round-trips) and returns the raw Anthropic
// response shape, same as the web client consumes.
export function sendChatMessage(
  getToken: TokenGetter,
  messages: AnthropicMessage[],
  personaId: PersonaId
) {
  const body: ChatRequest = {
    messages,
    personaId,
    // RN's Hermes engine has full Intl support as of Expo SDK 53 — this
    // reflects the phone's actual current timezone, which matters for an
    // athlete training across timezones, not just their home one.
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  }
  return authedFetch('/api/chat', getToken, {
    method: 'POST',
    body: JSON.stringify(body),
  })
}

// POST /api/athlete — generic tool-persistence endpoint. Used here only
// for the manual persona switch (update_athlete_profile). Confirm
// activePersonaId is accepted by the updates schema server-side before
// relying on this — it wasn't visible in the TOOLS input_schema excerpt
// reviewed, only the more common profile fields were.
export function updateActivePersona(getToken: TokenGetter, personaId: PersonaId) {
  return authedFetch('/api/athlete', getToken, {
    method: 'POST',
    body: JSON.stringify({
      toolName: 'update_athlete_profile',
      toolInput: { updates: { active_persona_id: personaId } },
    }),
  })
}

// Persist the athlete's display-unit preference (metric/imperial). Storage stays
// metric; this only changes display + how the coach speaks.
export function updateUnitPreference(getToken: TokenGetter, unit: UnitPreference) {
  return authedFetch('/api/athlete', getToken, {
    method: 'POST',
    body: JSON.stringify({
      toolName: 'update_athlete_profile',
      toolInput: { updates: { unit_preference: unit } },
    }),
  })
}

// Submit athlete feedback for triage (coaching vs app). Returns the tool result
// including relay_this (the acknowledgement to show).
export function submitFeedback(getToken: TokenGetter, feedbackText: string) {
  return authedFetch('/api/athlete', getToken, {
    method: 'POST',
    body: JSON.stringify({
      toolName: 'submit_feedback',
      toolInput: { feedback_text: feedbackText },
    }),
  })
}
// GET /api/athlete/usage — returns only percentage-used and warning state,
// never raw dollar figures (deliberately, matching the web app's approach).
export function fetchUsageStatus(getToken: TokenGetter) {
  return authedFetch('/api/athlete/usage', getToken)
}

// POST /api/account/delete — permanently deletes the athlete's account and ALL
// their data (irreversible). Required in-app by App Store 5.1.1(v) + Google Play.
export function deleteAccount(getToken: TokenGetter) {
  return authedFetch('/api/account/delete', getToken, { method: 'POST' })
}

// GET /api/athlete/kpi-history?metric=&limit= — historical data points for a
// single KPI, newest-first. Used by the KPI trend view. `metric` must be one
// of the server's VALID_METRICS (snake_case column names).
export async function fetchKpiHistory(
  getToken: TokenGetter,
  metric: string,
  limit = 20,
): Promise<KPIHistoryEntry[]> {
  const data = await authedFetch(`/api/athlete/kpi-history?metric=${encodeURIComponent(metric)}&limit=${limit}`, getToken)
  return (data?.history ?? []) as KPIHistoryEntry[]
}

// GET /api/athlete/sessions?date_from=&date_to=&format=full — every session in
// a date range (not capped by the 50-row state window). Used by the calendar so
// a whole month renders even for dense training blocks.
export async function fetchSessionsRange(
  getToken: TokenGetter,
  dateFrom: string,
  dateTo: string,
): Promise<TrainingSession[]> {
  const data = await authedFetch(
    `/api/athlete/sessions?date_from=${dateFrom}&date_to=${dateTo}&format=full`,
    getToken,
  )
  return (data?.sessions ?? []) as TrainingSession[]
}

// GET /api/help — the athlete-facing help corpus (B9.b). The same topics the
// coach answers from in chat, rendered by the More -> Help screen.
export type HelpTopic = { id: string; title: string; body: string }

export async function fetchHelpTopics(getToken: TokenGetter): Promise<HelpTopic[]> {
  const data = await authedFetch('/api/help', getToken)
  return (data?.topics ?? []) as HelpTopic[]
}
// POST /api/athlete/push-token — register THIS install's Expo push token against the
// signed-in athlete, so the unattended-readout notification (ops.queue 299) has somewhere
// to go. Called on every launch once permission is held: tokens rotate on reinstall and
// on restore-from-backup, and a stale token is a notification delivered to nobody.
// The server upserts on the token, so repeat calls are free.
export function registerPushToken(
  getToken: TokenGetter,
  token: string,
  platform: string,
  appVersion: string | null = null,
) {
  return authedFetch('/api/athlete/push-token', getToken, {
    method: 'POST',
    body: JSON.stringify({ token, platform, appVersion }),
  })
}
