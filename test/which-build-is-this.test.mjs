/**
 * WHICH BUILD IS THIS?
 *
 * Why this file exists (ops.queue 180, ops.tasks 227):
 *
 * On 18 Aug the COO read App Store Connect and found the live 1.0.1 listing carrying
 * BUILD 10. The record (ops.state 08-release-state) said build 11, uploaded 2 Aug, was
 * the one attached. The submission entered the queue on 30 July; build 11 was uploaded
 * three days later, and a build uploaded after submission does not attach itself to a
 * submission already in the queue. Nobody could settle it, because NOTHING COULD ANSWER
 * THE QUESTION FROM THE OUTSIDE:
 *
 *   - eas.json sets "appVersionSource": "remote" with "autoIncrement": true, so the
 *     build number is decided on Expo's servers and appears NOWHERE in this repository.
 *     No git diff can show it changing. Same defect class as ops.queue 178.
 *   - The Settings screen showed `Constants.expoConfig?.version`, which is "1.0.1" for
 *     build 9, build 10 and build 11 alike. An athlete holding the phone, and Herb
 *     holding the phone, read the same four characters whichever binary they are running.
 *
 * So the one artefact that definitely knows which binary it is - the binary - was not
 * saying. This test pins the fix: the About row identifies the BUILD, not just the
 * marketing version, and when the build number is unavailable it SAYS SO rather than
 * printing "1.0.1" as if that identified anything. Charter B2: nothing non-genuine in
 * any form, and a version string that silently stands in for a build number is exactly
 * that - it reads as an answer and is not one.
 *
 * HOW THIS TEST TRIES NOT TO BE A LIE ITSELF. Run 673 (26 Aug) found a check in this
 * repository that guarded the phone renderer with three regexes over the TEXT of the
 * file, and it stayed green after the entire renderer was disabled with `if (false &&`.
 * So:
 *   Part 1 EXECUTES buildLabel() against real values. Node 22 strips the type
 *          annotations, so the .ts module is imported and CALLED, not read.
 *   Part 2 PARSES app/(tabs)/more/settings.tsx with the repo's own TypeScript compiler
 *          and walks the syntax tree to the JSX attribute. It asserts the About row's
 *          `value` really is a call to buildLabel carrying both facts. An AST cannot be
 *          fooled by the characters still being present in a branch that never runs.
 *
 * Run: npm test
 */

import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import { buildLabel } from '../lib/build-identity.ts'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '..')
const require_ = createRequire(import.meta.url)

// --------------------------------------------------------------------------
// Part 1 - the label is BUILT, by running the code
// --------------------------------------------------------------------------

test('a known version and a known build read as the binary that is installed', () => {
  // The exact question nobody could answer on 18 Aug. Two athletes on 1.0.1 must be
  // able to read out different strings if they are on different binaries.
  assert.equal(buildLabel('1.0.1', '10'), '1.0.1 (10)')
  assert.equal(buildLabel('1.0.1', '11'), '1.0.1 (11)')
  assert.notEqual(buildLabel('1.0.1', '10'), buildLabel('1.0.1', '11'))
})

test('an unavailable build number says so instead of hiding behind the version', () => {
  // expo-application returns null in Expo Go and on any binary that has no native
  // build version. Printing "1.0.1" there would answer a question it cannot answer.
  for (const missing of [null, undefined, '', '   ']) {
    const label = buildLabel('1.0.1', missing)
    assert.equal(label, '1.0.1 (build unknown)', `for ${JSON.stringify(missing)}`)
    assert.notEqual(label, '1.0.1')
  }
})

test('a missing version does not delete a build number that IS known', () => {
  // The build number is the more identifying of the two. Losing it because its
  // neighbour is absent would be the same silence in a different place.
  assert.equal(buildLabel(null, '11'), '— (11)')
  assert.equal(buildLabel(undefined, '11'), '— (11)')
})

test('knowing neither is reported as knowing neither', () => {
  assert.equal(buildLabel(null, null), '— (build unknown)')
})

test('surrounding whitespace is trimmed rather than printed', () => {
  assert.equal(buildLabel(' 1.0.1 ', ' 11 '), '1.0.1 (11)')
})

test('a numeric build number from a native bridge is accepted, not stringified as junk', () => {
  // Application.nativeBuildVersion is typed string | null, but a native bridge that
  // hands back a number must not turn into "[object Object]" or vanish.
  assert.equal(buildLabel('1.0.1', 11), '1.0.1 (11)')
})

// --------------------------------------------------------------------------
// Part 2 - the label REACHES THE SCREEN, read off the syntax tree
// --------------------------------------------------------------------------

const ts = require_(join(repoRoot, 'node_modules/typescript'))
const SETTINGS = 'app/(tabs)/more/settings.tsx'
const settingsSource = readFileSync(join(repoRoot, SETTINGS), 'utf8')
const settingsTree = ts.createSourceFile(SETTINGS, settingsSource, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)

/**
 * Every JSX element in the file, opening tags and self-closing alike.
 *
 * The callback deliberately returns nothing: ts.forEachChild STOPS WALKING the moment
 * its visitor returns anything truthy, so `(child) => jsxElements(child, found)` - which
 * hands back the array - visits exactly one child of the root and reports an empty file.
 * It cost this run a debugging round trip; it is written down so it costs the next one none.
 */
function jsxElements(node, found = []) {
  if (ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) found.push(node)
  node.forEachChild((child) => {
    jsxElements(child, found)
  })
  return found
}

/** The literal text of a JSX attribute, when it is a plain string. */
function stringAttribute(element, name) {
  for (const attribute of element.attributes.properties) {
    if (!ts.isJsxAttribute(attribute)) continue
    if (attribute.name.getText() !== name) continue
    const value = attribute.initializer
    if (value && ts.isStringLiteral(value)) return value.text
  }
  return null
}

function attributeExpression(element, name) {
  for (const attribute of element.attributes.properties) {
    if (!ts.isJsxAttribute(attribute)) continue
    if (attribute.name.getText() !== name) continue
    const value = attribute.initializer
    if (value && ts.isJsxExpression(value) && value.expression) return value.expression
  }
  return null
}

const aboutRow = jsxElements(settingsTree).find(
  (element) => element.tagName.getText() === 'DetailRow' && stringAttribute(element, 'label') === 'App version',
)

test('the Settings screen still has the About row this is all about', () => {
  assert.ok(aboutRow, `no <DetailRow label="App version" .../> found in ${SETTINGS}`)
})

test('the About row is filled by calling buildLabel, not by a bare version string', () => {
  const expression = attributeExpression(aboutRow, 'value')
  assert.ok(expression, 'the About row has no {expression} for value')
  assert.ok(
    ts.isCallExpression(expression),
    `the About row's value is ${ts.SyntaxKind[expression.kind]}, not a call. It printed ` +
      '`Constants.expoConfig?.version ?? "—"` for three builds running and told nobody which one it was.',
  )
  assert.equal(expression.expression.getText(), 'buildLabel')
  assert.equal(expression.arguments.length, 2, 'buildLabel is called with both facts or neither')
})

test('the two arguments really are the marketing version and the NATIVE build version', () => {
  const [version, build] = attributeExpression(aboutRow, 'value').arguments
  assert.match(
    version.getText(),
    /expoConfig\??\.version/,
    'the first argument no longer reads the app version out of the expo config',
  )
  assert.match(
    build.getText(),
    /nativeBuildVersion/,
    'the second argument must be the NATIVE build version - the number App Store Connect ' +
      'shows in its Build column. Anything read out of app.json is the marketing version again, ' +
      'and eas.json has appVersionSource "remote", so app.json carries no build number at all.',
  )
})

test('expo-application is a declared dependency and not merely present by accident', () => {
  // nativeBuildVersion comes from expo-application. It was on disk as a transitive
  // dependency of expo; a screen that imports it needs it declared, or an unrelated
  // dependency bump can remove the only thing that knows which build this is.
  const manifest = JSON.parse(readFileSync(join(repoRoot, 'package.json'), 'utf8'))
  assert.ok(
    manifest.dependencies['expo-application'],
    'expo-application is imported by the Settings screen but is not in dependencies',
  )
  assert.match(settingsSource, /from ['"]expo-application['"]/)
})

// --------------------------------------------------------------------------
// Part 3 - the release plumbing that made this unanswerable is written down
// --------------------------------------------------------------------------

test('the build number is still decided remotely, and the repo admits it', () => {
  // This does NOT assert remote versioning is wrong - autoIncrement on Expo's servers
  // is a reasonable choice. It asserts that the choice stays visible, because it is the
  // reason no git diff could ever show which commit became build 10 or build 11.
  const eas = JSON.parse(readFileSync(join(repoRoot, 'eas.json'), 'utf8'))
  assert.equal(eas.cli.appVersionSource, 'remote')
  assert.equal(eas.build.production.autoIncrement, true)
  const appConfig = JSON.parse(readFileSync(join(repoRoot, 'app.json'), 'utf8'))
  assert.equal(
    appConfig.expo.ios?.buildNumber,
    undefined,
    'app.json now carries an ios.buildNumber while eas.json says the build number is ' +
      'decided remotely. One of the two is lying to whoever reads it next.',
  )
})

// --------------------------------------------------------------------------
// Part 4 - the next binary must not go up wearing the version that is already live
// --------------------------------------------------------------------------

test('the marketing version has moved past the release already on the App Store', () => {
  // Read against App Store Connect on 28 Aug (ops.tasks 345): the LIVE release is 1.0.1,
  // and TestFlight builds 9, 10 and 11 are ALL stamped 1.0.1. That is the whole reason
  // queue 180 exists - three different binaries wearing one version string. A 1.0.2 was
  // already sitting in Prepare for Submission with no build attached, so the next build
  // must carry 1.0.2 or it lands under 1.0.1 in TestFlight and cannot be attached to it.
  //
  // This asserts a floor, not an exact number: any later release (1.0.3, 1.1.0) passes.
  // It only fails if the version bump was forgotten or reverted, which is the specific
  // way this ships wrong.
  const LIVE_ON_THE_APP_STORE = [1, 0, 1]

  const appConfig = JSON.parse(readFileSync(join(repoRoot, 'app.json'), 'utf8'))
  const raw = appConfig.expo.version
  assert.match(
    raw ?? '',
    /^\d+\.\d+\.\d+$/,
    `app.json expo.version is ${JSON.stringify(raw)}; Apple needs three dot-separated numbers`,
  )

  const parts = raw.split('.').map(Number)
  const isAfterLive = parts.some(
    (n, i) => n > LIVE_ON_THE_APP_STORE[i] && parts.slice(0, i).every((p, j) => p === LIVE_ON_THE_APP_STORE[j]),
  )
  assert.ok(
    isAfterLive,
    `app.json ships version ${raw}, which is not later than ${LIVE_ON_THE_APP_STORE.join('.')} - ` +
      'the release already live on the App Store. A build uploaded with this version lands in ' +
      'TestFlight under the OLD release and cannot be attached to the pending one.',
  )
})
