import { ClerkProvider, useAuth } from '@clerk/expo'
import { tokenCache } from '@clerk/expo/token-cache'
import { Slot, useRouter, useSegments } from 'expo-router'
import { useEffect } from 'react'
import { StatusBar } from 'expo-status-bar'
import { KeyboardProvider } from 'react-native-keyboard-controller'
import { SafeAreaProvider, initialWindowMetrics } from 'react-native-safe-area-context'
import { AthleteStateProvider } from '@/context/AthleteStateContext'
import { useReadoutPush } from '@/lib/use-readout-push'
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

  // ops.queue 299: registers this device for readout notifications, and routes a tapped
  // notification to the session it was about. Mounted here rather than on a screen because
  // a notification is tapped from OUTSIDE the app — the handler has to exist before any tab does.
  useReadoutPush()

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