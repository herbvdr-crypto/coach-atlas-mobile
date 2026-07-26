// ─────────────────────────────────────────────────────────────────────────────
// Kaidenz mobile design system.
//
// Single source of truth for colour, spacing, radii and type — the RN mirror of
// the web app / mockup tokens (dark "deep navy" surface, cyan accent, per-
// discipline colour coding). Screens import from here instead of hardcoding
// hex values, so the look stays consistent and is trivial to re-tune later.
// ─────────────────────────────────────────────────────────────────────────────

export const colors = {
  // Surfaces (darkest → lightest)
  bg:          '#0A1322', // app background
  bgElevated:  '#0C1626', // faint raised strip (legends, section bands)
  card:        '#111C2E', // standard card
  cardAlt:     '#0E1725', // nested / secondary card
  line:        '#1E2C42', // hairline borders + dividers

  // Ink (text)
  ink:         '#EAF1FA', // primary text
  ink2:        '#9DB0C8', // secondary / labels
  ink3:        '#6B7C93', // faint / metadata

  // Brand accent (cyan)
  accent:       '#00C8FF',
  accentSoft:   'rgba(0,200,255,0.09)', // tinted pill fill
  accentBorder: 'rgba(0,200,255,0.28)', // tinted pill border

  // Discipline colour coding
  swim:     '#38BDF8',
  bike:     '#F5A623',
  run:      '#34D399',
  strength: '#A855F7',
  brick:    '#00C8FF',

  // Status
  good:   '#22C55E',
  warn:   '#F59E0B',
  danger: '#EF4444',

  white: '#FFFFFF',
  black: '#000000',
} as const

// Per-discipline accent — used for the left rail / dot / label on session cards.
export function disciplineColor(d?: string | null): string {
  switch ((d || '').toLowerCase()) {
    case 'swim':     return colors.swim
    case 'bike':     return colors.bike
    case 'run':      return colors.run
    case 'brick':    return colors.brick
    case 'strength': return colors.strength
    default:         return colors.ink2
  }
}

// A soft translucent version of any hex (for tinted fills behind a coloured dot
// or label). alpha 0..1.
export function tint(hex: string, alpha: number): string {
  const h = hex.replace('#', '')
  const r = parseInt(h.slice(0, 2), 16)
  const g = parseInt(h.slice(2, 4), 16)
  const b = parseInt(h.slice(4, 6), 16)
  return `rgba(${r},${g},${b},${alpha})`
}

export const radius = { sm: 8, md: 10, lg: 14, xl: 18, pill: 999 } as const

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 28 } as const

// Semantic status styling (concern levels, race priority, etc.) resolved for the
// dark surface — soft translucent fill, bright foreground, faint border.
export const statusStyle = {
  critical: { bg: tint(colors.danger, 0.14), fg: '#FCA5A5', border: tint(colors.danger, 0.35) },
  warning:  { bg: tint(colors.warn, 0.14),   fg: '#FBBF24', border: tint(colors.warn, 0.35) },
  info:     { bg: colors.accentSoft,          fg: colors.accent, border: colors.accentBorder },
  good:     { bg: tint(colors.good, 0.14),    fg: '#4ADE80', border: tint(colors.good, 0.35) },
  neutral:  { bg: colors.bgElevated,          fg: colors.ink2,  border: colors.line },
} as const

// tabular-figure style — keeps stat columns from jittering as digits change.
export const tnum = { fontVariant: ['tabular-nums' as const] }
