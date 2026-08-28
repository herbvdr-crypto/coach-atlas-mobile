/**
 * THE APP HALF OF THE UNCHASED READOUT (ops.queue 299 / ops.tasks 350).
 *
 * The only file in this app that imports expo-notifications. Everything it DECIDES lives
 * in lib/push-registration.ts, which is pure and executed by the test suite; this file is
 * the adapter — permissions, token, channel, listeners, navigation — and is deliberately
 * thin, because none of it can be run off a device.
 *
 * Mounted once, from AuthGate in app/_layout.tsx. Not a screen concern: a notification is
 * tapped from outside the app, so whatever handles it has to be alive before any tab is.
 */
import * as Notifications from 'expo-notifications'
import Constants from 'expo-constants'
import * as SecureStore from 'expo-secure-store'
import { useAuth } from '@clerk/expo'
import { useRouter } from 'expo-router'
import { useEffect, useRef } from 'react'
import { Platform } from 'react-native'
import { registerPushToken } from '@/lib/api'
import { useAthleteState } from '@/context/AthleteStateContext'
import {
  deepLinkForNotification,
  registerForReadoutPush,
  type PermissionStatus,
} from '@/lib/push-registration'

const ASKED_KEY = 'kaidenz.push.asked.v1'

// A readout is worth interrupting for; it is the one thing this app sends. Banner and
// list, no sound — the coach does not need to make a noise to be read.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: false,
    shouldSetBadge: false,
  }),
})

function normalise(status: string): PermissionStatus {
  return status === 'granted' ? 'granted' : status === 'denied' ? 'denied' : 'undetermined'
}

export function useReadoutPush() {
  const { getToken, isSignedIn } = useAuth()
  const { state } = useAthleteState()
  const router = useRouter()

  // A notification can be tapped while signed out (cold start, token still refreshing).
  // Hold the destination rather than dropping it: the athlete tapped a specific session
  // and should land on it once the gate opens, not on the chat tab wondering what happened.
  const pending = useRef<string | null>(null)

  // Sessions the athlete has actually done. isPlanned === false is the completed side of
  // the lifecycle in lib/types.ts; planned, skipped and intent rows are all still ahead of
  // them and none of them can have produced a readout.
  const completedSessionCount = state?.sessions?.filter((s) => s.isPlanned === false).length ?? 0

  useEffect(() => {
    let cancelled = false

    async function go() {
      if (Platform.OS === 'android') {
        // Android refuses to show anything without a channel, silently.
        await Notifications.setNotificationChannelAsync('default', {
          name: 'Coach readouts',
          importance: Notifications.AndroidImportance.DEFAULT,
        }).catch(() => {})
      }

      const projectId =
        (Constants.expoConfig?.extra as { eas?: { projectId?: string } } | undefined)?.eas?.projectId

      const result = await registerForReadoutPush(
        { signedIn: !!isSignedIn, completedSessionCount },
        {
          getPermission: async () => normalise((await Notifications.getPermissionsAsync()).status),
          requestPermission: async () => normalise((await Notifications.requestPermissionsAsync()).status),
          getDeviceToken: async () => (await Notifications.getExpoPushTokenAsync({ projectId })).data,
          sendToServer: async (token) => {
            await registerPushToken(
              () => getToken(),
              token,
              Platform.OS,
              Constants.expoConfig?.version ?? null,
            )
          },
          hasAsked: async () => (await SecureStore.getItemAsync(ASKED_KEY)) === '1',
          rememberAsked: async () => { await SecureStore.setItemAsync(ASKED_KEY, '1') },
        },
      )

      // Never surfaced to the athlete: nobody asked for a push token, so a failure to get
      // one is not their problem. It is logged so that a device in Herb's hand can say why.
      if (!cancelled && result.outcome !== 'registered') {
        console.log(`[push] ${result.outcome}: ${result.reason}`)
      }
    }

    go()
    return () => { cancelled = true }
    // getToken is deliberately absent — see the same note in AthleteStateContext.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSignedIn, completedSessionCount])

  // Taps. Two doors: the app was already running, or it was launched by the tap.
  useEffect(() => {
    function open(data: unknown) {
      const href = deepLinkForNotification(data)
      if (!href) return
      if (isSignedIn) router.push(href as never)
      else pending.current = href
    }

    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      open(response.notification.request.content.data)
    })

    // Cold start: the response that launched the app is not delivered to the listener above.
    Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) open(response.notification.request.content.data)
    })

    return () => sub.remove()
  }, [isSignedIn, router])

  useEffect(() => {
    if (isSignedIn && pending.current) {
      const href = pending.current
      pending.current = null
      router.push(href as never)
    }
  }, [isSignedIn, router])
}
