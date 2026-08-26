/**
 * WHAT THE COACH ACTUALLY WRITES, TURNED INTO SOMETHING A SURFACE CAN DRAW.
 *
 * ops.queue 127, ops.tasks 167. 24 Aug 2026, on-machine-runner.
 *
 * ── THE MEASUREMENT THIS FILE IS SHAPED BY ────────────────────────────────────────────────
 * conversation_history, project oovhoenbglifxgiiajsc, 24 Aug 2026, role='assistant':
 *   188 turns · 104 with **bold** · 33 with a bullet · 8 with a numbered list
 *              ·   0 with a heading ·  0 with a link ·  0 with code
 * So this parser handles bold, italic, bullets and numbered lists, and NOTHING ELSE. It does
 * not do headings, links, tables, code fences or block quotes. That is a decision, not an
 * omission: the coach has never emitted one of them in 188 turns, and a branch no input has
 * ever reached is a branch nobody has measured. When the coach starts emitting one, the
 * measurement above is the query that will say so, and it will be added then.
 *
 * ── WHY THE RENDERER WAS FIXED AND NOT THE COACH ──────────────────────────────────────────
 * The row left it open which end to change and said to settle that before touching either.
 * The charter's regression rule refuses a fix whose mechanism is a restriction on the coach's
 * voice, "even if it closes the item", and "stop using bold" is exactly that — a rule about
 * how the coach may express itself, enforced by a sentence in English in the prompt, which
 * ops.tasks 288 is three weeks of evidence does not hold. The markers are also doing real
 * work: **Warm-up (~400m)** and **Main set (~1600m)** are the structure of the session.
 *
 * ── THE RULE THIS FILE OBEYS WHEN IT IS UNSURE ────────────────────────────────────────────
 * WHEN IN DOUBT, PRINT WHAT THE COACH WROTE. Every ambiguous case below resolves toward
 * leaving the characters alone. A renderer that turns `4*100m at 1:45` into `4100m at 1:45`
 * is a WORSE defect than the one it replaces, because the coaching claim rests on the numbers
 * being right and a silently eaten character is unfalsifiable from the athlete's side. An
 * unmatched `**` therefore stays on the screen: it is honest, and it is visibly a defect,
 * which a swallowed one is not.
 *
 * ── NO REACT, NO DOM, NO DEPENDENCIES ─────────────────────────────────────────────────────
 * Pure string in, plain data out. That is what lets one test reach it without a browser or a
 * renderer at all.
 *
 * ── THIS IS THE MOBILE COPY. THE WEB COPY IS coach-atlas/lib/markdown/coach-markup.ts ──────
 * They are separate git repositories, so there is no import that can span them and no test
 * that can compare the two files. That is a real hazard and it is not being hidden: what is
 * guarded instead is BEHAVIOUR, not bytes. test/coach-writes-bold.test.mjs here and
 * test/the-coach-writes-bold-and-the-app-prints-asterisks.test.ts there assert the SAME
 * cases against their own copy — the screenshot-01 swim, 4*100m surviving, snake_case_name
 * surviving, an unmatched ** staying visible. If one copy drifts, its own suite goes red.
 *
 * The two surfaces failed identically (web dropped {m.content} into a div, mobile dropped
 * {item.text} into a Text) and they must not now diverge in how they recover: an athlete who
 * reads the same reply on the phone and the laptop must see the same session.
 */

/** A run of text with the emphasis that applies to it. `text` never contains markers. */
export type Span = { text: string; bold: boolean; italic: boolean }

export type Block =
  | { kind: 'paragraph'; spans: Span[] }
  | { kind: 'bullets'; items: Span[][] }
  | { kind: 'numbers'; items: Span[][] }
  /**
   * A table. `header` is one row of cells, `rows` is zero or more. Each cell is its own run
   * of spans, so bold inside a cell is still bold. ADDED 26 Aug 2026 — see TABLE_ROW below
   * for the production measurement that put it here.
   */
  | { kind: 'table'; header: Span[][]; rows: Span[][][] }

/**
 * A line that opens a bullet. Allows up to three leading spaces (more is a code block in
 * every markdown dialect and the coach does not write those), then `-`, `*` or `•`, then a
 * REQUIRED space. The required space is what keeps `-5 watts` and `*emphasis*` at the start
 * of a line from becoming list items.
 */
const BULLET_LINE = /^ {0,3}[-*•][ \t]+(.*)$/
/** `1. `, `2) ` and so on. The number is captured and re-rendered by the surface, not printed. */
const NUMBER_LINE = /^ {0,3}(\d{1,3})[.)][ \t]+(.*)$/

/**
 * A TABLE ROW, AND THE RULE THAT STOPS A SENTENCE BECOMING ONE.
 *
 * The scope note at the top of this file said tables were out because the coach had never
 * written one. Re-measured 26 Aug 2026 against 214 assistant turns: headings 0, links 0,
 * code fences 0, block quotes 0 — still — but TABLES 1. conversation_history
 * 28610ff4-1e8a-4206-a783-fc792698e57a, 2 Aug, is Vincent's whole training week drawn as a
 * markdown table, and every surface printed it as a wall of pipes and dashes. That is queue
 * 127 exactly, on the form in that reply carrying the most content. So this is added on the
 * same terms as the rest of the file: measured first, and narrow.
 *
 * A pipe is an ordinary character in a coaching sentence — "Hold 250w | 165bpm" — so a row
 * of pipes is NOT enough. A table is only a table when the coach also wrote the separator
 * row, which is the one line in markdown that exists solely to tell a parser where the
 * columns are. Without it the lines stay paragraph text, pipes and all, which is the rule
 * this file already obeys everywhere else: when in doubt, print what the coach wrote.
 */
const TABLE_ROW = /^ {0,3}\|(.+)\|[ \t]*$/
/** `|---|---|`, `|:--|--:|`. Only pipes, dashes, colons and spaces, and at least one dash. */
const TABLE_SEP = /^ {0,3}\|[ \t:|-]*-[ \t:|-]*\|[ \t]*$/

/**
 * The cells of one row. The outer pipes are the fence, not a cell, so the capture between
 * them is what gets split. Cells are trimmed — the padding in `| Mon   | Swim |` is the
 * coach lining the source up, not something the athlete is meant to read.
 */
function tableCells(line: string): string[] {
  const m = TABLE_ROW.exec(line)
  if (!m) return []
  return m[1].split('|').map(c => c.trim())
}

/**
 * THE THREE EMPHASIS FORMS, IN PRIORITY ORDER, AS ONE ALTERNATION.
 *
 * Order matters: `**` must be tried before `*`, or `**bold**` is read as an empty italic
 * followed by a stray. The alternation is scanned left to right by a single exec loop, so
 * the first branch that matches at a position wins.
 *
 *  1. \*\*(?=\S)([\s\S]*?\S)\*\*    bold. The (?=\S) and the trailing \S mean the content
 *                                   cannot begin or end with whitespace, so `a ** b ** c`
 *                                   is arithmetic-looking noise and is left alone.
 *  2. (?<![\w*])\*(?=\S)([^*\n]*?\S)\*(?![\w*])
 *                                   italic with asterisks. The lookbehind and lookahead are
 *                                   the reason `4*100m` survives: the `*` there has a word
 *                                   character on both sides. [^*\n] keeps an italic inside
 *                                   one line and stops it swallowing a later bold marker.
 *  3. (?<![\w_])_(?=\S)([^_\n]*?\S)_(?![\w_])
 *                                   italic with underscores, with the same guard, which is
 *                                   what keeps snake_case_name and 2_000 intact.
 *
 * A FRESH RegExp OBJECT PER CALL, AND THIS IS NOT A STYLE PREFERENCE. A /g regexp carries
 * `lastIndex` on the object itself. parseInline recurses into the content of a bold run
 * WHILE its own exec loop is still walking the line, so a single shared instance has its
 * cursor reset by the inner call and the outer loop restarts from the beginning — forever.
 * Written that way first, this file did not fail a test, it took the whole process down:
 *   FATAL ERROR: Ineffective mark-compacts near heap limit Allocation failed -
 *   JavaScript heap out of memory   ... exit 134, after 71 seconds and 1.9 GB.
 * Which is worth recording, because an OOM in one suite is exactly the shape of failure
 * ops.queue 256 is about: it takes the run down rather than reporting a result.
 */
const emphasis = () =>
  /\*\*(?=\S)([\s\S]*?\S)\*\*|(?<![\w*])\*(?=\S)([^*\n]*?\S)\*(?![\w*])|(?<![\w_])_(?=\S)([^_\n]*?\S)_(?![\w_])/g

/**
 * Split one line (or one list item) into spans.
 *
 * Bold content is re-scanned so `**a _b_ c**` gives a bold span, a bold+italic span and a
 * bold span. Italic content is NOT re-scanned for italic — nesting an italic in an italic is
 * not a thing the coach writes and the recursion would have to be depth-guarded for no gain.
 */
export function parseInline(line: string, inherited: { bold?: boolean; italic?: boolean } = {}): Span[] {
  const bold = !!inherited.bold
  const italic = !!inherited.italic
  const out: Span[] = []
  const push = (text: string, b: boolean, i: boolean) => {
    if (text === '') return
    const last = out[out.length - 1]
    // Merge touching spans of identical emphasis so the surface draws one node, not five.
    if (last && last.bold === b && last.italic === i) last.text += text
    else out.push({ text, bold: b, italic: i })
  }

  const re = emphasis()
  let at = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(line)) !== null) {
    push(line.slice(at, m.index), bold, italic)
    if (m[1] !== undefined) {
      // Bold. Recurse so an italic inside it is not lost.
      for (const s of parseInline(m[1], { bold: true, italic })) push(s.text, true, s.italic || italic)
    } else {
      const inner = m[2] !== undefined ? m[2] : m[3]
      push(inner as string, bold, true)
    }
    at = m.index + m[0].length
  }
  push(line.slice(at), bold, italic)

  // A line that is only whitespace still has to occupy a line, so give it one empty span
  // rather than nothing — a surface that receives [] has no way to render a blank line.
  return out.length > 0 ? out : [{ text: '', bold, italic }]
}

/**
 * Group the reply into blocks. Consecutive bullet lines become ONE bullets block, so the
 * surface can draw a real list rather than a stack of lines that look like one.
 *
 * Everything that is not a list line joins the current paragraph, and the newlines inside a
 * paragraph are preserved by the surface (the web bubble is already `white-space: pre-wrap`).
 * That is deliberate: the coach uses a bare newline between a header and its set, and turning
 * those into spaces would reflow the session description into a wall.
 */
export function parseCoachMarkup(text: string): Block[] {
  const blocks: Block[] = []
  let para: string[] = []

  const flushPara = () => {
    if (para.length === 0) return
    blocks.push({ kind: 'paragraph', spans: parseInline(para.join('\n')) })
    para = []
  }

  const lines = String(text ?? '').split('\n')
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]

    // A table, and only when the separator row is there to say so AND it declares the same
    // number of columns as the header. A mismatch means this is not the shape it looks like,
    // and the lines fall through to paragraph text unchanged.
    if (TABLE_ROW.test(raw) && i + 1 < lines.length && TABLE_SEP.test(lines[i + 1])) {
      const header = tableCells(raw)
      if (tableCells(lines[i + 1]).length === header.length) {
        flushPara()
        const rows: Span[][][] = []
        let j = i + 2
        for (; j < lines.length; j++) {
          if (!TABLE_ROW.test(lines[j]) || TABLE_SEP.test(lines[j])) break
          rows.push(tableCells(lines[j]).map(c => parseInline(c)))
        }
        blocks.push({ kind: 'table', header: header.map(c => parseInline(c)), rows })
        i = j - 1
        continue
      }
    }

    const bullet = BULLET_LINE.exec(raw)
    if (bullet) {
      flushPara()
      const last = blocks[blocks.length - 1]
      const item = parseInline(bullet[1])
      if (last && last.kind === 'bullets') last.items.push(item)
      else blocks.push({ kind: 'bullets', items: [item] })
      continue
    }
    const numbered = NUMBER_LINE.exec(raw)
    if (numbered) {
      flushPara()
      const last = blocks[blocks.length - 1]
      const item = parseInline(numbered[2])
      if (last && last.kind === 'numbers') last.items.push(item)
      else blocks.push({ kind: 'numbers', items: [item] })
      continue
    }
    para.push(raw)
  }
  flushPara()
  return blocks
}

/**
 * The reply with every marker removed and nothing else changed.
 *
 * Exists for the places that need the words without the shape — a notification body, a
 * screen reader label, an ops measurement. Built from the same parse as the visible render,
 * on purpose: two independent strippers would drift, and then the plain text and the drawn
 * text would disagree about what the coach said.
 */
export function coachTextToPlain(text: string): string {
  const cells = (row: Span[][]) => row.map(c => c.map(s => s.text).join('')).join(' · ')
  return parseCoachMarkup(text)
    .map(b => {
      if (b.kind === 'paragraph') return b.spans.map(s => s.text).join('')
      // A table read aloud is its rows. The pipes and the dashes were never words.
      if (b.kind === 'table') return [b.header, ...b.rows].map(cells).join('\n')
      return b.items.map((it, i) =>
        (b.kind === 'numbers' ? `${i + 1}. ` : '• ') + it.map(s => s.text).join(''),
      ).join('\n')
    })
    .join('\n')
}
