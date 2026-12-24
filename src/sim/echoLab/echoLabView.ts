// Wuthering Tools+ Echo Lab page — the view model: display names and pictures, the inventory table's filters
// and sort, the feed list grouped the way the game's echo filter works (Sonata, Cost, Main Stat), the colour of
// a substat line by what it is worth on a build, formatters. Pure (no Vue, no stores); the numbers it shows all
// come from the engine results in bestOwner.ts / benchmarkScore.ts / rerollAdvice.ts.
import { characterPortraitUrl, getCharacterRosterDisplayName } from "../../characters/characters";
import { characterShortName } from "../display/names";
import { mainEchoesData } from "../../echoes/index";
import { getEchoSetIconByType, getEchoSetLabelByType, getSubStatIconByType, rankColors } from "../../echoes/stats";
import { SUBSTAT_ABBR, SUBSTAT_KEYS, expectedRoll, isFlatSubstat, type SubstatKey } from "../substats/substatWeights";
import { IN_GAME_SET_NAME } from "../echoPlan/catalog";
import { checkOf, showHave, showNeed } from "../energy/energyNeed";
import type { BestOwnerResult, EchoVerdict, EchoVerdictKind, LabCharacterSummary, VerdictReason } from "./bestOwner";
import { NEEDS_FIVE_ECHOES, wearsNow } from "./core";
import type { LockPlan } from "./rerollAdvice";
import { MIN_PLAN_GAIN, rerolledLines } from "./rerollPick";

// ── names and pictures ──

export const echoName = (key: string | null | undefined): string => (key ? mainEchoesData[key]?.name ?? key : "Blank echo");
export const echoImage = (key: string | null | undefined): string | null => (key ? mainEchoesData[key]?.image ?? null : null);
/** A Sonata as the game writes it (Echo plan's `IN_GAME_SET_NAME`: "Sun-sinking Eclipse", not the calculator's
 *  "Havoc Eclipse"), so the feed list reads like the in-game filter; search matches both names (`setNames`). */
export const setLabel = (key: string | null | undefined): string => (key ? IN_GAME_SET_NAME[key] ?? getEchoSetLabelByType(key) ?? key : "No set");
/** Every name a Sonata goes by: the in-game one and the calculator's, when they differ. */
export const setNames = (key: string | null | undefined): string[] => {
  if (!key) return ["No set"];
  const app = getEchoSetLabelByType(key) ?? key;
  const game = IN_GAME_SET_NAME[key];
  return game && game !== app ? [game, app] : [app];
};
export const setIcon = (key: string | null | undefined): string | null => (key ? getEchoSetIconByType(key) ?? null : null);
/** the name every other plus page uses: "Aero Rover", "Xuanling" */
export const characterName = (id: string): string => characterShortName(id);
/** every name a resonator goes by, for a search: the plus pages' and the roster's own ("Rover Aero (Male)") */
export const characterNames = (id: string): string => `${characterName(id)} ${getCharacterRosterDisplayName(id)}`;
/** what a run says it is at: a resonator's or an echo's key, in words */
export const progressName = (key: string): string => (mainEchoesData[key] ? echoName(key) : characterName(key));
export const portrait = (id: string): string => characterPortraitUrl(id);
export const substatIcon = (key: string): string | null => getSubStatIconByType(key) ?? null;
export const rankColor = (rank: number | null | undefined): string | null => (rank ? (rankColors as unknown as Record<string, string>)[String(rank)] ?? null : null);

/** A character a link asked for that this tab cannot show, and who it shows instead: the tab moves on by itself, and read
 *  as the answer for the one asked for. */
export function leftOutNote(asked: string, shown: string | null, skipped: ReadonlyArray<{ id: string; reason: string }>): string {
  const why = skipped.find((s) => s.id === asked)?.reason ?? "no build with a weapon and five echoes";
  return `${characterName(asked)} can't be shown here (${why}).${shown ? ` Showing ${characterName(shown)} instead.` : ""}`;
}

const named = (names: readonly string[]): string => (names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`);

/** The line under every view: who was not compared, a reason once however many share it. */
export function notComparedText(skipped: ReadonlyArray<{ id: string; reason: string }>): string {
  const byReason = new Map<string, string[]>();
  for (const s of skipped) byReason.set(s.reason, [...(byReason.get(s.reason) ?? []), characterName(s.id)]);
  return `Not compared: ${[...byReason].map(([reason, names]) => `${named(names)} (${names.length > 1 && reason === NEEDS_FIVE_ECHOES ? "each " : ""}${reason})`).join("; ")}.`;
}

/** Said on the feed list when a set-up character was not compared for want of five echoes. "Feed" means no build the
 *  lab judged gains from the echo, and a resonator pulled today, armed and still short of echoes, is the one whose
 *  pieces land there (Lily at four echoes: her HP% Flower of Tinged Yearning 1-cost read Feed). The line under the
 *  tabs ("Left out: …") says who; this says it where the echoes are, and what to do. Null when nobody is. */
export function feedCaution(skipped: ReadonlyArray<{ id: string; reason: string }>): string | null {
  const names = skipped.filter((s) => s.reason === NEEDS_FIVE_ECHOES).map((s) => characterName(s.id));
  if (!names.length) return null;
  return `Not counted: ${named(names)}, who ${names.length === 1 ? "wears" : "wear"} fewer than five echoes. An echo only ${names.length === 1 ? names[0] : "one of them"} could use can be on this list, so check before you feed it.`;
}

/** Main stats in a table cell's width. */
export const MAIN_LABELS: Record<string, string> = {
  CritRate: "Crit Rate",
  CritDMG: "Crit DMG",
  ATK: "ATK%",
  HP: "HP%",
  DEF: "DEF%",
  EnergyRegen: "Energy Regen",
  HealingBonus: "Healing",
  Glacio: "Glacio DMG",
  Fusion: "Fusion DMG",
  Electro: "Electro DMG",
  Aero: "Aero DMG",
  Spectro: "Spectro DMG",
  Havoc: "Havoc DMG",
};
export const mainLabel = (key: string | null | undefined): string => (key ? MAIN_LABELS[key] ?? key : "—");

/** A substat line as the chips read it: `CR 8.7%`, `ATK 50`. */
export function lineText(key: string, value: number): string {
  const abbr = SUBSTAT_ABBR[key] ?? key;
  return isFlatSubstat(key as SubstatKey) ? `${abbr} ${Math.round(value)}` : `${abbr} ${trim(value)}%`;
}

const trim = (n: number): string => String(Math.round(n * 10) / 10);

// ── formatters ──

export const pct = (g: number, digits = 1): string => `${(g * 100).toFixed(digits)}%`;
export const signedPct = (g: number, digits = 1): string => `${g > 0 ? "+" : g < 0 ? "−" : "±"}${Math.abs(g * 100).toFixed(digits)}%`;
/** a gain, with one decimal like the rest of the site; under 0.1 % a second one, or it would read as nothing. Two figures set
 *  side by side to choose between (the lock plans) keep `signedPct(g, 2)`: they are often less than 0.1 points apart */
export const gainPct = (g: number): string => signedPct(g, g !== 0 && Math.abs(g) < 0.00095 ? 2 : 1); // from 0.095 % on one decimal says 0.1, not "0.10%"
export const fmtInt = (n: number): string => Math.round(n).toLocaleString("en-US");
/** 8,095,406 → 8.10M; 19,509 → 19.5k */
export function compact(n: number): string {
  const a = Math.abs(n);
  const sign = n < 0 ? "−" : "";
  if (a >= 1e6) return `${sign}${(a / 1e6).toFixed(2)}M`;
  if (a >= 1e4) return `${sign}${(a / 1e3).toFixed(1)}k`;
  return `${sign}${Math.round(a).toLocaleString("en-US")}`;
}

/** "1 echo", "267 echoes" */
export const echoCountText = (n: number): string => `${fmtInt(n)} echo${n === 1 ? "" : "es"}`;

// ── verdicts ──

export const VERDICT_LABEL: Record<EchoVerdictKind, string> = { keep: "Keep", spare: "Spare", feed: "Feed" };
/** The word on an echo: one that makes a build stronger than what it wears is to be equipped, not only kept. */
export const verdictWord = (row: Pick<EchoVerdict, "verdict" | "reason">): string => (row.reason === "upgrade" ? "Equip" : VERDICT_LABEL[row.verdict]);
export const VERDICT_ORDER: Record<EchoVerdictKind, number> = { keep: 0, spare: 1, feed: 2 };

export function reasonText(row: Pick<EchoVerdict, "reason" | "upgradeFor" | "wornBy" | "potential">): string {
  const reasons: Record<VerdictReason, string> = {
    upgrade: row.upgradeFor.length > 1 ? `Upgrade for ${row.upgradeFor.length}` : "Upgrade",
    worn: row.wornBy.some(wearsNow) ? "Worn" : row.wornBy.some((w) => w.build) ? "In a saved build" : "Marked equipped",
    tune: "Worth tuning",
    close: "Backup, within 2%",
    gamble: "Gamble to tune",
    "good-subs": "Good subs, no slot",
    // an echo still being tuned that the stopping rule gives up: it may still win, only a new one does so more often
    "no-gain": row.potential?.verdict === "feed" && row.potential.pBeat > 0 ? "Not worth more Tuners" : "No gain anywhere",
    "no-slot": "No one can slot it",
  };
  return reasons[row.reason];
}

/** The saved builds that hold an echo (builds that are not the one their character wears now), each as the player
 *  knows it: whose it is and its name: "Sigrika's saved build “Account plan”". Empty when none holds it. */
export function savedBuildsHolding(row: Pick<EchoVerdict, "wornBy">): string[] {
  return row.wornBy.filter((w) => w.build).map((w) => `${characterName(w.characterId)}'s saved build “${w.build!.name}”`);
}

/** One plain sentence for an echo a saved build holds, null for any other. Echo Lab's row, the inventory chip's hover
 *  text and the assistant's row all say this one, so the three agree on why the echo is kept. */
export function savedBuildNote(row: Pick<EchoVerdict, "wornBy">): string | null {
  const held = savedBuildsHolding(row);
  if (!held.length) return null;
  const list = held.length === 1 ? held[0] : held.length === 2 ? `${held[0]} and ${held[1]}` : `${held[0]}, ${held[1]} and ${held.length - 2} more`;
  return `${list} hold${held.length === 1 ? "s" : ""} this echo: feeding it would break ${held.length === 1 ? "that build" : "those builds"}.`;
}

/** The words before the portraits on a card: someone wears it, or only saved builds hold it. */
export const holdersLabel = (row: Pick<EchoVerdict, "wornBy">): string => (!row.wornBy.some(wearsNow) && row.wornBy.some((w) => w.build) ? "held by" : "worn by");

/** Who wears the echo now (the slot really points at it), or null: a stale map entry or a saved build is not a wearer. */
export const wearerOf = (row: Pick<EchoVerdict, "wornBy">): EchoVerdict["wornBy"][number] | null => row.wornBy.find(wearsNow) ?? null;

/** The owner cell of a row nobody else gains from: a worn echo is best where it is, never "No slot" (the wearer is
 *  not one of `legalOwners`: an echo cannot be swapped into the slot it already sits in). */
export const noOwnerText = (row: Pick<EchoVerdict, "wornBy" | "legalOwners">): string => (wearerOf(row) ? "Best where it is" : row.legalOwners ? "—" : "No slot");

/** The detail's first sentence: who can slot it, counting the wearer apart from the others. */
export function slotSentence(row: Pick<EchoVerdict, "wornBy" | "legalOwners">): string {
  const wearer = wearerOf(row);
  const n = row.legalOwners;
  const others = `${n} ${wearer ? "other " : ""}built resonator${n === 1 ? "" : "s"} can slot it.`;
  if (!wearer) return n ? others : "No built resonator can slot it today.";
  const worn = `Worn by ${characterName(wearer.characterId)} (${slotLabel(wearer.slot).toLowerCase()}).`;
  return `${worn} ${n ? others : "No other built resonator can slot it."}`;
}

/** The character whose build colours an echo's lines: its best owner, else who wears it. */
export function referenceCharacter(row: Pick<EchoVerdict, "best" | "wornBy">): string | null {
  return row.best?.characterId ?? row.wornBy.find(wearsNow)?.characterId ?? row.wornBy.find((w) => !w.stale)?.characterId ?? row.wornBy[0]?.characterId ?? null;
}

export type LineTier = "great" | "good" | "weak" | "dead";

/**
 * How much a substat line is worth on a build, against one expected roll of the build's best substat: ≥ 60 %
 * great, ≥ 25 % good, above 3 % weak, else dead. Linear (the per-point prices of the pass); a colour, not a verdict.
 */
export function lineTier(perPoint: Partial<Record<string, number>> | null | undefined, key: string, value: number): { tier: LineTier; worth: number; share: number } {
  if (!perPoint) return { tier: "good", worth: 0, share: 0 };
  const top = Math.max(0, ...SUBSTAT_KEYS.map((k) => (perPoint[k] ?? 0) * expectedRoll(k)));
  const worth = (perPoint[key] ?? 0) * value;
  const share = top > 0 ? worth / top : 0;
  const tier: LineTier = share >= 0.6 ? "great" : share >= 0.25 ? "good" : share > 0.03 ? "weak" : "dead";
  return { tier, worth, share };
}

/** An inventory's empty entry: no echo, no set, no main stat and no substat. A record that only lacks its echo is a real one. */
export const isBlank = (e: { echo: string | null; lines: number; set?: string | null; main?: string | null }): boolean => !e.echo && !e.set && !e.main && !e.lines;
/** The pass without the inventory's empty entries: nothing in the game answers to them. */
export function withoutBlanks(result: BestOwnerResult): BestOwnerResult {
  const echoes = result.echoes.filter((e) => !isBlank(e));
  return echoes.length === result.echoes.length ? result : { ...result, echoes };
}

// ── filters and sort ──

/** Sentences the engine says to a player about one echo; anything else it throws is a crash's own words. */
const SAID_TO_A_PLAYER = /finish tuning it first|level it to|no substat lines|5-star echo|no slot for|no echo in slot|needs (a build with )?five echoes|no built (character|resonator)|already wears|in the inventory|be scored/i;

/** Why one echo or one team has no figure, in words a player reads: a crash's message never stands in a row (batch 31, states-10). */
export function errorWords(raw: string): string {
  if (!SAID_TO_A_PLAYER.test(raw) || /worker failed/i.test(raw)) return "This could not be worked out. Reload the page to try again.";
  return raw.replace(/^(\d+)(?= can('t|not) be scored)/, (id) => characterName(id)).replace(/^No echo \S+ in the inventory$/, "This echo is not in your inventory any more.");
}

export type VerdictShow = "all" | "upgrade" | EchoVerdictKind;
/** `/echo-lab?show=feed`: the list a tile links to */
export const VERDICT_SHOWS: readonly VerdictShow[] = ["all", "upgrade", "keep", "spare", "feed"];
export const showsVerdict = (row: Pick<EchoVerdict, "verdict" | "reason">, show: VerdictShow): boolean => (show === "all" ? true : show === "upgrade" ? row.reason === "upgrade" : row.verdict === show && row.reason !== "upgrade");

export interface VerdictFilters {
  /** the echoes under one verdict word: "keep" leaves out the ones that say Equip */
  verdict: VerdictShow;
  cost: "all" | number;
  set: string;
  main: string;
  /** a character id: echoes whose best owner it is or that are an upgrade for it; "all" */
  owner: string;
  worn: "all" | "worn" | "free";
  search: string;
  /** one echo by id (the inventory's chips link to `/echo-lab?echo=<id>`); "" = every echo */
  echo: string;
}

export const DEFAULT_FILTERS: VerdictFilters = { verdict: "all", cost: "all", set: "all", main: "all", owner: "all", worn: "all", search: "", echo: "" };

export const isWorn = (row: Pick<EchoVerdict, "wornBy">): boolean => row.wornBy.length > 0;

/** what a search reads of an echo: its own words, and the resonators the list names on it (best for, an upgrade for, worn by) */
const searchText = (r: EchoVerdict): string => {
  const who = new Set([...(r.best ? [r.best.characterId] : []), ...r.upgradeFor, ...r.wornBy.map((w) => w.characterId)]);
  return `${echoName(r.echo)} ${setNames(r.set).join(" ")} ${mainLabel(r.main)} ${[...who].map(characterNames).join(" ")}`.toLowerCase();
};

export function applyFilters(rows: readonly EchoVerdict[], f: VerdictFilters): EchoVerdict[] {
  const q = f.search.trim().toLowerCase();
  return rows.filter((r) => {
    if (f.echo && r.echoId !== f.echo) return false;
    if (!showsVerdict(r, f.verdict)) return false;
    if (f.cost !== "all" && r.cost !== f.cost) return false;
    if (f.set !== "all" && (r.set ?? "") !== f.set) return false;
    if (f.main !== "all" && (r.main ?? "") !== f.main) return false;
    if (f.owner !== "all" && r.best?.characterId !== f.owner && !r.upgradeFor.includes(f.owner)) return false;
    if (f.worn === "worn" && !isWorn(r)) return false;
    if (f.worn === "free" && isWorn(r)) return false;
    if (q && !searchText(r).includes(q)) return false;
    return true;
  });
}

export const activeFilterCount = (f: VerdictFilters): number =>
  (Object.keys(DEFAULT_FILTERS) as Array<keyof VerdictFilters>).filter((k) => (k === "search" ? f.search.trim() !== "" : f[k] !== DEFAULT_FILTERS[k])).length;

export type VerdictSortKey = "gain" | "newest" | "verdict" | "name" | "set" | "cost" | "main" | "worn" | "lines";

export const SORT_LABELS: Record<VerdictSortKey, string> = {
  gain: "Best gain",
  newest: "Newest first",
  verdict: "Verdict",
  name: "Echo",
  set: "Set",
  cost: "Cost",
  main: "Main stat",
  worn: "Worn",
  lines: "Lines",
};

const gainOf = (r: EchoVerdict): number => r.best?.gain ?? -Infinity;

/** Sorted copy. The rows come in the inventory's order, which grows at its end: "newest" reads it backwards. `desc` flips the natural order (gain: biggest first is the natural order). */
export function sortRows(rows: readonly EchoVerdict[], key: VerdictSortKey, desc = false): EchoVerdict[] {
  const at = new Map(rows.map((r, i) => [r.echoId, i]));
  // eslint-disable-next-line no-unused-vars -- the parameters of a function type
  const cmp: Record<VerdictSortKey, (a: EchoVerdict, b: EchoVerdict) => number> = {
    gain: (a, b) => gainOf(b) - gainOf(a),
    newest: (a, b) => at.get(b.echoId)! - at.get(a.echoId)!,
    verdict: (a, b) => VERDICT_ORDER[a.verdict] - VERDICT_ORDER[b.verdict] || gainOf(b) - gainOf(a),
    name: (a, b) => echoName(a.echo).localeCompare(echoName(b.echo)),
    set: (a, b) => setLabel(a.set).localeCompare(setLabel(b.set)),
    cost: (a, b) => (b.cost ?? 0) - (a.cost ?? 0),
    main: (a, b) => mainLabel(a.main).localeCompare(mainLabel(b.main)),
    worn: (a, b) => Number(isWorn(b)) - Number(isWorn(a)),
    lines: (a, b) => a.lines - b.lines,
  };
  const out = [...rows].sort((a, b) => cmp[key](a, b) || gainOf(b) - gainOf(a) || a.echoId.localeCompare(b.echoId));
  return desc ? out.reverse() : out;
}

// ── the feed list ──

export interface FeedGroup {
  cost: number | null;
  set: string | null;
  main: string | null;
  count: number;
  echoIds: string[];
}

/** The feed verdicts grouped as the game filters echoes: Sonata (set), Cost, Main Stat — biggest groups first. */
export function feedGroups(rows: readonly EchoVerdict[]): FeedGroup[] {
  const groups = new Map<string, FeedGroup>();
  for (const r of rows) {
    if (r.verdict !== "feed") continue;
    const key = `${r.cost}|${r.set}|${r.main}`;
    const g = groups.get(key) ?? { cost: r.cost, set: r.set, main: r.main, count: 0, echoIds: [] };
    g.count += 1;
    g.echoIds.push(r.echoId);
    groups.set(key, g);
  }
  return [...groups.values()].sort((a, b) => b.count - a.count || (b.cost ?? 0) - (a.cost ?? 0) || setLabel(a.set).localeCompare(setLabel(b.set)));
}

/** The feed list as plain text (one line per group), for the clipboard. */
export function feedListText(groups: readonly FeedGroup[]): string {
  const total = groups.reduce((n, g) => n + g.count, 0);
  const lines = groups.map((g) => `${g.count} × Cost ${g.cost ?? "?"} · ${setLabel(g.set)} · ${mainLabel(g.main)} main`);
  return [`Echo Lab feed list: ${total} echo${total === 1 ? "" : "es"} (filter in game by Sonata, Cost and Main Stat):`, ...lines].join("\n");
}

// ── benchmark ──

export type ScoreBand = "low" | "fair" | "good" | "great";

/** 0–2 → a band: below 60 % low, below 90 % fair, below 120 % good, else great. */
export const scoreBand = (score: number | null | undefined): ScoreBand =>
  score == null ? "low" : score < 0.6 ? "low" : score < 0.9 ? "fair" : score < 1.2 ? "good" : "great";

// ── re-roll ──

/** A lock plan whose expected gain is below this (0.05 % of the rotation) is not worth Transducers: "keep as is". */
export { MIN_PLAN_GAIN };

/** The engine's recommended plan, unless it gains next to nothing. */
export const worthwhilePlan = (plan: LockPlan | null | undefined): LockPlan | null => (plan && plan.expectedGain >= MIN_PLAN_GAIN ? plan : null);

export function planSentence(plan: LockPlan): string {
  const lock = plan.locks ? `Lock ${plan.locks}` : "Lock nothing";
  const roll = `re-roll ${plan.rerolledFields.length}`;
  return `${lock}, ${roll}: ${pct(plan.pImprove, 0)} chance to improve, ${signedPct(plan.expectedGain, 2)} expected keeping the better lines`;
}

/** The lines a plan replaces, in words, under its headline: "Re-roll HA 8.6% and ATK 10.9%; lock the other 3." */
export function planLinesText(plan: Pick<LockPlan, "locks" | "rerolledFields">, lines: ReadonlyArray<{ field: number; rank: number; key: string; value: number }>): string {
  const names = rerolledLines(lines, plan).map((l) => lineText(l.key, l.value));
  if (!names.length) return "";
  const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return `Re-roll ${list}${plan.locks ? `; lock the other ${plan.locks}` : ""}.`;
}

// ── characters ──

/** Characters ordered for pickers: most upgrades first, then by name. */
export function charactersByUpgrades(list: readonly LabCharacterSummary[]): LabCharacterSummary[] {
  return [...list].sort((a, b) => b.upgrades - a.upgrades || characterName(a.id).localeCompare(characterName(b.id)));
}

// ── progress ──

export const PHASE_LABELS: Record<string, string> = {
  characters: "Finding each resonator's best rotation",
  weights: "Pricing every substat on every build",
  echoes: "Scoring every echo in every slot",
  potential: "Simulating the lines still to roll",
  benchmark: "Benchmarking builds",
  reroll: "Simulating re-rolls",
  tuners: "Rolling out every unfinished echo",
  fresh: "Trying a new echo in the weakest slots",
  rating: "Rating the roll against every outcome",
  hope: "Trying each line it can still roll",
  farm: "Trying a fresh echo in every slot",
  teams: "Scoring the teams you can field",
  team: "Re-scoring the strongest teams",
  sets: "Scoring every set layout on these echoes",
  "set-team": "Re-scoring the strongest team",
};
export const phaseLabel = (phase: string | null | undefined): string => (phase ? PHASE_LABELS[phase] ?? phase : "Starting");

/** The slot as players count it: slot 0 is the main echo. */
export const slotLabel = (slot: number): string => (slot === 0 ? "Main echo" : `Slot ${slot + 1}`);

// ── how good is this roll ──

/** Where "How good is this roll" rates an echo: the built character wearing it (the slot that really points at it),
 *  else its best owner's slot, else Tune or Feed's target; null when no build can slot it. One rule for Echo Lab's row
 *  detail and the inventory's chips, so both rate an echo on the same build. */
export function qualityTarget(
  row: Pick<EchoVerdict, "echoId" | "wornBy" | "best" | "potential">,
  characters: ReadonlyMap<string, Pick<LabCharacterSummary, "slots">> | ReadonlyArray<Pick<LabCharacterSummary, "id" | "slots">>,
): { characterId: string; slot: number } | null {
  const built: ReadonlyMap<string, Pick<LabCharacterSummary, "slots">> = Array.isArray(characters)
    ? new Map((characters as ReadonlyArray<Pick<LabCharacterSummary, "id" | "slots">>).map((c) => [c.id, c]))
    : (characters as ReadonlyMap<string, Pick<LabCharacterSummary, "slots">>);
  const wearer = row.wornBy.find((w) => wearsNow(w) && built.get(w.characterId)?.slots[w.slot]?.echoId === row.echoId);
  if (wearer) return { characterId: wearer.characterId, slot: wearer.slot };
  if (row.best) return { characterId: row.best.characterId, slot: row.best.slot };
  if (row.potential) return { characterId: row.potential.characterId, slot: row.potential.slot };
  return null;
}

/** the percentile in words: "Better than 82%", the top and bottom 1 % named as such (a simulation can't say 100 %) */
export function ratingOf(percentile: number): { headline: string; band: string; chip: string } {
  const n = Math.round(percentile * 100);
  const headline = percentile >= 0.995 ? "Top 1%" : percentile < 0.01 ? "Bottom 1%" : `Better than ${n}%`;
  if (percentile >= 0.9) return { headline, band: "Excellent roll", chip: "el-chip--keep" };
  if (percentile >= 0.7) return { headline, band: "Good roll", chip: "el-chip--keep" };
  if (percentile >= 0.4) return { headline, band: "Average roll", chip: "el-chip--spare" };
  if (percentile >= 0.15) return { headline, band: "Below average", chip: "el-chip--spare" };
  return { headline, band: "Poor roll", chip: "el-chip--feed" };
}

// ── Energy Regen as a floor ──

/** One plain sentence on a build's ER against the need its Echo Lab numbers respect — what the calculator panel and
 *  the re-roll tab print under their score (a chip with three numbers wrapped badly on a phone). Null without a need. */
export function erFloorLine(need: number | null | undefined, have: number | null | undefined): { text: string; short: boolean } | null {
  if (need == null) return null;
  const needText = (n: number): string => `${showNeed(n).toFixed(1)}%`;
  const haveText = (n: number): string => `${showHave(n).toFixed(1)}%`;
  const c = checkOf(need, have ?? null);
  if (c.status === "noGate") return null;
  if (have == null) return { text: `Energy Regen: this build's teams need ${needText(need)}.`, short: false };
  if (c.status === "short")
    return { text: `Energy Regen ${haveText(have)} of the ${needText(need)} its team needs: ${c.short.toFixed(1)} short, so its damage counts about ${c.short.toFixed(1)}% lower.`, short: true };
  return { text: `Energy Regen ${haveText(have)} meets the ${needText(need)} its team needs.`, short: false };
}
