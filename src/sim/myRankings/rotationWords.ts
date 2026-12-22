// Wuthering Tools+ — a rotation in words, for the /my-rankings rows. A stock rotation is made for a sequence and a rank
// ("S6R5"), and as a bare chip beside a resonator that read as the player's own build: Brant (S2 R1) stood beside "S6R5"
// (batch 31 audit, journeys-03). So the row says only whose rotation it is, and the opened row says what it was made
// for, in words. Pure.
import type { PresetNameParts } from "../presets/presetName";
import type { RotationSource } from "./rankRoster";

const SOURCE: Record<RotationSource, string> = { yours: "Your rotation", curated: "Curated rotation", wuwa_calc: "From wuwa_calc" };
export const sourceWords = (source: RotationSource | null | undefined): string => (source ? SOURCE[source] : "");

/** "S6R5" → "S6 R5", "supports S1R1 / S0R1" → "supports S1 R1 / S0 R1" */
export const spaced = (label: string): string => label.replace(/S(\d)R(\d)/g, "S$1 R$2");

/** What the rotation was made for: "made for S6 R5, supports S0 R1". "" when its name does not say. */
export function madeFor(parts: Pick<PresetNameParts, "chips">): string {
  const states = parts.chips.filter((c) => c.kind === "own" || c.kind === "tier" || c.kind === "dps" || c.kind === "team").map((c) => spaced(c.label));
  return states.length ? `made for ${states.join(", ")}` : "";
}

/** The rest its name carries (a variant, "@ my account"), as written. */
export const variantWords = (parts: Pick<PresetNameParts, "chips">): string =>
  parts.chips
    .filter((c) => c.kind === "mode" || c.kind === "extra")
    .map((c) => c.label)
    .join(" · ");
