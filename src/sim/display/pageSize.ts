// Wuthering Tools+: how many rows of a long list show before its "Show more". A phone draws one card across the screen
// where a desktop draws a table row or two cards side by side, so the same count is several times as long there
// (Echo Lab was 22 phone screens, Echo plan 18; batch 31).
export const PHONE_QUERY = "(max-width: 639px)";

/** Read once when a list opens: turning the phone must not fold what the player already opened. */
export function firstRows(desktop: number, phone: number, host: { matchMedia?: Window["matchMedia"] } | undefined = typeof window === "undefined" ? undefined : window): number {
  return host?.matchMedia?.(PHONE_QUERY).matches ? phone : desktop;
}
