// Wuthering Tools+ — "Whole account": what the page says, kept out of the component so it is testable. Pure.
import { characterDisplayName, characterShortName, teamLabel } from "../../display/names";
import { teamTitle } from "../../display/teamName";
import { buffDefaultNames, echoName, emptySlotText, fmtInt, setName, statShort, teamBuffNotes, teammatesNote, worthSaving } from "../buildTeamView";
import { opensOn, type MakeActive } from "../apply";
import type { SameEchoesSave } from "./accountApply";
import type { AccountMember, BuildAccountResult, EchoMove } from "./buildAccount";
import type { AccountStage } from "./useBuildAccount";

/** "+3.2 %" / "−1.5 %" / "±0 %" of a ratio's change (1.032 → "+3.2 %"). */
export function ratioText(ratio: number, digits = 1): string {
  const d = (ratio - 1) * 100;
  if (!Number.isFinite(d) || Math.abs(d) < 0.05) return "±0%";
  return `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(digits)}%`;
}

export const ratioTone = (ratio: number): "up" | "down" | "flat" => (Math.abs(ratio - 1) < 0.0005 ? "flat" : ratio > 1 ? "up" : "down");

/** The account score as a change against today: Σ weight × team damage ÷ today's, over Σ weight. */
export const accountRatio = (score: { today: number }, value: number): number => (score.today > 0 ? value / score.today : 1);

export const STAGE_TEXT: Record<AccountStage, string> = {
  plans: "Asking wuwa_calc for each team's plan",
  prepare: "Setting up every member",
  greedy: "Best build for each member, in priority order",
  improve: "Improving: trying to hand contested echoes to whoever gains more",
  verify: "Checking every team with the calculator",
};

/** Under the stage line while the account is planned a second time: why (buildAccount.ts steps 3b and 3c). */
export const AGAIN_TEXT: Record<"locked" | "guard", string> = {
  locked: "Planning again: a member the first plan left without a build keeps the echoes they wear, so those are out of the other builds.",
  guard: "Planning again: with the first plan's builds a team read lower than it does today, so it keeps today's builds and the others are planned without its echoes.",
};

export const STOPPED_TEXT: Record<BuildAccountResult["search"]["stoppedBy"], string> = {
  converged: "it found nothing more to improve",
  budget: "its time ran out (60 s)",
  stopped: "you stopped it",
  rounds: "it reached its round limit",
};

/** One line on what the improvement pass did, in words. */
export function searchLine(r: Pick<BuildAccountResult, "search" | "score">): string {
  const s = r.search;
  if (s.kept === "greedy") return `The improvement pass moved some echoes, but the calculator's team totals scored the first pass higher, so the plan keeps the first pass (${STOPPED_TEXT[s.stoppedBy]}).`;
  if (!s.moves.length) return s.conflicts ? `The improvement pass checked ${s.conflicts} pair${s.conflicts === 1 ? "" : "s"} of members who could use the same echoes and found no better split (${STOPPED_TEXT[s.stoppedBy]}).` : "No two members can use the same echoes, so the first pass is already the plan.";
  const gain = r.score.today > 0 ? ((r.score.final - r.score.greedy) / r.score.today) * 100 : 0;
  return `The improvement pass kept ${s.moves.length} change${s.moves.length === 1 ? "" : "s"}: ${gain >= 0.05 ? `+${gain.toFixed(1)}` : gain <= -0.05 ? `−${Math.abs(gain).toFixed(1)}` : "±0"} points of weighted team damage over the first pass (${STOPPED_TEXT[s.stoppedBy]}).`;
}

/** ER needs met among the members who got a build: today and with the plan. */
export function erNeedsMet(members: readonly AccountMember[]): { before: number; after: number; of: number } {
  let before = 0;
  let after = 0;
  let of = 0;
  for (const m of members) {
    if (m.status !== "ok" || m.erFloor == null) continue;
    of += 1;
    if (m.before?.menuEr != null && m.before.menuEr + 1e-6 >= m.erFloor) before += 1;
    if (m.erMet) after += 1;
  }
  return { before, after, of };
}

/** "9 new builds, 2 keep today's echoes": the builds the Save button saves (`accountApplyRequest`), and the members it
 *  leaves out because nothing would change for them. Those members' cards, and only theirs, read "keeps today's echoes"
 *  (`memberNote` with the Save's own reason), so the cards count up to this line. */
export function buildCountText(members: ReadonlyArray<Pick<AccountMember, "status">>, saving: number, stored = 0): string {
  const kept = members.filter((m) => m.status === "ok").length - saving - stored;
  const builds = saving ? `${saving} new build${saving === 1 ? "" : "s"}` : "No new builds";
  const parts = [builds];
  if (kept > 0) parts.push(`${kept} keep${kept === 1 ? "s" : ""} today's echoes`);
  // a plan saved before and not worn since (accountApply.ts `alreadyStored`): neither new nor today's
  if (stored > 0) parts.push(`${stored} already saved`);
  return parts.join(", ");
}

/** A member's card when their plan is a build the account already holds (accountApply.ts `alreadyStored`). */
export const storedNote = (name: string): string => `this build is already saved as “${name || "a build"}”, so it is not saved again: switch to it in the calculator to wear it`;

/** Why the plan scores below today, when it does: meeting Energy Regen needs costs damage, or the teams' builds were
 *  already the best these echoes allow under the plans. Null when it is not below. */
export function whyLower(r: Pick<BuildAccountResult, "score" | "members">): string | null {
  if (!(r.score.final < r.score.today - 0.0005 * r.score.today)) return null;
  const er = erNeedsMet(r.members as AccountMember[]);
  const more = er.after - er.before;
  if (more > 0) return `Below today because ${more} more build${more === 1 ? "" : "s"} now meet${more === 1 ? "s" : ""} the Energy Regen their rotation needs (wuwa_calc's loop), which costs some damage. A build that meets its need comes first, as in Build my team.`;
  return "Below today: under the plans' sets and main stats your echoes cannot match what the teams wear now. Turn off “The plans' sets” or “The plans' main stats” to let the builds move further.";
}

/** "teams 1 and 2" / "teams 1, 2 and 4": the chosen teams a member plays in, as the review numbers them. */
function teamsText(m: Pick<AccountMember, "team" | "alsoIn">): string {
  const n = [...new Set([m.team, ...m.alsoIn])].sort((a, b) => a - b).map((i) => String(i + 1));
  return n.length < 2 ? `team ${n[0] ?? "1"}` : `teams ${n.slice(0, -1).join(", ")} and ${n[n.length - 1]}`;
}

/** Why a member's number moved, in a few words (or null). `saved`: why the Save writes a build for one whose echoes stay
 *  today's (accountApply.ts `sameEchoesSave`), null when it writes none. "keeps today's echoes" is said only of a member
 *  the Save leaves alone, the ones the review's "2 keep today's echoes" counts; one who gets a build says why. Left out
 *  (a caller with no Save to speak of), the note is about the echoes alone. */
export function memberNote(m: AccountMember, saved: SameEchoesSave | null = null, stored: string | null = null): string | null {
  if (m.status !== "ok") return m.message ?? null;
  const notes: string[] = [];
  if (stored != null) notes.push(storedNote(stored));
  // `keptCurrent` alone is not enough: a swap can change a build that started as today's
  if (m.sameEchoes && worthSaving(m) && m.buffDefaults.length) notes.push(`same echoes as today: the change is ${buffDefaultNames(m.buffDefaults).join(", ")}, switched on`);
  else if (m.sameEchoes && saved === "teams") notes.push(`same echoes as today, saved as a new build so ${teamsText(m)} pin the same one`);
  else if (m.sameEchoes && saved === "active") notes.push(`same echoes as the build this team pins${m.fromBuild?.name ? ` (“${m.fromBuild.name}”)` : ""}, which is not the one worn now: saved as a new build and made active`);
  else if (m.sameEchoes && saved === "buffs") notes.push("same echoes as today, saved as a new build: they score more under this plan's buff settings");
  else if (m.sameEchoes) notes.push("keeps today's echoes");
  if (m.erFloor != null && m.erMet && m.before?.menuEr != null && m.before.menuEr + 1e-6 < m.erFloor) notes.push(`now meets the ${m.erFloor.toFixed(1)}% Energy Regen need (today ${m.before.menuEr.toFixed(1)}%)`);
  else if (m.erUnreachable) notes.push(`${m.erFloor?.toFixed(1)}% Energy Regen is out of reach with these echoes: the most ER found`);
  else if (m.erMet === false) notes.push(`short of ${m.erFloor?.toFixed(1)}% Energy Regen on the resonator screen: the search counted a buff that isn't always on`);
  for (const n of teamBuffNotes(m)) notes.push(n.text.replace(/\.$/, ""));
  if (m.relaxed === "mainStats") notes.push("any main stat (the plan's ones ran out)");
  if (m.relaxed === "layout") notes.push("any cost layout (the plan's ran out)");
  if (m.mainEchoFallback) notes.push("another main echo (the plan's is not free)");
  const short = emptySlotText(m);
  if (short) notes.push(short);
  if (m.otherSetEchoes) notes.push(`${m.otherSetEchoes === 1 ? "one echo" : `${m.otherSetEchoes} echoes`} from outside the plan's sets (too few of them were free)`);
  const teammates = teammatesNote(m);
  if (teammates) notes.push(teammates.replace(/\.$/, ""));
  return notes.length ? notes.join(" · ") : null;
}

/** "Havoc Eclipse 4-cost Crit DMG Dreamless: Camellya → Roccia". */
export function moveText(mv: EchoMove): string {
  const what = `${echoName(mv.echo)} (${mv.cost}-cost ${statShort(mv.stat)}${mv.set ? `, ${setName(mv.set)}` : ""})`;
  return `${what}: ${mv.from.map((c) => characterDisplayName(c)).join(", ")} → ${characterDisplayName(mv.to)}`;
}

/** The confirm dialog's list: each character's new build, where it is pinned, and whether it becomes active. */
export function confirmItems(r: BuildAccountResult, saving: ReadonlyArray<{ characterId: string; pins: Array<{ teamId: string; slot: number }> }>, makeActive: MakeActive, names: Record<string, string>): string[] {
  const teamName = (id: string): string => teamTitle(r.teams.find((t) => t.spec.id === id)?.spec.name) || "a saved team";
  return saving.map((m) => {
    const pins = m.pins.length ? `, pinned in ${m.pins.map((p) => `“${teamName(p.teamId)}” slot ${p.slot + 1}`).join(" and ")}` : "";
    return `${characterShortName(m.characterId)}: new build “${names[m.characterId] ?? "Account plan"}”${pins}${opensOn(makeActive, m.characterId) ? ", made active" : ""}`;
  });
}

/** Seconds as "48 s" / "1 min 12 s". */
export function secondsText(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
}

// ── the guard: teams the plan would have lowered (buildAccount.ts step 3c) ─────────────────────────────────────

const listOf = (names: readonly string[]): string => (names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/** "2.6 %" below today, from the two totals; a loss under a twentieth of a percent is still a loss and is said as one. */
function belowText(before: number, planned: number): string {
  const d = before > 0 ? (1 - planned / before) * 100 : 0;
  return d < 0.05 ? "less than 0.1%" : `${d.toFixed(1)}%`;
}

export interface GuardNote {
  /** index into the result's teams */
  team: number;
  /** the summary's line: which team stays as it is, and by how much the plan read lower */
  line: string;
  /** the team card's own sentence: the two totals, who keeps today's build, who still wears a planned one */
  card: string;
}

/** The teams the plan would have lowered, in plain words (the guard, buildAccount.ts step 3c): one note per team that
 *  keeps today's builds. "Stays as it is" is said only of a team none of whose members gets a build; a team that keeps a
 *  build planned in an earlier team is told apart, since its number can still move. A result kept from before the guard
 *  has no list and gets no note. */
export function guardNotes(r: Pick<BuildAccountResult, "teams" | "members"> & { guard?: BuildAccountResult["guard"] }): GuardNote[] {
  return (r.guard ?? []).flatMap((g) => {
    const t = r.teams[g.team];
    if (!t) return [];
    const label = `Team ${g.team + 1} (${teamLabel(t.spec.characterIds, t.spec.characterIds[0])})`;
    const names = listOf(g.kept.map(characterShortName));
    const still = t.slots.filter((s) => !!r.members[s.member]?.draft);
    const below = belowText(g.before, g.planned);
    const read = `it read ${fmtInt(g.planned)} damage per rotation, ${below} below today's ${fmtInt(g.before)}`;
    if (!still.length) {
      return [{
        team: g.team,
        line: `${label} stays as it is: the plan's builds read ${below} lower there than the builds it runs today.`,
        card: `Stays as it is. With the plan's builds ${read}, so ${names} keep${g.kept.length === 1 ? "s" : ""} today's build${g.kept.length === 1 ? "" : "s"} and no other build takes their echoes.`,
      }];
    }
    const wearers = listOf(still.map((s) => `${characterShortName(s.characterId)} (planned in team ${(s.sharedFrom ?? g.team) + 1})`));
    return [{
      team: g.team,
      line: `${label}: ${names} keep${g.kept.length === 1 ? "s" : ""} today's build${g.kept.length === 1 ? "" : "s"}, because with new ones the team read ${below} lower than it does today.`,
      card: `${names} keep${g.kept.length === 1 ? "s" : ""} today's build${g.kept.length === 1 ? "" : "s"}: with new ones ${read}. No other build takes their echoes. ${wearers} still wear${still.length === 1 ? "s" : ""} a new build here.`,
    }];
  });
}
