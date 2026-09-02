// Mirrors the relevant slice of the web app's lib/types.ts.
// Kept in sync by hand — mobile has no server code of its own,
// it only calls the existing Next.js API routes.

import type { ServerDerivedState } from './session-state'

export type Discipline =
  | 'swim'
  | 'bike'
  | 'run'
  | 'brick'
  | 'strength'
  | 'rest'
  | 'other'

export type ConcernLevel = 'info' | 'warning' | 'critical'

export type PersonaId = 'rex' | 'sophia' | 'marcus' | 'kai'

// Display-unit preference. Storage is always metric; this only drives display.
export type UnitPreference = 'metric' | 'imperial'

export const PERSONAS: { id: PersonaId; label: string; blurb: string }[] = [
  { id: 'rex', label: 'Rex', blurb: 'Verdict-first, punchy, numbers as evidence' },
  { id: 'sophia', label: 'Sophia', blurb: 'Empathy-first, translates data into experience' },
  { id: 'marcus', label: 'Marcus', blurb: 'Data-first, mechanism, precise terminology' },
  { id: 'kai', label: 'Kai', blurb: 'Story-first, plain English, big-picture journey' },
]

export type SessionIntent =
  | 'recovery'
  | 'aerobic_endurance'
  | 'tempo_sweetspot'
  | 'threshold'
  | 'vo2max_anaerobic'
  | 'strength_endurance'
  | 'skill'
  | 'race_simulation'
  | 'brick'

// THE VOCABULARY THE SERVER ACTUALLY EMITS — the enums on set_athlete_targets, stored
// verbatim as JSONB and returned unchanged. Mobile had invented its own shorter words
// ('primary', 'up'/'down'/'flat'), so there was no value the server could send that
// mobile understood: every real trend fell through to the red down arrow and the
// athlete's primary focus was badged "Maintain".
export type TargetPriority = 'primary_focus' | 'build' | 'maintain' | 'protect'
export type TrendDirection = 'improving' | 'declining' | 'stable' | 'new' | 'watch'

export interface GeoLocation {
  name: string
  lat: number
  lng: number
  timezone: string
  elevationM: number | null
}

export interface TravelWindow extends GeoLocation {
  startDate: string
  endDate: string
}

export interface AthleteProfile {
  id: string
  userId: string
  name: string | null
  age: number | null
  weightKg: number | null
  experienceLevel: string | null
  primaryGoal: string | null
  weeklyHoursAvailable: number | null
  trainingPhase: string | null
  constraints: string | null
  injuryHistory: string | null
  currentNiggles: string | null
  disciplinesToFocus: string[]
  activePersonaId: PersonaId
  coachingNotes: string | null
  equipment: Record<string, unknown>
  baseLocation: GeoLocation | null
  travelWindows: TravelWindow[]
  unitPreference: UnitPreference // display units; storage is always metric
  createdAt: string
  updatedAt: string
}

// ── Coaching directives (distilled from athlete feedback) ─────
export type CoachingDirectiveStatus = 'active' | 'conflicted' | 'archived'
export interface CoachingDirective {
  id: string
  userId: string
  directive: string
  sourceText: string
  status: CoachingDirectiveStatus
  conflictReason: string | null
  createdAt: string
  updatedAt: string
}

export interface Race {
  id: string
  name: string
  date: string
  distance: string
  priority: 'A' | 'B' | 'C'
  location: string | null
  status: string
  result: Record<string, unknown> | null
}

export interface AthleteKPIs {
  id: string
  userId: string
  swimCssPer100m: string | null
  bikeFtpWatts: number | null
  bikeFtpWkg: number | null
  runThresholdPace: string | null
  runLthr?: number | null
  bikeLthr?: number | null
  vo2maxEstimate: number | null
  hrvBaseline: number | null
  rhrBpm: number | null
  updatedAt: string
}

export interface TrainingSession {
  id: string
  userId: string
  date: string
  title: string | null
  discipline: Discipline
  isPlanned: boolean
  // Set 6 lifecycle: deliberately-not-done state (stays planned, never completed)
  skipped?: boolean
  // Set 24: reversible intent-to-skip a future session (stays planned; amber).
  skipIntent?: boolean
  // The rest of the lifecycle. /api/athlete/state selects the whole row and camel-cases
  // it, so these were always in the payload — leaving them off the type is how mobile
  // ended up deriving a session's state from the three flags it happened to know about.
  // Without skipOutcome a settled skip is indistinguishable from an unexplained no-show;
  // without rescheduledTo a session that was moved reads as one that was missed.
  doIntent?: boolean | null
  skipOutcome?: string | null
  rescheduledTo?: string | null
  rescheduledFrom?: string | null
  archivedAt?: string | null
  brickId?: string | null
  brickLeg?: number | null
  linkType?: string | null
  // The server's own answer for this row, shipped beside the raw booleans so that no
  // client re-decides what the coach has already been told (D14). /api/athlete/state
  // nests it here; /api/athlete/sessions?format=full sends the same six values flat as
  // state/stateLabel/stateReason/... — lib/session-state.ts reads either shape.
  displayState?: ServerDerivedState | null
  wasPlanned: boolean | null
  completedAsPlanned: boolean | null
  durationMinutes: number | null
  distanceKm: number | null
  rpe: number | null
  hrvMorning: number | null
  sleepHours: number | null
  notes: string | null
  keyMetrics: Record<string, string | number>
  source: string
  rawFitData: Record<string, unknown> | null
  sessionType?: SessionIntent | null
  // Plan / agent fields — returned by /api/athlete/state (selects *).
  phase?: string | null
  structure?: string | null      // step-by-step workout in parser grammar
  coachingNote?: string | null
  targets?: Record<string, unknown> | null // resolved numeric targets
  createdAt: string
  updatedAt: string
}

// ── KPI history (trend data points) ───────────────────────────
export interface KPIHistoryEntry {
  id: string
  userId: string
  metricName: string
  metricValue: string
  source: string
  recordedAt: string
}

// ── Personal Targets (nested structure) ───────────────────────
// FIELD NAMES FROM THE ACTUAL STORED SHAPE, not from what this file wished were there.
// These objects are written verbatim by the set_athlete_targets tool and read back as
// raw JSONB — the server does not camel-case the inner keys — so the tool schema is the
// contract: a master metric is `is_master_metric` and a gate's date is `target_date`.
// Reading the camelCase spelling returned undefined for every athlete on record, which
// is why the ★ never appeared on mobile and no decision gate ever showed its date. Both
// spellings are declared so a payload that ever does arrive camel-cased still renders.
export interface KPITargetMetric {
  name: string
  current: string | null
  target: string | null
  unit: string | null
  // Stored as written; TrendDirection lists what the server can emit today, but this is
  // an unvalidated JSONB value and the display must survive a word it has never seen.
  trend: string | null
  is_master_metric?: boolean
  isMasterMetric?: boolean
  note: string | null
}
export interface KPITargetCategory {
  id: string
  label: string
  // See TargetPriority for the values the server emits; widened for the same reason.
  priority: string
  summary: string | null
  metrics: KPITargetMetric[]
}
export interface Guardrail {
  area: string
  description: string
}
export interface DecisionGate {
  name: string
  target_date?: string | null
  targetDate?: string | null
  description: string
}
export interface KPITargets {
  id: string
  userId: string
  categories: KPITargetCategory[]
  guardrails: Guardrail[]
  decisionGates: DecisionGate[]
  updatedAt: string
}

export interface AthleteConcern {
  id: string
  userId: string
  level: ConcernLevel
  category: string
  message: string
  dataPointsCited: string[]
  recommendedAction: string | null
  seekMedicalAdvice: boolean
  isResolved: boolean
  resolvedAt: string | null
  createdAt: string
}

export interface DailyReadiness {
  id: string
  userId: string
  date: string
  hrv: number | null
  rhr: number | null
  sleepHours: number | null
  bodyBattery: number | null
  subjectiveScore: number | null
  notes: string | null
  createdAt: string
}

export interface ConversationTurn {
  id: string
  userId: string
  role: 'user' | 'assistant'
  content: string
  // Null for turns saved before persona_id was added, or for turns this
  // client doesn't have a persona context for. Fall back to the currently
  // active persona when rendering rather than assuming a value.
  personaId: PersonaId | null
  turnIndex: number
  createdAt: string
  // QUEUE 329 — WHO WROTE THIS TURN, ANSWERED BY THE SERVER, NOT GUESSED HERE.
  // lib/db.ts turnAuthor() sets this on every row it returns: 'coach' for an assistant
  // turn, 'app' for one the server wrote under the athlete's role (a FIT upload, the
  // upload roster, a plan write, a [SYSTEM: …] primer), 'athlete' for real speech.
  // Optional because a cached state payload from an older server will not carry it —
  // lib/machine-turns.ts falls back to reading the text when it is absent.
  // QUEUE 339 — DID THE COACH SPEAK WITHOUT BEING SPOKEN TO. Set by the server
  // (coach-atlas lib/db.markUnpromptedTurns) on every history row: true when the turn
  // immediately before this coach turn was not the athlete's, which is what an unattended
  // intervals.icu readout looks like and what an ordinary reply never does. The phone
  // CARRIES it and never recomputes it — the oldest turn in this window has no predecessor
  // loaded here, so the phone cannot answer the question at all.
  display?: { authoredBy?: 'athlete' | 'coach' | 'app' | null; unprompted?: boolean } | null
}

// Anthropic message format — passed through to /api/chat as-is
export interface AnthropicContentBlock {
  type: string
  id?: string
  name?: string
  input?: unknown
  tool_use_id?: string
  content?: string
  text?: string
}

export interface AnthropicMessage {
  role: 'user' | 'assistant'
  content: string | AnthropicContentBlock[]
}

export interface ChatRequest {
  messages: AnthropicMessage[]
  personaId: PersonaId
  timezone?: string // IANA zone, e.g. 'Europe/Paris' — captured client-side per request
}

// Response shape from GET /api/athlete/state
export interface AthleteState {
  profile: AthleteProfile | null
  kpis: AthleteKPIs | null
  races: Race[]
  sessions: TrainingSession[]
  targets: KPITargets | null
  concerns: AthleteConcern[]
  history: ConversationTurn[]
  summaries: unknown[]
  recentReadiness: DailyReadiness[]
  activeDirectives?: CoachingDirective[]     // athlete-feedback rules the coach follows
  conflictedDirectives?: CoachingDirective[] // feedback that conflicts with doctrine (shown in Flags)
  // QUEUE 349 HALF 2 / QUEUE 339. The athlete's SHARED read position, from
  // public.conversation_read_state, riding along on the call this app already makes on
  // mount so the unread marker is decided in the SAME round trip as the transcript it
  // marks. Absent (or null) means the athlete has never had a position stored — which is
  // not the same as zero, and must never be read as zero. Optional because an older
  // server, or a cached payload, will not carry it.
  readState?: { lastReadTurnIndex: number; lastReadFrom: string | null; updatedAt: string } | null
}