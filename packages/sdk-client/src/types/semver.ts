/**
 * A semver string in `major.minor.patch` form, optionally with a pre-release
 * suffix (e.g. `"0.55.0"`, `"0.60.0-rc.1"`).
 */
export type SemverLiteral =
  | `${number}.${number}.${number}`
  | `${number}.${number}.${number}-${string}`;
