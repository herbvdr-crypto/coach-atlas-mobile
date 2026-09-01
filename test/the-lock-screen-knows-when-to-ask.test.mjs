/**
 * THE LOCK SCREEN KNOWS WHEN TO ASK
 *
 * Why this file exists (ops.queue 299, ops.tasks 350 — the APP half):
 *
 * The server half of the unchased readout was finished on 28 Aug (lib/notifications/
 * deliver-readout.ts). It can decide, compose and send. It had nothing to send TO:
 * this app had never asked for notification permission, never held a push token, and
 * had no route from a tapped notification to the session it was about. `git grep
 * expo-notifications` in this repository returned nothing at all.
 *
 * Two rules from the row are binding and both are pinned below:
 *
 *  1. THE PROMPT DOES NOT FIRE ON FIRST LAUNCH. iOS gives an app exactly one chance to
 *     ask. Spending it in the first thirty seconds, before the athlete has seen a single
 *     readout, trades the whole feature for nothing. shouldAskForPermission() therefore
 *     refuses until the athlete has at least one completed session behind them — i.e.
 *     until there is something a readout could plausibly be ABOUT.
 *
 *  2. NEVER NOTIFY WHAT WAS NOT COMPUTED. The server decides that. The client's share of
 *     the same rule is at the other end: a notification that arrives WITHOUT a session id
 *     must not navigate anywhere. Guessing a destination — the sessions list, the last
 *     session opened — puts a screen in front of the athlete that the push was not about,
 *     which is the same lie told with navigation instead of words.
 *
 * HOW THIS TEST TRIES NOT TO BE A LIE ITSELF. Run 710 (28 Aug) shipped four correct,
 * fully tested notification modules that NOTHING IN PRODUCTION CALLED. A green suite said
 * nothing about it. So:
 *   Part 1 EXECUTES lib/push-registration.ts against real values with injected ports.
 *   Part 2 PARSED app/_layout.tsx and lib/use-readout-push.ts and asserted the pure module
 *          had a live caller rendered in the app tree.
 *
 * PART 2 IS GONE AND THE FEATURE IS STOOD DOWN — ops.queue 360, 31 Aug 2026. The iOS build
 * could not sign while app.json declared the expo-notifications plugin, because that entry
 * writes the aps-environment entitlement and the profile in use does not carry Push
 * Notifications. The hook and the plugin entry were both removed. Part 1 stays green, which
 * is the whole reason it was written pure: the decisions keep their proof while the delivery
 * waits. What used to be Part 2 is inverted and held by
 * test/the-build-declares-no-push-capability.test.mjs.
 *
 * ops.tasks 350 is NOT closed by that stand-down. Only a real push, read by a human, closes
 * it — and it cannot even be attempted until the provisioning profile carries push.
 *
 * Run: npm test
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'
import ts from 'typescript'

import {
  shouldAskForPermission,
  registerForReadoutPush,
  deepLinkForNotification,
} from '../lib/push-registration.ts'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

// ---------------------------------------------------------------- Part 1: behaviour

const settled = { signedIn: true, completedSessionCount: 4 }

test('it does not spend the one prompt on a brand new athlete', () => {
  const d = shouldAskForPermission({ ...settled, completedSessionCount: 0, permission: 'undetermined', askedBefore: false })
  assert.equal(d.ask, false)
  assert.match(d.reason, /session/i)
})

test('it asks once the athlete has a session a readout could be about', () => {
  const d = shouldAskForPermission({ ...settled, permission: 'undetermined', askedBefore: false })
  assert.equal(d.ask, true)
})

test('it never asks twice, and never re-asks after a refusal', () => {
  assert.equal(shouldAskForPermission({ ...settled, permission: 'undetermined', askedBefore: true }).ask, false)
  assert.equal(shouldAskForPermission({ ...settled, permission: 'denied', askedBefore: false }).ask, false)
  assert.equal(shouldAskForPermission({ ...settled, signedIn: false, permission: 'undetermined', askedBefore: false }).ask, false)
})

function ports(over = {}) {
  const calls = { requested: 0, sent: [], remembered: 0 }
  return [{
    getPermission: async () => 'undetermined',
    requestPermission: async () => { calls.requested++; return 'granted' },
    getDeviceToken: async () => 'ExponentPushToken[abc]',
    sendToServer: async (t) => { calls.sent.push(t) },
    hasAsked: async () => false,
    rememberAsked: async () => { calls.remembered++ },
    ...over,
  }, calls]
}

test('a settled athlete is asked, granted, and the token reaches the server', async () => {
  const [p, calls] = ports()
  const r = await registerForReadoutPush(settled, p)
  assert.equal(r.outcome, 'registered')
  assert.equal(r.token, 'ExponentPushToken[abc]')
  assert.equal(calls.requested, 1)
  assert.deepEqual(calls.sent, ['ExponentPushToken[abc]'])
})

test('a new athlete is never prompted and nothing is sent', async () => {
  const [p, calls] = ports()
  const r = await registerForReadoutPush({ signedIn: true, completedSessionCount: 0 }, p)
  assert.equal(r.outcome, 'waiting-for-a-reason-to-ask')
  assert.equal(calls.requested, 0)
  assert.deepEqual(calls.sent, [])
})

test('an already-granted athlete re-registers without a prompt (tokens rotate)', async () => {
  const [p, calls] = ports({ getPermission: async () => 'granted' })
  const r = await registerForReadoutPush({ signedIn: true, completedSessionCount: 0 }, p)
  assert.equal(r.outcome, 'registered')
  assert.equal(calls.requested, 0)
  assert.equal(calls.sent.length, 1)
})

test('a refusal is recorded and nothing is sent', async () => {
  const [p, calls] = ports({ requestPermission: async () => 'denied' })
  const r = await registerForReadoutPush(settled, p)
  assert.equal(r.outcome, 'declined')
  assert.deepEqual(calls.sent, [])
  assert.equal(calls.remembered, 1)
})

test('no token means nothing is posted — an empty token is not a device', async () => {
  const [p, calls] = ports({ getDeviceToken: async () => '' })
  const r = await registerForReadoutPush(settled, p)
  assert.equal(r.outcome, 'no-token')
  assert.deepEqual(calls.sent, [])
})

test('it never throws into the render tree', async () => {
  const [p] = ports({ getDeviceToken: async () => { throw new Error('no projectId') } })
  const r = await registerForReadoutPush(settled, p)
  assert.equal(r.outcome, 'failed')
  assert.match(r.reason, /projectId/)
})

test('a prompt that crashes is not remembered as asked', async () => {
  const [p, calls] = ports({ requestPermission: async () => { throw new Error('boom') } })
  const r = await registerForReadoutPush(settled, p)
  assert.equal(r.outcome, 'failed')
  assert.equal(calls.remembered, 0)
})

test('a tap opens the session the push was about', () => {
  assert.equal(deepLinkForNotification({ sessionId: 'abc-123' }), '/(tabs)/sessions/abc-123')
  assert.equal(deepLinkForNotification({ session_id: 'abc-123' }), '/(tabs)/sessions/abc-123')
})

test('a push carrying no session navigates NOWHERE', () => {
  for (const bad of [undefined, null, {}, { sessionId: '' }, { sessionId: '   ' }, { sessionId: 42 }, 'nope']) {
    assert.equal(deepLinkForNotification(bad), null, `expected null for ${JSON.stringify(bad)}`)
  }
})

// ---------------------------------------------------------------- Part 2: it is wired

function parse(rel) {
  const src = readFileSync(join(root, rel), 'utf8')
  return ts.createSourceFile(rel, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
}

function walk(node, fn) {
  fn(node)
  node.forEachChild((c) => walk(c, fn))
}

// PUSH WAS STOOD DOWN ON 31 AUG. ops.queue 360, ops.tasks 397.
//
// Two checks used to live here and they are deliberately gone rather than skipped:
//   'the hook is called by a component that is actually rendered'
//   'the hook really talks to expo-notifications and to our own API'
// Both asserted the OPPOSITE of what is now true. lib/use-readout-push.ts was deleted and
// its call site in app/_layout.tsx removed, because the expo-notifications config plugin
// writes the aps-environment entitlement and the provisioning profile in use does not carry
// Push Notifications, so the iOS build would not sign. A skipped test would have gone quiet;
// the same ground is now held from the other side, and loudly, by
// test/the-build-declares-no-push-capability.test.mjs — which fails if the plugin entry or
// the import comes back before the capability does.
//
// Part 1 above is untouched and still EXECUTES lib/push-registration.ts. That is the point:
// the decisions this row argued out survive intact, so push returns by restoring one hook
// and one app.json entry, not by thinking it through again.

// THE ASSERTION THAT KEPT A CORPSE WARM -- REMOVED, ops.tasks 406.
//
// This used to demand that lib/api.ts export `registerPushToken`. Once queue 360 deleted
// lib/use-readout-push.ts, that assertion was the function's ONLY reference in the repo: the
// test was not covering a client, it was requiring one to exist so it could pass. The client
// is gone and the server route it posted to answers 503.
//
// The ground is held from the other side, and loudly, by
// test/the-dead-push-client-and-the-strays-are-gone.test.mjs -- which fails if either comes
// back without the capability. Part 1 above is untouched and still EXECUTES the decisions.
