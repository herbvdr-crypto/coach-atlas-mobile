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

// POST /api/athlete/read-state — QUEUE 349 HALF 2 / QUEUE 339. Settle the athlete's read
// position at `turnIndex` for EVERY device, not just this one. The server refuses a
// backwards move in SQL (lib/db.recordConversationRead), so a phone that has been out of
// signal all afternoon cannot un-read what the laptop settled; the worst a stale writer
// does is nothing. `from` is recorded so a support question about a missing marker can be
// answered without guessing which device moved it.
//
// The caller FIRES THIS AND IGNORES THE OUTCOME — see lib/read-position-store.ts. It runs
// on a tap and on send, where the athlete is waiting on something else, and the device's
// own copy has already answered.
export function postReadState(getToken: TokenGetter, turnIndex: number) {
  return authedFetch('/api/athlete/read-state', getToken, {
    method: 'POST',
    body: JSON.stringify({ turnIndex, from: 'mobile' }),
  })
}

// GET /api/help — the athlete-facing help corpus (B9.b). The same topics the
// coach answers from in chat, rendered by the More -> Help screen.
export type HelpTopic = { id: string; title: string; body: string }

export async function fetchHelpTopics(getToken: TokenGetter): Promise<HelpTopic[]> {
  const data = await authedFetch('/api/help', getToken)
  return (data?.topics ?? []) as HelpTopic[]
}
// THERE IS NO PUSH-TOKEN CLIENT HERE ANY MORE - ops.tasks 406.
//
// registerPushToken posted this install's Expo token to the server. It lost its caller on
// 31 Aug when ops.queue 360 deleted lib/use-readout-push.ts and uninstalled expo-notifications
// - that package's config plugin writes the aps-environment entitlement which the provisioning
// profile in use does not carry, so the iOS build would not sign. From then on the ONLY
// reference to the function in this whole repo was the test insisting it existed, which is a
// fixture keeping a corpse warm rather than coverage.
//
// The server end is switched off to match: while READOUT_PUSH_ENABLED is unset it answers 503
// before it reads its own request body. Restoring this is a few lines and the order to do it
// in is coach-atlas/docs/runbooks/push-is-off-and-the-server-knows.md.
//
// THE DECISIONS WERE NEVER DELETED - when to ask, and where a tap goes - and are still
// executed by the suite in lib/push-registration.ts. Only the wire is gone.
