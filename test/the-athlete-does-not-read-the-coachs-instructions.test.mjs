/**
 * THE ATHLETE IS READING THE COACH'S INSTRUCTIONS. ops.queue 329.
 *
 * ── WHAT HERB SAW, 30 Aug 2026 ────────────────────────────────────────────────────────────
 * The entire injected context for his 27 August ride — the analytics payload, the orders
 * about which findings to suppress ("do NOT raise these as findings"), and the coach being
 * chased for overdue work — rendered in HIS OWN blue bubble as though he had typed it.
 *
 * Measured in production, project oovhoenbglifxgiiajsc, 30 Aug 2026, role='user':
 *   12 turns · 2 athletes · 18–27 Aug · largest 20,628 characters
 * every one of them opening "[UPLOADS ON RECORD IN THIS CONVERSATION".
 *
 * ── THE MECHANISM, AND WHY THIS FILE CHANGED ──────────────────────────────────────────────
 * lib/machine-turns.ts held EIGHT prefixes and asked whether the text STARTED WITH one. The
 * web client held five, inline. The server held eleven. Three lists, three answers, one
 * conversation. Then app/api/fit/upload/route.ts started PREPENDING the upload roster in
 * front of the block, the marker stopped being at character 0, and `startsWith` said the
 * athlete wrote it. That is the second time a new prepender did exactly this — queue 23 did
 * it on 7 August by prepending the assessment framing.
 *
 * So the client stopped guessing. The server has answered this on every history row since
 * D14, as `display.authoredBy`, and both clients were throwing it away. isMachineTurn now
 * takes the WHOLE ROW and reads that verdict.
 *
 * ── WHY THE FALLBACK STILL EXISTS AND IS STILL TESTED ─────────────────────────────────────
 * A row can reach this client without `display` — an older cached state payload, or a turn
 * the app appended locally this session. The fallback is the SAME question the server asks,
 * not a smaller one: a marker at the head of ANY LINE. Test it as a property, not as a list
 * of the prependers we happen to know about, because the ones that caused both incidents
 * were prependers nobody had thought of yet.
 *
 * ── WHAT THIS CAN AND CANNOT PROVE ────────────────────────────────────────────────────────
 * The classifier is RUN, so the rule is proved by execution. The WIRING check reads the text
 * of app/(tabs)/chat.tsx because nothing here can mount a screen — it is written to fail
 * both if the filter stops calling isMachineTurn and if it goes back to passing t.content
 * instead of the row, which is the specific regression that would silently restore the bug.
 *
 * Run: npm test
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { isMachineTurn, MACHINE_TURN_MARKERS } from '../lib/machine-turns.ts'

// The roster block, shortened but shaped exactly as upload-sitting.ts emits it: it opens the
// string, and everything the classifier used to look for now sits thousands of characters in.
const ROSTER =
  '\n[UPLOADS ON RECORD IN THIS CONVERSATION — compiled at 2026-08-27T15:03:24Z, the moment ' +
  'the last upload on the list below was handed over.]\n' +
  '1. ride, 18 Aug — 3 replies of yours since, 1 carrying its numbers\n' +
  '2. run, 24 Aug — 1 reply of yours since, 1 carrying its numbers\n'

const FRAMING =
  '[COACHING CONTEXT FOR THIS UPLOAD — ASSESSMENT MODE. This athlete has no active plan.\n' +
  'Flags deliberately suppressed for this session\'s intent: decoupling_halves_not_comparable ' +
  '— do NOT raise these as findings.]'

test('the row Herb read is the machine, not the athlete', () => {
  const herbsTurn = ROSTER + FRAMING
  // The verdict the server sends is the one that decides it.
  assert.equal(isMachineTurn({ content: herbsTurn, display: { authoredBy: 'app' } }), true)
  // And with no verdict at all, the fallback must reach the same answer on its own.
  assert.equal(isMachineTurn({ content: herbsTurn }), true)
})

test('the server verdict is trusted over the text, in both directions', () => {
  // Nothing in this string matches any marker, but the server says the app wrote it.
  assert.equal(isMachineTurn({ content: 'no marker anywhere', display: { authoredBy: 'app' } }), true)
  // And a real athlete message that happens to open with a bracket is NOT swallowed.
  assert.equal(isMachineTurn({ content: '[SYSTEMS] check', display: { authoredBy: 'athlete' } }), false)
  assert.equal(isMachineTurn({ content: 'Nice ride.', display: { authoredBy: 'coach' } }), false)
})

test('POSITION-INDEPENDENCE: a marker at the head of any line is enough', () => {
  // Stated as a property over every marker, against a prepender this file has never seen.
  // A list of known prependers is what had a hole in it, twice.
  const unknownPrepender =
    'Some future block nobody has written yet.\nWith a second line.\n\n'
  for (const marker of MACHINE_TURN_MARKERS) {
    assert.equal(
      isMachineTurn({ content: unknownPrepender + marker + ' …payload…' }),
      true,
      `${marker} was not recognised once something was prepended in front of it`,
    )
    assert.equal(isMachineTurn({ content: marker + ' …payload…' }), true, `${marker} alone`)
  }
})

test("the marker list covers the writers that reached production", () => {
  // '[UPLOADS ON RECORD' is the one that was missing on 30 Aug; the other two were found the
  // same day by the web suite the moment it started calling the real composers.
  for (const required of [
    '[UPLOADS ON RECORD',
    '[THE PROMISED ACTION WAS NOT TAKEN ON THAT TURN',
    '[THE REQUESTED CHANGE WAS NOT MADE ON THAT TURN',
  ]) {
    assert.ok(MACHINE_TURN_MARKERS.includes(required), `${required} is missing from the fallback`)
  }
})

test('nothing the athlete actually typed is swallowed', () => {
  for (const said of [
    'remember I hate turbo sessions',
    'wheres the analysis?',
    'I did a [hard] session yesterday',
    'my watch said 214W but the file says 209 — which is right?',
    'here is the link https://example.com/ride/12345 [see splits]',
    '',
  ]) {
    assert.equal(isMachineTurn({ content: said }), false, `swallowed: ${said}`)
  }
})

test('a bare string still works, for callers that have no row', () => {
  assert.equal(isMachineTurn('[FIT FILE UPLOADED — ANALYSIS OWED] ride'), true)
  assert.equal(isMachineTurn('just did an easy 40 minutes'), false)
  assert.equal(isMachineTurn(null), false)
  assert.equal(isMachineTurn(undefined), false)
})

test('WIRING: the chat screen passes the ROW, not just the text', () => {
  // The weakest check here, and it says so. It exists because the regression that would
  // restore the bug is invisible to every check above: isMachineTurn(t.content) still
  // compiles, still runs, and silently drops back to guessing from the text.
  const chat = readFileSync(new URL('../app/(tabs)/chat.tsx', import.meta.url), 'utf8')
  assert.ok(/isMachineTurn\(t\)/.test(chat), 'chat.tsx no longer passes the whole row to isMachineTurn')
  assert.ok(!/isMachineTurn\(t\.content\)/.test(chat), 'chat.tsx went back to passing only the text')
})
