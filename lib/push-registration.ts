/**
 * WHEN TO ASK, AND WHERE A TAP GOES.
 *
 * ops.queue 299 / ops.tasks 350, the app half. This file holds every DECISION in
 * readout push notifications and touches no native module, so it can be executed by
 * the test suite rather than described by it (test/the-lock-screen-knows-when-to-ask).
 * DORMANT SINCE 31 AUG 2026, ON PURPOSE — ops.queue 360. lib/use-readout-push.ts used to
 * supply the ports and was the only place expo-notifications was imported. That file is
 * deleted and the expo-notifications dependency is uninstalled, because Expo applies an
 * installed package's config plugin whether or not app.json lists it, and this one writes
 * the aps-environment entitlement that the provisioning profile in use does not carry — the
 * iOS build would not sign. THIS MODULE IS KEPT AND STILL FULLY TESTED so that push returns
 * by reinstalling the package and restoring one hook, with every decision below already
 * argued out and proved. Nothing imports it today; that is expected, and
 * test/the-build-declares-no-push-capability.test.mjs is what makes sure it survives.
 *
 * The one thing to understand before changing anything here: iOS gives an app ONE
 * chance to ask for notification permission. Refused once, the switch moves into
 * Settings, where approximately nobody goes. So the prompt is not a setup step — it is
 * spent, once, at the moment the athlete would want the thing it unlocks.
 */

export type PermissionStatus = 'granted' | 'denied' | 'undetermined'

export interface PushContext {
  signedIn: boolean
  /** Sessions the athlete has actually completed. The gate below, in one number. */
  completedSessionCount: number
}

export interface AskDecisionInput extends PushContext {
  permission: PermissionStatus
  askedBefore: boolean
}

export interface AskDecision {
  ask: boolean
  reason: string
}

/**
 * Is this the moment? Every branch returns a reason, because a silent "no" here is
 * indistinguishable from the feature being broken, and that ambiguity has already cost
 * this backlog two runs elsewhere.
 */
export function shouldAskForPermission(input: AskDecisionInput): AskDecision {
  if (!input.signedIn) return { ask: false, reason: 'not signed in — there is no athlete to register a device against' }
  if (input.permission === 'granted') return { ask: false, reason: 'already granted — nothing to ask for' }
  if (input.permission === 'denied') return { ask: false, reason: 'already refused — iOS will not show the prompt again, and pestering does not change that' }
  if (input.askedBefore) return { ask: false, reason: 'already asked once on this device' }
  if (input.completedSessionCount < 1) {
    return { ask: false, reason: 'no completed session yet — there is nothing a readout could be about, so the one prompt would be spent on a promise' }
  }
  return { ask: true, reason: `${input.completedSessionCount} completed session(s) — a readout is now a thing the athlete recognises` }
}

export type RegisterOutcome =
  | 'registered'
  | 'waiting-for-a-reason-to-ask'
  | 'declined'
  | 'no-token'
  | 'failed'

export interface RegisterResult {
  outcome: RegisterOutcome
  reason: string
  token: string | null
}

export interface PushPorts {
  getPermission: () => Promise<PermissionStatus>
  requestPermission: () => Promise<PermissionStatus>
  /** The Expo push token for THIS install, or null/'' if the platform will not issue one. */
  getDeviceToken: () => Promise<string | null>
  sendToServer: (token: string) => Promise<void>
  hasAsked: () => Promise<boolean>
  rememberAsked: () => Promise<void>
}

/**
 * Runs on every launch. Cheap and idempotent when there is nothing to do.
 *
 * It NEVER THROWS. It is called from an effect in the root layout, after a screen the
 * athlete is already looking at has rendered; an exception escaping here would take the
 * app down over a notification token, which is not a trade worth making.
 */
export async function registerForReadoutPush(
  ctx: PushContext,
  ports: PushPorts,
): Promise<RegisterResult> {
  try {
    if (!ctx.signedIn) {
      return { outcome: 'waiting-for-a-reason-to-ask', reason: 'not signed in', token: null }
    }

    const permission = await ports.getPermission()

    // Already granted: re-register every launch without any prompt. Expo push tokens can
    // rotate (reinstall, restore from backup, OS-level reset) and a stale token is a
    // notification delivered to nobody, which looks exactly like a coach with nothing to say.
    if (permission !== 'granted') {
      const decision = shouldAskForPermission({
        ...ctx,
        permission,
        askedBefore: await ports.hasAsked(),
      })
      if (!decision.ask) {
        return { outcome: permission === 'denied' ? 'declined' : 'waiting-for-a-reason-to-ask', reason: decision.reason, token: null }
      }

      const asked = await ports.requestPermission()
      // Remembered only once the prompt has RESOLVED. Marking it beforehand would mean a
      // crash mid-prompt costs the athlete the feature permanently.
      await ports.rememberAsked()
      if (asked !== 'granted') {
        return { outcome: 'declined', reason: `athlete answered "${asked}"`, token: null }
      }
    }

    const token = await ports.getDeviceToken()
    if (!token || !token.trim()) {
      // Simulators, and Android without FCM credentials, reach here. Not an error; just
      // not a device we can reach. Posting '' would put a row in the token store that can
      // never receive anything.
      return { outcome: 'no-token', reason: 'permission granted but the platform issued no push token', token: null }
    }

    await ports.sendToServer(token)
    return { outcome: 'registered', reason: 'token registered against this athlete', token }
  } catch (e) {
    return { outcome: 'failed', reason: e instanceof Error ? e.message : String(e), token: null }
  }
}

/** A non-empty trimmed string from a payload bag, or null. Nothing is guessed. */
function idFrom(bag: Record<string, unknown>, ...keys: string[]): string | null {
  for (const k of keys) {
    const raw = bag[k]
    if (typeof raw !== 'string') continue
    const id = raw.trim()
    if (id) return id
  }
  return null
}

/**
 * Where a tapped notification goes — and, more importantly, where it does not.
 *
 * The server refuses to notify what it did not compute. This is the same refusal at the
 * other end: a payload that names no record opens NOTHING. Falling back to the sessions
 * list would put a screen in front of the athlete that the push was not about, which is
 * the same untruth told with navigation instead of words (charter B2).
 *
 * TWO KINDS, AND THE SECOND IS NOT A RELAXATION OF THE RULE (ops.tasks 447, queue 153).
 *
 *   readout  — carries a sessionId. Opens that session.
 *   review   — carries a conditionId and NO session, because an overdue safety review is
 *              about a condition record and not about a ride. Opens the coach chat.
 *
 * The chat is not an invented destination. The web half already states an overdue review
 * in the [CONDITIONS] block of any turn the athlete starts (reviewDueLines(), pinned by
 * test/review-date-is-read.test.ts over there) — it simply has no way to begin a turn.
 * So the room IS the thing the push is about: it is where the fact gets said, by code
 * that already works, the moment the athlete arrives. The push carries them there and
 * says nothing itself.
 *
 * A review payload with no conditionId is refused for exactly the reason a readout with
 * no sessionId is refused: it cannot show that it is about a record anybody holds.
 */
export function deepLinkForNotification(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null
  const bag = data as Record<string, unknown>

  if (bag.kind === 'review') {
    // Both spellings, for the same reason session_id is accepted below: a tap must not
    // depend on which casing the server half happened to send.
    const conditionId = idFrom(bag, 'conditionId', 'condition_id')
    if (!conditionId) return null
    return '/(tabs)/chat'
  }

  const id = idFrom(bag, 'sessionId', 'session_id')
  if (!id) return null
  return `/(tabs)/sessions/${encodeURIComponent(id)}`
}
