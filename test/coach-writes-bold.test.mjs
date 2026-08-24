/**
 * THE COACH WRITES BOLD AND THE PHONE PRINTS ASTERISKS. ops.queue 127, ops.tasks 167.
 *
 * ── THE REPRODUCTION ──────────────────────────────────────────────────────────────────────
 * App Store screenshot 01, "A coach that reads your data", is THIS screen — the Coach tab —
 * and it shows Kai's reply containing the literal characters **Warm-up (~400m)** and
 * **Main set (~1600m)**. app/(tabs)/chat.tsx rendered `{item.text}` straight into a <Text>.
 *
 * Measured in production, project oovhoenbglifxgiiajsc, 24 Aug 2026, role='assistant':
 *   188 turns · 104 with **bold** · 33 with a bullet · 8 with a numbered list
 *              ·   0 with a heading ·  0 with a link ·  0 with code
 * So this is not one screenshot: 55% of every coach reply showed its own markers.
 *
 * ── WHY THIS SUITE LOOKS LIKE THE WEB ONE ON PURPOSE ──────────────────────────────────────
 * The parser is duplicated, because coach-atlas and coach-atlas-mobile are separate git
 * repositories and no import and no test can span them. Bytes cannot be compared, so
 * BEHAVIOUR is pinned instead: the cases below are deliberately the same cases as
 * coach-atlas/test/the-coach-writes-bold-and-the-app-prints-asterisks.test.ts. If either
 * copy drifts, its own suite goes red on its own machine. An athlete reading the same reply
 * on the phone and on the laptop must see the same session.
 *
 * ── WHAT IT CAN AND CANNOT PROVE ──────────────────────────────────────────────────────────
 * The web suite renders its component with react-dom/server and asserts on real HTML. There
 * is no equivalent here — this repo has no react-test-renderer and adding one to run a test
 * is a larger change than the fix. So this suite proves the PARSE exactly, and checks the
 * WIRING by reading app/(tabs)/chat.tsx. The wiring check is the weaker of the two and is
 * written to fail both on the absence of the new call and on the presence of the old raw
 * render, so deleting the fix cannot leave it green.
 *
 * Run: npm test   (package.json passes --experimental-strip-types so a .ts module can be
 * imported here; node 22 strips type annotations without a build step)
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseCoachMarkup, coachTextToPlain } from '../lib/coach-markup.ts'

const here = dirname(fileURLToPath(import.meta.url))

/** Every character the surface will draw, markers excluded. */
const drawn = (text) =>
  parseCoachMarkup(text)
    .flatMap((b) => (b.kind === 'paragraph' ? b.spans : b.items.flat()))
    .map((s) => s.text)
    .join('\n')

const SCREENSHOT_01 =
  "Here's Thursday's swim:\n\n" +
  '**Warm-up (~400m)**\n' +
  '200m easy free, 4x50m drill\n\n' +
  '**Main set (~1600m)**\n' +
  '8x200m at CSS +2s, 20s rest'

test('screenshot 01: no marker is drawn, and both headers are bold', () => {
  const out = drawn(SCREENSHOT_01)
  assert.ok(!out.includes('**'), `a marker survived into the drawn text:\n${out}`)

  const bold = parseCoachMarkup(SCREENSHOT_01)
    .flatMap((b) => (b.kind === 'paragraph' ? b.spans : b.items.flat()))
    .filter((s) => s.bold)
    .map((s) => s.text)
  assert.deepEqual(bold, ['Warm-up (~400m)', 'Main set (~1600m)'])
})

test('the tilde and the words around the bold survive', () => {
  const out = drawn(SCREENSHOT_01)
  assert.ok(out.includes('~400m') && out.includes('~1600m'))
  assert.ok(out.includes('200m easy free, 4x50m drill'))
  assert.ok(out.includes('8x200m at CSS +2s, 20s rest'))
})

test('bullet lines become one list and the markers are never drawn', () => {
  const blocks = parseCoachMarkup('This week:\n- ride Tuesday\n- long run Saturday\n* swim Sunday')
  const lists = blocks.filter((b) => b.kind === 'bullets')
  assert.equal(lists.length, 1, 'three consecutive bullets must be ONE list, not three')
  assert.equal(lists[0].items.length, 3)
  const out = drawn('This week:\n- ride Tuesday\n* swim Sunday')
  assert.ok(!out.includes('- ride') && !out.includes('* swim'), out)
  assert.ok(out.includes('ride Tuesday'))
})

test('numbered lines become one ordered list and the numbers are not drawn twice', () => {
  const blocks = parseCoachMarkup('Do this:\n1. easy 20min\n2. 4x3min hard\n3. cool down')
  const lists = blocks.filter((b) => b.kind === 'numbers')
  assert.equal(lists.length, 1)
  assert.equal(lists[0].items.length, 3)
  const out = drawn('Do this:\n1. easy 20min')
  assert.ok(!out.includes('1. easy'), out)
  assert.ok(out.includes('easy 20min'))
})

test('italic, both spellings', () => {
  for (const src of ['that was *really* strong', 'that was _really_ strong']) {
    const spans = parseCoachMarkup(src)[0].spans
    assert.ok(spans.some((s) => s.italic && s.text === 'really'), src)
    assert.ok(!drawn(src).includes('*') && !drawn(src).includes('_'), src)
  }
})

// ── WHAT MUST NOT BE DAMAGED ──────────────────────────────────────────────────────────────
// A renderer that improves the common case and eats a digit is a worse defect than the one it
// replaces: the coaching claim rests on the numbers being right, and a silently swallowed
// character is unfalsifiable from the athlete's side.

test('set notation and arithmetic are never mistaken for emphasis', () => {
  const src = '4*100m at 1:45, then 3 * 2min efforts'
  assert.equal(drawn(src), src)
  assert.ok(!parseCoachMarkup(src)[0].spans.some((s) => s.italic || s.bold))
})

test('underscores inside words are left alone', () => {
  const src = 'snake_case_name and 2_000 are not italics'
  assert.equal(drawn(src), src)
})

test('an unmatched marker stays visible rather than being silently eaten', () => {
  const src = 'an unclosed **marker stays visible'
  assert.equal(drawn(src), src)
})

test('a hyphen mid-sentence is not a bullet', () => {
  const src = 'recovery HR was 42-45bpm - stable'
  assert.equal(parseCoachMarkup(src).filter((b) => b.kind === 'bullets').length, 0)
  assert.equal(drawn(src), src)
})

test('empty and plain replies are safe', () => {
  assert.doesNotThrow(() => parseCoachMarkup(''))
  assert.equal(drawn('Nice work today.'), 'Nice work today.')
  assert.doesNotThrow(() => parseCoachMarkup(null))
})

test('a long reply does not hang the parser', () => {
  // The first draft of this parser shared one /g RegExp across a recursive call, so its
  // lastIndex was reset by the inner call and the outer loop never terminated: the web
  // suite died with "JavaScript heap out of memory", exit 134, after 71 seconds and 1.9 GB.
  // A hang is a far worse failure than a wrong span, so it gets its own clock here.
  const started = Date.now()
  parseCoachMarkup(('**a** plain _b_ 4*100m\n- item\n1. thing\n').repeat(400))
  assert.ok(Date.now() - started < 3000, 'parsing 400 repetitions took over 3 seconds')
})

test('the plain-text form comes from the same parse as the drawn form', () => {
  const plain = coachTextToPlain(SCREENSHOT_01)
  assert.ok(!plain.includes('**'), plain)
  assert.ok(plain.includes('Warm-up (~400m)'))
})

// ── THE WIRING: THE WEAKER CHECK, SAID SO OUT LOUD ────────────────────────────────────────
test('the chat bubble renders the reply through CoachText, and not raw', () => {
  const src = readFileSync(join(here, '..', 'app', '(tabs)', 'chat.tsx'), 'utf8')
  assert.match(src, /import\s+\{[^}]*CoachText[^}]*\}\s+from\s+["'][^"']*CoachText["']/)
  assert.match(src, /<CoachText[\s\S]{0,200}?text=\{item\.text\}/)

  // Stated as a COUNT, not an absence, because one raw draw is correct and expected: the
  // athlete's own message is shown exactly as they typed it. If someone writes **maybe** to
  // mean they are unsure, that is their sentence and the app must not restyle it. Only the
  // coach's side is parsed. A second raw draw appearing makes this red and somebody has to
  // say which bubble it is.
  const raw = (src.match(/>\s*\{item\.text\}\s*</g) ?? []).length
  assert.equal(
    raw,
    1,
    `${raw} raw draws of item.text found; expected exactly 1 (the athlete's own bubble)`,
  )
  assert.match(src, /item\.role === 'assistant' \? \([\s\S]{0,200}?<CoachText/)
})
