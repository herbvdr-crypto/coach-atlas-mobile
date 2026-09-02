/**
 * AN OVERDUE SAFETY REVIEW OPENS THE ROOM
 *
 * ops.tasks 447 / ops.queue 153. Three injury and travel review dates are overdue in
 * production (measured 2 Sep 2026: 24, 24 and 17 days, across two athletes silent for
 * 34 and 27 days). The coach can state an overdue review — reviewDueLines() in the web
 * repo does exactly that — but ONLY inside a turn the athlete starts. So the one thing
 * the product knows about a lapsed safety date can only be said to somebody who is
 * already talking to it.
 *
 * A push is the only channel this product has that does not require the athlete to open
 * the app first. When one is finally sendable, it will carry NO session id: an overdue
 * review is about a condition record, not about a ride. deepLinkForNotification() as
 * written refuses every payload without a session id, so such a push would arrive as a
 * banner that opens nothing when tapped — a notification about a safety date that leads
 * the athlete to a blank tap.
 *
 * THE DESTINATION IS NOT A GUESS, WHICH IS WHY THIS IS ALLOWED AT ALL. The rule this
 * file works inside (test/the-lock-screen-knows-when-to-ask.test.mjs, "a push carrying
 * no session navigates NOWHERE") exists because inventing a screen the push was not
 * about is a lie told with navigation. The coach chat is not invented here: it is the
 * exact place the overdue review is already stated, by code that already works, the
 * moment a turn begins. The push carries the athlete to the room where the fact gets
 * said; it does not say it, decide anything, or form a view.
 *
 * A review payload must still PROVE it is about a record — kind alone is not enough. A
 * `conditionId` is required for the same reason a session id is required for a readout.
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { deepLinkForNotification } from '../lib/push-registration.ts'

test('a tapped overdue-review push opens the coach chat', () => {
  assert.equal(
    deepLinkForNotification({ kind: 'review', conditionId: 'fbaffb3f-b64b-454e-b0c7-07ed581b02aa' }),
    '/(tabs)/chat',
  )
  // snake_case is accepted for the same reason session_id is: the server half has used
  // both spellings and a tap must not depend on which one arrived.
  assert.equal(
    deepLinkForNotification({ kind: 'review', condition_id: 'fbaffb3f-b64b-454e-b0c7-07ed581b02aa' }),
    '/(tabs)/chat',
  )
})

test('a review push that names no condition still navigates NOWHERE', () => {
  for (const bad of [
    { kind: 'review' },
    { kind: 'review', conditionId: '' },
    { kind: 'review', conditionId: '   ' },
    { kind: 'review', conditionId: 42 },
  ]) {
    assert.equal(deepLinkForNotification(bad), null, `expected null for ${JSON.stringify(bad)}`)
  }
})

test('an unknown kind is not routed just because it has an id', () => {
  assert.equal(deepLinkForNotification({ kind: 'newsletter', conditionId: 'abc' }), null)
  assert.equal(deepLinkForNotification({ conditionId: 'abc' }), null)
})

test('the readout route is untouched', () => {
  assert.equal(deepLinkForNotification({ sessionId: 'abc-123' }), '/(tabs)/sessions/abc-123')
  assert.equal(deepLinkForNotification({ kind: 'readout', sessionId: 'abc-123' }), '/(tabs)/sessions/abc-123')
  assert.equal(deepLinkForNotification({}), null)
})
