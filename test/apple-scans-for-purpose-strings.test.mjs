/**
 * APPLE SCANS THE BINARY FOR PURPOSE STRINGS, AND THREW A BUILD AWAY OVER ONE.
 *
 * Why this file exists (ops.queue 405, ops.tasks 475):
 * iOS 1.0.2 build 15 uploaded successfully on 3 Sep 2026 and was then rejected
 * DURING PROCESSING, minutes later, with Apple error 90683:
 *
 *   "Missing purpose string in Info.plist. Your app's code references one or
 *    more APIs that access sensitive user data ... should contain an
 *    NSPhotoLibraryUsageDescription key ... If you're using external libraries
 *    or SDKs, they may reference APIs that require a purpose string. While your
 *    app might not use these APIs, a purpose string is still required."
 *
 * The reference is not in this app's own code. It is in expo-file-system, which
 * `expo` depends on directly and which cannot be removed:
 *   node_modules/expo-file-system/ios/Legacy/FileSystemHelpers.swift
 *     -> PHPhotoLibrary.authorizationStatus(...), PHAsset.fetchAssets(...)
 *   node_modules/expo-file-system/ios/Legacy/EXFileSystemAssetLibraryHandler.m
 *   node_modules/expo-file-system/ios/Legacy/FileSystemLegacyModule.swift
 * Apple's scanner sees those symbols in the linked binary whether or not a line
 * of Kaidenz JavaScript ever calls them. It does not, and the purpose string
 * says so.
 *
 * WHAT THIS HOLDS: while a package that links PhotoKit is in the dependency
 * tree, app.json must declare NSPhotoLibraryUsageDescription. Delete the key
 * and this goes red here, on a laptop, in a second - instead of forty minutes
 * later in App Store Connect after a build has been spent.
 *
 * It reads package-lock.json rather than node_modules so it runs in a clean
 * checkout with no install.
 *
 * Zero dependencies on purpose. Run: npm test
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const repoRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (rel) => JSON.parse(readFileSync(join(repoRoot, rel), 'utf8'));

/**
 * Packages that ship iOS native source referencing a sensitive-data framework,
 * and the Info.plist key Apple therefore demands. Measured by grepping every
 * .h/.m/.mm/.swift under node_modules for PHPhotoLibrary / PHAsset /
 * UIImagePickerController / PHPicker on 3 Sep 2026 (run 1229). Only
 * expo-file-system matched with real API calls; react-native's single hit is a
 * comment in Libraries/Network/RCTNetworking.h and links nothing.
 *
 * If a future dependency drags in another one of these, add it here WITH the
 * file and line you measured it at.
 */
const PACKAGES_THAT_FORCE_A_PURPOSE_STRING = [
  {
    packageName: 'expo-file-system',
    key: 'NSPhotoLibraryUsageDescription',
    evidence:
      'expo-file-system/ios/Legacy/FileSystemHelpers.swift:106 PHPhotoLibrary.authorizationStatus(for: .readWrite)',
  },
];

const lockfilePackages = () => Object.keys(readJson('package-lock.json').packages ?? {});

const isInDependencyTree = (name) =>
  lockfilePackages().some(
    (path) => path === `node_modules/${name}` || path.endsWith(`/node_modules/${name}`)
  );

const infoPlist = () => readJson('app.json').expo?.ios?.infoPlist ?? {};

for (const { packageName, key, evidence } of PACKAGES_THAT_FORCE_A_PURPOSE_STRING) {
  test(`${packageName} is still in the tree, so app.json must declare ${key}`, () => {
    if (!isInDependencyTree(packageName)) {
      // The dependency is gone, so Apple has nothing to scan and the key is no
      // longer required. Nothing to hold.
      return;
    }
    const value = infoPlist()[key];
    assert.ok(
      typeof value === 'string',
      `app.json expo.ios.infoPlist is missing ${key}. ${packageName} links PhotoKit ` +
        `(${evidence}), so App Store Connect will fail processing with Apple ` +
        `error 90683 and throw the build away AFTER eas submit reports success.`
    );
    assert.ok(
      value.trim().length >= 40,
      `${key} is present but too short to be a real user-facing explanation: ${JSON.stringify(value)}`
    );
  });
}

test('the photo-library purpose string does not claim a feature the app does not have', () => {
  // A string that describes a use Kaidenz does not have is a false statement to
  // Apple and to the athlete. Nothing in app/, components/, lib/ or context/
  // imports expo-file-system or opens a picker - measured 3 Sep 2026, run 1229.
  // So the string must not promise uploading, choosing, saving or attaching.
  const value = infoPlist().NSPhotoLibraryUsageDescription;
  if (typeof value !== 'string') return; // the assertion above owns that case
  const claimsAFeature = /\b(upload|choose|select|pick|save to|attach|share a photo)\b/i;
  assert.ok(
    !claimsAFeature.test(value),
    `NSPhotoLibraryUsageDescription describes a photo feature Kaidenz does not have: ${JSON.stringify(value)}`
  );
});

test('the purpose strings that ARE about real features are still declared', () => {
  // The microphone and speech-recognition strings describe things the athlete
  // can actually do. Guarding them here means a future edit to app.json cannot
  // quietly drop one and repeat this whole episode with a different key.
  const plugins = readJson('app.json').expo?.plugins ?? [];
  const speech = plugins.find(
    (entry) => Array.isArray(entry) && entry[0] === 'expo-speech-recognition'
  );
  assert.ok(speech, 'the expo-speech-recognition plugin entry has gone from app.json');
  assert.ok(
    typeof speech[1]?.microphonePermission === 'string' &&
      speech[1].microphonePermission.length >= 40,
    'microphonePermission must stay a real user-facing sentence'
  );
  assert.ok(
    typeof speech[1]?.speechRecognitionPermission === 'string' &&
      speech[1].speechRecognitionPermission.length >= 40,
    'speechRecognitionPermission must stay a real user-facing sentence'
  );
});
