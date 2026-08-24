/**
 * THE LOCK SWEEP MUST ACTUALLY RUN IN THIS REPOSITORY TOO.
 *
 * ── WHAT HAPPENED, 24 Aug 2026 ────────────────────────────────────────────────────────────
 * ops.queue 262 / 257 / 222 diagnosed this correctly and repaired it in ONE of the two
 * repositories. scripts/unstick-git-locks.sh was written on 20 Aug, and on 23 Aug it was
 * finally called from coach-atlas/test/run-all.ts — the note in that file says, exactly,
 * "the instrument was built and then counted as the repair. This line is the repair."
 *
 * Nobody checked the mobile repository. It is on the same mount, under the same policy that
 * permits rename and refuses unlink, and it had no copy of the script and no caller. Today,
 * mid-commit, in C:\CoachAtlas\coach-atlas-mobile:
 *
 *   fatal: Unable to create '.git/index.lock': File exists
 *   ...
 *   bash ../coach-atlas/scripts/unstick-git-locks.sh .
 *   unstick-git-locks: moved=9 stuck=0 quarantine=./.git/kz-quarantine
 *
 * NINE stale locks. The web repo's jam had been swept for a day while this one silently
 * accumulated, and it took a blocked commit to notice. A repair wired into one repository's
 * test runner is not a repair for the mount; it is a repair for that repository.
 *
 * ── WHY IT HOOKS `npm test` ───────────────────────────────────────────────────────────────
 * Same reasoning as the web copy: it must sit on the one path EVERY change in this repo
 * passes through. The suite is the guard on every change, so a run that changes anything
 * runs it. It is cheap, and "nothing to do" is a success rather than a fault.
 *
 * ── WHY THIS TEST READS STDOUT AND NOT SOURCE ─────────────────────────────────────────────
 * ops.queue 216 proved a source pin can be satisfied by the comment describing the fix, and
 * 21 Aug found 57 suites that stayed green against a file with the fix deleted. So this
 * asserts on the report line the script actually printed when it actually ran. Delete the
 * pretest hook and this goes red; delete the script and this goes red.
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { readFileSync, existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const repo = join(dirname(fileURLToPath(import.meta.url)), '..')

test('the sweep script exists in THIS repository, not only in the sibling one', () => {
  assert.ok(
    existsSync(join(repo, 'scripts', 'unstick-git-locks.sh')),
    'scripts/unstick-git-locks.sh is missing — a script in the other repo cannot sweep this one',
  )
})

test('the sweep runs, and says what it did, on the real repository', () => {
  const r = spawnSync('bash', [join(repo, 'scripts', 'unstick-git-locks.sh'), repo], {
    encoding: 'utf8',
    timeout: 120_000,
  })
  // Exit 0 = swept, nothing stuck. Exit 1 = something could not be moved, which is a real
  // failure and is allowed to fail this test. Exit 2 = no .git, which happens in a CI
  // checkout that has no history and must not be reported as a jam.
  assert.ok([0, 2].includes(r.status), `sweep exited ${r.status}: ${(r.stderr ?? '').trim()}`)
  if (r.status === 0) {
    assert.match(
      r.stdout ?? '',
      /unstick-git-locks: moved=\d+ stuck=\d+ quarantine=/,
      'the sweep ran but printed no report line — a silent sweep is indistinguishable from no sweep',
    )
  }
})

test('npm test cannot be run without the sweep running first', () => {
  // The hook itself. This IS a source read and it is the weaker check of the two, said out
  // loud — but the alternative is spawning npm test from inside npm test, which recurses.
  const pkg = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8'))
  assert.ok(pkg.scripts.pretest, 'package.json has no pretest hook, so nothing sweeps this repo')
  assert.match(
    pkg.scripts.pretest,
    /unstick-git-locks\.sh/,
    `pretest is "${pkg.scripts.pretest}" and does not call the sweep`,
  )
})
