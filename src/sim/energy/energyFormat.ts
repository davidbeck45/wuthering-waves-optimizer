// Wuthering Tools+ — the energy check's words and numbers for the UI (chips, breakdown, page). Pure.
import { fmtInt, fmtPctPoints } from "../display/format";
import { characterShortName } from "../display/names";
import { showHave, showNeed, type EnergyStatus } from "./energyNeed";
import { medianRoll } from "../substats/substatWeights";
import type { MeasureState } from "./useEnergyNeeds";
import { NOT_MEASURED_TEXT } from "./energyCheck";

/** a value already in percent: display/format.ts (one way to write a percentage across the app) */
export const pctText = (n: number | null | undefined, digits = 1): string => fmtPctPoints(n, digits);
export const haveText = (n: number | null | undefined): string => (n == null ? "—" : pctText(showHave(n)));
export const needText = (n: number | null | undefined): string => (n == null ? "—" : pctText(showNeed(n)));
export const intText = (n: number | null | undefined): string => fmtInt(n);
export const energyText = (n: number): string => (Math.abs(n - Math.round(n)) < 0.05 ? String(Math.round(n)) : n.toFixed(1));
/** one name per character on every energy surface ("Xuanling", not "Yangyang: Xuanling" beside it): display/names.ts */
export const nameOf = (id: string): string => characterShortName(id);

export const STATUS_LABEL: Record<EnergyStatus, string> = {
  short: "Short",
  tight: "Close",
  ok: "OK",
  noGate: "No need",
  unknown: "Not set up",
};

/** One line for a member's state: "short 4.4 % · 1 roll", "close · +3.2 %", "ok · +9.7 %". */
export function statusDetail(c: { status: EnergyStatus; short: number; rolls: number; margin: number | null }): string {
  if (c.status === "short") return `short ${c.short.toFixed(1)}% · ${c.rolls} roll${c.rolls === 1 ? "" : "s"}`;
  if (c.status === "tight" || c.status === "ok") return `${STATUS_LABEL[c.status].toLowerCase()} · +${(c.margin ?? 0).toFixed(1)}%`;
  return STATUS_LABEL[c.status].toLowerCase();
}

/** A team's Energy Regen in one tag on its line (batch 36; a sentence over the card since batch 31): who is short and by
 *  how much, the worst first, else who has no build to play with, else who has under 5% to spare, and how much. */
export function verdictOf(checks: ReadonlyArray<{ characterId: string; status: EnergyStatus; short: number; margin?: number | null }>): { text: string; tone: string } {
  const more = (n: number): string => (n > 1 ? `, ${n - 1} more` : "");
  const short = checks.filter((c) => c.status === "short").sort((a, z) => z.short - a.short);
  if (short.length) return { text: `${nameOf(short[0]!.characterId)} ${short[0]!.short.toFixed(1)}% short${more(short.length)}`, tone: "plus-tag--error" };
  const unset = checks.filter((c) => c.status === "unknown");
  if (unset.length) return { text: `${nameOf(unset[0]!.characterId)} has no build yet${more(unset.length)}`, tone: "" };
  const close = checks.filter((c) => c.status === "tight").sort((a, z) => (a.margin ?? 0) - (z.margin ?? 0));
  if (close.length) return { text: `${nameOf(close[0]!.characterId)} ${(close[0]!.margin ?? 0).toFixed(1)}% to spare${more(close.length)}`, tone: "plus-tag--warn" };
  return { text: "all OK", tone: "plus-tag--ok" };
}

/** Why a team shows no numbers, for a chip's tooltip and the card's empty state. */
export function measureNote(state: MeasureState | null): string {
  if (!state) return "Not checked yet";
  if (state.status === "loading") return "Measuring with wuwa_calc…";
  if (state.status === "error") return `The engine failed: ${state.message}`;
  // a team the engine stopped carries the seam's words (which team, which press, what it needs): shown, not the stock text
  if (state.status === "notMeasured" && state.reason === "error" && state.message) return `Not measured: ${state.message.replace(/\.$/, "")}`;
  if (state.status === "notMeasured") return `Not measured: ${state.reason === "notInApp" ? state.message : NOT_MEASURED_TEXT[state.reason]}`;
  return "";
}

/** Energy Regen past the need, in rolls and as the Crit Rate the same rolls could be (each stat's middle roll). ""
 *  under one whole roll, at a need the kit sets, and for buffs that go on growing with Energy Regen: nothing is spare. */
export function spareText(c: { margin: number | null; setBy: "loop" | "kit" | null }, growsWithEr: boolean): string {
  const rolls = c.margin == null ? 0 : Math.floor(c.margin / medianRoll("EnergyRegen") + 1e-9);
  if (rolls < 1 || c.setBy !== "loop" || growsWithEr) return "";
  return `${pctText(c.margin)} to spare: ${rolls} Energy Regen roll${rolls === 1 ? "" : "s"}, which as Crit Rate would be about +${pctText(rolls * medianRoll("CritRate"))}.`;
}

/** Said where an all-clear would stand when no member has a build of their own to compare. */
export const NO_BUILD_TEXT = "no build to check";

/** A summary tile on /energy: the count and who, or the all-clear, which reaches only as far as what was measured. With
 *  nothing measured there is no figure: "0, every Liberation paid" read as a pass while the engine had failed. The same
 *  with no build to compare: after Settings › Delete the leftover teams read "0, every Liberation paid" for nine
 *  members who had no build (2026-11-08 hunt, M2). Members without one are counted beside an all-clear. */
export function kpiReading(names: readonly string[], clear: string, s: { teams: number; measured: number; members?: number; built?: number }, busy: boolean, name: (id: string) => string = nameOf): { value: string; sub: string } {
  if (!s.measured) return { value: "—", sub: busy ? "measuring…" : "no team measured" };
  if (names.length) return { value: String(names.length), sub: names.map(name).join(", ") };
  const unbuilt = s.members != null && s.built != null ? s.members - s.built : 0;
  if (unbuilt > 0 && !s.built) return { value: "—", sub: NO_BUILD_TEXT };
  const reach = s.measured < s.teams ? `${clear} in the ${s.measured === 1 ? "1 team" : `${s.measured} teams`} measured` : clear;
  return { value: "0", sub: unbuilt > 0 ? `${reach}, ${unbuilt === 1 ? "1 member has" : `${unbuilt} members have`} no build` : reach };
}

/** Why the account tile has no check to show when saved teams exist: an engine that failed is not a team it can't read. */
export function unmeasuredDetail(states: ReadonlyArray<MeasureState | null | undefined>): string {
  return states.some((s) => s?.status === "error") ? "the check could not run: open it to try again" : "none of your saved teams is one of wuwa_calc's compositions";
}

/** "S6 R5 · Everbright Polestar" for a member of wuwa_calc's run. A weapon the player does not hold is said to be one:
 *  wuwa_calc runs a weapon of the loadout's own list where the one worn is not on it. */
export const gearText = (m: { sequence: number; refinement: number; weapon: string; owned: boolean; weaponApproximated?: boolean }): string =>
  `S${m.sequence} R${m.refinement} · ${m.weapon}${!m.owned ? " (not set up)" : m.weaponApproximated ? " (stand-in for your weapon)" : ""}`;

/** Under a member whose team runs a saved build that is not the one open in the calculator: with a sequence and a rank of
 *  its own, so a change in the calculator does not reach this team (batch 36, figures-01). "" for the open build. */
export const otherBuildText = (c: { buildName: string | null; member: { sequence: number; refinement: number } }): string =>
  c.buildName ? `plays the saved build "${c.buildName}", S${c.member.sequence} R${c.member.refinement}` : "";

/** What a member's need is called: the loop's ("need") or the kit's own floor (Shorekeeper, Mornye: their kits turn
 *  Energy Regen into buffs, so wuwa_calc's loadout keeps a minimum above what the loop asks). */
export const needLabel = (m: { setBy?: "loop" | "kit" | null } | null | undefined): string => (m?.setBy === "kit" ? "kit floor" : "need");

/** His action names carry a parenthesised variant ("(S6)", "(Sky Over Water)"): kept, but trimmed for a chip. */
export const actionText = (name: string, max = 48): string => (name.length > max ? `${name.slice(0, max - 1)}…` : name);

/** The top of an ER meter's scale (its bottom is the base 100 %): the largest of the values given and 130 %, with 6 %
 *  of room, rounded up to a 10. One team card passes all three members' have and need, so its three bars share one
 *  scale and can be compared (batch 21 audit, matrix-endgame-03). */
export function meterTop(values: ReadonlyArray<number | null | undefined>): number {
  const top = Math.max(130, ...values.filter((v): v is number => typeof v === "number" && Number.isFinite(v)));
  return Math.ceil((top * 1.06) / 10) * 10;
}
