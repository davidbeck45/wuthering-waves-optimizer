// Wuthering Tools+ — whose rotation a figure plays and what it was written for, in words. Without the engine, so Build
// history can say it too.
import { parsePresetName } from "../presets/presetName";

/** What a ready-made rotation was written for, in words: "main DPS S6R1, supports S0R1". Those are the preset's
 *  sequences and ranks, not the player's, so a page never shows them bare beside a figure of the player's builds. */
export function presetMadeFor(name: string | null | undefined): string {
  return parsePresetName(name)
    .chips.filter((c) => c.kind === "own" || c.kind === "dps" || c.kind === "team" || c.kind === "tier")
    .map((c) => c.label)
    .join(", ");
}

/** Whose rotation a ranked team's figure plays, in words. The best team is often one of the stock rotations on the
 *  player's builds, and Teams shows the same three on their saved rotation, at another figure (batch 30: 9.73M here,
 *  9.46M there). */
export const rotationBasis = (source: "yours" | "curated" | "wuwa_calc" | undefined): string =>
  source === "yours" ? "your saved team's rotation" : source === "curated" ? "a ready-made rotation" : "a wuwa_calc rotation";

/** The rotation a resonator's own figure plays, in one line: "Anna · Mornye + Lupa, your rotation, made for S6R5". A
 *  bare chip "S6R5" under a build with a rank 2 weapon read as that build (batch 36, account-13). */
export function rotationLine(name: string, source: "yours" | "curated" | "wuwa_calc" | null | undefined, owned: string[] = []): string {
  const made = presetMadeFor(name);
  const whose = source === "yours" ? "your rotation" : source === "curated" ? "a ready-made rotation" : source === "wuwa_calc" ? "a wuwa_calc rotation" : "";
  return [parsePresetName(name, { owned }).title || name, whose, made ? `made for ${made}` : ""].filter(Boolean).join(", ");
}
