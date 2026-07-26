// Mirrors the relevant slice of the web app's lib/types.ts.
// Kept in sync by hand — mobile has no server code of its own,
// it only calls the existing Next.js API routes.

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

export type TargetPriority = 'primary' | 'build' | 'maintain' | 'protect'
export type TrendDirection = 'up' | 'down' | 'flat'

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
export interface KPITargetMetric {
  name: string
  current: string | null
  target: string | null
  unit: string | null
  trend: TrendDirection | null
  isMasterMetric: boolean
  note: string | null
}
export interface KPITargetCategory {
  id: string
  label: string
  priority: TargetPriority
  summary: string | null
  metrics: KPITargetMetric[]
}
export interface Guardrail {
  area: string
  description: string
}
export interface DecisionGate {
  name: string
  targetDate: string | null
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
}