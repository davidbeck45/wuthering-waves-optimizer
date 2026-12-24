// Wuthering Tools+ Echo Lab — Transducers on spare echoes, the page's pure half (batch 8, lane `spare`): which spares
// are candidates and why the others are not, their rows under the tab's filters, the sentence that sets the best spare
// beside the best equipped echo. No engine imports (types only), so the page chunk stays light.
import type { BestOwnerResult, EchoVerdict } from "./bestOwner";
import type { RerollAdviceResult } from "./rerollAdvice";
import type { SpareRerollResult } from "./spareTransducers";
import { transducerRows, type TransducerFilter, type TransducerRow, type TransducerSort } from "./transducerRank";

export type SpareSkip = "worn" | "held" | "unfinished" | "noSlot" | "upgrade";

export interface SpareCandidates {
  /** spares worth reading, the closest to an upgrade first */
  candidates: EchoVerdict[];
  /** why the other echoes are not, one count each (an echo counts once, under the first reason that holds) */
  skipped: Record<SpareSkip, number>;
}

const wornNow = (e: Pick<EchoVerdict, "wornBy">): boolean => e.wornBy.some((w) => !w.stale && !w.build);

/**
 * The spares a Transducer can go on: not worn now, not held by a saved build (spoken for), a 5-star echo with five
 * lines (the game re-rolls only a fully tuned 5-star echo), with a best owner and slot under the swap rules, and not
 * already an upgrade as it is (one that already beats what its best owner wears is equipped, not re-rolled: on that
 * resonator it then shows in the equipped ranking).
 */
export function spareCandidates(result: Pick<BestOwnerResult, "echoes">): SpareCandidates {
  const skipped: Record<SpareSkip, number> = { worn: 0, held: 0, unfinished: 0, noSlot: 0, upgrade: 0 };
  const candidates: EchoVerdict[] = [];
  for (const e of result.echoes) {
    if (wornNow(e)) skipped.worn += 1;
    else if (e.wornBy.some((w) => w.build)) skipped.held += 1;
    else if (e.rank !== 5 || e.lines < 5) skipped.unfinished += 1;
    else if (!e.best) skipped.noSlot += 1;
    else if (e.upgradeFor.length) skipped.upgrade += 1;
    else candidates.push(e);
  }
  candidates.sort((a, b) => (b.best?.gain ?? -Infinity) - (a.best?.gain ?? -Infinity) || a.echoId.localeCompare(b.echoId));
  return { candidates, skipped };
}

/** "Not read: 116 worn, 3 held by a saved build, …": the reasons that apply, in words. */
export function skippedText(skipped: Record<SpareSkip, number>): string | null {
  const parts = [
    skipped.worn ? `${skipped.worn} worn by a resonator` : null,
    skipped.held ? `${skipped.held} held by a saved build` : null,
    skipped.unfinished ? `${skipped.unfinished} not fully tuned 5-star (a Transducer re-rolls only those)` : null,
    skipped.noSlot ? `${skipped.noSlot} with no slot on any set-up resonator` : null,
    skipped.upgrade ? `${skipped.upgrade} already better than what their best resonator wears (equip ${skipped.upgrade === 1 ? "it" : "them"} instead)` : null,
  ].filter((p): p is string => Boolean(p));
  return parts.length ? `Not read: ${parts.join(", ")}.` : null;
}

/** What the spare does as it is, in words that hold at any sign: "why it is spare" only where it really lowers the
 *  build (two spares on David's account are exact copies of the echo worn there: a change of 0.00 %). */
export function asIsText(asIs: number, name: string, pct: (n: number) => string): string {
  if (asIs <= -0.00005) return `As it is, this spare would lower ${name}'s rotation damage by ${pct(-asIs)}: that is why nobody wears it.`;
  if (asIs >= 0.00005) return `As it is, this spare would already add ${pct(asIs)} to ${name}'s rotation damage.`;
  return `As it is, this spare does what the echo worn there does (under 0.01% of ${name}'s rotation damage either way): only a re-roll makes it better.`;
}

export interface SpareRow extends TransducerRow {
  spare: SpareRerollResult;
}

/** True for a spare no plan can re-roll without taking Energy Regen from a build the app knows no need for (under the
 *  tab's "Keep Energy Regen where the app knows no need", on by default): not advised, counted apart. */
export const costsUnknownEr = (r: Pick<SpareRerollResult, "erLoss">): boolean => r.erLoss != null && r.erLoss > 0;

/** A gain as it is from which a spare is "better than the echo worn": the 0.05 % a plan must reach to pay. */
export const BETTER_AS_IS = 0.0005;

/**
 * True for a spare that already beats the echo worn there as it is, on the scale the advice reads. The candidates are
 * picked on the pass's swap gain, which is plain damage; the advice counts the resonator's Energy Regen need when one
 * is known. So a spare whose Energy Regen line closes a deficit can be below the worn echo for the pass and above it
 * here (on one account, once Cartethyia's team was marked: a Nightmare: Kelpie at +3.10 %). Such a spare is equipped,
 * not re-rolled: read against the worn echo every try "beats" it (the row said 100 %) and the plan's expected gain
 * (+2.58 %) was below what equipping it as it is gives. It is no row; the section lists it apart (`spareEquipFirst`).
 */
export const betterAsIs = (r: Pick<SpareRerollResult, "asIs">): boolean => r.asIs >= BETTER_AS_IS;

/** Spare rows under the tab's filter and sort, ranked as the equipped rows are; a row's key is the spare's own. A spare
 *  that `costsUnknownEr` is no row (`spareErLossRows` reads those), nor is one that is `betterAsIs` (`spareEquipFirst`). */
export function spareRows(results: readonly SpareRerollResult[], filter: TransducerFilter = {}, sort: TransducerSort = "damage"): SpareRow[] {
  return rowsOf(
    results.filter((r) => !costsUnknownEr(r) && !betterAsIs(r)),
    filter,
    sort,
  );
}

export interface SpareEquipFirst {
  spare: SpareRerollResult;
  /** what equipping it as it is adds, in damage a rotation */
  damage: number;
}

/** The spares to equip as they are (`betterAsIs`), under the tab's resonator filter, the most damage first. The
 *  Transducers-a-try and lines-kept filters do not apply: nothing is re-rolled. */
export function spareEquipFirst(results: readonly SpareRerollResult[], filter: Pick<TransducerFilter, "characterId" | "characterIds"> = {}): SpareEquipFirst[] {
  const wanted = (id: string): boolean => (!filter.characterId || id === filter.characterId) && (!filter.characterIds || filter.characterIds.has(id));
  return results
    .filter((r) => betterAsIs(r) && wanted(r.advice.characterId))
    .map((spare) => ({ spare, damage: spare.asIs * spare.advice.base }))
    .sort((a, b) => b.damage - a.damage || a.spare.echoId.localeCompare(b.spare.echoId));
}

/** The spares left out because every plan would cost their resonator Energy Regen the app knows no need for, under the
 *  tab's filter. */
export function spareErLossRows(results: readonly SpareRerollResult[], filter: TransducerFilter = {}, sort: TransducerSort = "damage"): SpareRow[] {
  return rowsOf(
    results.filter((r) => costsUnknownEr(r) && !betterAsIs(r)),
    filter,
    sort,
  );
}

/** "2 would cost their resonator Energy Regen the app knows no need for (Phrolova 10.8 points, …): turn off …" */
export function erLossText(rows: readonly SpareRow[], name: (id: string) => string): string | null {
  if (!rows.length) return null;
  const parts = rows.map((r) => `${name(r.advice.characterId)} ${(Math.round((r.spare.erLoss ?? 0) * 10) / 10).toFixed(1)} points`);
  const shown = parts.length > 4 ? [...parts.slice(0, 4), `${parts.length - 4} more`] : parts;
  const n = rows.length;
  return `${n} spare${n === 1 ? "" : "s"} would cost ${n === 1 ? "its" : "their"} resonator Energy Regen the app knows no need for, whatever is locked (${shown.join(", ")}): mark the team you play ${n === 1 ? "that resonator" : "them"} in ("Which team do you play them in?" above) and the app will know, or turn off "Lock Energy Regen where the app knows no need" to see ${n === 1 ? "it" : "them"}.`;
}

function rowsOf(results: readonly SpareRerollResult[], filter: TransducerFilter, sort: TransducerSort): SpareRow[] {
  const byAdvice = new Map<RerollAdviceResult, SpareRerollResult>();
  for (const r of results) byAdvice.set(r.advice, r);
  return transducerRows(
    results.map((r) => r.advice),
    filter,
    sort,
  ).map((row) => {
    const spare = byAdvice.get(row.advice) as SpareRerollResult;
    return { ...row, key: `spare|${spare.echoId}`, spare };
  });
}

/** How far a read has got: while `read` is below `total`, no row is the answer yet. */
/** What the section tells the tab about its best paying row, so the tab's "Best use of a Transducer" (equipped echoes)
 *  can say when a spare does better. `complete` false: spares are still being read, the best so far is not the answer. */
export interface SpareBest {
  key: string;
  echo: string | null;
  characterId: string;
  damagePerTransducer: number;
  complete: boolean;
}

export const spareBestOf = (rows: readonly SpareRow[], complete: boolean): SpareBest | null => {
  const top = rows.find((r) => r.pays);
  return top ? { key: top.key, echo: top.advice.echo, characterId: top.advice.characterId, damagePerTransducer: top.damagePerTransducer, complete } : null;
};

export interface SpareProgress {
  read: number;
  total: number;
}

/** One sentence: the best spare's damage per Transducer beside the best equipped echo's, under the same filter. While
 *  the spares are not all read it says "so far" and how many are read: a later spare can still beat the first row. */
export function spareCompareText(spare: readonly SpareRow[], equipped: readonly TransducerRow[], fmt: (n: number) => string, progress?: SpareProgress): string | null {
  const s = spare.find((r) => r.pays);
  const e = equipped.find((r) => r.pays);
  if (!s && !e) return null;
  const partial = progress != null && progress.read < progress.total;
  const soFar = partial ? `So far (${progress.read} of ${progress.total} spare echoes read), the` : "The";
  if (!s) return `${partial ? `No spare of the ${progress.read} read so far` : "No spare"} pays; the best equipped echo adds ${fmt(e!.damagePerTransducer)} damage a rotation per Transducer.`;
  const sp = `${soFar} best spare adds ${fmt(s.damagePerTransducer)} damage a rotation per Transducer (for ${s.advice.name})`;
  if (!e) return `${sp}; no equipped echo under these filters pays.`;
  const verdict = s.damagePerTransducer > e.damagePerTransducer ? "the spare is the better place for a Transducer" : "the equipped echo is the better place for a Transducer";
  return `${sp}, the best equipped echo ${fmt(e.damagePerTransducer)} (for ${e.advice.name}): ${verdict}${partial ? " so far" : ""}.`;
}

/** For each paying row, the rank of a paying row above it that aims at the same resonator and slot (only one of the
 *  two can be worn there), by row key. */
export function sameSlotAbove(rows: readonly SpareRow[]): Map<string, number> {
  const first = new Map<string, number>();
  const out = new Map<string, number>();
  for (const row of rows) {
    if (!row.pays) continue;
    const slot = `${row.advice.characterId}|${row.advice.slot}`;
    const above = first.get(slot);
    if (above != null) out.set(row.key, above);
    else first.set(slot, row.rank);
  }
  return out;
}

/** For each paying row with no paying row above it at the same resonator and slot, true when another spare that pays
 *  for that slot is hidden by the "Transducers a try" / "lines kept" filters (`all` = the rows without those two): only
 *  one of them can be worn there all the same. By row key. */
export function sameSlotHidden(shown: readonly SpareRow[], all: readonly SpareRow[]): Set<string> {
  const slot = (r: SpareRow): string => `${r.advice.characterId}|${r.advice.slot}`;
  const shownKeys = new Set(shown.filter((r) => r.pays).map((r) => r.key));
  const hiddenSlots = new Set(all.filter((r) => r.pays && !shownKeys.has(r.key)).map(slot));
  const above = sameSlotAbove(shown);
  return new Set(shown.filter((r) => r.pays && !above.has(r.key) && hiddenSlots.has(slot(r))).map((r) => r.key));
}
