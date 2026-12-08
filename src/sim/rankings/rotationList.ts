// Wuthering Tools+ — a team's rotation on a phone (2026-12-07), as a list. Pure: no Vue, no DOM, no Pinia.
//
// Riley's team page lists the fight as a grid of eight columns or more (member, action, time, damage, the gauges),
// 1,270 px wide at a phone's text size: the damage column was never on a 412 px screen. A phone reads the same rows
// as a list instead (RankingsRotationList.vue): the fight's rotations as sections, each stay on field as a block
// under its resonator, one line a press with the button to press, its name and the damage it deals. This file
// folds his report (page/report.ts `buildReport`: one `ReportRow` a line of his log) into that shape and adds
// nothing of its own: every figure is one his grid shows, and the rows are the rows his grid shows closed.
//
// The controller (controller.ts `publishRotation`) hands in his run and `detailFor(run).report`.
import { splitAction, tokenOf, type CueToken } from "../rotation/tokens";

/* ---------------------------------------------------------------- the shapes read off his model */

/** The part of his `ResolvedSnapshot` (engine/score/result.ts) a row reads. */
export interface SnapLike {
  member: string;
  /** the report slot: the member's own name, or "Tune Break" on the team's break */
  slot?: string;
  /** the fight clock at the cast, in frames (60 a second) */
  frame?: number;
  /** its owner was the resonator on field */
  active?: boolean;
  triggered?: boolean;
  action: { name: string; cast?: unknown };
}

/** The part of his `ChainGroup`. */
export interface LineLike {
  id: string;
  snap: SnapLike;
  /** a field window's summary: it restates hits that are lines of their own (`fieldKey`), which his grid hides */
  aggregate?: boolean;
  fieldKey?: string;
}

export type RawLike = Record<string, unknown>;

/** One hit of his damage panel (page/display.ts `RowHit`). */
export interface HitLike {
  n: number;
  source: string;
  owner: string;
  avg: number;
  crit: number;
  noCrit: number;
}

/** His `ReportPart`: one press of an opened chain. */
export interface PartLike {
  raw: RawLike;
  snap: SnapLike;
  short: boolean;
  hits?: HitLike[];
}

/** His `ReportRow`. */
export interface ReportRowLike {
  line: LineLike;
  raw: RawLike;
  short: boolean;
  parts: PartLike[];
  hits: HitLike[];
}

export interface ReportLike {
  rows: ReportRowLike[];
  total: number;
}

/** The part of his `TeamRun` (solve/teamrun.ts). */
export interface RotRunLike {
  members: Array<{ name: string; color: string }>;
  /** his lines by rotation: 0 the opener, then the loops */
  rotationLines?: Array<Array<{ snap: SnapLike }>>;
  /** each rotation's damage and seconds, what his DPR averages */
  sectionTotals?: number[];
  sectionSeconds?: number[];
  /** every hit that lands inside the fight: the Total of his Contribution tab */
  fightTotal?: number;
  error?: string;
}

/* ------------------------------------------------------------------------------ the list */

export interface RotTag {
  /** his words: "cancel @ 12f", "swap @ 112f", "swapin cancel @ 12f" */
  text: string;
  /** his kind, which colours the box: swap / swapin / insta / hit / cancel */
  kind: string;
  /** what the rotation meant the cut as ("Cancel after first hit") */
  note: string;
}

export interface RotHit {
  n: number;
  dmg: number;
  crit: number;
  noCrit: number;
  owner: string;
  source: string;
}

/** The figures behind a press's damage, as his Stats columns print them (percent points). */
export interface RotStats {
  mv: number | null;
  /** the stat the motion value multiplies, as a total (his "scaler" column: the ATK, HP or DEF the press ran on) */
  scaler: number | null;
  dmgBonus: number | null;
  amp: number | null;
  critRate: number | null;
  critDmg: number | null;
  defIgnore: number | null;
  enemyRes: number | null;
  vuln: number | null;
}

/** The owner's gauges once the press is in, as his Resources columns print them. */
export interface RotGauges {
  energy: number | null;
  concerto: number | null;
  offtune: number | null;
  /** the forte gauges the press left off zero, under his generic names */
  forte: Array<{ name: string; value: number }>;
}

export interface RotPress {
  /** stable within one list: the report row's index, `<row>.<n>` for a chain's press, `<row>f<n>` for a field's hit */
  id: string;
  /** who dealt it (his resonator name) */
  owner: string;
  /** the row's colour: the owner's kit colour, the enemy's gray on the team's Tune Break */
  hue: string;
  /** the owner was not the resonator on field (a response, an Outro's lingering hits) */
  offField: boolean;
  /** dealt by someone other than the resonator whose block lists it (a response from off field): the line names them */
  guest: boolean;
  /** the press as a button (rotation/tokens.ts), the cue card's vocabulary */
  token: CueToken;
  /** the action without its "Basic - " prefix, which the button says */
  name: string;
  /** his row label, verbatim */
  full: string;
  /** the damage his "avg dmg" column prints; null where the row deals none */
  dmg: number | null;
  /** his clock as the press ends ("12.26s") and that moment in frames */
  time: string;
  endFrame: number | null;
  /** a press nobody presses (background, played by itself, a swap marker): dimmed, as in his grid */
  short: boolean;
  /** the team's Tune Break: nobody's damage, though it names whoever was on field */
  tune: boolean;
  tag: RotTag | null;
  /** an opened chain's presses, or a field's hits: what his ▸ shows */
  parts: RotPress[];
  hits: RotHit[];
  stats: RotStats;
  gauges: RotGauges;
}

/** One stay on field: a resonator's presses from their swap-in to the next one's. */
export interface RotVisit {
  id: string;
  member: string;
  hue: string;
  /** frames: the first press's cast, the last press's end */
  start: number | null;
  end: number | null;
  /** damage of the presses listed here, whoever dealt them */
  dmg: number;
  /** presses a player makes (the dimmed ones aside; a chain counts its stages) */
  pressCount: number;
  presses: RotPress[];
}

export interface RotSection {
  /** 0 the opener, then the loops */
  index: number;
  label: string;
  /** his figures for the rotation (`sectionTotals`, `sectionSeconds`): what the Summary's DPR averages and his
   *  Contribution tab prints. He counts a hit in the rotation whose frames it lands in, "swap to swap, whatever row
   *  shows them" (solve/teamrun.ts), and a row lists every hit of its press: a press whose hits land after the swap
   *  (an Outro's, a field's, a queued hit) is listed in one rotation and counted in the next. Measured over 152
   *  rotations of 38 teams on 2026-12-07: half of them within 0.42 %, a tenth 6.9 % or more apart, 14.6 % at most; the
   *  opener's lines add up to more than his figure, the last loop's to less (`rowsDiffer`) */
  dmg: number | null;
  seconds: number | null;
  /** damage of the rows listed here */
  rowDmg: number;
  pressCount: number;
  /** the earlier loop whose presses this one repeats, in the same order by the same resonators; null where it has
   *  none (the opener, the first loop, a loop that differs) */
  sameAs: number | null;
  /** ...and the lines nobody presses (a Tune Break, a response, an Outro) fall in the same places too */
  sameExact: boolean;
  visits: RotVisit[];
}

export interface RotList {
  sections: RotSection[];
  /** what the listed rows add up to: his report's total */
  total: number;
  /** his figure for the fight (`fightTotal`), the Total his Contribution tab prints: the hits that land inside the
   *  fight. A row also lists the hits of its press that land after the last handoff, so `total` can be a few
   *  thousand higher; null where the fight has no figures (it threw) */
  fight: number | null;
  /** the biggest single row, the scale every row's bar is drawn on */
  maxDmg: number;
  /** the rotation a player loops, for the "biggest hits" line: the first loop, the opener where the fight has none */
  loop: number;
  /** that rotation's biggest rows, largest first */
  top: RotPress[];
}

const TUNE_SLOT = "Tune Break";
/** The enemy's gray his Tune Break rows wear (resonators/tunebreak.ts `TUNE_BREAK_ENEMY.color`). */
export const TUNE_HUE = "#8b8d98";
const FALLBACK_HUE = "#8b8d98";
const FORTE = ["gauge:forte1", "gauge:forte2", "gauge:forte3", "gauge:forte4", "gauge:forte5"] as const;

const num = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const str = (v: unknown): string => (typeof v === "string" ? v : v == null ? "" : String(v));

function tagOf(raw: RawLike): RotTag | null {
  const text = str(raw["tag:action"]);
  if (!text) return null;
  return { text, kind: str(raw["tagkind:action"]) || "cancel", note: str(raw["tagnote:action"]) };
}

function statsOf(raw: RawLike): RotStats {
  return {
    mv: num(raw.mv),
    scaler: num(raw.scaler),
    dmgBonus: num(raw.dmgBonus),
    amp: num(raw.amp),
    critRate: num(raw.cr),
    critDmg: num(raw.cd),
    defIgnore: num(raw.effDef),
    enemyRes: num(raw.effRes),
    vuln: num(raw.dealt),
  };
}

function gaugesOf(raw: RawLike): RotGauges {
  const forte: RotGauges["forte"] = [];
  FORTE.forEach((key, i) => {
    const v = num(raw[key]);
    if (v !== null && Math.abs(v) > 1e-9) forte.push({ name: `Forte ${i + 1}`, value: v });
  });
  return { energy: num(raw.energy), concerto: num(raw.concerto), offtune: num(raw.offtune), forte };
}

const hitsOf = (hits: HitLike[] | undefined): RotHit[] =>
  (hits ?? []).map((h) => ({ n: h.n, dmg: Number(h.avg) || 0, crit: Number(h.crit) || 0, noCrit: Number(h.noCrit) || 0, owner: str(h.owner), source: str(h.source) }));

export interface RotOptions {
  /** his `CAST_NAME[cast]` (engine/def/stats.ts): his `Cast` is a const enum, so the name is read at run time */
  castName: (cast: unknown) => string | null;
}

/** One line of his log as a press. `label` is the line's own name where it folds several presses. */
function pressOf(id: string, raw: RawLike, snap: SnapLike, short: boolean, label: string, hues: Map<string, string>, opts: RotOptions, hits: HitLike[] | undefined): RotPress {
  const action = str(snap.action?.name) || label;
  const tag = tagOf(raw);
  const tune = snap.slot === TUNE_SLOT;
  const owner = str(raw.member) || str(snap.member);
  // the cue card reads a cut by its word ("swap @ 112f" → swap): his "swapin …" box is the same cut, forced by the swap in
  const cutText = tag ? tag.text.replace(/^swapin /, "") : undefined;
  const token = tokenOf({ action, cast: opts.castName(snap.action?.cast), ...(label !== action ? { label } : {}), ...(cutText ? { tag: cutText } : {}) });
  const dmg = num(raw.avg);
  return {
    id,
    owner,
    hue: tune ? TUNE_HUE : hues.get(owner) ?? FALLBACK_HUE,
    offField: snap.active === false,
    guest: false,
    token,
    name: splitAction(label)[1],
    full: label,
    dmg: dmg !== null && dmg > 0 ? dmg : null,
    time: str(raw.time),
    endFrame: num(raw["end:time"]),
    short,
    tune,
    tag,
    parts: [],
    hits: hitsOf(hits),
    stats: statsOf(raw),
    gauges: gaugesOf(raw),
  };
}

/** What two rotations are compared by: who presses what, in order, and where each press is cut (a player who plays a
 *  folded loop from the first one's lines cuts where they say). The damage is left out (the same presses a loop later
 *  land under other buffs), and so is what nobody presses: the team's Tune Break comes when the enemy's gauge fills, at
 *  another point of each loop, and takes its responses with it. `all` keeps those lines. */
const signature = (s: RotSection, all: boolean): string =>
  s.visits
    .map((v) => `${v.member}:${v.presses.filter((p) => all || (!p.short && !p.tune)).map((p) => `${p.owner}|${p.full}|${p.tag?.text ?? ""}`).join(",")}`)
    .join(";");

/**
 * His report as a phone's list. `report` is `detailFor(run).report` (the whole fight); a run that threw
 * (`run.error`) still lists the rows it got to.
 */
export function buildRotationList(run: RotRunLike, report: ReportLike, opts: RotOptions): RotList {
  const hues = new Map(run.members.map((m): [string, string] => [m.name, m.color]));

  // where each loop begins, read as his page reads it (page/detail.ts `page`): the first press row of a later
  // rotation; a dimmed row never opens one (a follow-up fold wears its last hit's snap, maybe the next loop's)
  const sectionOfSnap = new Map<SnapLike, number>();
  (run.rotationLines ?? []).forEach((sec, k) => {
    for (const l of sec) sectionOfSnap.set(l.snap, k);
  });

  // a field's hits are lines of their own that his grid hides under the field's summary row (its ▸ shows them)
  const fieldHits = new Map<string, ReportRowLike[]>();
  for (const row of report.rows) {
    const key = row.line.fieldKey;
    if (key === undefined || row.line.aggregate) continue;
    const list = fieldHits.get(key) ?? [];
    list.push(row);
    fieldHits.set(key, list);
  }

  const sections: RotSection[] = [];
  let section: RotSection | null = null;
  let visit: RotVisit | null = null;
  let onField: string | null = null;
  let at = 0;

  const openSection = (index: number): RotSection => {
    const s: RotSection = {
      index,
      label: index === 0 ? "Opener" : `Loop ${index}`,
      dmg: num(run.sectionTotals?.[index]),
      seconds: num(run.sectionSeconds?.[index]),
      rowDmg: 0,
      pressCount: 0,
      sameAs: null,
      sameExact: false,
      visits: [],
    };
    sections.push(s);
    visit = null;
    return s;
  };

  report.rows.forEach((row, i) => {
    const { line } = row;
    const snap = line.snap;
    if (!row.short) {
      const k = sectionOfSnap.get(snap) ?? at;
      if (k > at) {
        at = k;
        section = openSection(k);
      }
    }
    section ??= openSection(at);
    // hidden under its field's summary row
    if (line.fieldKey !== undefined && !line.aggregate) return;

    const press = pressOf(String(i), row.raw, snap, row.short, str(row.raw.action) || line.id, hues, opts, row.hits);
    if (line.aggregate) {
      press.parts = (fieldHits.get(line.fieldKey ?? "") ?? []).map((h, n) =>
        pressOf(`${i}f${n}`, h.raw, h.line.snap, h.short, str(h.raw.action) || h.line.id, hues, opts, h.hits));
    } else {
      press.parts = row.parts.map((p, n) => pressOf(`${i}.${n}`, p.raw, p.snap, p.short, str(p.raw.action) || str(p.snap.action?.name), hues, opts, p.hits));
    }

    // whoever is on field: a press by its owner on field names them; a row of someone off field (a response, an
    // Outro) changes nothing
    if (snap.active !== false && !press.tune) onField = press.owner;
    onField ??= press.owner;
    if (!visit || visit.member !== onField) {
      visit = { id: `${section.index}-${section.visits.length}`, member: onField, hue: hues.get(onField) ?? FALLBACK_HUE, start: null, end: null, dmg: 0, pressCount: 0, presses: [] };
      section.visits.push(visit);
    }
    const v: RotVisit = visit;
    press.guest = !press.tune && press.owner !== v.member;
    v.presses.push(press);
    const start = num(snap.frame);
    if (v.start === null && start !== null) v.start = start;
    if (press.endFrame !== null && !press.short) v.end = Math.max(v.end ?? 0, press.endFrame);
    // a field's summary restates hits counted on their own rows: his total skips it, and this list shows it in
    // their place, so it is counted here and they are not
    const dmg = press.dmg ?? 0;
    v.dmg += dmg;
    section.rowDmg += dmg;
    if (!press.short) {
      const n = Math.max(1, press.token.count);
      v.pressCount += n;
      section.pressCount += n;
    }
  });

  // a loop that repeats an earlier one
  const seen = new Map<string, RotSection>();
  for (const s of sections) {
    if (s.index === 0) continue;
    const sig = signature(s, false);
    const first = seen.get(sig);
    if (first === undefined) seen.set(sig, s);
    else {
      s.sameAs = first.index;
      s.sameExact = signature(s, true) === signature(first, true);
    }
  }

  const all = sections.flatMap((s) => s.visits.flatMap((v) => v.presses));
  const maxDmg = all.reduce((m, p) => Math.max(m, p.dmg ?? 0), 0);
  const loop = sections.find((s) => s.index > 0)?.index ?? 0;
  const top = (sections.find((s) => s.index === loop)?.visits ?? [])
    .flatMap((v) => v.presses)
    .filter((p) => (p.dmg ?? 0) > 0)
    .sort((a, b) => (b.dmg ?? 0) - (a.dmg ?? 0))
    .slice(0, 3);
  const fight = num(run.fightTotal);
  return { sections, total: Number(report.total) || 0, fight: fight !== null && fight > 0 ? fight : null, maxDmg, loop, top };
}

/** A row's bar: its damage against the biggest row, 0..1; a row that deals damage always shows a sliver. */
export function barOf(dmg: number | null, maxDmg: number): number {
  if (!dmg || !(maxDmg > 0)) return 0;
  return Math.max(0.015, Math.min(1, dmg / maxDmg));
}

/** Frames as a fight clock for a heading: "0:08", "1:54". */
export function clockOf(frames: number | null): string {
  if (frames === null || !Number.isFinite(frames)) return "";
  const s = Math.max(0, Math.floor(frames / 60));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** His cut tag as a player reads it: "cancel @ 12f" → "cancel at 12f"; the swap-in's forced cut says so. */
export function tagText(tag: RotTag): string {
  const forced = tag.text.startsWith("swapin ");
  const text = tag.text.replace(/^swapin /, "").replace(" @ ", " at ");
  return forced ? `swap in, ${text}` : text;
}

/* ------------------------------------------------------------------ what a line of the list prints */

/** What stands where the button would: the press's chip, or the word for a line nobody presses. */
export interface RotChip {
  text: string;
  /** "×3", "2–4", "0.9s": what follows the text */
  suffix: string;
  /** the chip's look (rotation.css `.rv-chip--<kind>`); "auto" for a line that plays by itself */
  kind: CueToken["kind"] | "auto";
  forte: boolean;
}

/** A prefix short enough to stand in a chip ("Dash", "Dodge", "Swap"); a longer one stays in the name. */
const CHIP_PREFIX_MAX = 6;

/**
 * The chip of a line. A press wears its button (BA, HA, E, R, Intro, Echo…); a line that plays by itself (his
 * dimmed rows: a response, a follow-up, a swap marker) reads "auto", except an Outro, which is named; the team's
 * Tune Break reads "Tune". A press whose button this app does not know wears its name's own prefix where that is
 * short, else no chip (null): the name beside it says it all.
 */
export function chipOf(p: RotPress): RotChip | null {
  const t = p.token;
  const forte = !!t.forte;
  if (p.tune) return { text: "Tune", suffix: "", kind: "tune", forte: false };
  if (p.short) return t.kind === "outro" || t.kind === "intro" ? { text: t.text, suffix: "", kind: t.kind, forte: false } : { text: "auto", suffix: "", kind: "auto", forte: false };
  if (t.kind === "other") {
    const prefix = splitAction(p.full)[0];
    return prefix && prefix.length <= CHIP_PREFIX_MAX ? { text: prefix, suffix: "", kind: "other", forte } : null;
  }
  // a wait's seconds stay in its name ("Wait 0.9s"): the chip column is a button's width
  const suffix = t.suffix && t.kind !== "wait" ? (t.suffix.startsWith("+") ? ` ${t.suffix}` : t.suffix) : "";
  return { text: t.text, suffix, kind: t.kind, forte };
}

/** The name beside the chip: the action without the prefix its chip already says, his whole label where no chip
 *  says it ("Tune Rupture Response - Starburst" under "auto"). */
export function nameOf(p: RotPress): string {
  const chip = chipOf(p);
  if (!chip || chip.kind === "auto" || chip.kind === "tune") return p.full;
  return p.name;
}

/** Hits of one size in a row, as "4 × 11,876". */
export interface RotHitGroup {
  count: number;
  dmg: number;
  crit: number;
  noCrit: number;
}

/** A press's hits with equal neighbours folded: a five-hit heavy reads "4 × 11,876" and "1 × 266,441". */
export function groupHits(hits: RotHit[]): RotHitGroup[] {
  const out: RotHitGroup[] = [];
  for (const h of hits) {
    const last = out[out.length - 1];
    if (last && last.dmg === h.dmg && last.crit === h.crit && last.noCrit === h.noCrit) last.count++;
    else out.push({ count: 1, dmg: h.dmg, crit: h.crit, noCrit: h.noCrit });
  }
  return out;
}

/**
 * Whether a rotation's lines add up to something else than his figure for it, by a hundredth or more. His figure
 * counts each hit in the rotation it lands in; a line lists every hit of its press. So a press late in a rotation whose
 * hits land after the swap (an Outro's, a queued hit, a field that outlasts the rotation) moves damage between the two
 * sums: up to 14.6 % of a rotation on the teams measured (`RotSection.dmg`). The heading keeps his figure, the one
 * his Contribution tab prints and the Summary's DPR averages, and the list says so where the two part.
 */
export function rowsDiffer(s: Pick<RotSection, "dmg" | "rowDmg">): boolean {
  if (s.dmg === null || !(s.dmg > 0)) return false;
  return Math.abs(s.rowDmg - s.dmg) / s.dmg >= 0.01;
}

/** A row's share of the rows around it, 0..1 (null where there is nothing to share). */
export function shareOf(dmg: number | null, of: number): number | null {
  if (!dmg || !(of > 0)) return null;
  return dmg / of;
}

/** A cut's frame count as seconds, for the opened line: cut to hundredths the way his clock is (`clockAt`,
 *  page/display.ts), so "10f" reads 0.16 s beside the row he ends at "0.16s", and "112f" 1.86 s. */
export function tagSeconds(tag: RotTag): number | null {
  const m = /@ (\d+)f$/.exec(tag.text);
  return m ? Math.floor((Number(m[1]) * 100) / 60) / 100 : null;
}
