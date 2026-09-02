// ── QUEUE 339 ON THE PHONE: WHERE THE DEVICE KEEPS ITS OWN READ POSITION ─────────────
//
// The rule lives in lib/read-position.ts and imports nothing, so the suite executes the real
// merge rather than a paraphrase. This file is only the PLUMBING around it: the device's copy
// and the fire-and-forget POST that settles the shared row.
//
// WHY expo-secure-store AND NOT AsyncStorage. Not for secrecy — a turn index is not a secret.
// It is the only durable key/value store this app already ships (Clerk's token cache uses it),
// and adding a dependency to hold one integer would mean a new native build before Herb could
// see the marker at all. Everything here is async because SecureStore is; the screen therefore
// draws the marker from what it has settled, never inside render.
//
// EVERY PATH HERE SWALLOWS ITS ERRORS AND ANSWERS "never acknowledged". An unread marker is a
// convenience. Failing the chat screen because a keychain read hiccuped would cost the athlete
// the conversation to save the badge on it.

import * as SecureStore from 'expo-secure-store'
import { coerceReadPosition, readPositionWriteback, type ReadPosition } from './read-position'

// SecureStore keys must be alphanumeric, '.', '-' or '_' — no spaces, no colons.
const ACK_KEY = 'kaidenz.chat.ackedTurnIndex'

/** Highest turn index this device has acknowledged, or null if it never has. */
export async function readAckedTurnIndex(): Promise<ReadPosition> {
  try {
    const raw = await SecureStore.getItemAsync(ACK_KEY)
    if (raw === null || raw === undefined) return null
    // A corrupt value reads as "never acknowledged", not as zero: zero is a real turn index
    // and would silently mark the athlete's oldest message read. Number('') is 0, which is
    // exactly that trap, so an empty string is rejected before it is parsed.
    if (raw.trim() === '') return null
    return coerceReadPosition(Number(raw))
  } catch {
    return null // keychain unavailable, first run after a restore — all "never".
  }
}

/** Never moves backwards: a stale screen must not un-read what another device settled. */
export async function writeAckedTurnIndex(turnIndex: ReadPosition): Promise<void> {
  const next = coerceReadPosition(turnIndex)
  if (next === null) return
  try {
    const current = await readAckedTurnIndex()
    if (current !== null && current >= next) return
    await SecureStore.setItemAsync(ACK_KEY, String(next))
  } catch {
    /* storage unavailable: the marker simply shows again next load. */
  }
}

/**
 * Tell the SHARED row how far the athlete has read. Fire-and-forget on purpose: this runs on
 * a tap and on send, moments where the athlete is waiting on something else, so it must never
 * be awaited and must never surface an error. The device copy has already answered and the
 * marker is already gone from their screen; a lost POST heals on the next mount.
 *
 * `post` is injected rather than imported so this module stays free of the API layer and the
 * suite can watch what it was asked to send.
 */
export function postAckedTurnIndex(
  post: (turnIndex: number) => Promise<unknown>,
  turnIndex: ReadPosition,
): void {
  const next = coerceReadPosition(turnIndex)
  if (next === null) return
  try {
    void Promise.resolve(post(next)).catch(() => {
      /* no signal: the device copy holds the position until the next load. */
    })
  } catch {
    /* nothing here may throw into the caller's path. */
  }
}

/**
 * Reconcile this device's position with the athlete's shared one, write back in whichever
 * direction was behind, and return the position to mark against. Called once per state load.
 */
export async function settleReadPosition(
  serverIndex: ReadPosition,
  post: (turnIndex: number) => Promise<unknown>,
): Promise<ReadPosition> {
  const local = await readAckedTurnIndex()
  const { merged, writeLocal, postServer } = readPositionWriteback(local, serverIndex)
  if (merged === null) return null // neither store has ever had a position.
  if (writeLocal) await writeAckedTurnIndex(merged) // the server knew what this device did not
  if (postServer) postAckedTurnIndex(post, merged) // this device knew what the row did not
  return merged
}
