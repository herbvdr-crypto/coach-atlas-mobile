/**
 * THE PHONE AND THE WEB DISAGREE ABOUT WHETHER A SESSION HAPPENED. ops.queue 289.
 *
 * -- WHAT WAS MEASURED, 29 AUGUST 2026 -----------------------------------------------------
 * queue 289 says the drift between coach-atlas-mobile/lib/session-state.ts (untouched since
 * 3 August) and coach-atlas/lib/sessions/state.ts (last moved 25 August) is "measured in
 * DIRECTION, not yet in output - nobody has diffed what a device shows against what the web
 * shows for the same account." This run diffed the two deriveSessionState bodies line for
 * line. They disagree in TWO places, and both change what an athlete is told:
 *
 *   1. BRANCH ORDER. On the web the "planned, its day has passed, never completed or
 *      explained" branch sits ABOVE the three still-to-come branches, and the web file says
 *      why in its own words: it "deliberately outranks the stated-intent branches below ...
 *      saying is not doing". On the phone that branch sits BELOW them. So a session that is
 *      past its date AND carries do_intent, skip_intent or rescheduled_from returns
 *      "Missed" on the laptop and "Upcoming", "Likely skip" or "Upcoming (moved)" on the
 *      phone - with countsAsMissed FALSE and needsResolution FALSE. The phone tells the
 *      athlete that work they did not do is still ahead of them.
 *
 *   2. THE SETTLED-SKIP ATTRIBUTION. queue 98 / queue 36 removed the invented phrase
 *      "Athlete asked for this skip" from the web, because skip_reconciled has never meant
 *      the athlete asked for it - 8 of 25 live skipped rows on 23 Aug 2026 carried neither
 *      reason nor outcome. The phone still prints the invented attribution. Herb's 7 August
 *      swim, which he reported as a MISS, reads on his own phone as his own request.
 *
 * -- WHY THIS SUITE EXISTS RATHER THAN AN IMPORT -------------------------------------------
 * coach-atlas and coach-atlas-mobile are separate git repositories: no import and no test
 * can span them, so bytes cannot be compared. BEHAVIOUR is pinned instead, exactly as
 * test/coach-writes-bold.test.mjs pins the duplicated markup parser. The cases below are the
 * web classifier's answers, written out as literals. If either copy drifts, its own suite
 * goes red on its own machine.
 *
 * THE FILE'S OWN CONTRACT SETTLES ANY ARGUMENT ABOUT WHICH WAY TO PORT. Line 3 of
 * lib/session-state.ts: "when they disagree the web file wins, because it is the same
 * function the coach's prompt and the server's compliance counting already use."
 *
 * -- WHAT IT CAN AND CANNOT PROVE ----------------------------------------------------------
 * CAN: that this repository's classifier returns the web's answer for the divergent inputs,
 * by RUNNING it. CANNOT: that a device build ships this file, or that a given athlete's row
 * looks like these fixtures. queue 289's device-vs-web diff on a real account still needs
 * Herb's machine and a phone; this closes the half that does not.
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deriveSessionState, sessionState } from '../lib/session-state.ts'

const TODAY = '2026-08-29'
const YESTERDAY = '2026-08-28'
const TOMORROW = '2026-08-30'

/** A plain planned session on `date`, plus whatever the case under test adds. */
const planned = (date, extra = {}) => ({
  discipline: 'swim', date, is_planned: true, skipped: false, ...extra,
})

// -- 1. THE DAY HAS PASSED AND IT OUTRANKS WHAT THE ATHLETE SAID ---------------------------
// Three cases, one rule: past its date and never completed is MISSED, whatever intent or
// reschedule marker the row also carries. These are the three the phone got wrong.

test('past-dated + do_intent is Missed, not Upcoming - saying is not doing', () => {
  const d = deriveSessionState(planned(YESTERDAY, { do_intent: true }), TODAY)
  assert.equal(d.state, 'SKIPPED_NO_SHOW')
  assert.equal(d.label, 'Missed')
  assert.equal(d.countsAsMissed, true)
  assert.equal(d.countsAsDone, false)
  assert.equal(d.needsResolution, true)
  // The web does not merely reclassify it - it hands the coach the thing to ask about.
  assert.match(d.reason, /SAID they intended to do it/)
  assert.match(d.reason, /without blame/)
})

test('past-dated + skip_intent is Missed, and the coach is told to confirm not assume', () => {
  const d = deriveSessionState(planned(YESTERDAY, { skip_intent: true }), TODAY)
  assert.equal(d.state, 'SKIPPED_NO_SHOW')
  assert.equal(d.label, 'Missed')
  assert.equal(d.countsAsMissed, true)
  assert.equal(d.needsResolution, true)
  assert.match(d.reason, /signalled a likely skip beforehand/)
  assert.match(d.reason, /confirm rather than assume/)
})

test('past-dated replacement session is Missed - moved work that never happened is still open', () => {
  const d = deriveSessionState(planned(YESTERDAY, { rescheduled_from: '2026-08-26' }), TODAY)
  assert.equal(d.state, 'SKIPPED_NO_SHOW')
  assert.equal(d.label, 'Missed')
  assert.equal(d.countsAsMissed, true)
  assert.equal(d.needsResolution, true)
})

test('the camelCase payload shape reaches the same branch as the snake_case one', () => {
  const snake = deriveSessionState(planned(YESTERDAY, { do_intent: true }), TODAY)
  const camel = deriveSessionState(
    { discipline: 'swim', date: YESTERDAY, isPlanned: true, skipped: false, doIntent: true },
    TODAY,
  )
  assert.deepEqual(camel, snake)
})

// -- 2. THE SETTLED SKIP IS NOT RE-BADGED AS A REQUEST -------------------------------------
// queue 98 / queue 36. Nothing about B2/R2 is reversed: still SKIPPED_DELIBERATE, still
// never chased. Only the attribution the record cannot support is gone.

const RECONCILED = { is_planned: true, skipped: true, skip_reconciled: true }

test('a settled skip WITH a reason quotes the reason and claims nothing about who asked', () => {
  const d = deriveSessionState(
    { discipline: 'swim', date: YESTERDAY, ...RECONCILED, skip_reason: 'shoulder was sore' },
    TODAY,
  )
  assert.equal(d.state, 'SKIPPED_DELIBERATE')
  assert.equal(d.label, 'Skipped')
  assert.equal(d.needsResolution, false)
  assert.equal(d.countsAsMissed, true)
  assert.equal(d.reason, 'Settled at the time; the reason on record is: shoulder was sore')
  assert.doesNotMatch(d.reason, /asked for this skip/i)
})

test('a settled skip with NO reason says the record does not say, and does not invent one', () => {
  const d = deriveSessionState(
    { discipline: 'swim', date: YESTERDAY, ...RECONCILED },
    TODAY,
  )
  assert.equal(d.state, 'SKIPPED_DELIBERATE')
  assert.equal(d.needsResolution, false)
  assert.equal(
    d.reason,
    'Recorded as a skip while the athlete was in the conversation and settled at the time, ' +
    'but no reason was written down. Do not re-interrogate it, and do not assume they chose ' +
    'it — the record does not say. Watch the pattern, not the instance.',
  )
  assert.doesNotMatch(d.reason, /asked for this skip/i)
})

test('no branch anywhere in the classifier still invents the request', () => {
  // A sweep rather than a spot check: the phrase must not be reachable at all.
  const rows = [
    { ...RECONCILED, date: YESTERDAY },
    { ...RECONCILED, date: YESTERDAY, skip_reason: 'travelling' },
    { ...RECONCILED, date: TOMORROW },
    { is_planned: true, skipped: true, date: YESTERDAY },
    { is_planned: true, skipped: true, date: YESTERDAY, skip_outcome: 'athlete_choice' },
  ]
  for (const r of rows) {
    const d = deriveSessionState(r, TODAY)
    assert.doesNotMatch(d.reason, /athlete asked for this skip/i, JSON.stringify(r))
  }
})

// -- 3. WHAT MUST NOT MOVE ----------------------------------------------------------------
// The reorder is the fix; anything it could have broken is pinned here. Every one of these
// passes BEFORE the fix too - that is the point of them.

test('a FUTURE session still honours the stated intent', () => {
  assert.equal(deriveSessionState(planned(TOMORROW, { do_intent: true }), TODAY).state, 'INTENT_TO_DO')
  assert.equal(deriveSessionState(planned(TOMORROW, { skip_intent: true }), TODAY).state, 'LIKELY_SKIP')
  assert.equal(deriveSessionState(planned(TOMORROW, { rescheduled_from: '2026-08-26' }), TODAY).state, 'MOVED_IN')
})

test('todays session is still to come, not missed', () => {
  assert.equal(deriveSessionState(planned(TODAY), TODAY).state, 'PLANNED')
  assert.equal(deriveSessionState(planned(TODAY, { do_intent: true }), TODAY).state, 'INTENT_TO_DO')
})

test('a plain past-dated planned session was already Missed and still is', () => {
  const d = deriveSessionState(planned(YESTERDAY), TODAY)
  assert.equal(d.state, 'SKIPPED_NO_SHOW')
  assert.match(d.reason, /^Planned, its day has passed, and it was never completed or explained\. Not done\./)
})

test('a past-dated session that was DONE is not dragged into Missed by the reorder', () => {
  const done = deriveSessionState(
    { date: YESTERDAY, is_planned: false, skipped: false, was_planned: true, completed_as_planned: true, do_intent: true },
    TODAY,
  )
  assert.equal(done.state, 'COMPLETED')
  assert.equal(done.countsAsDone, true)
  assert.equal(done.countsAsMissed, false)
})

test('rest, race and archived rows are never chased, past-dated or not', () => {
  assert.equal(deriveSessionState({ date: YESTERDAY, discipline: 'rest', is_planned: true, do_intent: true }, TODAY).countsAsMissed, false)
  assert.equal(deriveSessionState({ date: YESTERDAY, link_type: 'race', brick_leg: 0, is_planned: true }, TODAY).state, 'RACE_EVENT')
  assert.equal(deriveSessionState({ date: YESTERDAY, archived_at: '2026-08-27', is_planned: true, do_intent: true }, TODAY).state, 'ARCHIVED')
})

test('the servers answer still wins over anything derived here', () => {
  // A client that re-decides a value the server decided is a client that can contradict
  // the coach. The reorder must not reach past the server-decided short circuit.
  const d = sessionState(
    {
      date: YESTERDAY, is_planned: true, do_intent: true,
      displayState: {
        state: 'PLANNED', label: 'Upcoming', reason: 'Scheduled, not yet done.',
        needsResolution: false, countsAsMissed: false, countsAsDone: false,
      },
    },
    TODAY,
  )
  assert.equal(d.state, 'PLANNED')
  assert.equal(d.label, 'Upcoming')
})

test('an empty todayISO cannot manufacture a Missed', () => {
  // The web guards the branch with todayISO && ... Without the guard a row is compared
  // against the empty string, which is a silent no-op today but a trap the web already shut.
  const d = deriveSessionState(planned(YESTERDAY, { do_intent: true }), '')
  assert.notEqual(d.state, 'SKIPPED_NO_SHOW')
})
