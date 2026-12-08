// A team's rotation as a phone's list (rotationList.ts), on hand-made report rows in the shape Riley's page builds
// them (page/report.ts). The same rules against his real engine: rotationList.engine.test.ts.
import { describe, expect, it } from "vitest";
import {
  barOf, buildRotationList, chipOf, clockOf, groupHits, nameOf, rowsDiffer, shareOf, tagSeconds, tagText, TUNE_HUE,
  type PartLike, type RawLike, type ReportRowLike, type RotRunLike, type SnapLike,
} from "./rotationList";

const CAST: Record<string, string> = { b: "Basic", h: "Heavy", e: "Skill", r: "Liberation", i: "Intro", o: "Outro", q: "Echo", t: "Tune Break", n: "None" };
const castName = (c: unknown): string | null => CAST[String(c)] ?? null;

interface RowSpec {
  member: string;
  action: string;
  cast?: string;
  label?: string;
  avg?: number;
  frame?: number;
  end?: number;
  short?: boolean;
  active?: boolean;
  slot?: string;
  tag?: [text: string, kind: string, note?: string];
  parts?: Array<{ action: string; avg: number; member?: string }>;
  aggregate?: boolean;
  fieldKey?: string;
  raw?: RawLike;
}

const snaps: SnapLike[][] = [];
/** one report row and its snap, filed under rotation `section` */
function row(section: number, s: RowSpec): ReportRowLike {
  const snap: SnapLike = { member: s.member, slot: s.slot ?? s.member, frame: s.frame ?? 0, active: s.active ?? true, action: { name: s.action, cast: s.cast ?? "b" } };
  (snaps[section] ??= []).push(snap);
  const raw: RawLike = { member: s.member, action: s.label ?? s.action, time: `${(((s.end ?? s.frame ?? 0) * 100) / 60 / 100).toFixed(2)}s`, "end:time": s.end ?? s.frame ?? 0, ...(s.avg ? { avg: s.avg } : {}), ...(s.raw ?? {}) };
  if (s.tag) Object.assign(raw, { "tag:action": s.tag[0], "tagkind:action": s.tag[1], "tagnote:action": s.tag[2] ?? "" });
  const parts: PartLike[] = (s.parts ?? []).map((p) => ({
    raw: { member: p.member ?? s.member, action: p.action, avg: p.avg, time: "0.00s" },
    snap: { member: p.member ?? s.member, slot: p.member ?? s.member, active: true, action: { name: p.action, cast: s.cast ?? "b" } },
    short: false,
  }));
  return { line: { id: s.label ?? s.action, snap, ...(s.aggregate ? { aggregate: true } : {}), ...(s.fieldKey !== undefined ? { fieldKey: s.fieldKey } : {}) }, raw, short: !!s.short, parts, hits: s.avg ? [{ n: 1, source: s.action, owner: s.member, avg: s.avg, crit: s.avg * 1.5, noCrit: s.avg * 0.5 }] : [] };
}

/** a fight of an opener and two loops: A opens, B and A loop. The second loop repeats the first ("same"), repeats its
 *  presses with the Tune Break and its response a press later ("moved"), cuts its Skill at another frame ("cut"), or ends
 *  on another chain ("differs") */
function fight(loop2: "same" | "moved" | "cut" | "differs" = "same"): { run: RotRunLike; rows: ReportRowLike[] } {
  snaps.length = 0;
  const loop = (k: number, t0: number, last: string, late = false, cut = "swap @ 12f"): ReportRowLike[] => {
    const tune = [
      row(k, { member: "B", action: "Tune Rupture Response - Echoes", cast: "n", short: true, active: false, avg: 70, frame: t0 + 200, end: t0 + 200 }),
      row(k, { member: "A", action: "Tune Break (Auto Generated)", cast: "t", slot: "Tune Break", avg: 30, frame: t0 + 210, end: t0 + 210 }),
    ];
    return [
      row(k, { member: "B", action: "Intro - Arrive", cast: "i", avg: 100, frame: t0, end: t0 + 30 }),
      row(k, { member: "B", action: "Skill - Slash", cast: "e", avg: 400, frame: t0 + 30, end: t0 + 90, tag: [cut, "swap", "Swap as soon as possible"] }),
      row(k, { member: "B", action: "Outro - Leave", cast: "o", short: true, active: false, frame: t0 + 90, end: t0 + 90 }),
      row(k, { member: "A", action: "Intro - Back", cast: "i", avg: 50, frame: t0 + 90, end: t0 + 120 }),
      row(k, { member: "A", action: `Basic - ${last}`, label: `Basic - ${last} 123`, cast: "b", avg: 600, frame: t0 + 120, end: t0 + 300, parts: [{ action: `Basic - ${last} 1`, avg: 100 }, { action: `Basic - ${last} 2`, avg: 200 }, { action: `Basic - ${last} 3`, avg: 300 }] }),
      ...(late ? [] : tune),
      row(k, { member: "A", action: "Liberation - Finale", cast: "r", avg: 5000, frame: t0 + 300, end: t0 + 360 }),
      ...(late ? tune : []),
      row(k, { member: "A", action: "Outro - Hand over", cast: "o", short: true, active: false, frame: t0 + 360, end: t0 + 360 }),
    ];
  };
  const rows = [
    row(0, { member: "A", action: "Heavy - Charge", cast: "h", avg: 900, frame: 0, end: 10, tag: ["swapin cancel @ 10f", "swapin", "Forced by swap in. Cancel as soon as possible"] }),
    row(0, { member: "A", action: "Swap - Grounded", cast: "n", short: true, frame: 10, end: 10 }),
    row(0, { member: "B", action: "Echo - Beast", cast: "q", avg: 250, frame: 10, end: 600 }),
    row(0, { member: "B", action: "Outro - Leave", cast: "o", short: true, active: false, frame: 600, end: 600 }),
    ...loop(1, 600, "Mech"),
    ...loop(2, 960, loop2 === "differs" ? "Blade" : "Mech", loop2 === "moved", loop2 === "cut" ? "swap @ 14f" : "swap @ 12f"),
  ];
  const run: RotRunLike = {
    members: [{ name: "A", color: "#ff4680" }, { name: "B", color: "#eae477" }],
    rotationLines: snaps.map((sec) => sec.map((snap) => ({ snap }))),
    sectionTotals: [1150, 6250, 6250],
    sectionSeconds: [10, 6, 6],
    fightTotal: 13650,
  };
  return { run, rows };
}
const total = (rows: ReportRowLike[]): number => rows.reduce((n, r) => n + (r.line.aggregate ? 0 : Number(r.raw.avg) || 0), 0);
const build = (f: { run: RotRunLike; rows: ReportRowLike[] }) => buildRotationList(f.run, { rows: f.rows, total: total(f.rows) }, { castName });

describe("a rotation as a phone's list", () => {
  it("files the fight under its rotations: the opener, then each loop, with his figures for each", () => {
    const list = build(fight());
    expect(list.sections.map((s) => s.label)).toEqual(["Opener", "Loop 1", "Loop 2"]);
    expect(list.sections.map((s) => s.dmg)).toEqual([1150, 6250, 6250]);
    expect(list.sections.map((s) => s.seconds)).toEqual([10, 6, 6]);
    // every row of the report is listed once, and the list adds up to his total
    expect(list.sections.reduce((n, s) => n + s.rowDmg, 0)).toBe(list.total);
    // the fight's own figure is his, the Total of his Contribution tab: the list's last line prints it
    expect(list.fight).toBe(13650);
    expect(list.sections.flatMap((s) => s.visits.flatMap((v) => v.presses)).length).toBe(22);
  });

  it("a dimmed row never opens a loop: the Outro that closes a rotation stays in it", () => {
    const list = build(fight());
    const opener = list.sections[0]!;
    expect(opener.visits.at(-1)!.presses.at(-1)!.full).toBe("Outro - Leave");
    expect(list.sections[1]!.visits[0]!.presses[0]!.full).toBe("Intro - Arrive");
  });

  it("groups the presses by who is on field, and a row by someone off field stays in the block it fell in", () => {
    const list = build(fight());
    expect(list.sections[0]!.visits.map((v) => v.member)).toEqual(["A", "B"]);
    const loop = list.sections[1]!;
    expect(loop.visits.map((v) => v.member)).toEqual(["B", "A"]);
    const a = loop.visits[1]!;
    // B's response landed while A was on field: A's block, B's row
    const response = a.presses.find((p) => p.full.startsWith("Tune Rupture Response"))!;
    expect(response.owner).toBe("B");
    expect(response.offField).toBe(true);
    expect(response.short).toBe(true);
    // ...so the line names B; B's own Outro, cast as B leaves the field, is in B's block and names nobody
    expect(response.guest).toBe(true);
    const outro = loop.visits[0]!.presses.at(-1)!;
    expect([outro.full, outro.offField, outro.guest]).toEqual(["Outro - Leave", true, false]);
    expect(a.presses.filter((p) => p.guest).map((p) => p.full)).toEqual(["Tune Rupture Response - Echoes"]);
    // a block's damage is everything listed in it
    expect(a.dmg).toBe(50 + 600 + 70 + 30 + 5000);
    expect(loop.visits[0]!.dmg).toBe(500);
    // the block runs from its first cast to its last press's end
    expect([a.start, a.end]).toEqual([690, 960]);
  });

  it("counts the presses a player makes: a chain its stages, the dimmed rows none", () => {
    const list = build(fight());
    const loop = list.sections[1]!;
    // B: Intro, Skill · A: Intro, the chain of 3, the Tune Break row, the Liberation
    expect(loop.visits.map((v) => v.pressCount)).toEqual([2, 6]);
    expect(loop.pressCount).toBe(8);
  });

  it("reads a press as the cue card does, and keeps his name beside it", () => {
    const list = build(fight());
    const [heavy, swap, echo] = list.sections[0]!.visits.flatMap((v) => v.presses);
    expect([heavy!.token.kind, heavy!.token.text, heavy!.name]).toEqual(["heavy", "HA", "Charge"]);
    // his swap-in box is the same cut, forced by the swap in
    expect(heavy!.tag).toEqual({ text: "swapin cancel @ 10f", kind: "swapin", note: "Forced by swap in. Cancel as soon as possible" });
    expect(tagText(heavy!.tag!)).toBe("swap in, cancel at 10f");
    expect(swap!.token.kind).toBe("other");
    expect(swap!.dmg).toBeNull();
    expect([echo!.token.text, echo!.name, echo!.dmg]).toEqual(["Echo", "Beast", 250]);
    const chain = list.sections[1]!.visits[1]!.presses[1]!;
    expect([chain.token.text, chain.token.suffix, chain.token.count, chain.name]).toEqual(["BA", "×3", 3, "Mech 123"]);
    expect(chain.parts.map((p) => [p.id, p.full, p.dmg])).toEqual([["8.0", "Basic - Mech 1", 100], ["8.1", "Basic - Mech 2", 200], ["8.2", "Basic - Mech 3", 300]]);
    const skill = list.sections[1]!.visits[0]!.presses[1]!;
    expect(skill.token.cancel).toBe("swap");
    expect(tagText(skill.tag!)).toBe("swap at 12f");
  });

  it("the team's Tune Break is nobody's: the enemy's gray, in the block of whoever was on field", () => {
    const list = build(fight());
    const tune = list.sections[1]!.visits[1]!.presses.find((p) => p.tune)!;
    expect(tune.hue).toBe(TUNE_HUE);
    expect(tune.owner).toBe("A");
    expect(tune.dmg).toBe(30);
    const other = list.sections[1]!.visits[1]!.presses.find((p) => p.full === "Liberation - Finale")!;
    expect(other.hue).toBe("#ff4680");
  });

  it("says which loop repeats an earlier one, by who presses what in order", () => {
    expect(build(fight("same")).sections.map((s) => [s.sameAs, s.sameExact])).toEqual([[null, false], [null, false], [1, true]]);
    expect(build(fight("differs")).sections.map((s) => s.sameAs)).toEqual([null, null, null]);
    // the same presses cut at another frame are listed in full: the first loop's lines would have the player cut wrong
    expect(build(fight("cut")).sections.map((s) => s.sameAs)).toEqual([null, null, null]);
  });

  it("a loop whose Tune Break lands at another moment still repeats the presses: what nobody presses is not compared", () => {
    const list = build(fight("moved"));
    expect(list.sections.map((s) => [s.sameAs, s.sameExact])).toEqual([[null, false], [null, false], [1, false]]);
    // the rows are in his order all the same: in the second loop the Liberation comes before the break
    const names = (k: number): string[] => list.sections[k]!.visits[1]!.presses.map((p) => p.full);
    expect(names(1).indexOf("Liberation - Finale")).toBeGreaterThan(names(1).indexOf("Tune Break (Auto Generated)"));
    expect(names(2).indexOf("Liberation - Finale")).toBeLessThan(names(2).indexOf("Tune Break (Auto Generated)"));
  });

  it("puts a button, or the word for what plays by itself, where a line's chip stands", () => {
    const list = build(fight());
    const opener = list.sections[0]!.visits.flatMap((v) => v.presses);
    const loop = list.sections[1]!.visits.flatMap((v) => v.presses);
    const by = (rows: typeof loop, full: string) => rows.find((p) => p.full === full)!;
    const chip = (rows: typeof loop, full: string) => { const c = chipOf(by(rows, full)); return c && [c.text, c.suffix, c.kind]; };
    expect(chip(opener, "Heavy - Charge")).toEqual(["HA", "", "heavy"]);
    expect(chip(loop, "Basic - Mech 123")).toEqual(["BA", "×3", "basic"]);
    expect(chip(loop, "Liberation - Finale")).toEqual(["R", "", "liberation"]);
    // an Outro plays by itself and is named; anything else that does reads "auto", with his whole label beside it
    expect(chip(loop, "Outro - Leave")).toEqual(["Outro", "", "outro"]);
    expect(chip(loop, "Tune Rupture Response - Echoes")).toEqual(["auto", "", "auto"]);
    expect(chip(opener, "Swap - Grounded")).toEqual(["auto", "", "auto"]);
    expect(chip(loop, "Tune Break (Auto Generated)")).toEqual(["Tune", "", "tune"]);
    expect(nameOf(by(loop, "Liberation - Finale"))).toBe("Finale");
    expect(nameOf(by(loop, "Basic - Mech 123"))).toBe("Mech 123");
    expect(nameOf(by(loop, "Outro - Leave"))).toBe("Leave");
    expect(nameOf(by(loop, "Tune Rupture Response - Echoes"))).toBe("Tune Rupture Response - Echoes");
    expect(nameOf(by(loop, "Tune Break (Auto Generated)"))).toBe("Tune Break (Auto Generated)");
  });

  it("a press whose button the app does not know wears its name's own prefix where that is short, else no chip", () => {
    snaps.length = 0;
    const rows = [
      row(0, { member: "A", action: "Dash - Step", cast: "n", avg: 5 }),
      row(0, { member: "A", action: "Resonance Mode - Shift", cast: "n", avg: 5 }),
      row(0, { member: "A", action: "Wait 0.9s", cast: "n" }),
    ];
    const run: RotRunLike = { members: [{ name: "A", color: "#123456" }], rotationLines: [snaps[0]!.map((snap) => ({ snap }))] };
    const [dash, mode, wait] = buildRotationList(run, { rows, total: 10 }, { castName }).sections[0]!.visits[0]!.presses;
    expect([chipOf(dash!)?.text, nameOf(dash!)]).toEqual(["Dash", "Step"]);
    expect([chipOf(mode!), nameOf(mode!)]).toEqual([null, "Resonance Mode - Shift"]);
    // a wait's seconds stay in its name: the chip is a button's width
    expect([chipOf(wait!)?.text, chipOf(wait!)?.suffix, nameOf(wait!)]).toEqual(["Wait", "", "Wait 0.9s"]);
  });

  it("folds a press's equal hits, and reads a share and a cut's seconds", () => {
    const hit = (dmg: number) => ({ n: 0, dmg, crit: dmg * 2, noCrit: dmg / 2, owner: "A", source: "x" });
    expect(groupHits([hit(10), hit(10), hit(10), hit(10), hit(300)])).toEqual([
      { count: 4, dmg: 10, crit: 20, noCrit: 5 },
      { count: 1, dmg: 300, crit: 600, noCrit: 150 },
    ]);
    // equal hits apart from each other stay apart: the order is the press's own
    expect(groupHits([hit(10), hit(300), hit(10)]).map((g) => g.count)).toEqual([1, 1, 1]);
    expect(groupHits([])).toEqual([]);
    expect(shareOf(250, 1000)).toBe(0.25);
    expect([shareOf(null, 1000), shareOf(250, 0), shareOf(0, 1000)]).toEqual([null, null, null]);
    // cut to hundredths as his clock is: 112 frames are 1.866 s and read 1.86, ten read 0.16 beside his "0.16s"
    expect(tagSeconds({ text: "swap @ 112f", kind: "swap", note: "" })).toBe(1.86);
    expect(tagSeconds({ text: "swap @ 10f", kind: "swap", note: "" })).toBe(0.16);
    expect(tagSeconds({ text: "swapin cancel @ 12f", kind: "swapin", note: "" })).toBeCloseTo(0.2, 6);
    expect(tagSeconds({ text: "dodge cancel", kind: "cancel", note: "" })).toBeNull();
  });

  it("scales the bars on the biggest row and names the loop's biggest hits", () => {
    const list = build(fight());
    expect(list.maxDmg).toBe(5000);
    expect(list.loop).toBe(1);
    expect(list.top.map((p) => [p.full, p.dmg])).toEqual([["Liberation - Finale", 5000], ["Basic - Mech 123", 600], ["Skill - Slash", 400]]);
    expect(barOf(5000, 5000)).toBe(1);
    expect(barOf(2500, 5000)).toBe(0.5);
    // a row that deals damage always shows a sliver; one that deals none shows nothing
    expect(barOf(1, 5000)).toBe(0.015);
    expect(barOf(null, 5000)).toBe(0);
    expect(barOf(10, 0)).toBe(0);
  });

  it("a field's summary row stands in for its hits, which open under it; the total counts them once", () => {
    snaps.length = 0;
    const rows = [
      row(0, { member: "A", action: "Skill - Summon", cast: "e", avg: 100, frame: 0, end: 60 }),
      row(0, { member: "A", action: "Summon", label: "Summon x3", cast: "n", short: true, aggregate: true, fieldKey: "f1", avg: 90, frame: 60, end: 200 }),
      row(0, { member: "A", action: "Summon", cast: "n", short: true, fieldKey: "f1", avg: 30, frame: 80, end: 80 }),
      row(0, { member: "A", action: "Basic - Hit", cast: "b", avg: 10, frame: 90, end: 120 }),
      row(0, { member: "A", action: "Summon", cast: "n", short: true, fieldKey: "f1", avg: 30, frame: 130, end: 130 }),
      row(0, { member: "A", action: "Summon", cast: "n", short: true, fieldKey: "f1", avg: 30, frame: 190, end: 190 }),
    ];
    const run: RotRunLike = { members: [{ name: "A", color: "#123456" }], rotationLines: [snaps[0]!.map((snap) => ({ snap }))], sectionTotals: [200], sectionSeconds: [3.3] };
    const list = buildRotationList(run, { rows, total: total(rows) }, { castName });
    const presses = list.sections[0]!.visits[0]!.presses;
    expect(presses.map((p) => p.full)).toEqual(["Skill - Summon", "Summon x3", "Basic - Hit"]);
    expect(presses[1]!.parts.map((p) => [p.id, p.dmg])).toEqual([["1f0", 30], ["1f1", 30], ["1f2", 30]]);
    expect(list.total).toBe(200);
    expect(list.sections[0]!.rowDmg).toBe(200);
  });

  it("carries a press's stats and gauges as his columns print them, and leaves an empty gauge out", () => {
    snaps.length = 0;
    const rows = [row(0, { member: "A", action: "Skill - Slash", cast: "e", avg: 100, raw: { mv: 820.44, scaler: 2769.4, dmgBonus: 82, amp: 30, cr: 74.8, cd: 269, effDef: 0, effRes: 10, dealt: 0, energy: 49.7, concerto: 111.72, offtune: 15.5, "gauge:forte1": 150, "gauge:forte2": 0 } })];
    const run: RotRunLike = { members: [{ name: "A", color: "#123456" }], rotationLines: [snaps[0]!.map((snap) => ({ snap }))] };
    const press = buildRotationList(run, { rows, total: 100 }, { castName }).sections[0]!.visits[0]!.presses[0]!;
    expect(press.stats).toEqual({ mv: 820.44, scaler: 2769.4, dmgBonus: 82, amp: 30, critRate: 74.8, critDmg: 269, defIgnore: 0, enemyRes: 10, vuln: 0 });
    expect(press.gauges).toEqual({ energy: 49.7, concerto: 111.72, offtune: 15.5, forte: [{ name: "Forte 1", value: 150 }] });
    expect(press.hits).toEqual([{ n: 1, dmg: 100, crit: 150, noCrit: 50, owner: "A", source: "Skill - Slash" }]);
  });

  it("a run with no rotations filed still lists its rows as one opener", () => {
    snaps.length = 0;
    const rows = [row(0, { member: "A", action: "Basic - Hit", avg: 10 })];
    const list = buildRotationList({ members: [{ name: "A", color: "#123456" }] }, { rows, total: 10 }, { castName });
    expect(list.sections.map((s) => [s.label, s.dmg, s.seconds, s.rowDmg])).toEqual([["Opener", null, null, 10]]);
    expect(list.loop).toBe(0);
    // a fight that threw has no figure of its own (his run stands at 0): the last line falls back on the rows' sum
    expect(list.fight).toBeNull();
    expect(buildRotationList({ members: [{ name: "A", color: "#123456" }], fightTotal: 0 }, { rows, total: 10 }, { castName }).fight).toBeNull();
    expect(buildRotationList({ members: [] }, { rows: [], total: 0 }, { castName })).toEqual({ sections: [], total: 0, fight: null, maxDmg: 0, loop: 0, top: [] });
  });

  it("says where a rotation's lines add up to something else than his figure, from a hundredth up", () => {
    expect(rowsDiffer({ dmg: 1000, rowDmg: 1000 })).toBe(false);
    expect(rowsDiffer({ dmg: 1000, rowDmg: 1009 })).toBe(false);
    expect(rowsDiffer({ dmg: 1000, rowDmg: 1010 })).toBe(true);
    expect(rowsDiffer({ dmg: 1000, rowDmg: 928 })).toBe(true);
    // no figure of his to part from
    expect(rowsDiffer({ dmg: null, rowDmg: 500 })).toBe(false);
    expect(rowsDiffer({ dmg: 0, rowDmg: 500 })).toBe(false);
  });

  it("writes a heading's clock in minutes and seconds", () => {
    expect([clockOf(0), clockOf(59), clockOf(60 * 8), clockOf(60 * 114.3), clockOf(null)]).toEqual(["0:00", "0:00", "0:08", "1:54", ""]);
  });
});
