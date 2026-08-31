/**
 * THE BUILD DECLARES NO PUSH CAPABILITY. ops.queue 360, ops.tasks 397.
 *
 * -- WHAT WAS BROKEN ----------------------------------------------------------------------
 * The iOS build would not go through. app.json listed the expo-notifications config plugin,
 * and that plugin is what writes the aps-environment entitlement into the generated iOS
 * project. This app has no committed ios/ directory -- it is prebuilt from app.json on every
 * build -- so the plugin entry IS the capability. The provisioning profile in use, issued
 * 24 July, does not carry Push Notifications. An app that declares an entitlement its
 * profile does not carry does not sign, and Herb could not ship 1.0.3.
 *
 * The chosen path is to stand push down, not to regenerate Apple credentials. So the
 * capability has to be gone from BOTH ends, and this file pins both:
 *
 *  1. THE DECLARATION. And here is the part that was NOT obvious, measured rather than
 *     assumed. Removing the app.json plugins entry DID NOT REMOVE THE ENTITLEMENT. Run 816
 *     ran `npx expo prebuild -p ios` with the entry deleted and the generated
 *     ios/Kaidenz/Kaidenz.entitlements still contained:
 *         <key>aps-environment</key><string>development</string>
 *     Expo SDK 54 applies the config plugin of an INSTALLED package whether or not app.json
 *     lists it -- node_modules/expo-notifications/plugin/build/withNotificationsIOS.js is the
 *     only file in the whole tree that writes that key. The same prebuild with the package
 *     uninstalled produced entitlements containing applesignin and nothing else. So the
 *     load-bearing fact is the DEPENDENCY, and the check that matters most is the last one
 *     in this section. The app.json check stays because the entry is a lie once the package
 *     is gone and would come back first when someone restores push.
 *
 *  2. THE RUNTIME. Nothing in the shipped app may import expo-notifications. This is not
 *     tidiness. lib/use-readout-push.ts called requestPermissionsAsync() on startup, so an
 *     Android build -- which succeeded, and ships from the same commit -- would have asked
 *     every athlete for notification permission and then delivered nothing, because there
 *     is no FCM key and no token table behind it. Asking for a permission you cannot honour
 *     spends the one prompt the platform gives you on nothing at all.
 *
 * -- WHY THE ASSERTIONS ARE PARSED AND NOT GREPPED ----------------------------------------
 * The sibling suite the-lock-screen-knows-when-to-ask.test.mjs says in its own header that a
 * check which only regexes a source file is the weak kind, and that three of them once stayed
 * green with the feature switched off. So the runtime check below walks the TypeScript syntax
 * tree with the repo's own compiler and looks at IMPORT DECLARATIONS only. A comment that
 * mentions expo-notifications -- and several do, on purpose, because they explain why it is
 * gone -- cannot make this file red. Only a real import can.
 *
 * -- WHAT THIS FILE DOES NOT SAY ----------------------------------------------------------
 * It does not say push was a bad idea. lib/push-registration.ts is still here, still pure,
 * and still executed check-by-check by the sibling suite, so the decisions survive intact and
 * push comes back by restoring one hook and one app.json entry once the profile carries the
 * capability. The last test below is the guard on THAT: if someone deletes the pure module
 * while push is stood down, this goes red and says why.
 *
 * Run: npm test
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join, relative } from 'node:path'
import ts from 'typescript'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')

// ------------------------------------------------------- 1: the declaration is gone

test('app.json declares no expo-notifications config plugin', () => {
  const app = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'))
  const plugins = app.expo?.plugins ?? []
  assert.ok(Array.isArray(plugins), 'app.json has no plugins array to check')

  const named = plugins.map((p) => (Array.isArray(p) ? p[0] : p))
  assert.ok(
    !named.includes('expo-notifications'),
    'app.json still lists the expo-notifications plugin -- that entry writes the ' +
      'aps-environment entitlement and the 24 July provisioning profile does not carry it',
  )
})

test('the plugins array survived the removal intact', () => {
  // A removal that took a neighbour with it would be worse than the bug. These are the
  // entries that sat around the deleted one.
  const app = JSON.parse(readFileSync(join(root, 'app.json'), 'utf8'))
  const named = (app.expo?.plugins ?? []).map((p) => (Array.isArray(p) ? p[0] : p))
  for (const keep of ['expo-router', 'expo-secure-store', 'expo-splash-screen']) {
    assert.ok(named.includes(keep), `${keep} is missing from app.json plugins`)
  }
})

test('package.json does not depend on expo-notifications', () => {
  // THE CHECK THAT ACTUALLY HOLDS THE BUILD OPEN. See the header: with this dependency
  // installed, prebuild writes aps-environment into the entitlements no matter what the
  // app.json plugins array says, and the 24 July provisioning profile does not carry it.
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  for (const field of ['dependencies', 'devDependencies']) {
    assert.ok(
      !(pkg[field] ?? {})['expo-notifications'],
      `package.json ${field} still contains expo-notifications -- Expo applies an installed ` +
        'package\'s config plugin even when app.json does not list it, so the iOS build will ' +
        'declare a push capability the provisioning profile does not carry',
    )
  }
})

test('the lockfile does not carry expo-notifications either', () => {
  // EAS builds with `npm ci`, which reads the lockfile and not package.json.
  const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'))
  const hit = Object.keys(lock.packages ?? {}).find((k) => k.endsWith('node_modules/expo-notifications'))
  assert.equal(hit, undefined, `package-lock.json still installs ${hit} -- npm ci would restore the plugin`)
})

// ------------------------------------------------------- 2: nothing calls into it

const SHIPPED = ['app', 'lib', 'components', 'context']

function sourceFiles() {
  const out = []
  for (const top of SHIPPED) {
    const stack = [join(root, top)]
    while (stack.length) {
      const dir = stack.pop()
      for (const entry of readdirSync(dir)) {
        const full = join(dir, entry)
        if (statSync(full).isDirectory()) {
          if (entry !== 'node_modules') stack.push(full)
        } else if (/\.tsx?$/.test(entry)) {
          out.push(full)
        }
      }
    }
  }
  return out
}

function parse(full) {
  return ts.createSourceFile(full, readFileSync(full, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX)
}

function walk(node, fn) {
  fn(node)
  node.forEachChild((c) => walk(c, fn))
}

function importsOf(full) {
  const found = []
  walk(parse(full), (n) => {
    if (ts.isImportDeclaration(n) && ts.isStringLiteral(n.moduleSpecifier)) {
      found.push(n.moduleSpecifier.text)
    }
    // require('expo-notifications') and await import('expo-notifications') count too.
    if (ts.isCallExpression(n)) {
      const isRequire = ts.isIdentifier(n.expression) && n.expression.text === 'require'
      const isDynamic = n.expression.kind === ts.SyntaxKind.ImportKeyword
      if ((isRequire || isDynamic) && n.arguments[0] && ts.isStringLiteral(n.arguments[0])) {
        found.push(n.arguments[0].text)
      }
    }
  })
  return found
}

test('the files this suite guards actually exist', () => {
  // Without this, a rename of app/ or lib/ would empty the sweep below and it would pass
  // by finding nothing at all.
  const files = sourceFiles().map((f) => relative(root, f).split('\\').join('/'))
  assert.ok(files.length > 20, `expected the app's source tree, found ${files.length} files`)
  assert.ok(files.includes('app/_layout.tsx'), 'app/_layout.tsx was not swept')
  assert.ok(files.includes('lib/push-registration.ts'), 'lib/push-registration.ts was not swept')
})

test('no shipped source file imports expo-notifications', () => {
  const offenders = []
  for (const full of sourceFiles()) {
    if (importsOf(full).some((m) => m === 'expo-notifications' || m.startsWith('expo-notifications/'))) {
      offenders.push(relative(root, full).split('\\').join('/'))
    }
  }
  assert.deepEqual(offenders, [], `these files import expo-notifications: ${offenders.join(', ')}`)
})

test('nothing mounts the readout push hook', () => {
  // The import sweep alone would miss a hook that had been emptied out but left mounted;
  // this asserts the call site is gone, which is what stops the permission prompt firing.
  for (const full of sourceFiles()) {
    walk(parse(full), (n) => {
      if (ts.isCallExpression(n) && ts.isIdentifier(n.expression) && n.expression.text === 'useReadoutPush') {
        assert.fail(
          `${relative(root, full).split('\\').join('/')} still calls useReadoutPush() -- ` +
            'that effect asks for notification permission on startup and nothing can deliver',
        )
      }
    })
  }
})

// ------------------------------------------------------- 3: the way back is still here

test('the pure registration module is kept so push can return', () => {
  const src = readFileSync(join(root, 'lib/push-registration.ts'), 'utf8')
  for (const fn of ['shouldAskForPermission', 'registerForReadoutPush', 'deepLinkForNotification']) {
    assert.match(src, new RegExp(`export (async )?function ${fn}\\b`), `push-registration.ts no longer exports ${fn}`)
  }
})
