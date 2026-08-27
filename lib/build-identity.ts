/**
 * WHICH BINARY IS THIS?
 *
 * ops.queue 180. On 18 Aug the live App Store listing for 1.0.1 was read as carrying
 * BUILD 10, while the record said build 11 - uploaded 2 Aug, three days AFTER the
 * submission entered the queue on 30 July - was the one attached. Nobody could settle it
 * from the outside, and the app itself was no help: the Settings screen printed
 * `Constants.expoConfig?.version`, which is the string "1.0.1" on build 9, build 10 and
 * build 11 alike.
 *
 * The marketing version answers "which release is this". The NATIVE BUILD VERSION -
 * CFBundleVersion on iOS, versionCode on Android, the number App Store Connect prints in
 * its Build column - answers "which binary is this". Only the second one settles the
 * question, and only the binary knows it, because eas.json sets appVersionSource
 * "remote": the number is assigned on Expo's servers and appears nowhere in this repo.
 *
 * THE HONESTY RULE, and the reason this is a function rather than a template string.
 * When the build number is unavailable the label must SAY the build is unknown. Falling
 * back to "1.0.1" reads like an answer to a question it cannot answer - which is exactly
 * how three weeks passed with everyone believing the wrong build was live. Charter B2:
 * nothing non-genuine, in any form. A string that looks like an identification and is not
 * one is that.
 */

/**
 * The version line for the About row: `1.0.1 (11)`.
 *
 * @param version            Marketing version, from `Constants.expoConfig?.version`.
 * @param nativeBuildVersion Native build version, from expo-application's
 *                           `Application.nativeBuildVersion`. Null in Expo Go.
 */
export function buildLabel(
  version: string | null | undefined,
  nativeBuildVersion: string | number | null | undefined,
): string {
  const release = present(version) ?? '—'
  const build = present(nativeBuildVersion) ?? 'build unknown'
  return `${release} (${build})`
}

/** The value as trimmed text, or null when there is nothing there to show. */
function present(value: string | number | null | undefined): string | null {
  if (value === null || value === undefined) return null
  const text = String(value).trim()
  return text.length > 0 ? text : null
}
