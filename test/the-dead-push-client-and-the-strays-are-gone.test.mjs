/**
 * THE DEAD PUSH CLIENT, AND TWO FILES NOBODY MEANT TO COMMIT. ops.tasks 406.
 *
 * -- WHAT WAS WRONG -----------------------------------------------------------------------
 * ops.queue 360 stood push down: expo-notifications was uninstalled, lib/use-readout-push.ts
 * was deleted, and the app.json plugin entry went with them, because that plugin writes the
 * aps-environment entitlement the provisioning profile in use does not carry and the iOS
 * build would not sign.
 *
 * What survived the cut was lib/api.ts's `registerPushToken`. Measured on main at fd54df3:
 * the ONLY reference to it anywhere in this repo outside its own declaration was the
 * assertion in test/the-lock-screen-knows-when-to-ask.test.mjs demanding that it exist. A
 * function whose sole caller is the test that requires it is not covered code, it is a
 * fixture keeping a corpse warm -- and it pointed at a server route that now answers 503
 * before it reads its own request body (coach-atlas, ops.tasks 406).
 *
 * And two files that were never meant to be here at all, both added in 9458562:
 *   `npx`    -- 0 bytes. A shell redirect that landed on the command name.
 *   `tatus`  -- 377 bytes of ANSI-coloured `git log` output. `git tatus`, redirected.
 *
 * -- WHAT THIS PINS -----------------------------------------------------------------------
 * PART 1  The dead client is gone, and no route to /api/athlete/push-token remains.
 * PART 2  The two strays are gone AND STAY gone -- asserted against `git ls-files`, because
 *         a file deleted from the working copy but left tracked is the same defect.
 * PART 3  THE DECISIONS SURVIVE. lib/push-registration.ts is NOT collateral. Deleting the
 *         dead client must not become an excuse to delete the argued-out reasoning that
 *         brings push back, which is the whole basis on which queue 360 kept that file.
 */
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const repo = join(dirname(fileURLToPath(import.meta.url)), '..')
const read = (p) => readFileSync(join(repo, p), 'utf8')
const tracked = () =>
  execFileSync('git', ['ls-files'], { cwd: repo, encoding: 'utf8' }).split('\n').filter(Boolean)

// READ THE CODE, NOT THE PROSE ABOUT THE CODE. And do it WITHOUT importing typescript: this
// suite must stay runnable in a checkout with no node_modules, because the thing it guards is
// the presence and absence of files, and a check that could not run is never a pass. queue 216 proved a source pin can be satisfied
// by the comment describing the fix; the inverse bites just as hard, and it bit this suite on
// its first run — the comment explaining WHY registerPushToken was removed names it, and a
// grep for the identifier failed on the explanation. So identifiers come off the AST, and the
// URL check runs against source with every comment stripped.
const stripComments = (src) =>
  src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1')

// ── PART 1 ──────────────────────────────────────────────────────────────────────────────
test('the dead registerPushToken client is gone from lib/api.ts', () => {
  assert.ok(!/registerPushToken/.test(stripComments(read('lib/api.ts'))),
    'lib/api.ts still declares registerPushToken in CODE — nothing calls it and the server route it posts to is switched off')
})

test('nothing in the app still posts to /api/athlete/push-token', () => {
  const offenders = tracked()
    .filter((f) => /\.(ts|tsx|js|jsx|mjs)$/.test(f) && !f.startsWith('test/'))
    .filter((f) => stripComments(read(f)).includes('/api/athlete/push-token'))
  assert.deepEqual(offenders, [],
    `these files still call the push-token route, which answers 503: ${offenders.join(', ')}`)
})

// ── PART 2 ──────────────────────────────────────────────────────────────────────────────
test('the stray committed files are untracked and gone', () => {
  const files = tracked()
  for (const stray of ['npx', 'tatus']) {
    assert.ok(!files.includes(stray), `${stray} is still tracked by git — it is shell output, not source`)
    assert.ok(!existsSync(join(repo, stray)), `${stray} is still on disk`)
  }
})

test('no empty file is tracked at the repo root', () => {
  // `npx` was 0 bytes and sat in the tree for weeks. This is the general shape of that
  // mistake: a redirect that lands on a command name always produces an empty file.
  const empties = tracked()
    .filter((f) => !f.includes('/'))
    .filter((f) => read(f).trim() === '')
  assert.deepEqual(empties, [], `empty tracked files at the repo root: ${empties.join(', ')}`)
})

// ── PART 3 ──────────────────────────────────────────────────────────────────────────────
test('the push DECISIONS survive — lib/push-registration.ts is not collateral', () => {
  const src = read('lib/push-registration.ts')
  assert.match(src, /export function shouldAskForPermission/)
  assert.match(src, /export async function registerForReadoutPush/)
  assert.match(src, /export function deepLinkForNotification/)
})
