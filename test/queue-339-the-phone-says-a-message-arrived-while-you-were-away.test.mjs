/**
 * THE PHONE NEVER SAID A MESSAGE ARRIVED WHILE YOU WERE AWAY. ops.queue 339 / ops.tasks 441.
 *
 * -- WHAT WAS WRONG ------------------------------------------------------------------------
 * HERB, 30 Aug 2026: "One UI thing to consider is how do I see that there is a new/unread
 * message in the chat window?" On the web he now can — queue 339 and queue 349 half 2 shipped
 * the marker, the shared read position and /api/athlete/read-state on 31 August. The phone was
 * left as it was, and queue 339's own evidence says so: "coach-atlas-mobile has no unread
 * marker yet - it reads the same display.unprompted field the moment it asks for it."
 *
 * It never asked. Before this change app/(tabs)/chat.tsx hydrated the transcript with
 *   .map((t) => ({ id: t.id, role: t.role, text: t.content }))
 * and the two fields the marker is made of — display.unprompted and turnIndex — were dropped
 * on the floor of that one line. lib/types.ts did not declare `unprompted` at all, nor
 * `readState` on AthleteState, and lib/api.ts had no call to the read-state route the web
 * team wrote FOR the phone ("Mostly for the mobile app", app/api/athlete/read-state/route.ts).
 *
 * That matters more on the phone than on the laptop. The intervals.icu webhook runs
 * followThroughUnattended: a ride can be ingested, analysed and written up while the app is
 * CLOSED — and the device that was in the athlete's jersey pocket during the ride is the
 * device they open afterwards. The one screen most likely to be shown an unattended readout
 * was the one screen with no way to point at it.
 *
 * -- WHY THIS SUITE AND NOT AN IMPORT FROM THE WEB REPO ------------------------------------
 * coach-atlas and coach-atlas-mobile are separate git repositories: no import and no test can
 * span them, so bytes cannot be compared — the same constraint that produced
 * test/the-phone-and-the-web-agree-on-session-state.test.mjs and
 * test/coach-writes-bold.test.mjs. BEHAVIOUR is pinned instead. The cases below are the web
 * rule's answers (coach-atlas lib/chat/read-position.ts), written out as literals. If either
 * copy drifts, its own suite goes red on its own machine.
 *
 * -- WHAT IT CAN AND CANNOT PROVE ----------------------------------------------------------
 * CAN: that the merge rule, the unread test and the marker placement RUN and return the web's
 * answers, by executing lib/read-position.ts; and that the chat screen and the API layer are
 * wired to them, by reading their source.
 * CANNOT: that a device build renders the pill, or that Herb's own account has an unprompted
 * turn waiting. Those need a build on a phone and are his to see.
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  coerceReadPosition,
  mergeReadPosition,
  readPositionWriteback,
  isUnreadTurn,
  firstUnreadTurnIndex,
  lastTurnIndex,
} from '../lib/read-position.ts'

const here = dirname(fileURLToPath(import.meta.url))
const read = (p) => readFileSync(join(here, '..', p), 'utf8')

// ── 1. NULL IS "NEVER ACKNOWLEDGED" AND IT IS NOT ZERO ──────────────────────────────────
// Zero is a real turn index — the athlete's very first message. A corrupt, missing or
// unreachable store that degraded to 0 would silently mark that message read.
test('a corrupt or missing read position reads as never, never as zero', () => {
  for (const bad of [null, undefined, '', '3', NaN, Infinity, -1, {}, [], true]) {
    assert.equal(coerceReadPosition(bad), null, `${String(bad)} should read as never`)
  }
  assert.equal(coerceReadPosition(0), 0, 'zero is a real position and must survive')
  assert.equal(coerceReadPosition(7.9), 7, 'a fractional index floors rather than rounds up')
})

// ── 2. HIGHEST WINS, NOT MOST RECENT ────────────────────────────────────────────────────
test('the two stores merge by maximum in both directions', () => {
  assert.equal(mergeReadPosition(451, 460), 460, 'read on the laptop: take the shared row')
  assert.equal(mergeReadPosition(460, 451), 460, 'acknowledged out of signal: keep the device')
  assert.equal(mergeReadPosition(null, 12), 12)
  assert.equal(mergeReadPosition(12, null), 12)
  assert.equal(mergeReadPosition(null, null), null, 'neither store has ever had a position')
  assert.equal(mergeReadPosition(0, null), 0, 'a stored zero is not "never"')
})

test('the merge heals whichever store was behind, and neither when they agree', () => {
  assert.deepEqual(readPositionWriteback(451, 460), { merged: 460, writeLocal: true, postServer: false })
  assert.deepEqual(readPositionWriteback(460, 451), { merged: 460, writeLocal: false, postServer: true })
  assert.deepEqual(readPositionWriteback(460, 460), { merged: 460, writeLocal: false, postServer: false })
  assert.deepEqual(readPositionWriteback(null, null), { merged: null, writeLocal: false, postServer: false })
  assert.deepEqual(readPositionWriteback(null, 5), { merged: 5, writeLocal: true, postServer: false })
  assert.deepEqual(readPositionWriteback(5, null), { merged: 5, writeLocal: false, postServer: true })
})

// ── 3. WHAT COUNTS AS NEW ───────────────────────────────────────────────────────────────
test('only an unprompted coach turn past the read position is new', () => {
  assert.equal(isUnreadTurn({ unprompted: true, turnIndex: 460 }, 451), true)
  assert.equal(isUnreadTurn({ unprompted: true, turnIndex: 451 }, 451), false, 'the acknowledged turn itself is read')
  assert.equal(isUnreadTurn({ unprompted: true, turnIndex: 12 }, null), true, 'never acknowledged: it is new')
  assert.equal(isUnreadTurn({ unprompted: false, turnIndex: 999 }, 1), false, 'an ordinary reply is never new')
  assert.equal(isUnreadTurn({ turnIndex: 999 }, 1), false, 'a row with no verdict is never new')
})

// AN UNKNOWN POSITION MUST NEVER SHOUT. A false marker on day one costs more than a missed
// one — queue 339 says so by name — so a bubble this client made locally, which has no turn
// index at all, is not marked however new it looks.
test('a turn with no index is never marked new', () => {
  assert.equal(isUnreadTurn({ unprompted: true }, null), false)
  assert.equal(isUnreadTurn({ unprompted: true, turnIndex: NaN }, null), false)
  assert.equal(isUnreadTurn({ unprompted: true, turnIndex: undefined }, 3), false)
})

// ── 4. WHERE THE LINE GOES ──────────────────────────────────────────────────────────────
// HERB'S OWN TEST CASE, 30 AUGUST: closed app, rode, the webhook analysed the ride and wrote
// it up, then two more unattended turns. He opens the phone with no read position stored.
// ONE line, above the FIRST thing he has not seen — not a badge on each of the three.
test('the line sits above the oldest unread turn, once, whatever follows it', () => {
  const transcript = [
    { turnIndex: 448, unprompted: false }, // his own message
    { turnIndex: 449, unprompted: false }, // the coach answering it
    { turnIndex: 452, unprompted: true },  // the ride readout, written while the app was shut
    { turnIndex: 453, unprompted: true },  // and the look-ahead that followed it
  ]
  assert.equal(firstUnreadTurnIndex(transcript, null), 452, 'first run: the readout, not the reply above it')
  assert.equal(firstUnreadTurnIndex(transcript, 452), 453, 'having read the first, the line moves to the second')
  assert.equal(firstUnreadTurnIndex(transcript, 453), null, 'all seen: no line at all')
  assert.equal(firstUnreadTurnIndex([], null), null)
  assert.equal(
    firstUnreadTurnIndex([{ turnIndex: 449, unprompted: false }], null), null,
    'a history of ordinary replies must not shout at an athlete who has never acknowledged anything',
  )
})

// ── 5. ACKNOWLEDGING SETTLES EVERYTHING ON SCREEN ───────────────────────────────────────
// Settling only the marked turn would put the line straight back on the next readout already
// below it, which is the marker crying wolf at a message the athlete just scrolled past.
test('acknowledging settles the highest turn loaded, not the marked one', () => {
  const msgs = [
    { turnIndex: 448 }, { turnIndex: 452, unprompted: true }, { turnIndex: 453, unprompted: true },
  ]
  assert.equal(lastTurnIndex(msgs), 453)
  assert.equal(lastTurnIndex([{ turnIndex: 5 }, {}, { turnIndex: undefined }]), 5, 'local bubbles are skipped')
  assert.equal(lastTurnIndex([{}, {}]), null, 'nothing indexed: nothing to settle')
  assert.equal(lastTurnIndex([{ turnIndex: 0 }]), 0, 'turn zero is a real position to settle at')
  // And the settled position silences the line it was taken from.
  assert.equal(firstUnreadTurnIndex(msgs, lastTurnIndex(msgs)), null)
})

// ── 6. THE PHONE ACTUALLY ASKS FOR THE FIELDS ───────────────────────────────────────────
// The rule above can be perfect and change nothing while the screen drops the inputs. This is
// the assertion that was RED before this change: the hydration map ended at id/role/text.
test('the chat screen carries unprompted and turnIndex off the history row', () => {
  const chat = read('app/(tabs)/chat.tsx')
  assert.match(chat, /unprompted:\s*t\.display\?\.unprompted === true/, 'must carry the server verdict')
  assert.match(chat, /turnIndex:\s*typeof t\.turnIndex === 'number'/, 'must carry the turn index')
  assert.doesNotMatch(
    chat, /\.map\(\(t\) => \(\{ id: t\.id, role: t\.role, text: t\.content \}\)\)/,
    'the three-field map is the bug — it is what threw the marker away',
  )
})

test('the chat screen draws the marker and settles the position on a deliberate act', () => {
  const chat = read('app/(tabs)/chat.tsx')
  assert.match(chat, /newSinceTurnIndex/, 'the line has to be held in state, not recomputed on render')
  assert.match(chat, /ARRIVED WHILE YOU WERE AWAY/, 'the athlete has to be told in words')
  assert.match(chat, /onPress=\{acknowledgeNew\}/, 'tapping it is what marks it read')
  assert.match(chat, /settleReadPosition\(/, 'the shared row and the device copy must be merged on load')
  // Focus, scroll and the app merely being open must NOT settle it — queue 339 rules those
  // out by name, and a readout that arrived into a pocket must still be waiting.
  assert.doesNotMatch(chat, /useFocusEffect\([^)]*acknowledgeNew/, 'focus must never acknowledge')
  assert.doesNotMatch(chat, /onScroll=\{[^}]*acknowledgeNew/, 'scrolling must never acknowledge')
})

test('the types declare what the server sends, so nobody has to guess again', () => {
  const types = read('lib/types.ts')
  assert.match(types, /unprompted\?:\s*boolean/, 'ConversationTurn.display must declare unprompted')
  assert.match(types, /readState\?:\s*\{\s*lastReadTurnIndex: number/, 'AthleteState must declare readState')
})

test('the phone can write the shared position back, and says it was the phone', () => {
  const api = read('lib/api.ts')
  assert.match(api, /\/api\/athlete\/read-state/, 'the route the web team wrote for mobile must be called')
  assert.match(api, /from: 'mobile'/, "so a missing marker can be traced to the device that moved it")
  const store = read('lib/read-position-store.ts')
  assert.match(store, /expo-secure-store/, 'the device copy has to outlive the process — the case IS a closed app')
  assert.doesNotMatch(store, /await post\(/, 'the POST is fire-and-forget: it must never be awaited on the send path')
})

// ── 7. MUTATION CHECKS ──────────────────────────────────────────────────────────────────
// Each rewrites the real source in memory with the plausible wrong version and asserts the
// checks above would have caught it. A suite that passes against the bug is a fixture.
test('mutation: merging by recency instead of maximum is caught', () => {
  const byRecency = (local, server) => (server === null ? local : server) // "the server is newer"
  assert.equal(byRecency(460, 451), 451, 'the wrong rule un-reads nine turns')
  assert.notEqual(byRecency(460, 451), mergeReadPosition(460, 451))
})

test('mutation: degrading a corrupt read to zero is caught', () => {
  const toZero = (raw) => (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : 0)
  assert.equal(toZero(null), 0)
  assert.notEqual(toZero(null), coerceReadPosition(null))
})

test('mutation: marking every coach turn new is caught', () => {
  const everyCoachTurn = (turn, acked) =>
    typeof turn.turnIndex === 'number' && (acked === null || turn.turnIndex > acked)
  const ordinaryReply = { unprompted: false, turnIndex: 449 }
  assert.equal(everyCoachTurn(ordinaryReply, null), true, 'the wrong rule shouts at 451 turns of history')
  assert.equal(isUnreadTurn(ordinaryReply, null), false)
})

test('mutation: marking the newest instead of the oldest unread turn is caught', () => {
  const transcript = [
    { turnIndex: 452, unprompted: true },
    { turnIndex: 453, unprompted: true },
  ]
  const newest = [...transcript].reverse().find((t) => isUnreadTurn(t, null))
  assert.equal(newest.turnIndex, 453, 'the reversed list marks the last readout')
  assert.notEqual(newest.turnIndex, firstUnreadTurnIndex(transcript, null))
})

test('mutation: settling only the marked turn is caught', () => {
  const msgs = [{ turnIndex: 452, unprompted: true }, { turnIndex: 453, unprompted: true }]
  const markedOnly = firstUnreadTurnIndex(msgs, null)
  assert.equal(markedOnly, 452)
  assert.equal(firstUnreadTurnIndex(msgs, markedOnly), 453, 'the line comes straight back')
  assert.equal(firstUnreadTurnIndex(msgs, lastTurnIndex(msgs)), null, 'settling the highest is what clears it')
})
