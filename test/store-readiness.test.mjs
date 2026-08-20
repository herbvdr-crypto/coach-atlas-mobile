/**
 * STORE READINESS CHECKS
 *
 * Why this file exists (ops.tasks 138, step 3):
 * Two things had been broken for weeks and nothing in this repository could
 * notice. Both are release plumbing - they do not show up in the app, they show
 * up the moment somebody tries to ship it:
 *
 *   1. eas.json had `"submit": { "production": {} }` - completely empty. Every
 *      `eas submit` therefore stopped and asked a human which app to submit to,
 *      which means no automated submit could ever complete.
 *   2. store-assets/play-icon-512.png was a 0-byte placeholder. Google Play
 *      rejects the listing without a real 512x512 icon.
 *
 * A comment describing a fix is not the fix. These assertions read the actual
 * artefacts on disk, so if either regresses the check goes red again.
 *
 * Zero dependencies on purpose: node:test and node:assert are built in, so this
 * runs with `npm test` without installing anything.
 *
 * Run: node --test test/
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');

/** The App Store Connect app id for com.kaidenz.app, read off App Store Connect. */
const ASC_APP_ID = '6794365503';
const BUNDLE_ID = 'com.kaidenz.app';

const readJson = (relativePath) =>
  JSON.parse(readFileSync(join(repoRoot, relativePath), 'utf8'));

// --------------------------------------------------------------------------
// 1. eas.json submit configuration
// --------------------------------------------------------------------------

test('eas.json declares a production submit profile', () => {
  const eas = readJson('eas.json');
  assert.ok(eas.submit, 'eas.json has no "submit" block at all');
  assert.ok(
    eas.submit.production,
    'eas.json has no submit.production profile'
  );
});

test('submit.production carries the App Store Connect app id, so eas submit cannot stall on a prompt', () => {
  const submit = readJson('eas.json').submit.production;
  assert.ok(
    submit.ios,
    'submit.production has no "ios" block - eas submit would prompt for the app'
  );
  assert.equal(
    submit.ios.ascAppId,
    ASC_APP_ID,
    `submit.production.ios.ascAppId must be ${ASC_APP_ID} (the App Store Connect id for ${BUNDLE_ID})`
  );
});

test('submit.production names an Android track rather than leaving it to a prompt', () => {
  const submit = readJson('eas.json').submit.production;
  assert.ok(
    submit.android,
    'submit.production has no "android" block - eas submit would prompt for the track'
  );
  assert.ok(
    typeof submit.android.track === 'string' && submit.android.track.length > 0,
    'submit.production.android.track must name a Play track'
  );
});

test('the bundle identifier in app.json still matches the one these submit settings assume', () => {
  // Guards the pairing: if the bundle id ever moves, the ascAppId above is
  // pointing at the wrong app and the submit config becomes a live hazard.
  const app = readJson('app.json');
  assert.equal(app.expo?.ios?.bundleIdentifier, BUNDLE_ID);
});

// --------------------------------------------------------------------------
// 2. The Google Play listing icon
// --------------------------------------------------------------------------

/**
 * Reads width, height, bit depth and colour type straight out of a PNG's IHDR
 * chunk. Deliberately not using an image library - this must not need an
 * install to run.
 */
function readPngHeader(absolutePath) {
  const bytes = readFileSync(absolutePath);
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.ok(
    bytes.length > 33 && bytes.subarray(0, 8).equals(signature),
    `${absolutePath} is not a PNG (length ${bytes.length})`
  );
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    bitDepth: bytes[24],
    colourType: bytes[25],
  };
}

test('store-assets/play-icon-512.png is not an empty placeholder', () => {
  const path = join(repoRoot, 'store-assets/play-icon-512.png');
  const { size } = statSync(path);
  assert.ok(
    size > 0,
    'store-assets/play-icon-512.png is 0 bytes - Google Play will reject the listing'
  );
});

test('store-assets/play-icon-512.png is a real 512x512 PNG with an alpha channel', () => {
  const header = readPngHeader(join(repoRoot, 'store-assets/play-icon-512.png'));
  assert.equal(header.width, 512, 'Play listing icon must be exactly 512 wide');
  assert.equal(header.height, 512, 'Play listing icon must be exactly 512 tall');
  assert.equal(header.bitDepth, 8, 'Play listing icon must be 8 bits per channel');
  // Colour type 6 is truecolour with alpha. Play expects a 32-bit PNG.
  assert.equal(
    header.colourType,
    6,
    'Play listing icon must be 32-bit RGBA (PNG colour type 6)'
  );
});
