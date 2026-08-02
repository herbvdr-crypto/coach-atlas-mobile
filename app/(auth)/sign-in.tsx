import { useSignIn } from '@clerk/expo'
import { useSignInWithGoogle } from '@clerk/expo/google'
import { useSignInWithApple } from '@clerk/expo/apple'
import { useRouter, type Href } from 'expo-router'
import { useState } from 'react'
import { Text, TextInput, TouchableOpacity, View, ActivityIndicator, Platform, Linking } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller'
import { colors } from '@/lib/theme'

// ── Auth strategy note (Jul 2026) ───────────────────────────────
// Google sign-in here is the NATIVE flow (Android Credential Manager /
// iOS ASAuthorization) via @clerk/expo/google — no browser, no redirect.
// The previous browser-based useSSO flow created sessions whose
// browser→native handoff silently died on the production Clerk instance
// (~30-60s after sign-in; reproduced on 3.7.2 and 3.7.8 store builds).
// Native flow creates the session directly on the app's own client, so
// the failing mechanism doesn't exist. Requires: expo-crypto, Google
// Cloud Android OAuth clients (per signing cert SHA), the Web client id,
// and env vars EXPO_PUBLIC_CLERK_GOOGLE_WEB_CLIENT_ID /
// EXPO_PUBLIC_CLERK_GOOGLE_ANDROID_CLIENT_ID.
//
// The email-code path exists because SSO-created web accounts have no
// password — without it, those users could never sign in on mobile.

export default function SignInScreen() {
  // Core 3 API: factor methods return { error } instead of throwing,
  // and signIn.finalize() replaces the old setActive() call.
  const { signIn, fetchStatus } = useSignIn()
  const { startGoogleAuthenticationFlow } = useSignInWithGoogle()
  // Native Sign in with Apple — required by App Store guideline 4.8 because we
  // offer Google. iOS-only (see the gated button below); hidden on Android.
  const { startAppleAuthenticationFlow } = useSignInWithApple()
  const router = useRouter()

  const [mode, setMode] = useState<'password' | 'code'>('password')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [googleSubmitting, setGoogleSubmitting] = useState(false)
  const [appleSubmitting, setAppleSubmitting] = useState(false)
  const submitting = fetchStatus === 'fetching'

  function clerkMessage(e: unknown, fallback: string): string {
    const err = e as { errors?: { message?: string }[]; message?: string }
    return err?.errors?.[0]?.message ?? err?.message ?? fallback
  }

  async function finalizeSignIn() {
    if (signIn.status === 'complete') {
      await signIn.finalize({
        navigate: ({ session, decorateUrl }) => {
          if (session?.currentTask) return
          router.replace(decorateUrl('/(tabs)/chat') as Href)
        },
      })
    } else {
      setError('Additional verification required — finish this on web for now.')
    }
  }

  async function onSubmitPassword() {
    setError(null)
    const { error: signInError } = await signIn.password({ emailAddress: email, password })
    if (signInError) {
      setError(clerkMessage(signInError, 'Sign-in failed'))
      return
    }
    await finalizeSignIn()
  }

  async function onSendCode() {
    setError(null)
    if (!email.trim()) {
      setError('Enter your email first')
      return
    }
    const { error: sendError } = await signIn.emailCode.sendCode({ emailAddress: email.trim() })
    if (sendError) {
      setError(clerkMessage(sendError, "Couldn't send the code"))
      return
    }
    setCodeSent(true)
  }

  async function onVerifyCode() {
    setError(null)
    const { error: verifyError } = await signIn.emailCode.verifyCode({ code: code.trim() })
    if (verifyError) {
      setError(clerkMessage(verifyError, 'Invalid code'))
      return
    }
    await finalizeSignIn()
  }

  async function onGoogleSignIn() {
    setError(null)
    setGoogleSubmitting(true)
    try {
      const { createdSessionId, setActive } = await startGoogleAuthenticationFlow()
      if (createdSessionId && setActive) {
        await setActive({ session: createdSessionId })
        // Do NOT navigate here — AuthGate reacts to isSignedIn flipping
        // and owns the post-sign-in redirect. Navigating from here races
        // it (see the doctrine comment history in this file's git log).
      }
      // No createdSessionId without an error = user dismissed the sheet.
    } catch (err) {
      const msg = clerkMessage(err, 'Google sign-in failed')
      // User-cancel of the native sheet isn't an error worth showing.
      if (!/cancel/i.test(msg)) setError(msg)
    } finally {
      setGoogleSubmitting(false)
    }
  }

  async function onAppleSignIn() {
    setError(null)
    setAppleSubmitting(true)
    try {
      const { createdSessionId, setActive } = await startAppleAuthenticationFlow()
      if (createdSessionId && setActive) {
        await setActive({ session: createdSessionId })
        // Do NOT navigate here — AuthGate reacts to isSignedIn flipping and
        // owns the post-sign-in redirect (same contract as Google above).
      }
      // No createdSessionId without an error = user dismissed the Apple sheet.
    } catch (err) {
      const msg = clerkMessage(err, 'Apple sign-in failed')
      if (!/cancel/i.test(msg)) setError(msg)
    } finally {
      setAppleSubmitting(false)
    }
  }

  function switchMode(next: 'password' | 'code') {
    setMode(next)
    setError(null)
    setCode('')
    setCodeSent(false)
  }

  const busy = submitting || googleSubmitting || appleSubmitting

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* KeyboardAwareScrollView (a) auto-scrolls the focused field above the
          keyboard, (b) lets the user scroll down to reach the submit button
          when the keyboard is up, and (c) dismisses the keyboard on a downward
          drag — the number-pad code field has no return key otherwise, which is
          how users got stuck with the keyboard covering the button.
          flexGrow:1 + justifyContent:center keeps the form vertically centred
          when the keyboard is closed, preserving the original look. */}
      <KeyboardAwareScrollView
        contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        bottomOffset={24}
        showsVerticalScrollIndicator={false}
      >
      <Text style={{ fontSize: 30, fontWeight: '800', letterSpacing: -0.5, color: colors.ink, marginBottom: 4 }}>
        Kaidenz
      </Text>
      <Text style={{ fontSize: 14, color: colors.ink2, marginBottom: 28 }}>Your AI triathlon coach</Text>

      <TouchableOpacity
        onPress={onGoogleSignIn}
        disabled={busy}
        style={{
          backgroundColor: '#fff',
          borderRadius: 10,
          padding: 14,
          alignItems: 'center',
          marginBottom: 20,
        }}
      >
        {googleSubmitting ? (
          <ActivityIndicator color="#111827" />
        ) : (
          <Text style={{ color: '#111827', fontWeight: '600' }}>Continue with Google</Text>
        )}
      </TouchableOpacity>

      {/* Sign in with Apple — iOS only (guideline 4.8). Hidden on Android,
          where an Apple button makes no sense; web shows it via Clerk's
          hosted components once the connection is enabled in the dashboard. */}
      {Platform.OS === 'ios' && (
        <TouchableOpacity
          onPress={onAppleSignIn}
          disabled={busy}
          style={{
            backgroundColor: '#000',
            borderRadius: 10,
            padding: 14,
            alignItems: 'center',
            marginBottom: 20,
            borderWidth: 1,
            borderColor: '#2A2A2A',
          }}
        >
          {appleSubmitting ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <Text style={{ color: '#fff', fontWeight: '600' }}> Continue with Apple</Text>
          )}
        </TouchableOpacity>
      )}

      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 20 }}>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.line }} />
        <Text style={{ marginHorizontal: 10, color: colors.ink3, fontSize: 12 }}>OR</Text>
        <View style={{ flex: 1, height: 1, backgroundColor: colors.line }} />
      </View>

      <TextInput
        placeholder="Email"
        placeholderTextColor={colors.ink3}
        autoCapitalize="none"
        keyboardType="email-address"
        value={email}
        onChangeText={setEmail}
        style={inputStyle}
      />

      {mode === 'password' && (
        <TextInput
          placeholder="Password"
          placeholderTextColor={colors.ink3}
          secureTextEntry
          value={password}
          onChangeText={setPassword}
          style={inputStyle}
        />
      )}

      {mode === 'code' && codeSent && (
        <TextInput
          placeholder="6-digit code from your email"
          placeholderTextColor={colors.ink3}
          keyboardType="number-pad"
          value={code}
          onChangeText={setCode}
          style={inputStyle}
        />
      )}

      {error ? <Text style={{ color: '#FCA5A5', marginBottom: 12 }}>{error}</Text> : null}

      {mode === 'password' ? (
        <TouchableOpacity onPress={onSubmitPassword} disabled={busy} style={primaryBtn}>
          {submitting ? <ActivityIndicator color="#08131F" /> : <Text style={btnText}>Sign in</Text>}
        </TouchableOpacity>
      ) : !codeSent ? (
        <TouchableOpacity onPress={onSendCode} disabled={busy} style={primaryBtn}>
          {submitting ? <ActivityIndicator color="#08131F" /> : <Text style={btnText}>Email me a sign-in code</Text>}
        </TouchableOpacity>
      ) : (
        <TouchableOpacity onPress={onVerifyCode} disabled={busy} style={primaryBtn}>
          {submitting ? <ActivityIndicator color="#08131F" /> : <Text style={btnText}>Verify & sign in</Text>}
        </TouchableOpacity>
      )}

      <TouchableOpacity
        onPress={() => switchMode(mode === 'password' ? 'code' : 'password')}
        disabled={busy}
        style={{ marginTop: 16, alignItems: 'center' }}
      >
        <Text style={{ color: colors.ink2, fontSize: 13 }}>
          {mode === 'password' ? 'No password? Email me a sign-in code' : 'Use password instead'}
        </Text>
      </TouchableOpacity>

      {/* SIGN-UP IS WEB-ONLY. Accounts are created on kaidenz.ai — onboarding, plan
          selection and the first coaching pass all happen there. Without saying so, a new
          user arrives at a sign-in screen with no way forward and no explanation. */}
      <View style={{ marginTop: 28, paddingTop: 18, borderTopWidth: 1, borderTopColor: colors.line }}>
        <Text style={{ color: colors.ink3, fontSize: 13, textAlign: 'center', lineHeight: 19 }}>
          New to Kaidenz? Accounts are created on the web.
        </Text>
        <TouchableOpacity
          onPress={() => Linking.openURL('https://kaidenz.ai')}
          style={{ marginTop: 8, alignItems: 'center' }}
        >
          <Text style={{ color: colors.accent, fontSize: 13, fontWeight: '600' }}>
            Sign up at kaidenz.ai
          </Text>
        </TouchableOpacity>
        <Text style={{ color: colors.ink3, fontSize: 12, textAlign: 'center', marginTop: 8, lineHeight: 17 }}>
          Set up your profile and plan there first, then sign in here.
        </Text>
      </View>
      </KeyboardAwareScrollView>
    </SafeAreaView>
  )
}

const inputStyle = {
  borderWidth: 1,
  borderColor: colors.line,
  backgroundColor: colors.card,
  color: colors.ink,
  borderRadius: 10,
  padding: 13,
  marginBottom: 12,
}

const primaryBtn = {
  backgroundColor: colors.accent,
  borderRadius: 10,
  padding: 14,
  alignItems: 'center' as const,
}

const btnText = { color: '#08131F', fontWeight: '700' as const }