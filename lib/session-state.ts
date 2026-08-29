// ── THE single place mobile decides what state a session is in ───────────────
//
// A mirror of the web app's lib/sessions/state.ts, predicate for predicate. Keep the
// two in step; when they disagree the web file wins, because it is the same function
// the coach's prompt and the server's compliance counting already use.
//
// Mobile had drifted into working this out per screen. The sessions list called a row
// done when `!isPlanned || completedAsPlanned !== null`; the four-week completion screen
// called it done when `!isPlanned` and dropped every skipped row entirely; the calendar
// printed "Done" for anything not planned, including a skip; the detail screen had a
// fourth rule again. So one row could show a green tick in the list, count as nothing
// at all in the gauges, and be described differently again by the coach — which is
// exactly the contradiction the web fix was written to end. Nothing on mobile computes
// status locally any more: every surface asks this file.
export type SessionState =
  | 'PLANNED'              // scheduled, not yet done, nothing else known
  | 'INTENT_TO_DO'         // athlete SAID they intend to do it — a memory, never a result
  | 'LIKELY_SKIP'          // athlete signalled they'll probably skip a FUTURE session
  | 'COMPLETED'            // done, as prescribed or close enough
  | 'PARTIAL'              // done, but measurably not as prescribed
  | 'UNPLANNED_ACTUAL'     // done, but nothing was planned — extra work, not a deviation
  | 'SKIPPED_DELIBERATE'   // athlete chose not to / asked for it to be skipped
  | 'SKIPPED_NO_SHOW'      // the day passed unfulfilled; reason not yet established
  | 'MOVED_AWAY'           // skipped here because it was moved; replacement exists
  | 'MOVED_IN'             // this row IS the replacement for a moved session
  | 'REST'                 // a prescribed rest day, not a session to chase
  | 'RACE_EVENT'           // the race itself — an EVENT, whose legs are the sessions
  | 'ARCHIVED'             // removed from view but recoverable; never shown or counted

/** What the server sends alongside a session so the client never has to decide. */
export type ServerDerivedState = {
  state: SessionState
  label: string
  reason: string
  needsResolution: boolean
  countsAsMissed: boolean
  countsAsDone: boolean
}

/**
 * Minimal shape needed to derive state. Accepts camelCase (what /api/athlete/state
 * returns) and snake_case (raw rows), plus either shape the server uses to hand its
 * own answer over: `displayState` from /api/athlete/state, or the flat
 * `state`/`stateLabel`/... fields from /api/athlete/sessions?format=full.
 */
export type StateInput = {
  discipline?: string | null
  date?: string | null
  is_planned?: boolean | null;      isPlanned?: boolean | null
  skipped?: boolean | null
  skip_intent?: boolean | null;     skipIntent?: boolean | null
  do_intent?: boolean | null;       doIntent?: boolean | null
  skip_outcome?: string | null;     skipOutcome?: string | null
  skip_reconciled?: boolean | null; skipReconciled?: boolean | null
  skip_reason?: string | null;      skipReason?: string | null
  was_planned?: boolean | null;     wasPlanned?: boolean | null
  completed_as_planned?: boolean | null; completedAsPlanned?: boolean | null
  rescheduled_to?: string | null;   rescheduledTo?: string | null
  rescheduled_from?: string | null; rescheduledFrom?: string | null
  archived_at?: string | null;      archivedAt?: string | null
  brick_id?: string | null;         brickId?: string | null
  brick_leg?: number | null;        brickLeg?: number | null
  link_type?: string | null;        linkType?: string | null
  displayState?: Partial<ServerDerivedState> | null
  state?: string | null
  stateLabel?: string | null
  stateReason?: string | null
  needsResolution?: boolean | null
  countsAsMissed?: boolean | null
  countsAsDone?: boolean | null
}

// ── HOW A SETTLED SKIP IS DESCRIBED ────────────────────────────────────────
// Byte-for-byte the web's coach-atlas/lib/sessions/skip-attribution.ts. It lives inline
// here for the same reason the classifier does: the two repositories cannot import from
// each other. test/the-phone-and-the-web-agree-on-session-state.test.mjs pins both strings.
const SETTLED_SKIP_NO_REASON_RECORDED =
  'Recorded as a skip while the athlete was in the conversation and settled at the time, ' +
  'but no reason was written down. Do not re-interrogate it, and do not assume they chose ' +
  'it — the record does not say. Watch the pattern, not the instance.'

/** A stated reason is quoted as a stated reason, not re-badged as a request. */
function settledSkipWithReason(why: string): string {
  return `Settled at the time; the reason on record is: ${why}`
}

function pick<T>(a: T | null | undefined, b: T | null | undefined): T | null {
  return (a ?? b ?? null) as T | null
}

export type DerivedState = {
  state: SessionState
  /** Short, athlete-facing label. One string, used by every surface. */
  label: string
  /** Why it is in this state — the thing the coach needs and never had. */
  reason: string
  /** True when this session still needs resolving with the athlete. */
  needsResolution: boolean
  /** True when it counts as prescribed work that did not happen. */
  countsAsMissed: boolean
  /** True when it counts as work actually done. */
  countsAsDone: boolean
}

/**
 * `todayISO` IS REQUIRED on both this and `sessionState`, matching the web.
 *
 * It was optional on both platforms, and on the WEB that produced a real defect: a planned
 * session from yesterday badged "Upcoming", because the past-planned branch below cannot
 * run without the date and an omitted argument returns a different answer rather than an
 * error. Mobile happened to pass it at every call site; that was luck, not a guarantee, and
 * this removes the trap on both sides.
 */
export function deriveSessionState(s: StateInput, todayISO: string): DerivedState {
  // A RACE IS AN EVENT, NOT A TRAINING SESSION.
  // Leg 0 of a race group is the event row: it carries the race, its plan and the whole
  // leg-by-leg result including transitions. The swim, bike and run legs beside it are the
  // actual sessions and are what weekly volume counts. Counting the event row as well
  // would double every race. Returning a state whose countsAsDone and countsAsMissed are
  // both false means every existing total excludes it without a special case at each site.
  const legNo = pick(s.brick_leg, s.brickLeg)
  const linkT = pick(s.link_type, s.linkType)
  if (linkT === 'race' && legNo === 0) return {
    state: 'RACE_EVENT', label: 'Race',
    reason: 'The race itself. Its legs are the sessions and carry the training load; this row is the event and the result. Never counted as a session in its own right, and never chased as missed.',
    needsResolution: false, countsAsMissed: false, countsAsDone: false,
  }
  const archivedAt = pick(s.archived_at, s.archivedAt)
  if (archivedAt) return {
    state: 'ARCHIVED', label: 'Archived',
    reason: 'Archived — hidden from all views and excluded from every count. Recoverable.',
    needsResolution: false, countsAsMissed: false, countsAsDone: false,
  }

  const isPlanned = pick(s.is_planned, s.isPlanned) ?? true
  const skipped   = s.skipped ?? false
  const skipIntent = pick(s.skip_intent, s.skipIntent) ?? false
  const doIntent   = pick(s.do_intent, s.doIntent) ?? false
  const outcome    = pick(s.skip_outcome, s.skipOutcome)
  const wasPlanned = pick(s.was_planned, s.wasPlanned)
  const cap        = pick(s.completed_as_planned, s.completedAsPlanned)
  const reschedTo  = pick(s.rescheduled_to, s.rescheduledTo)
  const reschedFrom = pick(s.rescheduled_from, s.rescheduledFrom)
  const date       = s.date ?? null

  if ((s.discipline ?? '').toLowerCase() === 'rest') return {
    state: 'REST', label: 'Rest day',
    reason: 'A prescribed rest day. Not a session, never chased as a miss.',
    needsResolution: false, countsAsMissed: false, countsAsDone: false,
  }

  // ── Not done ──────────────────────────────────────────────────
  if (skipped) {
    if (reschedTo) return {
      state: 'MOVED_AWAY', label: 'Moved',
      reason: 'Not done on this day because it was moved; the replacement session exists.',
      needsResolution: false, countsAsMissed: false, countsAsDone: false,
    }
    // 'declined' / 'substituted' = the athlete's own call. 'blocked' = outside their
    // control. Either way it is settled and does not need chasing — but they are very
    // different facts, and only now can the two be told apart.
    if (outcome === 'declined' || outcome === 'substituted') return {
      state: 'SKIPPED_DELIBERATE', label: 'Skipped',
      reason: outcome === 'substituted'
        ? 'Athlete did something else instead. Settled — but the prescribed stimulus was not delivered.'
        : 'Athlete was able to train and chose not to. Settled, and their call to make.',
      needsResolution: false, countsAsMissed: true, countsAsDone: false,
    }
    if (outcome === 'blocked') return {
      state: 'SKIPPED_DELIBERATE', label: 'Skipped',
      reason: 'Something outside the athlete\'s control prevented it. Explained; adapt around it.',
      needsResolution: false, countsAsMissed: true, countsAsDone: false,
    }
    // B2 (R2) — mirror of web state.ts: a skip recorded and settled while the athlete was
    // in the conversation carries skip_reconciled (and usually skip_reason) but never
    // skip_outcome; it is settled, never chased.
    //
    // QUEUE 98 / QUEUE 36, ported here by queue 289 on 29 Aug 2026. Both arms of this
    // ternary used to open "Athlete asked for this skip", including the arm reached when
    // there is NO reason and NO outcome on the row — 8 of 25 live skipped rows on
    // 23 Aug 2026. skip_reconciled means "this was entered and settled while the athlete
    // was in the conversation". It has never meant "the athlete asked for it", and reading
    // it that way is how Herb's 7 Aug swim — which he reported as a MISS — reached him on
    // his own phone as his own request, weeks after the web stopped saying it.
    // NOTHING ABOUT B2/R2 IS REVERSED: still SKIPPED_DELIBERATE, still needsResolution
    // false, still not chased. Only the invented attribution is gone.
    const reconciled = pick(s.skip_reconciled, s.skipReconciled) ?? false
    if (reconciled) {
      const why = pick(s.skip_reason, s.skipReason)
      return {
        state: 'SKIPPED_DELIBERATE', label: 'Skipped',
        reason: why ? settledSkipWithReason(why) : SETTLED_SKIP_NO_REASON_RECORDED,
        needsResolution: false, countsAsMissed: true, countsAsDone: false,
      }
    }
    return {
      state: 'SKIPPED_NO_SHOW', label: 'Skipped',
      reason: 'The day passed without this being done and the reason is NOT yet known. Unknown must not be read as chosen — ask.',
      needsResolution: true, countsAsMissed: true, countsAsDone: false,
    }
  }

  // ── Done ──────────────────────────────────────────────────────
  if (!isPlanned) {
    if (wasPlanned === true || reschedFrom) return {
      state: cap === false ? 'PARTIAL' : 'COMPLETED',
      label: cap === false ? 'Logged (modified)' : 'Logged',
      reason: cap === false
        ? 'Done, but measurably different from what was prescribed.'
        : 'Done as prescribed.',
      needsResolution: false, countsAsMissed: false, countsAsDone: true,
    }
    // Nothing was planned, so "did not complete as planned" is meaningless. Stamping
    // false here is what once made the coach report a deviation from a prescription
    // that never existed — and then invent a reason for it.
    return {
      state: 'UNPLANNED_ACTUAL', label: 'Logged (extra)',
      reason: 'Done, but not against a planned session — extra work, NOT a deviation. There was no prescription to deviate from.',
      needsResolution: false, countsAsMissed: false, countsAsDone: true,
    }
  }

  // ── Day passed, still planned ────────────────────
  // QUEUE 289, 29 Aug 2026. THIS BLOCK USED TO SIT BELOW THE THREE STILL-TO-COME BRANCHES,
  // and that single difference in ORDER is the whole drift between this file and the web's
  // lib/sessions/state.ts. Measured that day: a row past its date carrying do_intent,
  // skip_intent or rescheduled_from returned Missed on the laptop and "Upcoming",
  // "Likely skip" or "Upcoming (moved)" on the phone — countsAsMissed FALSE,
  // needsResolution FALSE. The phone told the athlete that work they did not do was still
  // ahead of them, and no gauge on the device counted it against them.
  //
  // The web's own words for why it outranks them, kept because the reasoning is the point:
  // saying is not doing (do_intent), a signalled likely skip is settled by the EXPLICIT
  // skip_intent path, and a moved-in replacement that never happened is still work that
  // never happened. Do not call this done — the old web code inferred "Logged" purely from
  // being past.
  if (todayISO && date && date < todayISO) {
    const said = doIntent
      ? ' The athlete SAID they intended to do it — ask what happened, without blame.'
      : skipIntent
        ? ' The athlete signalled a likely skip beforehand; confirm rather than assume.'
        : ''
    return {
      state: 'SKIPPED_NO_SHOW', label: 'Missed',
      reason: `Planned, its day has passed, and it was never completed or explained. Not done.${said}`,
      needsResolution: true, countsAsMissed: true, countsAsDone: false,
    }
  }

  // ── Still to come ─────────────────────────────────────────────
  if (reschedFrom) return {
    state: 'MOVED_IN', label: 'Upcoming (moved)',
    reason: 'This session is the replacement for one moved from another day.',
    needsResolution: false, countsAsMissed: false, countsAsDone: false,
  }
  if (skipIntent) return {
    state: 'LIKELY_SKIP', label: 'Likely skip',
    reason: 'Athlete signalled they will probably skip this. Reversible, NOT terminal — it stays planned until its day passes.',
    needsResolution: false, countsAsMissed: false, countsAsDone: false,
  }
  if (doIntent) return {
    state: 'INTENT_TO_DO', label: 'Upcoming',
    reason: 'Athlete SAID they intend to do this. A memory, not a result — never report it as done.',
    needsResolution: false, countsAsMissed: false, countsAsDone: false,
  }
  return {
    state: 'PLANNED', label: 'Upcoming',
    reason: 'Scheduled, not yet done.',
    needsResolution: false, countsAsMissed: false, countsAsDone: false,
  }
}

// ── What every mobile screen calls ──────────────────────────────────────────
// The server already ran deriveSessionState over the row and shipped the answer with
// it — as `displayState` from /api/athlete/state, and as flat state/stateLabel/... from
// /api/athlete/sessions?format=full. Where that answer is present we display it rather
// than re-deciding it, because a client that re-derives a value the server decided is a
// client that can disagree with the coach. Where it is absent (an older payload, a
// locally-constructed row) we derive it here from the same predicates, which is a
// fallback, not a second opinion.
export function sessionState(s: StateInput, todayISO: string): DerivedState {
  const server = serverDecided(s)
  return server ?? deriveSessionState(s, todayISO)
}

function serverDecided(s: StateInput): DerivedState | null {
  const flat = typeof s.state === 'string'
    ? { state: s.state, label: s.stateLabel, reason: s.stateReason,
        needsResolution: s.needsResolution, countsAsMissed: s.countsAsMissed,
        countsAsDone: s.countsAsDone }
    : null
  const d = s.displayState ?? flat
  // All three booleans are load-bearing — a half-populated object would silently make
  // real work uncountable, so anything short of the full answer falls through to the
  // local derivation instead of being trusted.
  if (!d || typeof d.state !== 'string' || typeof d.label !== 'string') return null
  if (typeof d.countsAsDone !== 'boolean' || typeof d.countsAsMissed !== 'boolean') return null
  return {
    state: d.state as SessionState,
    label: d.label,
    reason: typeof d.reason === 'string' ? d.reason : '',
    needsResolution: d.needsResolution === true,
    countsAsMissed: d.countsAsMissed,
    countsAsDone: d.countsAsDone,
  }
}

// DECISION #2 (binding): the athlete-facing badge collapses to Upcoming / Logged /
// Skipped (+ Race / Rest day / Archived / Moved). Mirror of the web athleteBadge —
// keep the two in sync. countsAsDone/countsAsMissed are the collapse keys.
export function athleteBadge(d: { state: string; label: string; countsAsDone: boolean; countsAsMissed: boolean }): string {
  if (d.state === 'RACE_EVENT') return 'Race'
  if (d.state === 'REST') return 'Rest day'
  if (d.state === 'ARCHIVED') return 'Archived'
  if (d.countsAsDone) return 'Logged'
  if (d.countsAsMissed) return 'Skipped'
  if (d.state === 'MOVED_AWAY') return 'Moved'
  return 'Upcoming'
}

/** The four ways a session can look on a screen. Mirrors the web's sessionStatus(). */
export type UiStatus = 'skipped' | 'completed' | 'missed' | 'scheduled'

// Keyed off the SAME derived object the row reads, not off the state name.
// SKIPPED_NO_SHOW covers two different situations that carry different labels — a row
// explicitly marked skipped whose reason was never recorded (label "Skipped"), and a
// planned day that simply passed (label "Missed") — so the state name alone would paint
// every settled skip as an unexplained miss.
export function sessionUiStatus(d: DerivedState): UiStatus {
  if (d.state === 'ARCHIVED' || d.state === 'MOVED_AWAY') return 'skipped'
  if (d.countsAsDone) return 'completed'
  if (d.countsAsMissed) return d.label === 'Missed' ? 'missed' : 'skipped'
  return 'scheduled'
}

/**
 * True while the session still lies ahead of the athlete: nothing has happened to it,
 * and nothing has taken it off the plan. Rest days and race events stay in view — they
 * are on the athlete's week even though neither is work to be counted.
 */
export function isStillToCome(d: DerivedState): boolean {
  if (d.state === 'ARCHIVED' || d.state === 'MOVED_AWAY') return false
  return !d.countsAsDone && !d.countsAsMissed
}

/** True once the session's outcome is settled history — done, missed, or moved away. */
export function hasHappened(d: DerivedState): boolean {
  if (d.state === 'ARCHIVED') return false
  return d.countsAsDone || d.countsAsMissed || d.state === 'MOVED_AWAY'
}

// The athlete's OWN calendar day, taken from the device clock. Deriving "today" from a
// UTC timestamp put early-morning sessions on the wrong side of Upcoming/Past for every
// athlete east of UTC, so every surface that needs today asks for it here.
export function localTodayISO(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
