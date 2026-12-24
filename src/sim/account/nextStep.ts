// Wuthering Tools+ — the ONE next step at the top of /account (batch 31, journeys "What is missing" 2): the first thing
// worth doing sat 2.8 phone screens down. It shows what the lists below already hold, in the order a player gains:
// a free re-gear first, then a teammate short of Energy Regen, then the echo check nobody has run yet, then the best
// paid upgrade. No figure of its own: every number here is the one on the row it came from. Pure.
import type { RouteLocationRaw } from "vue-router";
import { characterShortName, weaponDisplayName } from "../display/names";
import { fmtSignedPct } from "../display/format";
import { investChange, sortInvestItems, type InvestItem } from "./investPlan";
import { sortOwnRows, teamTitle, type OwnRow } from "./ownUpgrades";

export interface NextStep {
  kind: "echoes" | "energy" | "check" | "checking" | "invest" | "wait" | "failed" | "done";
  /** whose face stands beside it */
  characterId: string | null;
  title: string;
  /** one line: why this one */
  text: string;
  /** the gain, already written, and what it is a gain of */
  gain: { text: string; of: string } | null;
  /** where the button goes; without it the page does the step itself (`check`) or opens the drawer (`invest`) */
  to: RouteLocationRaw | null;
  button: string | null;
  /** nobody has looked for better echoes yet, and one of them may beat this step: offered beside it */
  offerCheck?: boolean;
}

export interface NextStepInput {
  rows: readonly OwnRow[];
  check: { state: "idle" | "running" | "done" | "error"; done: number; total: number; label: string };
  items: readonly InvestItem[] | null;
  rankingReady: boolean;
  planRunning: boolean;
  /** the saved teams are still being measured, or a kept echo check is still being read: which step is first is not
   *  known yet */
  energyBusy?: boolean;
  /** the scoring or the list of what to invest in ended in an error: nothing is on its way */
  failed?: boolean;
  investBy: "own" | "team";
}

const none = { characterId: null, gain: null, to: null, button: null };

const investTitle = (i: InvestItem): string => {
  const who = characterShortName(i.characterId);
  if (i.kind === "sequence") return `${who}: ${i.to}`;
  if (i.kind === "refine") return `${who}: ${weaponDisplayName(i.weaponKey)} to ${i.label}`;
  if (i.kind === "weapon") return `${who}: ${i.label}`;
  return `${who}: one more ${i.label.replace(/ [+].*$/, "")} roll`;
};

export function nextStepOf({ rows, check, items, rankingReady, planRunning, energyBusy, failed, investBy }: NextStepInput): NextStep {
  if (check.state === "running") {
    return {
      ...none,
      kind: "checking",
      title: "Checking the echoes you own",
      text: check.label ? `${check.label}, ${check.done} of ${check.total || "…"} resonators done` : "Getting your teams ready",
    };
  }
  const regear = sortOwnRows(rows, investBy).find((v) => v.row.kind === "echoes" && v.scope === investBy && v.value != null && v.value > 0) ?? sortOwnRows(rows, investBy).find((v) => v.row.kind === "echoes" && (v.value ?? 0) > 0);
  if (regear) {
    const { row, value, scope } = regear;
    const who = characterShortName(row.characterId!);
    return {
      kind: "echoes",
      characterId: row.characterId,
      title: `Re-gear ${who}`,
      text: row.team ? `Better echoes you already own, for ${teamTitle(row.team.teamName)}` : "Better echoes you already own",
      gain: { text: fmtSignedPct(value), of: scope === "team" ? "team damage" : "own damage" },
      to: row.link.to,
      button: `Re-gear ${who}`,
    };
  }
  if (energyBusy) return { ...none, kind: "wait", title: "Your next step", text: "Checking your teams' Energy Regen" };
  const short = rows
    .filter((r) => r.kind === "energy" && r.characterId && r.figure)
    .sort((a, b) => Number(!!b.noEchoes) - Number(!!a.noEchoes) || Number.parseFloat(b.figure!.text) - Number.parseFloat(a.figure!.text))[0];
  if (short) {
    const who = characterShortName(short.characterId!);
    const link = short.alsoLink ?? short.link;
    return {
      kind: "energy",
      characterId: short.characterId,
      title: short.noEchoes ? `${who} wears no echoes yet` : `${who} needs Energy Regen`,
      text: `${short.figure!.text} ${short.noEchoes ? "Energy Regen " : ""}short for ${short.teamTitle}`,
      gain: null,
      to: link.to,
      button: short.alsoLink?.label ?? short.link.label,
      offerCheck: rankingReady && (check.state === "idle" || check.state === "error"),
    };
  }
  const stopped: NextStep = { ...none, kind: "failed", title: "No next step yet", text: "The scoring did not finish. Start it again and your next step shows here" };
  if (!rankingReady && failed) return stopped;
  if (!rankingReady) return { ...none, kind: "wait", title: "Your next step", text: "It shows here once your teams are scored" };
  if (check.state !== "done") {
    return { ...none, kind: "check", title: "Find better echoes you already own", text: "About a second for each resonator. Nothing is saved", button: "Check my echoes" };
  }
  const item = sortInvestItems((items ?? []).filter((i) => (investBy === "team" && i.team ? i.team.gain : i.gain) > 0), investBy)[0];
  if (item) {
    const team = investBy === "team" ? item.team : null;
    return {
      kind: "invest",
      characterId: item.characterId,
      title: investTitle(item),
      text: team ? `${investChange(item)}, for ${teamTitle(team.teamName)}` : investChange(item),
      gain: { text: fmtSignedPct(team ? team.gain : item.gain), of: team ? "team damage" : "own damage" },
      to: null,
      button: "See the details",
    };
  }
  if (items === null && failed) return stopped;
  if (planRunning || items === null) return { ...none, kind: "wait", title: "Your next step", text: "Comparing sequences, weapons and echo rolls" };
  return { ...none, kind: "done", title: "Nothing left to gain right now", text: "Your echoes, weapons and sequences are at their best for the teams you have" };
}
