// ─────────────────────────────────────────────────────────────────────────────
// Unit display + conversion (mobile). Mirrors coach-atlas/lib/units.ts. Storage
// is ALWAYS metric/SI; these helpers convert for DISPLAY only. Kept in sync by
// hand with the web app (the two codebases share no code).
// ─────────────────────────────────────────────────────────────────────────────

import type { UnitPreference } from './types'

const KM_PER_MI = 1.609344
const LB_PER_KG = 2.2046226218
const FT_PER_M = 3.280839895
const YD100_PER_M100 = 0.9144

export function isImperial(unit?: UnitPreference | null): boolean {
  return unit === 'imperial'
}

export function mmssToSec(s: string | number | null | undefined): number | null {
  if (s == null) return null
  if (typeof s === 'number') return Number.isFinite(s) ? s : null
  // Extract the first mm:ss anywhere, tolerating suffixes ("5:30/km"), decimals
  // ("1:39.5") and stray text. Fall back to a bare number only when no mm:ss.
  const m = String(s).trim().match(/(\d+):(\d{1,2})/)
  if (m) return parseInt(m[1], 10) * 60 + parseInt(m[2], 10)
  const n = parseFloat(String(s))
  return Number.isFinite(n) ? n : null
}
export function secToMmss(sec: number): string {
  const s = Math.max(0, Math.round(sec))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

function trimNum(n: number, dp: number): string {
  return n.toFixed(dp).replace(/\.0+$/, '')
}

export function formatDistance(km: number | null | undefined, unit: UnitPreference): string {
  if (km == null) return '—'
  return isImperial(unit) ? `${trimNum(km * 0.621371, 1)} mi` : `${trimNum(km, 1)} km`
}

export function formatPace(perKm: number | string | null | undefined, unit: UnitPreference): string {
  const secKm = mmssToSec(perKm as string)
  if (secKm == null) return '—'
  return isImperial(unit) ? `${secToMmss(secKm * KM_PER_MI)}/mi` : `${secToMmss(secKm)}/km`
}

export function formatSwimPace(per100m: number | string | null | undefined, unit: UnitPreference): string {
  const sec = mmssToSec(per100m as string)
  if (sec == null) return '—'
  return isImperial(unit) ? `${secToMmss(sec * YD100_PER_M100)}/100yd` : `${secToMmss(sec)}/100m`
}

export function formatWeight(kg: number | null | undefined, unit: UnitPreference): string {
  if (kg == null) return '—'
  return isImperial(unit) ? `${trimNum(kg * LB_PER_KG, 1)} lb` : `${trimNum(kg, 1)} kg`
}

export function formatElevation(m: number | null | undefined, unit: UnitPreference): string {
  if (m == null) return '—'
  return isImperial(unit) ? `${Math.round(m * FT_PER_M)} ft` : `${Math.round(m)} m`
}

export function formatTemp(c: number | null | undefined, unit: UnitPreference): string {
  if (c == null) return '—'
  return isImperial(unit) ? `${Math.round(c * 9 / 5 + 32)}°F` : `${Math.round(c)}°C`
}

export function formatSpeed(kmh: number | null | undefined, unit: UnitPreference): string {
  if (kmh == null) return '—'
  return isImperial(unit) ? `${trimNum(kmh * 0.621371, 1)} mph` : `${trimNum(kmh, 1)} km/h`
}

export function distanceUnit(unit: UnitPreference): string { return isImperial(unit) ? 'mi' : 'km' }
export function paceUnit(unit: UnitPreference): string { return isImperial(unit) ? '/mi' : '/km' }
export function swimPaceUnit(unit: UnitPreference): string { return isImperial(unit) ? '/100yd' : '/100m' }
export function weightUnit(unit: UnitPreference): string { return isImperial(unit) ? 'lb' : 'kg' }

export function parseDistanceToKm(value: number, unit: UnitPreference): number {
  return isImperial(unit) ? value * KM_PER_MI : value
}
export function parseWeightToKg(value: number, unit: UnitPreference): number {
  return isImperial(unit) ? value / LB_PER_KG : value
}
export function parsePaceToSecPerKm(mmss: string, unit: UnitPreference): number | null {
  const sec = mmssToSec(mmss)
  if (sec == null) return null
  return isImperial(unit) ? sec / KM_PER_MI : sec
}
