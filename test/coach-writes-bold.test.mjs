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
 * The web suite renders its component with react-dom/server and asserts on real HTML. This
 * one does not install a renderer — but since 27 Aug 2026 it does RUN CoachText and assert
 * on the element tree it builds (see renderCoachText below). So the PARSE and the DRAW are
 * both proved by execution.
 *
 * ONE CHECK IS STILL WEAKER THAN THE REST AND SAYS SO: the WIRING check reads the text of
 * app/(tabs)/chat.tsx, because nothing here can mount a screen. It is written to fail both
 * on the absence of the CoachText call and on the presence of a second raw render.
 *
 * DO NOT ADD A CHECK THAT ONLY REGEXES A SOURCE FILE unless there is no way to run it. The
 * table branch had three such checks and they stayed green with the branch switched off;
 * that is written up in full above renderCoachText, and it cost a run to find.
 *
 * Run: npm test   (package.json passes --experimental-strip-types so a .ts module can be
 * imported here; node 22 strips type annotations without a build step)
 */
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
import vm from 'node:vm'
import { parseCoachMarkup, coachTextToPlain } from '../lib/coach-markup.ts'
import * as coachMarkup from '../lib/coach-markup.ts'

const here = dirname(fileURLToPath(import.meta.url))
const require_ = createRequire(import.meta.url)

/**
 * ── RUNNING THE PHONE RENDERER FOR REAL. ADDED 27 Aug 2026. ───────────────────────────────
 *
 * WHY THIS EXISTS, AND WHAT IT REPLACED. The check on the table branch used to be three
 * regexes over the TEXT of components/CoachText.tsx — `/b\.kind === 'table'/` and friends.
 * It was mutation-checked on 27 Aug by changing the line to `if (false && b.kind ===
 * 'table')`, which switches the whole table renderer off. The suite stayed GREEN: 21 passed,
 * 0 failed. A regex cannot tell a branch that runs from a branch that is dead, because the
 * characters it looks for are still on the line. That is the exact failure the charter names
 * — a suite going green against a file with the fix deleted — and it was sitting in this
 * file.
 *
 * WHY IT WAS A REGEX IN THE FIRST PLACE, and why that reason no longer holds. The header
 * above says this repo has no react-test-renderer and that adding one is a bigger change
 * than the fix. True, and still true. But CoachText.tsx contains NO JSX by deliberate
 * decision, so it is ordinary JavaScript with type annotations: the repo's own typescript
 * strips them, and React.createElement returns plain objects. No renderer is needed to see
 * what the component builds — only `react` (already a dependency) and two stand-ins for the
 * two react-native primitives it uses. Nothing is installed for this.
 *
 * The stand-ins are STRINGS, 'RN.Text' and 'RN.View', so the tree says which primitive was
 * chosen at every node. That matters here: the defect is a table being drawn through the
 * LIST branch, and both branches produce Views. The shape has to be readable, not just the
 * presence of an element.
 */
function renderCoachText(text, style = {}) {
  const ts = require_('typescript')
  const React = require_('react')
  const src = readFileSync(join(here, '..', 'components', 'CoachText.tsx'), 'utf8')
  const js = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.None,
      esModuleInterop: true,
    },
  }).outputText
  const mod = { exports: {} }
  const require_shim = (id) => {
    if (id === 'react') return React
    if (id === 'react-native') return { Text: 'RN.Text', View: 'RN.View' }
    if (id.endsWith('coach-markup')) return coachMarkup
    throw new Error(`CoachText.tsx imported ${id}, which this harness does not stand in for`)
  }
  vm.runInNewContext(js, { module: mod, exports: mod.exports, require: require_shim, console })
  return mod.exports.CoachText({ text, style })
}

/** Every node in the rendered tree, parents before children. */
function nodes(el, out = []) {
  if (el == null || typeof el === 'string' || typeof el === 'number') return out
  if (Array.isArray(el)) {
    for (const c of el) nodes(c, out)
    return out
  }
  out.push(el)
  nodes(el.props?.children, out)
  return out
}

/** Every character the rendered tree actually puts on the screen. */
function rendered(el) {
  const out = []
  const walk = (n) => {
    if (n == null || typeof n === 'boolean') return
    if (typeof n === 'string' || typeof n === 'number') return void out.push(String(n))
    if (Array.isArray(n)) return void n.forEach(walk)
    walk(n.props?.children)
  }
  walk(el)
  return out.join(' ')
}

/** The direct element children of a node, flattened. */
const kids = (el) => {
  const c = el.props?.children
  return (Array.isArray(c) ? c : [c]).flat(9).filter((x) => x && typeof x === 'object')
}

/** Every character the surface will draw, markers excluded. */
const drawn = (text) =>
  parseCoachMarkup(text)
    .flatMap((b) =>
      b.kind === 'paragraph'
        ? b.spans
        : b.kind === 'table'
          ? [b.header, ...b.rows].flat(2)
          : b.items.flat(),
    )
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


// ── THE WEEK THE COACH DREW AS A TABLE ────────────────────────────────────────────────────
/**
 * ADDED 26 Aug 2026. The 24 Aug scope decision said tables were out because the coach had
 * never written one. Re-measured against 214 assistant turns: headings 0, links 0, code 0,
 * block quotes 0 — still — and TABLES 1. conversation_history
 * 28610ff4-1e8a-4206-a783-fc792698e57a, 2 Aug, is Vincent's whole training week as a
 * markdown table, printed on the phone as a wall of pipes and dashes. Same defect, worst
 * form: it is the answer to the question he asked.
 *
 * The web suite asserts the same cases against its own copy of the parser. If either copy
 * drifts, one of the two suites goes red.
 */
const VINCENT_WEEK =
  "**Here's what I'd suggest we build toward:**\n\n" +
  '| Day | Session | ~Duration |\n' +
  '|-----|---------|-----------|\n' +
  '| Mon | Swim | 1h |\n' +
  '| Tue | Bike (gym) | 1h |\n' +
  '| Wed | Run 5km + **calf work** | 1h |'

test("the coach's week is a table, and no pipe or dash is ever drawn", () => {
  const blocks = parseCoachMarkup(VINCENT_WEEK)
  const table = blocks.find((b) => b.kind === 'table')
  assert.ok(table, `no table block: ${JSON.stringify(blocks).slice(0, 300)}`)

  const text = drawn(VINCENT_WEEK)
  assert.ok(!text.includes('|'), text)
  assert.ok(!text.includes('---'), text)

  assert.equal(table.header.length, 3)
  assert.equal(table.rows.length, 3)
  assert.deepEqual(
    table.header.map((c) => c.map((s) => s.text).join('')),
    ['Day', 'Session', '~Duration'],
  )
  assert.deepEqual(
    table.rows.map((r) => r.map((c) => c.map((s) => s.text).join(''))),
    [
      ['Mon', 'Swim', '1h'],
      ['Tue', 'Bike (gym)', '1h'],
      ['Wed', 'Run 5km + calf work', '1h'],
    ],
  )
})

test('bold inside a cell is still emphasis, not printed asterisks', () => {
  const table = parseCoachMarkup(VINCENT_WEEK).find((b) => b.kind === 'table')
  const wed = table.rows[2][1]
  assert.ok(wed.some((s) => s.bold && s.text === 'calf work'), JSON.stringify(wed))
  assert.ok(!wed.some((s) => s.text.includes('*')), JSON.stringify(wed))
})

test('the sentence above the table is still its own paragraph', () => {
  const blocks = parseCoachMarkup(VINCENT_WEEK)
  assert.equal(blocks[0].kind, 'paragraph')
  assert.ok(blocks[0].spans.some((s) => s.bold && s.text.includes('build toward')))
})

// WHEN IN DOUBT, PRINT WHAT THE COACH WROTE.
test('a pipe inside a sentence is not a table', () => {
  const blocks = parseCoachMarkup('Hold 250w | 165bpm on the bike and do not chase the number.')
  assert.equal(blocks.length, 1)
  assert.equal(blocks[0].kind, 'paragraph')
  assert.ok(drawn('Hold 250w | 165bpm on the bike.').includes('250w | 165bpm'))
})

test('pipes with no separator row are left alone rather than guessed into a table', () => {
  const blocks = parseCoachMarkup('| Day | Session |\n| Mon | Swim |')
  assert.ok(!blocks.some((b) => b.kind === 'table'), JSON.stringify(blocks).slice(0, 200))
  assert.ok(drawn('| Day | Session |\n| Mon | Swim |').includes('| Day | Session |'))
})

test('a separator declaring a different number of columns is not trusted', () => {
  const blocks = parseCoachMarkup('| Day | Session | Duration |\n|---|---|\n| Mon | Swim | 1h |')
  assert.ok(!blocks.some((b) => b.kind === 'table'), JSON.stringify(blocks).slice(0, 200))
})

test('the plain-text form of a table is its rows, with the pipes gone', () => {
  const plain = coachTextToPlain(VINCENT_WEEK)
  assert.ok(!plain.includes('|'), plain)
  assert.ok(plain.includes('Day · Session · ~Duration'), plain)
  assert.ok(plain.includes('Wed · Run 5km + calf work · 1h'), plain)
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

// ── THE RENDERER, RUN. NOT READ. ──────────────────────────────────────────────────────────
/**
 * These four replace three regexes over CoachText.tsx that stayed green when the table
 * branch was switched off. Each one below goes red if the branch is disabled, because each
 * one asks the component to build the tree and then looks at what it built.
 */
test('the phone draws the table as a row of cells, and never a pipe or a dash', () => {
  const text = rendered(renderCoachText(VINCENT_WEEK))
  assert.ok(!text.includes('|'), text)
  assert.ok(!text.includes('---'), text)
  assert.ok(!text.includes('•'), `a table was drawn through the bullet branch: ${text}`)
  for (const cell of ['Day', 'Session', '~Duration', 'Mon', 'Swim', 'Bike (gym)', 'calf work']) {
    assert.ok(text.includes(cell), `${cell} was not drawn: ${text}`)
  }
})

test('the phone lays the table out in rows of aligned cells, one Text per cell', () => {
  const table = kids(renderCoachText(VINCENT_WEEK)).find((n) => n.key === 'b1')
  assert.ok(table, 'no table block in the rendered tree')
  const rows = kids(table)
  assert.equal(rows.length, 4, 'header plus three rows')
  for (const row of rows) {
    assert.equal(row.type, 'RN.View')
    assert.equal(row.props.style.flexDirection, 'row', 'cells must sit side by side')
    const cells = kids(row)
    assert.equal(cells.length, 3, `${row.key} drew ${cells.length} cells, expected 3`)
    for (const cell of cells) {
      assert.equal(cell.type, 'RN.Text')
      // flex:1 on every cell is the whole reason the columns line up down the block.
      assert.equal([cell.props.style].flat(9).find((s) => s && s.flex)?.flex, 1)
    }
  }
  assert.deepEqual(kids(rows[2]).map((c) => rendered(c)), ['Tue', 'Bike (gym)', '1h'])
})

test('the header row is the only ruled row, is bold, and is a header to VoiceOver', () => {
  const rows = kids(kids(renderCoachText(VINCENT_WEEK)).find((n) => n.key === 'b1'))
  const [header, ...body] = rows
  assert.equal(header.props.style.borderBottomWidth, 1, 'the rule that names the columns')
  for (const cell of kids(header)) {
    assert.equal(cell.props.accessibilityRole, 'header')
    assert.equal([cell.props.style].flat(9).find((s) => s && s.fontWeight)?.fontWeight, '700')
  }
  for (const row of body) {
    assert.equal(row.props.style.borderBottomWidth, 0)
    for (const cell of kids(row)) assert.equal(cell.props.accessibilityRole, undefined)
  }
})

test('bold inside a drawn cell is a nested Text, not asterisks on the screen', () => {
  const rows = kids(kids(renderCoachText(VINCENT_WEEK)).find((n) => n.key === 'b1'))
  const wed = kids(rows[3])[1]
  const bold = nodes(wed).find((n) => n.type === 'RN.Text' && n.props?.style?.fontWeight === '700')
  assert.ok(bold, `no bold run inside the cell: ${JSON.stringify(wed).slice(0, 300)}`)
  assert.equal(rendered(bold), 'calf work')
  assert.ok(!rendered(wed).includes('*'), rendered(wed))
})

test('the bubble style reaches every cell, so a table is the same ink as the sentence', () => {
  const ink = { color: '#123456', fontSize: 17 }
  const el = renderCoachText(VINCENT_WEEK, ink)
  const rows = kids(kids(el).find((n) => n.key === 'b1'))
  for (const row of rows) {
    for (const cell of kids(row)) {
      assert.ok([cell.props.style].flat(9).includes(ink), `cell ${cell.key} lost the bubble ink`)
    }
  }
  // And the paragraph above it, so the check is not table-only by accident.
  assert.equal(kids(el).find((n) => n.key === 'b0').props.style, ink)
})
