// ============================================================
// KAIDENZ MOBILE — QUEUE 339: A MESSAGE THAT ARRIVED WHILE YOU WERE AWAY
//
// HERB, 30 Aug 2026: "How do I see that there is a new/unread message in the chat window?"
// On the web he now can — queue 339 / queue 349 half 2 shipped there on 31 August. ON THE
// PHONE HE STILL CANNOT, and the phone is the device he actually rides with. The mobile app
// has received `display.unprompted` and `turnIndex` on every history row since the server
// started sending them and threw both away: app/(tabs)/chat.tsx mapped each turn down to
// { id, role, text }. This module, and the marker in that screen, are the other half.
//
// THE RULE IS DELIBERATELY THE WEB'S RULE, WRITTEN OUT AGAIN, NOT A SECOND OPINION.
// coach-atlas and coach-atlas-mobile are separate git repositories: no import can span them
// (see test/the-phone-and-the-web-agree-on-session-state.test.mjs, which exists because of
// exactly this constraint). So the behaviour is pinned by a suite on each side and the web's
// lib/chat/read-position.ts is the authority. If the two ever disagree, the web file wins.
//
// THE ATHLETE'S READ POSITION LIVES IN TWO PLACES, ON PURPOSE:
//   • public.conversation_read_state — the AUTHORITY, shared across every device. It arrives
//     on this app's mount inside /api/athlete/state as `readState`, and is written by
//     POST /api/athlete/read-state with from:'mobile'.
//   • the device's own copy (expo-secure-store, see lib/read-position-store.ts) — the copy
//     that ANSWERS INSTANTLY and the only one that still works with no signal, which on a
//     bike is not an edge case.
//
// HIGHEST WINS, NOT MOST RECENT. Both directions of disagreement are normal: the server is
// ahead when the athlete read the readout on the laptop; the device is ahead when it
// acknowledged out of signal and the POST never landed. Taking the more recently-updated of
// the two resolves the first correctly and the second WRONG. A read position only ever moves
// forwards, so the maximum is the only merge that cannot lose an acknowledgement.
//
// NULL IS "NEVER ACKNOWLEDGED", AND IT IS NOT ZERO. Zero is a real turn index — the athlete's
// very first message — so a missing, corrupt or unreachable store must read as null and never
// degrade to 0, which would silently mark their oldest message read.
// ============================================================

/** A read position, or null where it has never been recorded / cannot be read. */
export type ReadPosition = number | null

/** Reject anything that is not a real, storable turn index. Corrupt reads as "never". */
export function coerceReadPosition(raw: unknown): ReadPosition {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < 0) return null
  return Math.floor(raw)
}

/**
 * The position to mark against, given what this device holds and what the shared row holds.
 * Highest wins; null on both sides means the athlete has never acknowledged anything.
 */
export function mergeReadPosition(local: ReadPosition, server: ReadPosition): ReadPosition {
  const l = coerceReadPosition(local)
  const s = coerceReadPosition(server)
  if (l === null) return s
  if (s === null) return l
  return Math.max(l, s)
}

/**
 * What the merge implies has to be WRITTEN, so neither store is left behind. Kept separate
 * from mergeReadPosition so the healing behaviour is pinned by name rather than inferred
 * from where a call happens to sit.
 */
export function readPositionWriteback(
  local: ReadPosition,
  server: ReadPosition,
): { merged: ReadPosition; writeLocal: boolean; postServer: boolean } {
  const l = coerceReadPosition(local)
  const s = coerceReadPosition(server)
  const merged = mergeReadPosition(l, s)
  if (merged === null) return { merged: null, writeLocal: false, postServer: false }
  return {
    merged,
    writeLocal: l === null || merged > l, // the server knew something this device did not
    postServer: s === null || merged > s, // this device knew something the row did not
  }
}

/** The shape this needs off a display message. Anything with these fields will do. */
export type MarkableTurn = { unprompted?: boolean; turnIndex?: number }

/**
 * Whether a coach turn should be shown as new, given the settled read position.
 *
 * `unprompted` is carried from the server (coach-atlas lib/db.markUnpromptedTurns) and is
 * NEVER recomputed here — the phone has no view of the turn before the window's oldest row,
 * and guessing from text is what queue 329 already had to undo once. A turn with no index is
 * NOT new: an unknown position must never shout, because a false marker on day one costs more
 * than a missed one. Queue 339 says so by name.
 */
export function isUnreadTurn(turn: MarkableTurn, ackedThrough: ReadPosition): boolean {
  if (turn?.unprompted !== true) return false
  if (typeof turn.turnIndex !== 'number' || !Number.isFinite(turn.turnIndex)) return false
  const acked = coerceReadPosition(ackedThrough)
  return acked === null || turn.turnIndex > acked
}

/**
 * Where the "new" line goes: the OLDEST unread unprompted coach turn on screen, or null for
 * no line. One line above a run of unattended readouts, never a badge on each.
 *
 * `turnsOldestFirst` is the display order, which on this screen is the order BEFORE the
 * inverted FlatList reverses it. Passing the reversed copy would put the line above the
 * newest readout instead of the first one the athlete has not seen.
 */
export function firstUnreadTurnIndex(
  turnsOldestFirst: readonly MarkableTurn[],
  ackedThrough: ReadPosition,
): number | null {
  for (const t of turnsOldestFirst) {
    if (isUnreadTurn(t, ackedThrough)) return t.turnIndex as number
  }
  return null
}

/**
 * The highest turn index on screen. Acknowledging settles EVERYTHING loaded, not just the
 * marked turn: an athlete who says "I have seen this" has seen the messages under it too,
 * and settling only the marked one would put the line straight back on the next unattended
 * readout already below it.
 */
export function lastTurnIndex(turns: readonly MarkableTurn[]): ReadPosition {
  let hi: ReadPosition = null
  for (const t of turns) {
    const n = coerceReadPosition(t?.turnIndex)
    if (n !== null && (hi === null || n > hi)) hi = n
  }
  return hi
}
