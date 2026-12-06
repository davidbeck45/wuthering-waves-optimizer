// Wuthering Tools+ — the Gear map on /account: every set-up character's five equipped echoes in one grid, each cell
// the Echo Lab chip the inventory shows for that echo (chipFor, inventoryQuality.ts) read through the same layer
// (useInventoryQuality: one Echo Lab pass, one set of roll ratings, one target per echo). Nothing is scored here: a
// cell's step is the chip's roll tone, its words are Echo Lab's rating band (ratingOf). Pure: no Vue, no stores.
import type { EchoVerdict, LabCharacterSummary } from "../echoLab/bestOwner";
import { wearsNow } from "../echoLab/core";
import { echoName, mainLabel, ratingOf } from "../echoLab/echoLabView";
import { chipFor, type ChipRating, type QualityChip, type RollTone } from "../inventoryQuality/inventoryQuality";
import { findKit, rolesOf, type KitIndexEntry } from "../kits/kits";

/**
 * Whom the summary may judge. Echo Lab rates a roll by its wearer's own best-rotation damage, so a healer's or a
 * buffer's echoes (built for the team: Energy Regen, healing, a buff set) read as poor luck. A cell still says what the
 * inventory's chip says; the summary's count, its weakest five and "Weakest gear first" count only damage dealers.
 * `dealer`: the kit index fields it as a main DPS in at least one team (rolesOf includes "main");
 * `support`: a support (or sustain) only; `unknown`: no brief for this resonator, so the app cannot say.
 */
export type GearRole = "dealer" | "support" | "unknown";

/** The role the app's kit index (the /kit briefs' table, kitIndex.json) already gives this character. */
export function gearRoleOf(appKey: string, index: readonly KitIndexEntry[]): GearRole {
  const kit = findKit(index, appKey);
  if (!kit) return "unknown";
  return rolesOf(kit).includes("main") ? "dealer" : "support";
}

/** a cell's step: Echo Lab's five rating bands, then the cells with no roll to rate */
export type GearStep = RollTone | "unrated" | "none" | "empty";

/** the five bands, best first, with Echo Lab's words (ratingOf) and the mark a cell carries beside its colour: signs, not
 *  letters, because the same page grades builds with Ryan's letters, where A is good and E the worst (batch 21, account-02) */
export const GEAR_BANDS: ReadonlyArray<{ step: RollTone; letter: string; words: string; short: string; beats: number }> = [
  { step: "great", letter: "++", words: "Excellent roll", short: "excellent", beats: 90 },
  { step: "good", letter: "+", words: "Good roll", short: "good", beats: 70 },
  { step: "average", letter: "=", words: "Average roll", short: "average", beats: 40 },
  { step: "below", letter: "−", words: "Below average", short: "below average", beats: 15 },
  { step: "poor", letter: "−−", words: "Poor roll", short: "poor", beats: 0 },
];

/** the steps the summary counts as "the lowest bands" */
export const LOW_STEPS: ReadonlySet<GearStep> = new Set<GearStep>(["poor", "below"]);

export interface GearCell {
  /** 0-4, the order the echoes are worn in */
  slot: number;
  echoId: string | null;
  echo: string | null;
  set: string | null;
  cost: number | null;
  main: string | null;
  subs: Array<{ key: string; value: number }>;
  /** the inventory's chip for this echo, exactly (state none for an empty slot or an echo not in the inventory) */
  chip: QualityChip;
  /** the roll's percentile (share of the echoes of its kind it beats), null when not rated */
  percentile: number | null;
  /** where Echo Lab rated it (the chip's own target): another character when this one is not a five-echo build */
  ratedOn: { characterId: string; slot: number; worn: boolean } | null;
  step: GearStep;
  /** the short text in the cell: the band's letter, "?" for no roll (not a dash: "−" is Below average), "" for an empty slot */
  letter: string;
  /** Echo Lab's band words ("Good roll") or what stands in for them ("No roll yet") */
  words: string;
}

export interface GearRow {
  id: string;
  name: string;
  /** whom the summary counts: only "dealer" rows (gearRoleOf) */
  role: GearRole;
  cells: GearCell[];
  /** echoes worn (0-5) */
  worn: number;
  /** the lowest percentile of its rated echoes, null when none is rated */
  weakest: number | null;
}

export interface GearInput {
  /** the set-up characters, in the roster's order */
  characters: ReadonlyArray<{ id: string; name: string; role?: GearRole }>;
  /** the Echo Lab verdicts the inventory's chips read (useInventoryQuality().verdicts) */
  verdicts: ReadonlyMap<string, EchoVerdict>;
  /** the pass's five-echo builds (what they wear, slot by slot) */
  labCharacters: ReadonlyMap<string, LabCharacterSummary>;
  judged: boolean;
  stale: boolean;
  /** where an echo is rated (useInventoryQuality().targets): an echo with lines and a build */
  targets: ReadonlyMap<string, { characterId: string; slot: number }>;
  // eslint-disable-next-line no-unused-vars -- the parameters of a function type
  ratingFor: (echoId: string) => ChipRating | null | undefined;
}

const EMPTY_WORDS = "Empty slot";

function stepOf(chip: QualityChip, percentile: number | null, lines: number): Pick<GearCell, "step" | "letter" | "words"> {
  if (chip.roll && percentile !== null) {
    const band = GEAR_BANDS.find((b) => b.step === chip.roll!.tone)!;
    return { step: band.step, letter: band.letter, words: ratingOf(percentile).band };
  }
  if (chip.state === "none") return { step: "none", letter: "?", words: "Not judged" };
  if (!lines) return { step: "none", letter: "?", words: "No roll yet (no substat lines)" };
  if (chip.rollPending) return { step: "unrated", letter: "…", words: "Rating…" };
  return { step: "unrated", letter: "?", words: "No roll rating" };
}

function cellOf(slot: number, echoId: string | null, input: GearInput, fallback?: Partial<GearCell>): GearCell {
  const row = echoId ? input.verdicts.get(echoId) : undefined;
  if (!echoId || (!row && !fallback?.echo)) {
    return { slot, echoId: null, echo: null, set: null, cost: null, main: null, subs: [], chip: { state: "none", verdict: null, verdictLabel: "", reason: "", roll: null, rollPending: false, title: "", aria: "" }, percentile: null, ratedOn: null, step: "empty", letter: "", words: EMPTY_WORDS };
  }
  const rating = row ? input.ratingFor(echoId) : null;
  const chip = row ? chipFor({ row, judged: input.judged, stale: input.stale, rating, rateable: input.targets.has(echoId) }) : chipFor({ row: undefined, judged: true, rating: null, rateable: false });
  const percentile = chip.roll && rating ? rating.percentile : null;
  const lines = row?.lines ?? fallback?.subs?.length ?? 0;
  return {
    slot,
    echoId,
    echo: row?.echo ?? fallback?.echo ?? null,
    set: row?.set ?? fallback?.set ?? null,
    cost: row?.cost ?? fallback?.cost ?? null,
    main: row?.main ?? fallback?.main ?? null,
    subs: row?.subs ?? fallback?.subs ?? [],
    chip,
    percentile,
    ratedOn: rating ? { characterId: rating.characterId, slot: rating.slot, worn: rating.worn } : null,
    ...stepOf(chip, percentile, lines),
  };
}

/** who wears what now, from the verdicts (covers characters the pass leaves out: fewer than five echoes) */
function wornIndex(verdicts: ReadonlyMap<string, EchoVerdict>): Map<string, Map<number, string>> {
  const out = new Map<string, Map<number, string>>();
  for (const row of verdicts.values()) {
    for (const w of row.wornBy) {
      if (!wearsNow(w)) continue;
      let slots = out.get(w.characterId);
      if (!slots) out.set(w.characterId, (slots = new Map()));
      if (!slots.has(w.slot)) slots.set(w.slot, row.echoId);
    }
  }
  return out;
}

/** The grid: one row per set-up character, five cells in the order they are worn. */
export function gearRows(input: GearInput): GearRow[] {
  const worn = wornIndex(input.verdicts);
  return input.characters.map(({ id, name, role = "unknown" }) => {
    const lab = input.labCharacters.get(id);
    const cells: GearCell[] = [];
    for (let slot = 0; slot < 5; slot++) {
      const s = lab?.slots[slot];
      if (lab) cells.push(cellOf(slot, s?.echoId ?? (s ? `slot:${id}:${slot}` : null), input, s ? { echo: s.echo, set: s.set, cost: s.cost, main: s.main, subs: s.lines } : undefined));
      else cells.push(cellOf(slot, worn.get(id)?.get(slot) ?? null, input));
    }
    const rated = cells.map((c) => c.percentile).filter((p): p is number => p !== null);
    return { id, name, role, cells, worn: cells.filter((c) => c.step !== "empty").length, weakest: rated.length ? Math.min(...rated) : null };
  });
}

export type GearSort = "roster" | "weakest";

/**
 * Roster order, or the damage dealer with the weakest echo first. Supports and characters the app has no role for
 * come after every damage dealer, in roster order (their letters are rated on their own damage: see GearRole), as do
 * rows with nothing rated; ties keep roster order.
 */
export function sortGearRows(rows: readonly GearRow[], sort: GearSort): GearRow[] {
  if (sort === "roster") return [...rows];
  const pos = new Map(rows.map((r, i) => [r.id, i]));
  const key = (r: GearRow) => (r.role === "dealer" ? r.weakest : null);
  return [...rows].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    if (ka === null || kb === null) return ka === kb ? pos.get(a.id)! - pos.get(b.id)! : ka === null ? 1 : -1;
    return ka - kb || pos.get(a.id)! - pos.get(b.id)!;
  });
}

export interface GearSummary {
  /** the damage dealers counted (rows with role "dealer") */
  dealers: number;
  /** the rows left out of the count, in roster order: supports, and characters with no role in the kit index */
  leftOut: Array<{ id: string; name: string; role: GearRole }>;
  /** equipped echoes on the damage dealers (cells that are not empty) */
  equipped: number;
  rated: number;
  /** echoes in each band */
  counts: Record<RollTone, number>;
  /** in the lowest two bands (Poor roll, Below average) */
  low: number;
  /** the five lowest percentiles, with who wears them */
  weakest: Array<{ characterId: string; name: string; cell: GearCell }>;
}

export function gearSummary(rows: readonly GearRow[], n = 5): GearSummary {
  const counts: Record<RollTone, number> = { great: 0, good: 0, average: 0, below: 0, poor: 0 };
  const all: Array<{ characterId: string; name: string; cell: GearCell; order: number }> = [];
  let equipped = 0;
  let order = 0;
  let dealers = 0;
  const leftOut: GearSummary["leftOut"] = [];
  for (const r of rows) {
    if (r.role !== "dealer") {
      leftOut.push({ id: r.id, name: r.name, role: r.role });
      continue;
    }
    dealers += 1;
    for (const c of r.cells) {
      if (c.step === "empty") continue;
      equipped += 1;
      if (c.percentile === null || c.step === "unrated" || c.step === "none") continue;
      counts[c.step] += 1;
      all.push({ characterId: r.id, name: r.name, cell: c, order: order++ });
    }
  }
  all.sort((a, b) => a.cell.percentile! - b.cell.percentile! || a.order - b.order);
  return {
    dealers,
    leftOut,
    equipped,
    rated: all.length,
    counts,
    low: counts.poor + counts.below,
    weakest: all.slice(0, n).map(({ characterId, name, cell }) => ({ characterId, name, cell })),
  };
}

/** "2 of the 80 echoes your 16 damage dealers wear are in the lowest two bands (Poor roll or Below average)." */
export function summaryLine(s: GearSummary): string {
  if (!s.dealers) return s.leftOut.length ? "None of your set-up characters is a damage dealer the app knows, so there is no count of weak rolls: see the note below." : "None of your set-up characters wears an echo yet.";
  const who = `your ${s.dealers} damage dealer${s.dealers === 1 ? "" : "s"}`;
  if (!s.equipped) return `None of ${who} wears an echo yet.`;
  const of = `${s.low} of the ${s.equipped} echo${s.equipped === 1 ? "" : "es"} ${who} wear${s.dealers === 1 ? "s" : ""}`;
  const verb = s.low === 1 ? "is" : "are";
  const unrated = s.equipped - s.rated;
  return `${of} ${verb} in the lowest two bands (Poor roll or Below average).${unrated ? ` ${unrated} could not be rated (no substat lines yet, or no build to rate them on).` : ""}`;
}

/** "50 excellent · 8 good · 2 average · 0 below average · 0 poor" over the damage dealers; "" when nobody is counted (a row
 *  of zeros under "None of your set-up characters is a damage dealer…" would read as five empty bands) */
export function bandsLine(s: GearSummary): string {
  if (!s.dealers || !s.rated) return "";
  return GEAR_BANDS.map((b) => `${s.counts[b.step]} ${b.short}`).join(" · ");
}

/** "Not counted: Verina, Shorekeeper (supports) and Foo (no role on file)." — whom the count leaves out, and why. */
export function leftOutLine(s: GearSummary): string {
  if (!s.leftOut.length) return "";
  const names = (role: GearRole) => s.leftOut.filter((r) => r.role === role).map((r) => r.name);
  const parts = [
    names("support").length ? `${names("support").join(", ")} (support${names("support").length === 1 ? "" : "s"})` : "",
    names("unknown").length ? `${names("unknown").join(", ")} (no role on file)` : "",
  ].filter(Boolean);
  return `Not counted: ${parts.join(" and ")}. Echo Lab rates a roll by its wearer's own damage, and a support's echoes are built for the team, so a low mark there is not a fault.`;
}

/**
 * Whether the map is whole: Echo Lab has judged this account and every equipped echo that can be rated has its rating.
 * A map with ratings still coming is never shown as done (batch 3: a half-scored result shown as whole).
 */
export function gearProgress(rows: readonly GearRow[], judged: boolean): { whole: boolean; rated: number; rateable: number } {
  let rateable = 0;
  let rated = 0;
  for (const r of rows)
    for (const c of r.cells) {
      if (c.step === "empty" || c.step === "none") continue;
      if (c.step === "unrated" && !c.chip.rollPending) continue;
      rateable += 1;
      if (c.step !== "unrated") rated += 1;
    }
  return { whole: judged && rated === rateable, rated, rateable };
}

/** what a screen reader hears for a cell: "Aemeath, slot 3, Fusion DMG 3-cost, Poor roll, Feed" */
export function cellLabel(name: string, c: GearCell): string {
  if (c.step === "empty") return `${name}, slot ${c.slot + 1}, empty`;
  const main = c.main ? mainLabel(c.main) : null;
  const what = [c.echo ? echoName(c.echo) : null, main && c.cost ? `${main} ${c.cost}-cost` : main].filter(Boolean).join(", ");
  const verdict = c.chip.verdictLabel ? `, Echo Lab: ${c.chip.verdictLabel}` : "";
  const roll = c.chip.roll ? `, ${c.words}, ${c.chip.roll.text}` : `, ${c.words}`;
  return `${name}, slot ${c.slot + 1}${what ? `, ${what}` : ""}${roll}${verdict}`;
}
