// @vitest-environment node
// A team's rotation as a phone's list (rotationList.ts) against Riley's real engine (vendor/wuwa_calc, loaded the way
// the CLI loads it): the list is his report's rows, none lost and none counted twice, under his own figures. The rules
// on hand-made rows: rotationList.test.ts.
import { beforeAll, describe, expect, it } from "vitest";
import { SYNTHETIC_ACCOUNT } from "../engine/__fixtures__/syntheticAccount";
import { rileyHeadless, type HeadlessRiley } from "../engine/rileyNode";
import { traceLive } from "../engine/rileyRun";
import { buildRotationList, chipOf, nameOf, rowsDiffer, TUNE_HUE, type ReportLike, type ReportRowLike, type RotList, type RotPress, type RotRunLike } from "./rotationList";

/* eslint-disable @typescript-eslint/no-explicit-any */
interface Sample {
  key: string;
  names: string;
  run: RotRunLike & { rotationLines: Array<Array<{ snap: unknown }>> };
  report: ReportLike;
  list: RotList;
}
let h: HeadlessRiley;
const samples: Sample[] = [];
/** his team list is long (1,369 teams on 87afee7) and a run takes 0.1 to 0.3 s: every 37th team that the synthetic
 *  account can field, ten at most. His keys are places in his list and move with his updates, so none is named here. */
const STEP = 37;
const WANT = 10;
/** a sweep runs the engine a dozen times: seconds on CI's two cores, past vitest's 5 s default */
const SWEEP = 120_000;

beforeAll(async () => {
  h = await rileyHeadless(SYNTHETIC_ACCOUNT);
  const E: any = h.engine;
  for (let i = STEP; i < h.teams.length && samples.length < WANT; i += STEP) {
    const key = h.teams[i]!.key;
    let run: any;
    try {
      ({ run } = traceLive(E, key, null, { account: SYNTHETIC_ACCOUNT, blocked: h.blocked }));
    } catch {
      continue; // a team with an unreleased resonator, or one this account has no build for
    }
    const report = E.model.detailFor(run).report as ReportLike;
    const list = buildRotationList(run, report, { castName: (cast) => E.stats.CAST_NAME?.[cast as string] ?? null });
    samples.push({ key, names: run.members.map((m: any) => m.name).join(" / "), run, report, list });
  }
}, SWEEP);

const pressesOf = (list: RotList): RotPress[] => list.sections.flatMap((s) => s.visits.flatMap((v) => v.presses));
/** the rows his grid shows closed: every row but a field's hits, which stand under the field's summary row */
const shownRows = (report: ReportLike): ReportRowLike[] => report.rows.filter((r) => r.line.fieldKey === undefined || r.line.aggregate);

describe("a rotation as a phone's list, on his engine's runs", () => {
  it("has teams to read, among them one with a field's summary rows and one whose loop repeats", () => {
    expect(samples.length).toBeGreaterThanOrEqual(5);
    expect(samples.some((s) => s.report.rows.some((r) => r.line.aggregate)), "a team with a field (pick another STEP)").toBe(true);
    expect(samples.some((s) => s.list.sections.some((sec) => sec.sameAs !== null)), "a team whose loop repeats").toBe(true);
  });

  it("lists each row his grid shows, once, in his order, with his damage and his clock", () => {
    for (const s of samples) {
      const rows = shownRows(s.report);
      const presses = pressesOf(s.list);
      expect(presses.length, s.names).toBe(rows.length);
      presses.forEach((p, i) => {
        const raw = rows[i]!.raw;
        const avg = Number(raw.avg);
        expect(p.full, s.names).toBe(String(raw.action));
        expect(p.dmg, `${s.names}: ${p.full}`).toBe(avg > 0 ? avg : null);
        expect(p.time, `${s.names}: ${p.full}`).toBe(String(raw.time ?? ""));
        expect(p.short).toBe(rows[i]!.short);
      });
    }
  }, SWEEP);

  it("adds up to his total: a field's summary stands for its hits, and nothing is counted twice", () => {
    for (const s of samples) {
      const listed = s.list.sections.reduce((n, sec) => n + sec.rowDmg, 0);
      expect(Math.abs(listed - s.report.total), s.names).toBeLessThan(Math.max(1, s.report.total * 1e-9));
      expect(s.list.total).toBe(s.report.total);
      for (const sec of s.list.sections) expect(sec.visits.reduce((n, v) => n + v.dmg, 0), s.names).toBeCloseTo(sec.rowDmg, 3);
      // a field's summary opens to the hits it stands for
      for (const p of pressesOf(s.list)) {
        const row = s.report.rows[Number(p.id)]!;
        if (!row.line.aggregate) continue;
        const hits = s.report.rows.filter((r) => r.line.fieldKey === row.line.fieldKey && !r.line.aggregate);
        expect(p.parts.length, `${s.names}: ${p.full}`).toBe(hits.length);
        expect(Math.abs(p.parts.reduce((n, x) => n + (x.dmg ?? 0), 0) - (p.dmg ?? 0)), `${s.names}: ${p.full}`).toBeLessThan(1);
      }
    }
  }, SWEEP);

  it("files the rows under his rotations, with his figure and seconds for each", () => {
    for (const s of samples) {
      const lines = s.run.rotationLines;
      expect(s.list.sections.map((sec) => sec.index), s.names).toEqual(lines.map((_, k) => k));
      expect(s.list.sections.map((sec) => sec.dmg)).toEqual(lines.map((_, k) => s.run.sectionTotals![k] ?? null));
      expect(s.list.sections.map((sec) => sec.seconds)).toEqual(lines.map((_, k) => s.run.sectionSeconds![k] ?? null));
      // a press is never filed before the rotation its cast belongs to, and each loop opens on a press of its own
      const sectionOf = new Map<unknown, number>();
      lines.forEach((sec, k) => sec.forEach((l) => sectionOf.set(l.snap, k)));
      for (const sec of s.list.sections) {
        const presses = sec.visits.flatMap((v) => v.presses);
        for (const p of presses) {
          if (p.short) continue;
          const own = sectionOf.get(s.report.rows[Number(p.id)]!.line.snap);
          if (own !== undefined) expect(own, `${s.names}: ${p.full} in ${sec.label}`).toBeLessThanOrEqual(sec.index);
        }
        if (sec.index === 0) continue;
        const first = presses[0]!;
        expect(first.short, `${s.names}: ${sec.label} opens on ${first.full}`).toBe(false);
        expect(sectionOf.get(s.report.rows[Number(first.id)]!.line.snap)).toBe(sec.index);
      }
      // his figures for the rotations add up to his figure for the fight, the one the list's last line prints
      expect(s.list.fight, s.names).toBe(s.run.fightTotal);
      expect(Math.abs(s.list.sections.reduce((n, sec) => n + (sec.dmg ?? 0), 0) - s.run.fightTotal!), s.names).toBeLessThan(1);
    }
  }, SWEEP);

  it("heads each block with a resonator of the team, colours each line as its dealer, and names a guest", () => {
    for (const s of samples) {
      const names = new Set(s.run.members.map((m) => m.name));
      const hues = new Set([...s.run.members.map((m) => m.color), TUNE_HUE]);
      for (const sec of s.list.sections) {
        for (const v of sec.visits) {
          expect(names.has(v.member), `${s.names}: block of ${v.member}`).toBe(true);
          for (const p of v.presses) {
            expect(hues.has(p.hue), `${s.names}: ${p.full}`).toBe(true);
            expect(p.guest).toBe(!p.tune && p.owner !== v.member);
          }
          // a block is one stay: the next block is someone else's
        }
        sec.visits.forEach((v, i) => { if (i > 0) expect(v.member, `${s.names}: ${sec.label}`).not.toBe(sec.visits[i - 1]!.member); });
      }
    }
  }, SWEEP);

  it("parts a rotation's lines from his figure for it only by hits that land after a swap", () => {
    // his figure counts a hit in the rotation whose frames it lands in ("swap to swap, whatever row shows them",
    // solve/teamrun.ts); a line lists every hit of its press. A hit never lands before its press: down the list, the
    // lines so far add up to what he counted so far, and to more by the hits still to land. The list's note says so
    // (`rowsDiffer`); a field is one cause among several (an Outro's hits, a queued hit), so the note names none
    let apart = 0;
    let withoutField = 0;
    for (const s of samples) {
      const fields = s.report.rows.some((r) => r.line.aggregate);
      let listed = 0;
      let counted = 0;
      for (const sec of s.list.sections) {
        listed += sec.rowDmg;
        counted += sec.dmg ?? 0;
        expect(listed - counted, `${s.names}: down to ${sec.label}, ${listed} listed and ${counted} counted`).toBeGreaterThan(-1);
        if (!rowsDiffer(sec)) continue;
        apart++;
        if (!fields) withoutField++;
      }
      // what is left over at the end landed after the last handoff: listed with its press, in no rotation of his
      expect(listed - counted, s.names).toBeCloseTo(s.report.total - s.run.fightTotal!, 3);
    }
    expect(apart, "a sampled rotation whose lines and his figure are a hundredth apart").toBeGreaterThan(0);
    expect(withoutField, "one of them on a team without a field (pick another STEP)").toBeGreaterThan(0);
  }, SWEEP);

  it("gives every line a chip that fits the list's chip column, or his whole name where there is none", () => {
    // RotationPress.vue's chip column is 3.5rem: six characters of the chip's monospace at a phone's 130 % text. A new
    // kit whose chip is longer ("BA1·2·4") is cut there: widen the column, or shorten the chip in rotationList.ts
    for (const s of samples) {
      for (const p of pressesOf(s.list)) {
        const chip = chipOf(p);
        const name = nameOf(p);
        expect(name.length, `${s.names}: ${p.full}`).toBeGreaterThan(0);
        if (!chip) expect(name).toBe(p.full);
        else expect(`${chip.text}${chip.suffix}`.length, `${s.names}: ${p.full} reads "${chip.text}${chip.suffix}"`).toBeLessThanOrEqual(6);
      }
    }
  }, SWEEP);

  it("names the looped rotation's biggest lines, largest first, on the scale every bar is drawn on", () => {
    for (const s of samples) {
      const loop = s.list.sections.find((sec) => sec.index === s.list.loop)!;
      const inLoop = loop.visits.flatMap((v) => v.presses);
      expect(s.list.top.length, s.names).toBeGreaterThan(0);
      s.list.top.forEach((p, i) => {
        expect(inLoop.includes(p), `${s.names}: ${p.full}`).toBe(true);
        if (i > 0) expect(p.dmg!).toBeLessThanOrEqual(s.list.top[i - 1]!.dmg!);
      });
      expect(s.list.top[0]!.dmg).toBe(Math.max(...inLoop.map((p) => p.dmg ?? 0)));
      expect(s.list.maxDmg, s.names).toBe(Math.max(...pressesOf(s.list).map((p) => p.dmg ?? 0)));
    }
  }, SWEEP);
});
