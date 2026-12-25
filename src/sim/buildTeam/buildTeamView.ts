// Wuthering Tools+ — "Build it for me": the page's view model (labels, chips, formatters). Pure.
import { mainEchoesData } from "../../echoes/index";
import { echoSetLabelMap, getEchoSetIconByType } from "../../echoes/stats";
import { sonataName } from "../echoPlan/catalog";
import { characterDisplayName, characterShortName } from "../display/names";
import type { UndoClash, UndoFate } from "./apply";
import { memberAfter, shortfallText, type BuildTeamResult, type EchoSource, type MemberOutcome } from "./buildTeam";
import { LAYOUT_COSTS, type MemberPlan } from "./rileyPlan";

export const STAT_SHORT: Record<string, string> = {
  CritRate: "Crit Rate",
  CritDMG: "Crit DMG",
  ATK: "ATK%",
  HP: "HP%",
  DEF: "DEF%",
  EnergyRegen: "ER",
  HealingBonus: "Healing",
  Glacio: "Glacio",
  Fusion: "Fusion",
  Electro: "Electro",
  Aero: "Aero",
  Spectro: "Spectro",
  Havoc: "Havoc",
};
export const statShort = (k: string | null | undefined): string => (k ? STAT_SHORT[k] ?? k : "—");

/** The layout as cost groups: [{ cost: 4, stats: ["Crit DMG"] }, { cost: 3, stats: ["ATK%", "Fusion"] }, …]. */
export function layoutGroups(plan: Pick<MemberPlan, "mainStats">): Array<{ cost: number; stats: string[] }> {
  const ms = plan.mainStats;
  if (!ms) return [];
  const costs = LAYOUT_COSTS[ms.layout];
  const out: Array<{ cost: number; stats: string[] }> = [];
  costs.forEach((cost, i) => {
    const last = out[out.length - 1];
    const stat = statShort(ms.slots[i]);
    if (last && last.cost === cost) last.stats.push(stat);
    else out.push({ cost, stats: [stat] });
  });
  return out;
}

export const setName = sonataName;
export const setIcon = (key: string | null | undefined): string | null => (key ? getEchoSetIconByType(key) ?? null : null);
export const echoName = (key: string | null | undefined): string => (key ? (mainEchoesData as Record<string, { name: string }>)[key]?.name ?? key : "—");
export const echoImage = (key: string | null | undefined): string | null => (key ? (mainEchoesData as Record<string, { image?: string }>)[key]?.image ?? null : null);

export const PLAN_SOURCE_LABEL: Record<MemberPlan["source"], string> = {
  riley: "wuwa_calc pick",
  preset: "Ryan's preset",
  current: "Your current build",
  none: "No plan",
};

/** "Main DPS · 87 % of team DPS" / "Support · 1.2 %". */
export function roleLine(plan: Pick<MemberPlan, "mainDps" | "share">): string {
  const role = plan.mainDps ? "Main DPS" : "Support";
  if (plan.share == null) return role;
  const pct = plan.share * 100;
  return `${role} · ${pct >= 10 ? Math.round(pct) : pct.toFixed(1)}% of team DPS`;
}

const andList = (names: readonly string[]): string => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0] ?? "");
const namesOf = (ids: readonly string[]): string => andList(ids.map((id) => characterShortName(id) || characterDisplayName(id)));

/** The words of the two "Make active" boxes: whose new build opens everywhere with the save. `bare`: those with nothing
 *  to lose (apply.ts `freeToOpen`), on from the start; `rest`: everyone else in the save, off. `savedTeam`: these three are
 *  saved under the Rover's other form (buildTeam.ts `savedAsOtherForm`), and that team plays the open builds: the box that
 *  starts off says so, alone or as the second one. */
export function makeActiveLabels(bare: readonly string[], rest: readonly string[], savedTeam = false): { bare: string; rest: string } {
  const list = (ids: readonly string[]): string => (ids.length > 2 ? `the ${ids.length} without echoes` : namesOf(ids));
  const others = !bare.length ? "Also make active" : rest.length === 1 ? `Make active: ${namesOf(rest)}` : `Make active: the other ${rest.length}`;
  return { bare: `Make active: ${list(bare)}`, rest: savedTeam ? `${others}, for your saved team` : others };
}

/** What the save question says about the builds open today: Team rankings and the calculator read those, so a build that
 *  goes to the saved team alone leaves them as they were (journey day-06: "no build" there after the save). */
export function openBuildsText(saving: readonly string[], opening: readonly string[], bare: readonly string[]): string {
  const open = saving.filter((id) => opening.includes(id));
  const keep = saving.filter((id) => !opening.includes(id));
  const whose = (ids: readonly string[], what: string): string => (ids.length === 1 ? `${namesOf(ids)}'s ${what}` : ids.length > 3 ? `${ids.length} ${what}s` : `the ${what}s of ${namesOf(ids)}`);
  const cap = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);
  const over = open.filter((id) => !bare.includes(id)); // opened over a worn build
  return [
    open.length ? `${cap(whose(open, "new build"))} also open${open.length === 1 ? "s" : ""} in the calculator and on Team rankings.` : "",
    // a slot with no build of its own (pinned, or named after the two teammates: resolveTeam.ts `pickBuild`) reads the
    // open one: a Rover's other saved team went from 224,673 to 220,089 DPS unsaid
    over.length ? (open.length === 1 ? `Saved teams without a build of their own for ${namesOf(open)} play it too.` : "Saved teams without builds of their own for these resonators play the new ones too.") : "",
    keep.length ? `Team rankings and the calculator keep ${whose(keep, "open build")}.` : "",
    // a build opened over a worn one can wear an echo somebody else's open build has: no promise then
    `The builds worn now stay saved${open.every((id) => bare.includes(id)) ? ", and no echo is taken off anyone" : ""}.`,
  ].filter(Boolean).join(" ");
}

export const fmtInt = (n: number | null | undefined): string => (n == null || !Number.isFinite(n) ? "—" : Math.round(n).toLocaleString("en-US"));

/** 1.234M / 482K — headline damage. */
export function compactNum(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  const a = Math.abs(n);
  if (a >= 1e6) return `${(n / 1e6).toFixed(a >= 1e7 ? 1 : 2)}M`;
  if (a >= 1e3) return `${(n / 1e3).toFixed(a >= 1e5 ? 0 : 1)}K`;
  return String(Math.round(n));
}

/** Relative change as text: "+3.2 %", "−1.5 %", "±0 %". */
export function deltaText(before: number | null | undefined, after: number | null | undefined, digits = 1): string {
  if (before == null || after == null || !(before > 0)) return "";
  const d = (after / before - 1) * 100;
  if (Math.abs(d) < 0.05) return "±0%";
  return `${d > 0 ? "+" : "−"}${Math.abs(d).toFixed(digits)}%`;
}

export function deltaTone(before: number | null | undefined, after: number | null | undefined): "up" | "down" | "flat" {
  if (before == null || after == null || !(before > 0)) return "flat";
  const d = after / before - 1;
  return d > 0.0005 ? "up" : d < -0.0005 ? "down" : "flat";
}

export const pctText = (n: number | null | undefined): string => (n == null || !Number.isFinite(n) ? "—" : `${n.toFixed(1)}%`);

/** The ER line's band: met (≥ need), short, or no gate. */
export function erBand(m: Pick<MemberOutcome, "erFloor" | "erMet">): "met" | "short" | "none" {
  if (m.erFloor == null) return "none";
  return m.erMet ? "met" : "short";
}

export const SOURCE_LABEL: Record<EchoSource, string> = { own: "Yours", teammate: "Teammate's", free: "Unworn", other: "Worn by" };

export function sourceText(source: EchoSource, wornBy: readonly string[], characterId: string): string {
  if (source === "own") return "Already worn";
  if (source === "free") return "Unworn";
  const who = wornBy.filter((w) => w !== characterId).map((w) => characterDisplayName(w));
  return source === "teammate" ? `From ${who.join(", ")}` : `Worn by ${who.join(", ")}`;
}

/** The result's change on the objective, relative (0.012 = +1.2 %); null without both numbers. */
const relChange = (m: Pick<MemberOutcome, "before" | "after">): number | null =>
  m.before && m.after ? m.after.value / Math.max(1, m.before.value) - 1 : null;

/** When the team's other new builds move a member's figure: what it reads with only their build changed. A member
 *  left unticked (`kept`) reads the build the Save leaves them, so the note says that and what the new build reads. */
export function teammatesNote(m: Pick<MemberOutcome, "after">): string | null {
  const shown = memberAfter(m);
  const own = m.after?.value;
  if (shown == null || own == null || Math.abs(shown - own) <= 0.0005 * Math.max(1, Math.abs(own))) return null;
  if (m.after?.kept) return `Not ticked for Save: this is the build this team runs today, beside the ticked builds. The new build alone, with the team as it is today, reads ${compactNum(own)}.`;
  return `${compactNum(own)} with only this build changed: the rest is the team's other new builds.`;
}

/** "260 %", "189.4 %": a stat as the Team Buffs panel prints it. */
const statText = (n: number): string => `${Number(n.toFixed(1))}%`;

/** What the review says about a stat of this member that a teammate's team buffs rest on (teamBuffNeeds.ts): that the
 *  build keeps it, and why; or that it could not, and what the team total counts then. */
export function teamBuffNotes(m: Pick<MemberOutcome, "characterId" | "teamBuffNeeds" | "after">): Array<{ tone: "info" | "warn"; text: string }> {
  const out: Array<{ tone: "info" | "warn"; text: string }> = [];
  const me = characterShortName(m.characterId);
  for (const n of m.teamBuffNeeds ?? []) {
    const own = n.own;
    const who = andList(n.receivers.map((id) => characterShortName(id)));
    const short = n.after != null && n.after + 1e-6 < n.target && !m.after?.kept;
    if (short && own) out.push({ tone: "warn", text: `${who}'s team buffs assume ${statText(n.value)} ${n.label} from ${me}, but this build has ${statText(n.after!)}. The team total here counts the ${statText(n.after!)} it gives; Teams keeps reading ${statText(n.value)} until ${who}'s Team Buffs panel says otherwise.` });
    else if (short) out.push({ tone: "warn", text: `${who}'s team buffs scale on ${me}'s ${n.label}: this build has ${statText(n.after!)}${n.today != null ? `, down from ${statText(n.today)}` : ""}, and the team total counts that.` });
    else if (n.held) out.push({ tone: "info", text: `${me} keeps ${statText(n.target)} ${n.label}: ${who}'s team buffs ${own ? "are set for it" : "scale on it"}.` });
    // today's build is already short of the player's own panel: the plan holds what there is, and both figures rest on the panel
    if (own && n.today != null && n.today + 1e-6 < n.value) out.push({ tone: "warn", text: `${who}'s team buffs assume ${statText(n.value)} ${n.label} from ${me}, but the build worn today has ${statText(n.today)}. The team's figures, here and on Teams, count the ${statText(n.value)}.` });
  }
  return out;
}

/** Today's build misses the ER floor and the new one meets it (what a lower number buys). */
const buysErFloor = (m: Pick<MemberOutcome, "before" | "erFloor" | "erMet">): boolean =>
  m.erMet === true && m.erFloor != null && m.before?.menuEr != null && m.before.menuEr + 1e-6 < m.erFloor;

/** Is this result worth a new build on its own: new echoes that score at least as much, or less only to meet an ER
 *  floor today's build misses; the same echoes only when the run's buff settings score more. */
export function worthSaving(m: MemberOutcome): boolean {
  const rel = relChange(m);
  if (m.status !== "ok" || !m.draft || rel == null) return false;
  if (m.sameEchoes) return rel > 0.0005;
  return rel >= -0.0005 || buysErFloor(m);
}

/** The Save ticks the result opens with: every member `worthSaving`, plus any teammate whose echoes a ticked build
 *  takes (leaving them on their old build would put one echo in the team twice). */
export function defaultSaveSlots(members: readonly MemberOutcome[]): boolean[] {
  const ticks = members.map(worthSaving);
  for (let round = 0; round < members.length; round++) {
    let changed = false;
    members.forEach((m, i) => {
      if (!ticks[i]) return;
      for (const p of m.after?.picks ?? []) {
        for (const w of p.sharedWith ?? []) {
          const j = members.findIndex((x) => x.characterId === w);
          if (j >= 0 && !ticks[j] && members[j]!.status === "ok" && members[j]!.draft) {
            ticks[j] = true;
            changed = true;
          }
        }
      }
    });
    if (!changed) break;
  }
  return ticks;
}

/** Why a team review opens on the ticks it does. "best": the set of new builds that reads the highest team total.
 *  "needs": a set that reads lower than today and meets an Energy Regen need today's builds miss. "none": no set reads
 *  higher than the team as it is, so nothing is ticked. */
export type SaveWhy = "best" | "needs" | "none";

/** a difference to today's total that is rounding, not a change */
const roundingOf = (before: number): number => 0.0005 * Math.max(1, before);

/** The Save ticks a team review opens with (hunt round 2, M1): of every set of new builds that can be saved together,
 *  the one that gives the team the most, by the calculator's total with exactly those builds worn (`totalOf`) and never
 *  each member alone. `worthSaving` ticked Xuanling for +3.2 % (with Suisui's old build) and Suisui for +9.5 % (her own
 *  part), and the two saved together read −15.2 % where Xuanling's alone read +3.0 %. An Energy Regen need comes first,
 *  as in the search: a set that meets more of them wins even when it reads lower. Otherwise a set has to read higher
 *  than today by more than rounding, a bigger set has to beat a smaller one the same way, and with no such set nothing
 *  is ticked. A set leaves no echo twice in the team: a ticked build's `sharedWith` teammates are ticked too. Null when
 *  no set could be scored (the caller keeps the per-member rule). */
export async function bestSaveTicks(members: readonly MemberOutcome[], before: number, totalOf: (ticks: boolean[]) => Promise<number | null>): Promise<{ ticks: boolean[]; why: SaveWhy } | null> {
  const none = members.map(() => false);
  const can = members.map((m) => m.status === "ok" && !!m.draft);
  const slots = members.map((_, i) => i).filter((i) => can[i]);
  const needsMet = (ticks: readonly boolean[]): number =>
    members.reduce((n, m, i) => {
      if (m.status !== "ok" || m.erFloor == null) return n;
      const met = ticks[i] ? m.erMet === true : m.before?.menuEr != null && m.before.menuEr + 1e-6 >= m.erFloor;
      return n + (met ? 1 : 0);
    }, 0);
  const noEchoTwice = (ticks: readonly boolean[]): boolean =>
    members.every((m, i) => !ticks[i] || (m.after?.picks ?? []).every((p) => (p.sharedWith ?? []).every((w) => {
      const j = members.findIndex((x) => x.characterId === w);
      return j < 0 || !can[j] || ticks[j];
    })));
  const sets: boolean[][] = [];
  for (let mask = 1; mask < 1 << slots.length; mask++) sets.push(members.map((_, i) => slots.includes(i) && !!(mask & (1 << slots.indexOf(i)))));
  const size = (ticks: readonly boolean[]): number => ticks.filter(Boolean).length;
  sets.sort((a, b) => size(a) - size(b));
  const margin = roundingOf(before);
  let best = { ticks: none, needs: needsMet(none), total: before };
  let scored = 0;
  for (const ticks of sets) {
    if (!noEchoTwice(ticks)) continue;
    const total = await totalOf(ticks);
    if (total == null || !Number.isFinite(total)) continue;
    scored += 1;
    const needs = needsMet(ticks);
    if (needs > best.needs || (needs === best.needs && total > best.total + margin)) best = { ticks, needs, total };
  }
  if (sets.length && !scored) return null;
  return { ticks: best.ticks, why: !best.ticks.some(Boolean) ? "none" : best.total < before - margin ? "needs" : "best" };
}

/** The members as the review reads them under these ticks: every member's figure is their part of the team's total
 *  with the ticked builds (`perSlot`, `teamFigureOf`), so the cards add up to the headline and each reads what the Save
 *  gets. An unticked member keeps the build the team runs today, which the ticked builds can still move (Suisui leaving
 *  Thousand-Puppet Pavilion took Chisa from 484K to 386K), so their card reads that build and is marked `kept`. */
export function membersAsTicked(members: readonly MemberOutcome[], ticks: readonly boolean[], perSlot: readonly number[] | null): MemberOutcome[] {
  if (!perSlot) return [...members];
  return members.map((m) => {
    if (!m.after) return m;
    const kept = !ticks[m.slot] && !!m.draft;
    return { ...m, after: { ...m.after, withTeam: perSlot[m.slot] ?? null, ...(kept ? { kept: true } : {}) } };
  });
}

/** Why a set that reads lower than today is ticked: the red figure above it does not say that an Energy Regen need was
 *  the reason. Read off the ticks and the total (`now`) as they stand, so it goes with the build it speaks for, and with
 *  the red figure: unticking another build can bring the total back over today's. */
function tickedForNeed(built: readonly MemberOutcome[], ticks: readonly boolean[], why: SaveWhy | null, before: number, now: number | null): string {
  if (why !== "needs" || (now !== null && now >= before - roundingOf(before))) return "";
  const short = built.filter((m) => ticks[m.slot] && buysErFloor(m)).map((m) => `${characterShortName(m.characterId)} needs ${pctText(m.erFloor!)} Energy Regen and today's build has ${pctText(m.before!.menuEr!)}`);
  return short.length ? `Ticked although the team reads lower: ${short.join("; ")}.` : "";
}

/** Under the team total: why a set that reads lower is ticked (`tickedForNeed`) and, when the total is not every new
 *  build, which builds it counts and what all of them would read. Null when every new build is ticked for the damage
 *  (the total says it all). */
export function teamTickNote(r: Pick<BuildTeamResult, "members" | "team">, ticks: readonly boolean[], why: SaveWhy | null = null, now: number | null = null): string | null {
  const built = r.members.filter((m) => m.draft);
  if (!r.team || !built.length) return null;
  return [tickedForNeed(built, ticks, why, r.team.before, now), countedNote(r, built, ticks, why)].filter(Boolean).join(" ") || null;
}

function countedNote(r: Pick<BuildTeamResult, "members" | "team">, built: readonly MemberOutcome[], ticks: readonly boolean[], why: SaveWhy | null): string | null {
  const ticked = built.filter((m) => ticks[m.slot]).length;
  if (!r.team || ticked === built.length) return null;
  const every = `${built.length === 1 ? "The new build" : `All ${built.length} new builds`}: ${compactNum(r.team.after)}${r.team.before > 0 ? ` (${deltaText(r.team.before, r.team.after)})` : ""}.`;
  // the review opened with nothing ticked because nothing it found is worth saving (`bestSaveTicks`): said, not left blank
  if (!ticked && why === "none") return `${built.length === 1 ? "The new build does not read higher than the team as it is, so it is not ticked for Save" : "No set of these new builds reads higher than the team as it is, so none is ticked for Save"}. ${every}`;
  return ticked ? `Counts the ${ticked} build${ticked === 1 ? "" : "s"} ticked for Save. ${every}` : `Nothing ticked for Save, so the team stays as it is. ${every}`;
}

export interface ShareConflict {
  /** the member whose new build takes the echo */
  characterId: string;
  echoId: string;
  echo: string;
  /** the teammate whose build in this team keeps wearing it (not being saved) */
  teammate: string;
}

/** Echoes a build being saved takes from a teammate whose build in this team is not being replaced: saved as they
 *  stand, the team would wear those echoes twice. */
export function shareConflicts(members: readonly MemberOutcome[], saving: ReadonlySet<string>): ShareConflict[] {
  const out: ShareConflict[] = [];
  for (const m of members) {
    if (!saving.has(m.characterId)) continue;
    for (const p of m.after?.picks ?? []) {
      for (const w of p.sharedWith ?? []) if (!saving.has(w)) out.push({ characterId: m.characterId, echoId: String(p.echo.echoId), echo: echoName(p.echo.echo), teammate: w });
    }
  }
  return out;
}

/** One sentence for the save bar: "Lucilla's build in this team keeps 2 echoes a new build takes: tick it too, or the
 *  team wears them twice." */
export function conflictText(conflicts: readonly ShareConflict[]): string {
  if (!conflicts.length) return "";
  const byMate = new Map<string, number>();
  for (const c of conflicts) byMate.set(c.teammate, (byMate.get(c.teammate) ?? 0) + 1);
  const names = [...byMate.keys()].map((w) => characterDisplayName(w));
  const n = conflicts.length;
  const who = names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}` : names[0];
  return `${who}'s build${names.length > 1 ? "s" : ""} in this team keep${names.length > 1 ? "" : "s"} ${n === 1 ? "an echo" : `${n} echoes`} a new build takes: tick ${names.length > 1 ? "them" : "it"} too, or the team wears ${n === 1 ? "it" : "them"} twice.`;
}

const FULL_BUILD = 5;

/** Why a build holds fewer than five echoes ("4 echoes, not 5: ..."), or null. What is left after `fillEmptySlots`: a
 *  build at the cost limit (the search can rate 4 + 4 + 3 + 1 above any five), or nothing to spare. */
export function emptySlotText(m: Pick<MemberOutcome, "after">): string | null {
  const picks = m.after?.picks ?? [];
  if (!picks.length || picks.length >= FULL_BUILD) return null;
  const cost = picks.reduce((n, p) => n + (Number(p.echo?.type) || 0), 0);
  const why = cost >= 12 ? "they already cost the full 12, so nothing fits the empty slot" : "nothing spare fits the empty slot under the 12 cost limit";
  return `${picks.length} echo${picks.length === 1 ? "" : "es"}, not ${FULL_BUILD}: ${why}`;
}

/** The notes a result card lists under the numbers, most important first. */
export function resultNotes(m: MemberOutcome, plan: MemberPlan | undefined): Array<{ tone: "info" | "warn" | "error"; text: string }> {
  const out: Array<{ tone: "info" | "warn" | "error"; text: string }> = [];
  if (m.status !== "ok") return out;
  const b = m.before;
  const rel = relChange(m);
  const lower = rel != null && rel < -0.0005 && !m.sameEchoes;
  const teammates = teammatesNote(m);
  if (teammates) out.push({ tone: "info", text: teammates });
  out.push(...teamBuffNotes(m));
  if (b && m.erFloor != null && b.menuEr != null && buysErFloor(m) && lower) {
    out.push({ tone: "info", text: `Today's build is ${(m.erFloor - b.menuEr).toFixed(1)} points short of the ${pctText(m.erFloor)} Energy Regen this rotation needs: the new build pays for that ER with a little damage.` });
  }
  if (m.erUnreachable && m.erFloor != null) out.push({ tone: "error", text: `No build${m.constraints?.allowedSets ? " of these sets" : ""} reaches ${pctText(m.erFloor)} Energy Regen with the echoes this run can use. This build has the most ER found; damage decided between builds with the same ER.` });
  else if (m.erMet === false && m.erFloor != null) out.push({ tone: "error", text: `Short of ${pctText(m.erFloor)} Energy Regen on the resonator screen: the search counted a buff that isn't always on and read this build as meeting it. A build with more ER may exist.` });
  else if (lower && !buysErFloor(m)) {
    out.push({ tone: "warn", text: "Scores less than the build worn today: the plan's sets cost damage here, or a teammate earlier in the priority order took echoes it wore." });
  }
  if (m.relaxed === "mainStats" || m.relaxed === "layout") {
    const missing = (m.shortfall ?? []).map(shortfallText).join(" and ");
    const what = m.relaxed === "layout" ? "any cost layout" : "any main stat";
    out.push({ tone: "warn", text: `The ${plan?.source === "riley" ? "wuwa_calc" : "plan's"} main stats were out of reach${missing ? ` (no ${missing} echo left)` : ""}, so ${what} was allowed.` });
  }
  if (m.mainEchoFallback && plan?.mainEcho) out.push({ tone: "warn", text: `No ${plan.mainEcho.name} free: the main slot holds the best echo of that cost instead.` });
  if (m.keptCurrent || m.sameEchoes) {
    const buffsMoved = m.buffDefaults.length > 0 && rel != null && Math.abs(rel) > 0.0005;
    out.push({ tone: "info", text: buffsMoved ? "Same echoes as today: the change is the set or main-echo buffs below, switched on." : "Same echoes as today: this team's best build is the one you wear." });
  }
  const short = emptySlotText(m);
  if (short) out.push({ tone: "warn", text: `Holds ${short}.` });
  if (m.otherSetEchoes) out.push({ tone: "info", text: `${m.otherSetEchoes === 1 ? "One slot holds an echo" : `${m.otherSetEchoes} slots hold echoes`} from outside the plan's sets: too few of them were free to fill the build.` });
  if (plan?.sets.length && !m.meetsPlanSets && m.relaxed !== "layout") out.push({ tone: "warn", text: `Wears ${Object.entries(m.setsWorn).map(([k, n]) => `${n} ${setName(k)}`).join(" + ")}, not the plan's ${plan.sets.map((s) => `${setName(s.key)} ${s.pieces}pc`).join(" + ")}.` });
  return out;
}

/** The undo confirm, true to what Undo will do: a build changed since the save stays, and it says so before the tap.
 *  `builds(n)`: "9 Account plan builds". */
export function undoConfirm(fates: readonly UndoFate[], builds: (n: number) => string, pinsBack: string): { message: string; items: string[] } {
  const live = fates.filter((f) => f.fate !== "gone");
  const stay = live.filter((f) => f.fate === "keep").length;
  // what stays comes first: the list scrolls inside the dialog on a phone
  const items = [...live.filter((f) => f.fate === "keep"), ...live.filter((f) => f.fate !== "keep")].map((f) => `${characterShortName(f.characterId)}: “${f.name}”${f.fate === "keep" ? ` stays (${f.why})` : ""}`);
  if (!stay) return { message: `Remove the ${builds(live.length)} and ${pinsBack}?`, items };
  if (stay === live.length) return { message: `${live.length === 1 ? `The ${builds(1)} can't be removed: it` : `None of the ${builds(live.length)} can be removed: each one`} changed after the save, so everything stays as it is and this Undo ends.`, items };
  return { message: `Remove ${live.length - stay} of the ${builds(live.length)} and put their pins back? The ones marked below changed after the save, so they stay.`, items };
}

/** what an Undo gives back besides the pins, when the save opened new builds too */
export const openBefore = (n: number): string => (n === 1 ? "the build that was open" : `the ${n} builds that were open`);

/** What Undo did, in one toast. */
export function undoDoneText(out: { kind: "exact" | "partial"; removed: readonly unknown[]; kept: ReadonlyArray<{ characterId: string; why: string }>; clashes: readonly UndoClash[] }): { text: string; tone: "success" | "warning" } {
  const n = out.removed.length;
  const builds = `${n} build${n === 1 ? "" : "s"} removed`;
  if (out.kind === "exact") return { text: `Undone: ${builds} and everything put back as it was.`, tone: "success" };
  if (!out.kept.length) return { text: `Undone: ${builds}.`, tone: "success" };
  const pairs = out.clashes.map((c) => namesOf([c.kept, c.wearer]));
  const clash = pairs.length ? ` ${pairs.join(", ")} now wear the same echo: their builds share it.` : "";
  return { text: `Partly undone: ${n} removed; kept ${out.kept.map((k) => `${namesOf([k.characterId])} (${k.why})`).join(", ")}.${clash}`, tone: "warning" };
}

/** "Pact of Neonlight Leap 5pc (Neonlight…)" — the buffs switched on, named. */
export function buffDefaultNames(keys: readonly string[]): string[] {
  const spaced = (x: string): string => x.replace(/([a-z])([A-Z])/g, "$1 $2");
  return keys.map((k) => {
    const [echo, buff] = k.includes(":") ? k.split(":") : [null, k];
    if (echo) return `${echoName(echo)}'s buff`;
    const key = buff ?? k;
    const m = /^(.*?)(\d)Set(.*)$/.exec(key);
    if (m) {
      const label = m[1]! in echoSetLabelMap ? sonataName(m[1]!) : spaced(m[1]!);
      return `${label} ${m[2]}pc${m[3] ? ` (${spaced(m[3])})` : ""}`;
    }
    // a passive named after its set alone ("PactofNeonlightLeap") or the set plus a suffix
    const set = Object.keys(echoSetLabelMap).filter((s) => key.startsWith(s)).sort((a, b) => b.length - a.length)[0];
    if (!set) return spaced(key);
    const rest = key.slice(set.length);
    return `${sonataName(set)}${rest ? ` (${spaced(rest)})` : ""}`;
  });
}

/** One line for the whole run: what was optimised and how. */
export function runSummary(r: BuildTeamResult): string {
  const obj = r.objectiveKind === "team" ? "the team's own rotation" : "each member's best rotation";
  const orders = r.ordersTried > 1 ? `${r.ordersTried} priority orders tried` : "one priority order";
  const swaps = r.swaps.length ? `${r.swaps.length} swap${r.swaps.length > 1 ? "s" : ""} between members` : "no swap improved it";
  return `Scored on ${obj} · ${orders} · ${swaps} · ${(r.ms / 1000).toFixed(1)}s`;
}

/** What the ticked builds change, said before the figure (batch 21 teamtools-02): a review whose ticked builds all wear
 *  today's echoes is a set bonus or main-echo buff switched on, not new echoes, and the Save button says so ("Switch the
 *  set bonus on"); a review with new echoes that also switches a buff on says that part of the change is the buff. Null
 *  when the ticked builds are new echoes alone. `delta`: the team figure's change as the page shows it ("+3.0 %"). */
export function teamChangeNote(members: readonly MemberOutcome[], ticks: readonly boolean[], delta: string): { text: string; saveLabel: string | null } | null {
  const ticked = members.filter((m) => m.draft && ticks[m.slot]);
  if (!ticked.length) return null;
  const withBuffs = ticked.filter((m) => m.buffDefaults.length);
  const said = (list: readonly MemberOutcome[]): string =>
    list.map((m) => `${characterShortName(m.characterId)}'s saved build had ${andList(buffDefaultNames(m.buffDefaults))} switched off`).join("; ");
  if (ticked.every((m) => m.sameEchoes)) {
    if (!withBuffs.length) return null;
    const names = withBuffs.flatMap((m) => buffDefaultNames(m.buffDefaults));
    const one = names.length === 1;
    const sets = names.every((n) => /\d+pc\b/.test(n));
    const change = delta && delta !== "±0%" ? `; switching ${one ? "it" : "them"} on ${delta.startsWith("−") ? "changes the team's damage by" : "adds"} ${delta.startsWith("+") ? delta.slice(1) : delta}` : "";
    return {
      text: `Same echoes. ${said(withBuffs)}${change}.`,
      saveLabel: one ? (sets ? "Switch the set bonus on" : "Switch the buff on") : sets ? "Switch the set bonuses on" : "Switch the buffs on",
    };
  }
  if (!withBuffs.length) return null;
  return { text: `New echoes, and part of the change is a buff switched on: ${said(withBuffs)}.`, saveLabel: null };
}

