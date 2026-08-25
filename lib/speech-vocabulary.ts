/**
 * WHAT THE COACH CHAT MICROPHONE HAS TO HEAR. ops.tasks 139.
 *
 * Herb: "I had asked for a microphone button in the coach chat so people can talk to the
 * app." The reason it matters more than it looks is that the coaching layer only works if
 * athletes ANSWER — describing kit, niggles, how a week actually went, whether they used
 * paddles — and nobody types that in a car park after a ride.
 *
 * The risk with dictation on THIS product is vocabulary. A general recogniser has never
 * heard of CSS, 70.3, FTP or Zwift, and a coach that acts on "see ess ess" is worse than no
 * microphone at all. Two defences, in this order:
 *
 *   1. BIASING, BEFORE recognition. TRIATHLON_VOCABULARY is handed to the recogniser as
 *      contextual strings (iOS: SFSpeechRecognitionRequest.contextualStrings; Android: the
 *      equivalent hint on the recognition intent). This makes the recogniser MORE LIKELY to
 *      produce the right token in the first place, which is far better than repairing it.
 *   2. REPAIR, AFTER recognition. correctTranscript() rewrites the specific mishearings that
 *      survive biasing, e.g. "see ess ess" -> "CSS", "seventy point three" -> "70.3".
 *
 * DELIBERATELY CONSERVATIVE. Every rule here has to be safe on an ordinary English sentence,
 * because this text goes into a coaching conversation about a real person's training. Where a
 * correction would be a guess — "pedals"/"paddles", "kicker"/"Kickr" — there is no rule. The
 * transcript is editable before it sends (that is non-negotiable and is enforced in
 * components/MicButton.tsx: it writes into the composer and never calls send), so a missed
 * correction costs the athlete one tap, while a wrong correction puts a word in their mouth.
 *
 * Pure module, no React and no native imports, so `npm test` can exercise it directly.
 */

/**
 * Terms handed to the recogniser as contextual bias. Ordinary English words are NOT included
 * — biasing towards a word the recogniser already knows only makes false positives likelier.
 */
export const TRIATHLON_VOCABULARY: readonly string[] = [
  // Distances and races
  '70.3',
  '140.6',
  'Ironman',
  'Half Ironman',
  'Olympic distance',
  'sprint distance',
  'parkrun',
  'duathlon',
  'aquathlon',
  'brick session',
  // Swim
  'CSS',
  'critical swim speed',
  'SWOLF',
  'pull buoy',
  'paddles',
  'fins',
  'tumble turn',
  'catch',
  'front crawl',
  // Bike
  'FTP',
  'watts per kilo',
  'Zwift',
  'turbo',
  'Wattbike',
  'cadence',
  'aero bars',
  'cassette',
  'chainring',
  // Run
  'fartlek',
  'tempo',
  'strides',
  'negative split',
  'stride rate',
  // Physiology and load
  'VO2 max',
  'lactate threshold',
  'LTHR',
  'threshold',
  'zone 2',
  'RPE',
  'TSS',
  'HRV',
  'aerobic decoupling',
  'decoupling',
  'taper',
  'deload',
  // Kit and platforms
  'Garmin',
  'Strava',
  'Wahoo',
  'TrainingPeaks',
  'Kaidenz',
]

interface Correction {
  /** Matched against the raw transcript, globally, case-insensitively. */
  readonly pattern: RegExp
  /** Replacement, may reference capture groups. */
  readonly replacement: string
  /** Why this rule is safe on ordinary English. Read this before adding one. */
  readonly why: string
}

/**
 * Ordered. Earlier rules may feed later ones (the Half Ironman rule runs before the Ironman
 * rule so "half iron man" does not become "half Ironman" with a lowercase half).
 */
const CORRECTIONS: readonly Correction[] = [
  {
    pattern: /\bseventy[\s-]?point[\s-]?(?:three|3)\b/gi,
    replacement: '70.3',
    why: 'No ordinary sentence says "seventy point three" and means something else.',
  },
  {
    pattern: /\b(?:one\s+hundred\s+and\s+forty|a\s+hundred\s+and\s+forty|one\s+forty)[\s-]?point[\s-]?(?:six|6)\b/gi,
    replacement: '140.6',
    why: 'Same: the full-distance number, spoken.',
  },
  {
    pattern: /\bhalf\s+iron\s?man\b/gi,
    replacement: 'Half Ironman',
    why: 'A trademarked race name split into two words by the recogniser.',
  },
  {
    pattern: /\biron\s?man\b/gi,
    replacement: 'Ironman',
    why: 'Same.',
  },
  {
    pattern: /\b(?:c|see|sea)[\s.]+(?:ess|es|s)[\s.]+(?:ess|es|s)\b/gi,
    replacement: 'CSS',
    why: 'THREE separately spoken letters with a separator between each. The separators are required, not optional: without them "see ess" (a half-finished interim result) collapsed to CSS, which is exactly the kind of guess this file must not make.',
  },
  {
    pattern: /\bcritical\s+swim\s+speed\b/gi,
    replacement: 'critical swim speed (CSS)',
    why: 'Expands so the coach sees the acronym it indexes on, without discarding what was said.',
  },
  {
    pattern: /\bs\s+wolf\b/gi,
    replacement: 'SWOLF',
    why: 'The swim efficiency score. "s wolf" is not an English phrase.',
  },
  {
    pattern: /\bf[\s.]+t[\s.]*p\b/gi,
    replacement: 'FTP',
    why: 'Three spelled-out letters; needs a separator after the f so no word can match.',
  },
  {
    pattern: /\bt[\s.]+s[\s.]*s\b/gi,
    replacement: 'TSS',
    why: 'Same shape as FTP.',
  },
  {
    pattern: /\br[\s.]+p[\s.]*e\b/gi,
    replacement: 'RPE',
    why: 'Same shape.',
  },
  {
    pattern: /\bh[\s.]+r[\s.]*v\b/gi,
    replacement: 'HRV',
    why: 'Same shape.',
  },
  {
    pattern: /\bl[\s.]+t[\s.]*h[\s.]*r\b/gi,
    replacement: 'LTHR',
    why: 'Same shape, four letters.',
  },
  {
    pattern: /\bv[\s.]*o[\s.]*(?:two|2)[\s.]*max\b/gi,
    replacement: 'VO2 max',
    why: 'Anchored on the word "max", so it cannot fire on ordinary speech.',
  },
  {
    pattern: /\bfart[\s-]?(?:lick|leg|lek|lack)\b/gi,
    replacement: 'fartlek',
    why: 'The Swedish running term, which every recogniser mangles the same way.',
  },
  {
    pattern: /\bde[\s-]+coupling\b/gi,
    replacement: 'decoupling',
    why: 'Only fires when "coupling" follows, which is not otherwise said in training talk.',
  },
  {
    pattern: /\b(on|onto|in)\s+swift\b/gi,
    replacement: '$1 Zwift',
    why: 'Only after a preposition. "Taylor Swift" and "a swift run" are untouched.',
  },
  {
    pattern: /\bswift\s+(ride|race|session|workout|class|meetup|route)\b/gi,
    replacement: 'Zwift $1',
    why: 'Only in front of a training noun, for the same reason.',
  },
  {
    pattern: /\bwatt\s+bike\b/gi,
    replacement: 'Wattbike',
    why: 'A product name split in two.',
  },
  {
    pattern: /\bpark\s+run\b/gi,
    replacement: 'parkrun',
    why: 'A proper noun split in two.',
  },
  {
    pattern: /\b(?:pee|p)[\s.]+(?:bee|b)\b/gi,
    replacement: 'PB',
    why: 'Requires a separator between two spelled-out letters, so no single English word matches.',
  },
]

const ZONE_WORDS: Record<string, string> = {
  one: '1',
  two: '2',
  three: '3',
  four: '4',
  five: '5',
  six: '6',
  seven: '7',
}

const DISTANCE_WORDS: Record<string, string> = {
  five: '5',
  ten: '10',
  fifteen: '15',
  twenty: '20',
}

/**
 * Repairs the mishearings listed in CORRECTIONS and normalises whitespace.
 *
 * Safe to call on a PARTIAL transcript: every rule is whole-token, so a half-spoken word is
 * simply left alone and corrected on the next event once it completes.
 */
export function correctTranscript(raw: string): string {
  if (!raw) return ''
  let out = raw

  for (const rule of CORRECTIONS) {
    out = out.replace(rule.pattern, rule.replacement)
  }

  // Spoken training zones become the digit the plan is written in: "zone two" -> "zone 2".
  out = out.replace(/\bzone\s+(one|two|three|four|five|six|seven)\b/gi, (_m, word: string) => {
    return `zone ${ZONE_WORDS[word.toLowerCase()]}`
  })

  // Spoken run distances: "a five k" -> "a 5k".
  out = out.replace(/\b(five|ten|fifteen|twenty)\s?k\b/gi, (_m, word: string) => {
    return `${DISTANCE_WORDS[word.toLowerCase()]}k`
  })

  return out.replace(/[ \t]{2,}/g, ' ').trimStart()
}

/** Exposed so the suite can assert the rule set has not quietly shrunk. */
export const CORRECTION_COUNT = CORRECTIONS.length
