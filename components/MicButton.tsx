/**
 * THE MICROPHONE BUTTON IN THE COACH CHAT. ops.tasks 139.
 *
 * ── THE THREE DESIGN DECISIONS, AND WHY ──────────────────────────────────────────────────
 *
 * 1. ON-DEVICE FIRST, PLATFORM RECOGNISER, NOT A TRANSCRIPTION API.
 *    Chosen because of what this app is, not because it is cheaper. The platform recogniser
 *    accepts CONTEXTUAL STRINGS — a vocabulary handed to it BEFORE it listens (iOS:
 *    SFSpeechRecognitionRequest.contextualStrings). That is the mechanism that stops "CSS"
 *    coming back as "see ess ess", and it beats repairing a transcript afterwards because it
 *    changes what the recogniser is willing to produce. lib/speech-vocabulary.ts holds the
 *    list. A general transcription API would need the audio to leave the device, and this
 *    company's standing complaint is being told something is fine when it is not.
 *    `requiresOnDeviceRecognition` is set from `supportsOnDeviceRecognition()`, so where the
 *    device can do it, the audio never leaves the phone. Where it cannot, it falls back to
 *    the platform's own service — Apple's or Google's — and that is what the privacy
 *    declaration has to say. See MIC_PRIVACY_NOTE below; it is exported so it can be read.
 *
 * 2. TAP TO START, TAP TO STOP — not press-and-hold.
 *    Herb's own framing: cold wet hands, just off a bike. Press-and-hold asks someone with
 *    numb fingers to keep a steady contact for forty seconds and loses the whole answer if
 *    they slip; it also means the phone cannot be put down on a bench mid-sentence. Tap to
 *    toggle costs one extra tap and cannot lose anything.
 *
 * 3. THE TRANSCRIPT IS CORRECTABLE BEFORE IT SENDS. NON-NEGOTIABLE.
 *    This component has no access to the send path at all. It streams text OUT through
 *    onTranscript and the chat screen writes it into the ordinary composer, where the athlete
 *    reads it, edits it, and presses send themselves. There is no auto-send and no timer.
 *
 * ── WHAT STILL NEEDS A HUMAN ──────────────────────────────────────────────────────────────
 * This is 1.0.3. It needs `npx expo prebuild` and a new dev build (a native module was
 * added), a device test — a simulator has no usable microphone — and an App Store Connect
 * privacy-declaration change that only Herb can press. All three are written up in the run
 * report against ops.tasks 139.
 */
import { useCallback, useEffect, useRef, useState } from 'react'
import { Alert, TouchableOpacity, View } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition'
import { colors } from '@/lib/theme'
import { TRIATHLON_VOCABULARY, correctTranscript } from '@/lib/speech-vocabulary'

/**
 * What the App Store Connect privacy declaration has to say, kept next to the code that
 * makes it true so the two cannot drift apart.
 */
export const MIC_PRIVACY_NOTE =
  'Audio is captured only while the athlete holds the microphone active in the coach chat. ' +
  'Where the device supports on-device recognition the audio never leaves the phone. Where it ' +
  'does not, the audio is sent to the operating system vendor (Apple or Google) for ' +
  'transcription under their terms. Kaidenz never stores the audio and never uploads it. Only ' +
  'the text the athlete chooses to send reaches our servers, exactly as if they had typed it.'

/** BCP-47. British English: the athletes are UK-based and it changes how numbers are heard. */
const LOCALE = 'en-GB'

interface MicButtonProps {
  /** Disabled while a message is in flight, same as the send button. */
  disabled?: boolean
  /**
   * Called on every recognition event, partial and final. `text` is the corrected transcript
   * of the CURRENT dictation only — the caller is responsible for appending it to whatever
   * was already typed.
   */
  onTranscript: (text: string, isFinal: boolean) => void
  /** Called when dictation starts, so the caller can snapshot the existing composer text. */
  onStart?: () => void
  /** Called with plain-English copy the athlete can act on. */
  onError?: (message: string) => void
}

export function MicButton({ disabled, onTranscript, onStart, onError }: MicButtonProps) {
  const [listening, setListening] = useState(false)
  /** Guards against a stop() that races an in-flight start(). */
  const starting = useRef(false)

  useSpeechRecognitionEvent('start', () => {
    starting.current = false
    setListening(true)
  })

  useSpeechRecognitionEvent('end', () => {
    starting.current = false
    setListening(false)
  })

  useSpeechRecognitionEvent('result', (event) => {
    const spoken = event.results?.[0]?.transcript ?? ''
    onTranscript(correctTranscript(spoken), event.isFinal)
  })

  useSpeechRecognitionEvent('error', (event) => {
    starting.current = false
    setListening(false)
    if (event.error === 'aborted' || event.error === 'no-speech') return
    onError?.(errorCopy(event.error))
  })

  // If the screen goes away mid-sentence, stop the recogniser rather than leave the
  // microphone open behind a screen the athlete has left.
  useEffect(() => {
    return () => {
      try {
        ExpoSpeechRecognitionModule.abort()
      } catch {
        // The module is not present on web; nothing to abort.
      }
    }
  }, [])

  const stop = useCallback(() => {
    setListening(false)
    try {
      ExpoSpeechRecognitionModule.stop()
    } catch {
      /* already stopped */
    }
  }, [])

  const start = useCallback(async () => {
    if (starting.current) return
    starting.current = true

    if (!ExpoSpeechRecognitionModule.isRecognitionAvailable()) {
      starting.current = false
      onError?.(
        'This phone has no speech recognition available, so the microphone button will not work here. You can still type your message.',
      )
      return
    }

    const permission = await ExpoSpeechRecognitionModule.requestPermissionsAsync()
    if (!permission.granted) {
      starting.current = false
      Alert.alert(
        'Microphone access is off',
        'Kaidenz needs the microphone to turn what you say into text. You can turn it on in Settings, or just type your message instead.',
      )
      return
    }

    onStart?.()

    ExpoSpeechRecognitionModule.start({
      lang: LOCALE,
      // Partial results, so the athlete watches the words appear and can tell straight away
      // that it has misheard them, rather than finding out after a long silence.
      interimResults: true,
      // Do not cut them off after one sentence — describing a week takes several.
      continuous: true,
      // The whole reason this is the platform recogniser and not a generic API.
      contextualStrings: [...TRIATHLON_VOCABULARY],
      // Keep the audio on the phone wherever the phone can do it.
      requiresOnDeviceRecognition: ExpoSpeechRecognitionModule.supportsOnDeviceRecognition(),
    })
  }, [onError, onStart])

  const toggle = useCallback(() => {
    if (listening) stop()
    else void start()
  }, [listening, start, stop])

  return (
    <TouchableOpacity
      onPress={toggle}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled, selected: listening }}
      accessibilityLabel={listening ? 'Stop dictating' : 'Dictate a message'}
      accessibilityHint={
        listening
          ? 'Stops listening. What you said stays in the box so you can check it before sending.'
          : 'Speak instead of typing. Your words appear in the message box so you can edit them before sending.'
      }
      style={{
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        borderWidth: 1,
        borderColor: listening ? colors.danger : colors.line,
        backgroundColor: listening ? 'rgba(239,68,68,0.14)' : colors.card,
        opacity: disabled ? 0.4 : 1,
      }}
    >
      {listening ? (
        // A filled square is the universal "this is recording, press to stop" shape, and it
        // reads at arm's length in sunlight better than a coloured microphone does.
        <View style={{ width: 12, height: 12, borderRadius: 2, backgroundColor: colors.danger }} />
      ) : (
        <Ionicons name="mic-outline" size={18} color={colors.ink2} />
      )}
    </TouchableOpacity>
  )
}

/** Plain English, because this copy is read by an athlete standing next to a pool. */
function errorCopy(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Kaidenz does not have permission to use the microphone. You can turn it on in Settings, or type your message instead.'
    case 'network':
      return 'Dictation needs a connection right now and could not reach it. Try again somewhere with signal, or type your message.'
    case 'language-not-supported':
      return 'This phone cannot dictate in English (UK). You can type your message instead.'
    case 'busy':
      return 'The phone is already listening to something else. Try again in a moment.'
    case 'audio-capture':
    case 'interrupted':
      return 'Something else took over the microphone — a call or an alarm. Tap the microphone again to carry on.'
    default:
      return 'Dictation stopped unexpectedly. Anything already heard is still in the box, and you can carry on typing.'
  }
}
