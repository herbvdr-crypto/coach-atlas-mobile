import { ClerkProvider, useAuth } from '@clerk/expo'
import { tokenCache } from '@clerk/expo/token-cache'
import { Slot, useRouter, useSegments } from 'expo-router'
import { useEffect } from 'react'
import { StatusBar } from 'expo-status-bar'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context'
import { AthleteStateProvider } from '@/context/AthleteStateContext'
import { colors } from '@/lib/theme'

// @clerk/expo (Core 3) ships its own SecureStore-backed token cache —
// no need to hand-roll one against expo-secure-store directly anymore.

function getPublishableKey(): string {
  const key = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY
  if (!key) {
    throw new Error('EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY is missing — check your .env')
  }
  return key
}

const publishableKey = getPublishableKey()

function AuthGate() {
  // Without this, a session with a pending Clerk "session task" briefly
  // reports isSignedIn: false right after sign-in completes, bouncing the
  // user straight back to the sign-in screen even though auth succeeded.
  const { isLoaded, isSignedIn } = useAuth({ treatPendingAsSignedOut: false })
  const segments = useSegments()
  const router = useRouter()

  // PUSH IS STOOD DOWN, DELIBERATELY. ops.queue 360.
  // useReadoutPush() used to be mounted here (ops.queue 299). It is gone, along with the
  // expo-notifications plugin entry in app.json, because that entry writes the
  // aps-environment entitlement and the provisioning profile in use does not carry Push
  // Notifications — the iOS build would not sign. Removing the hook as well as the entry is
  // not tidiness: it asked every athlete for notification permission on startup, and with no
  // FCM key and no token table behind it nothing was ever going to arrive.
  // The decisions survive in lib/push-registration.ts, still pure and still tested. Push
  // returns by restoring the hook and the app.json entry once the profile carries the
  // capability. test/the-build-declares-no-push-capability.test.mjs holds this line.

  useEffect(() => {
    if (!isLoaded) return
    const inAuthGroup = segments[0] === '(auth)'

    if (!isSignedIn && !inAuthGroup) {
      router.replace('/(auth)/sign-in')
    } else if (isSignedIn && inAuthGroup) {
      router.replace('/(tabs)/chat')
    }
  }, [isLoaded, isSignedIn, segments])

  return <Slot />
}

export default function RootLayout() {
  return (
    // SafeAreaProvider must wrap the whole app: every screen's <Screen>/<SafeAreaView>
    // reads its insets from here. Passing initialWindowMetrics gives correct insets on
    // the very first frame, so on Android's mandatory edge-to-edge (SDK 54) content
    // never renders under the status/navigation bars or jumps once measured.
    <SafeAreaProvider initialMetrics={initialWindowMetrics} style={{ backgroundColor: colors.bg }}>
      {/* Light glyphs for the dark surface. */}
      <StatusBar style="light" />
      <KeyboardProvider>
        <ClerkProvider publishableKey={publishableKey} tokenCache={tokenCache}>
          <AthleteStateProvider>
            <AuthGate />
          </AthleteStateProvider>
        </ClerkProvider>
      </KeyboardProvider>
    </SafeAreaProvider>
  )
}