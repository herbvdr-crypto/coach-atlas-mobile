/**
 * THE COACH'S REPLY, RENDERED ON THE PHONE. ops.queue 127, ops.tasks 167.
 *
 * The row was filed from App Store screenshot 01 — the Coach tab, showing Kai's reply with
 * the literal characters **Warm-up (~400m)**. THIS is the surface in that screenshot.
 * app/(tabs)/chat.tsx rendered `{item.text}` straight into a <Text>, so every marker the
 * coach wrote appeared on screen. 104 of 188 assistant turns in production carry bold.
 *
 * NO JSX IN THIS FILE, DELIBERATELY, and for a different reason than the web copy: this repo
 * has no TypeScript-aware test runner (`npm test` is `node --test test/*.test.mjs`), so
 * anything a test must reach has to be loadable by node's type-stripping, which handles type
 * annotations but not a JSX transform. React.createElement is plain JavaScript syntax.
 *
 * ── HOW EMPHASIS WORKS IN REACT NATIVE, WHICH IS NOT HOW IT WORKS ON THE WEB ───────────────
 * There is no <strong>. Nested <Text> inherits the parent's style and overrides what it
 * sets, so a bold run is a <Text style={{fontWeight:'700'}}> INSIDE the bubble's own <Text>,
 * and it picks up the bubble's colour and size without being told them. That inheritance is
 * why the colour is not repeated here: the user bubble and the coach bubble use different
 * ink, and hard-coding either one would make bold text the wrong colour in one of them.
 *
 * ── LISTS ─────────────────────────────────────────────────────────────────────────────────
 * RN has no <ul>. A list is a View per item with the marker in its own fixed-width column, so
 * a wrapped second line aligns under the first word and not under the bullet. Drawing the
 * marker as part of the text string would put the wrap in the wrong place — and would also
 * reintroduce the defect, because the marker would be a printed character again.
 */
import React from 'react'
import { Text, View } from 'react-native'
import { parseCoachMarkup, type Span } from '@/lib/coach-markup'

function spans(list: Span[], keyPrefix: string): React.ReactNode[] {
  return list.map((s, i) => {
    const key = `${keyPrefix}-${i}`
    if (!s.bold && !s.italic) return React.createElement(React.Fragment, { key }, s.text)
    return React.createElement(
      Text,
      {
        key,
        style: {
          fontWeight: s.bold ? ('700' as const) : ('400' as const),
          fontStyle: s.italic ? ('italic' as const) : ('normal' as const),
        },
      },
      s.text,
    )
  })
}

export function CoachText({ text, style }: { text: string; style?: any }) {
  const blocks = parseCoachMarkup(text)

  return React.createElement(
    View,
    null,
    ...blocks.map((b, bi) => {
      if (b.kind === 'paragraph') {
        return React.createElement(Text, { key: `b${bi}`, style }, ...spans(b.spans, `b${bi}`))
      }
      /**
       * A TABLE. React Native has no <table>, so it is a View per row and a Text per cell,
       * every cell flex:1 so the columns line up down the block. The header row is bold and
       * carries the only rule on the block — it is the line that says "Mon" belongs to Day
       * and "1h" to Duration, and without it an athlete's week is a column of numbers.
       *
       * accessibilityRole 'header' on the header cells is the phone's equivalent of <th>:
       * it is what VoiceOver reads out. Colour and size are inherited from `style`, the same
       * way emphasis is, so the coach bubble and the athlete bubble each keep their own ink.
       */
      if (b.kind === 'table') {
        const cellRow = (cells: Span[][], key: string, header: boolean) =>
          React.createElement(
            View,
            {
              key,
              style: {
                flexDirection: 'row' as const,
                alignItems: 'flex-start' as const,
                borderBottomWidth: header ? 1 : 0,
                borderBottomColor: 'rgba(128,128,128,0.45)',
                paddingBottom: header ? 3 : 0,
                marginBottom: header ? 3 : 1,
              },
            },
            ...cells.map((cell, ci) =>
              React.createElement(
                Text,
                {
                  key: `${key}c${ci}`,
                  accessibilityRole: header ? ('header' as const) : undefined,
                  style: [style, { flex: 1, paddingRight: 8, fontWeight: header ? ('700' as const) : undefined }],
                },
                ...spans(cell, `${key}c${ci}`),
              ),
            ),
          )
        return React.createElement(
          View,
          { key: `b${bi}`, style: { marginVertical: 6 } },
          cellRow(b.header, `b${bi}h`, true),
          ...b.rows.map((row, ri) => cellRow(row, `b${bi}r${ri}`, false)),
        )
      }
      return React.createElement(
        View,
        { key: `b${bi}`, style: { marginVertical: 2 } },
        ...b.items.map((it, ii) =>
          React.createElement(
            View,
            { key: `b${bi}i${ii}`, style: { flexDirection: 'row' as const, alignItems: 'flex-start' as const } },
            React.createElement(
              Text,
              { style: [style, { width: 20 }] },
              b.kind === 'numbers' ? `${ii + 1}.` : '•',
            ),
            React.createElement(Text, { style: [style, { flex: 1 }] }, ...spans(it, `b${bi}i${ii}`)),
          ),
        ),
      )
    }),
  )
}

export default CoachText
