/**
 * THE MICROPHONE BUTTON IN THE COACH CHAT. ops.tasks 139.
 *
 * ── WHAT THIS SUITE CAN AND CANNOT PROVE ─────────────────────────────────────────────────
 * It CANNOT prove that a phone hears "CSS" correctly. That needs a device and a human voice;
 * a CI box and an iOS simulator both have no usable microphone. That test is written up for
 * Herb as a device check and is NOT claimed here.
 *
 * It CAN prove, on this machine, the two things that would otherwise be claimed in a comment
 * and never checked again:
 *   1. The REPAIR layer. correctTranscript() is a pure function, so every mishearing below is
 *      exercised for real, and — the half that matters more — a set of ordinary English
 *      sentences is asserted to come through UNCHANGED, because a rule that puts a word in an
 *      athlete's mouth is worse than a rule that misses one.
 *   2. The WIRING, by reading the actual source files. Written so that DELETING the fix goes
 *      red, not just so that the happy path goes green: it fails on the absence of the
 *      microphone in the composer AND on the presence of an auto-send from it.
 *
 * Run: npm test
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  correctTranscript,
  TRIATHLON_VOCABULARY,
  CORRECTION_COUNT,
} from '../lib/speech-vocabulary.ts'

const here = dirname(fileURLToPath(import.meta.url))
const repoRoot = join(here, '..')
const read = (rel) => readFileSync(join(repoRoot, rel), 'utf8')

// ---------------------------------------------------------------------------
// 1. The repair layer, on real triathlon vocabulary
// ---------------------------------------------------------------------------

/** [what a recogniser hands back, what the coach must receive] */
const MISHEARINGS = [
  ['my see ess ess is one thirty eight', 'my CSS is one thirty eight'],
  ['I want to work on my c s s', 'I want to work on my CSS'],
  ['critical swim speed came down', 'critical swim speed (CSS) came down'],
  ['my f t p is two eighty', 'my FTP is two eighty'],
  ['t s s was three hundred last week', 'TSS was three hundred last week'],
  ['r p e was about seven', 'RPE was about seven'],
  ['h r v dropped overnight', 'HRV dropped overnight'],
  ['l t h r is one sixty two', 'LTHR is one sixty two'],
  ['my v o two max went up', 'my VO2 max went up'],
  ['I am racing a seventy point three in June', 'I am racing a 70.3 in June'],
  ['building towards one hundred and forty point six', 'building towards 140.6'],
  ['I did a half iron man last year', 'I did a Half Ironman last year'],
  ['the iron man in Bolton', 'the Ironman in Bolton'],
  ['I rode it on swift', 'I rode it on Zwift'],
  ['a swift race last night', 'a Zwift race last night'],
  ['did it on the watt bike', 'did it on the Wattbike'],
  ['I ran the park run on Saturday', 'I ran the parkrun on Saturday'],
  ['we did a fart lick session', 'we did a fartlek session'],
  ['there was some de coupling on the long ride', 'there was some decoupling on the long ride'],
  ['my s wolf is coming down', 'my SWOLF is coming down'],
  ['keep it in zone two', 'keep it in zone 2'],
  ['I ran a five k', 'I ran a 5k'],
  ['a ten k off the bike', 'a 10k off the bike'],
  ['that was a new p b', 'that was a new PB'],
]

for (const [heard, expected] of MISHEARINGS) {
  test(`repairs: "${heard}"`, () => {
    assert.equal(correctTranscript(heard), expected)
  })
}

/**
 * THE OTHER HALF, AND THE MORE IMPORTANT ONE. These are ordinary sentences an athlete could
 * plausibly say. If a rule ever gets greedy, this is where it shows up.
 */
const MUST_NOT_CHANGE = [
  'I felt fine on the swim but the run was a slog',
  'A swift recovery would be nice',
  'I listened to Taylor Swift on the turbo',
  'It was a success, I held the pace all the way',
  'The coupling on the trailer came loose',
  'I ran to the park and back',
  'Ten kilometres felt long today',
  'She said it was pretty painful',
  'We rode past a bike shop and stopped',
  'Max was on the bike next to me',
  'I want to be able to swim further without stopping',
]

for (const sentence of MUST_NOT_CHANGE) {
  test(`leaves ordinary English alone: "${sentence}"`, () => {
    assert.equal(correctTranscript(sentence), sentence)
  })
}

test('a partial transcript is safe to correct — half a word is left alone', () => {
  // Interim results arrive mid-word. The corrector must not mangle them, because the athlete
  // is watching the words appear.
  assert.equal(correctTranscript('my see ess'), 'my see ess')
  assert.equal(correctTranscript('I am racing a seventy'), 'I am racing a seventy')
})

test('empty and whitespace input do not throw', () => {
  assert.equal(correctTranscript(''), '')
  assert.equal(correctTranscript('   '), '')
})

test('the vocabulary handed to the recogniser is non-trivial and free of duplicates', () => {
  assert.ok(TRIATHLON_VOCABULARY.length >= 40, 'contextual bias list has shrunk')
  const seen = new Set(TRIATHLON_VOCABULARY.map((t) => t.toLowerCase()))
  assert.equal(seen.size, TRIATHLON_VOCABULARY.length, 'duplicate term in the bias list')
  for (const must of ['CSS', 'FTP', '70.3', 'Zwift', 'fartlek', 'SWOLF']) {
    assert.ok(TRIATHLON_VOCABULARY.includes(must), `bias list is missing ${must}`)
  }
})

test('the repair rule set has not quietly shrunk', () => {
  assert.ok(CORRECTION_COUNT >= 18, `only ${CORRECTION_COUNT} correction rules remain`)
})

// ---------------------------------------------------------------------------
// 2. The wiring, read off the source rather than described in a comment
// ---------------------------------------------------------------------------

test('the coach chat composer actually renders the microphone', () => {
  const chat = read('app/(tabs)/chat.tsx')
  assert.match(chat, /import\s+\{\s*MicButton\s*\}\s+from\s+'@\/components\/MicButton'/)
  assert.match(chat, /<MicButton\b/, 'MicButton is imported but never rendered')
  assert.match(chat, /onTranscript=\{handleTranscript\}/)
})

test('the microphone writes into the composer and cannot send', () => {
  const chat = read('app/(tabs)/chat.tsx')
  const mic = read('components/MicButton.tsx')

  // The component has no access to the send path at all.
  assert.doesNotMatch(mic, /handleSend|sendChatMessage/, 'MicButton reached the send path')

  // And the chat screen does not wire dictation to send either — the transcript handler must
  // set the input, not dispatch a message.
  const handler = chat.slice(chat.indexOf('const handleTranscript'))
  const handlerBody = handler.slice(0, handler.indexOf('}, [])') + 6)
  assert.match(handlerBody, /setInput\(/, 'the transcript is not written into the composer')
  assert.doesNotMatch(handlerBody, /handleSend/, 'dictation auto-sends — this is non-negotiable')
})

test('the recogniser is given the triathlon vocabulary and keeps audio on the device where it can', () => {
  const mic = read('components/MicButton.tsx')
  assert.match(mic, /contextualStrings:\s*\[\.\.\.TRIATHLON_VOCABULARY\]/)
  assert.match(mic, /requiresOnDeviceRecognition:\s*ExpoSpeechRecognitionModule\.supportsOnDeviceRecognition\(\)/)
  assert.match(mic, /interimResults:\s*true/, 'no partial results — the athlete cannot see it mishearing')
})

test('it is tap-to-toggle, not press-and-hold', () => {
  const mic = read('components/MicButton.tsx')
  assert.match(mic, /onPress=\{toggle\}/)
  assert.doesNotMatch(mic, /onLongPress|onPressIn|onPressOut/, 'press-and-hold crept back in')
})

test('the microphone is released when the screen goes away', () => {
  const mic = read('components/MicButton.tsx')
  assert.match(mic, /useEffect\(\(\)\s*=>\s*\{\s*return\s*\(\)\s*=>/, 'no cleanup on unmount')
  assert.match(mic, /ExpoSpeechRecognitionModule\.abort\(\)/)
})

test('the permission strings are written for an athlete and for App Review, not left as defaults', () => {
  const app = JSON.parse(read('app.json'))
  const entry = app.expo.plugins.find(
    (p) => Array.isArray(p) && p[0] === 'expo-speech-recognition',
  )
  assert.ok(entry, 'expo-speech-recognition is not in the config plugins — Info.plist will be wrong')
  const { microphonePermission, speechRecognitionPermission } = entry[1]
  for (const [name, value] of [
    ['microphonePermission', microphonePermission],
    ['speechRecognitionPermission', speechRecognitionPermission],
  ]) {
    assert.ok(value, `${name} is missing`)
    // Apple rejects, and athletes distrust, the boilerplate the module ships with.
    assert.doesNotMatch(value, /\$\(PRODUCT_NAME\)/, `${name} is still the module default`)
    assert.ok(value.length > 60, `${name} is too terse to explain anything`)
    assert.match(value, /Kaidenz/, `${name} does not name the app`)
  }
  assert.match(
    speechRecognitionPermission,
    /send/i,
    'the speech string must say the athlete decides what is sent',
  )
})

test('the native module is a real dependency, not an aspiration', () => {
  const pkg = JSON.parse(read('package.json'))
  assert.ok(
    pkg.dependencies['expo-speech-recognition'],
    'expo-speech-recognition is imported but not declared — the build would fail',
  )
})

test('what the privacy declaration must say lives next to the code that makes it true', () => {
  const mic = read('components/MicButton.tsx')
  assert.match(mic, /export const MIC_PRIVACY_NOTE/)
  assert.match(mic, /never stores the audio and never uploads it/)
})
