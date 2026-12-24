// @vitest-environment node
// Rotation effort and the measured span (batch 14): what the loop asks of the hands, and what a stretch of the fight
// is worth. On Wave 0's RunLite fixture and on hand-made visits, so a count is checked against a count made by hand.
import { describe, expect, it } from "vitest";
import fixture from "../engine/__fixtures__/runLite.json";
import type { RunLite } from "../engine/rileyRun";
import { cuePlan } from "./cueModel";
import { EFFORT_CUTS, EFFORT_LEVELS, EFFORT_PERCENTILES, busiest, busiestText, QUICK_SWAP_SECONDS, effortLabel, effortLine, effortOf, effortPercentile, effortVisits, levelOf, perMinuteText } from "./effort";
import { extractRotation, type CueChip, type Visit } from "./extract";
import { fightFramesOf, spanOf, vsFightText } from "./span";
import { rangesOf } from "./timelineScale";

const RUN = fixture as unknown as RunLite;
const model = extractRotation(RUN);
/** the fight's real end (his 2 minutes): past `model.frames` when the fight's end cuts a rotation short */
const END = fightFramesOf(model);

const chip = (kind: CueChip["kind"], count = 1, cancel?: CueChip["cancel"]): CueChip => ({ kind, text: kind, name: kind, count, rows: [], frame: 0, ...(cancel ? { cancel } : {}) });
const visit = (index: number, member: number, section: number, seconds: number, chips: CueChip[], extra: Partial<Visit> = {}): Visit => ({
  index,
  member,
  start: 0,
  end: Math.round(seconds * 60),
  seconds,
  section,
  entry: "swap",
  exit: "swap",
  chips,
  checkpoints: [],
  rows: [],
  damage: 0,
  ...extra,
});

describe("effort: the count", () => {
  it("counts presses and swaps over the loops, and leaves the opener out", () => {
    const visits = [
      // the opener: 100 presses that must not count
      visit(0, 0, 0, 10, [chip("basic", 100)]),
      // loop 1: Intro (the swap's), BA×3 cut by a jump, that Jump, E, Outro (the swap's)
      visit(1, 0, 1, 6, [chip("intro"), chip("basic", 3, "jump"), chip("jump"), chip("skill"), chip("outro")]),
      // loop 1: a wait is no press, a hold is no extra button, a swap cancel is the swap already counted
      visit(2, 1, 1, 4, [chip("intro"), chip("wait"), chip("heavy", 1, "hold"), chip("liberation", 1, "swap")]),
    ];
    const e = effortOf({ visits });
    expect(e.basis).toBe("loop");
    expect(e.seconds).toBe(10);
    expect(e.presses).toBe(3 + 1 + 1 + 1 + 1);
    expect(e.swaps).toBe(2);
    expect(e.cancels).toBe(1);
    expect(e.holds).toBe(1);
    expect(e.inputs).toBe(7 + 2);
    expect(e.perMinute).toBeCloseTo((9 * 60) / 10, 9);
    expect(e.cancelsPerMinute).toBeCloseTo(6, 9);
    expect(e.swapEvery).toBe(5);
    expect(e.shortestVisit).toBe(4);
    expect(e.quickSwaps).toBe(0);
  });

  it("a press cut by a dodge or a jump adds no button of its own: the dodge or the jump is the next press, counted there", () => {
    const plain = effortOf({ visits: [visit(0, 0, 1, 6, [chip("heavy"), chip("jump"), chip("plunge")]), visit(1, 1, 1, 6, [chip("skill"), chip("other")])] });
    const cut = effortOf({ visits: [visit(0, 0, 1, 6, [chip("heavy", 1, "jump"), chip("jump"), chip("plunge")]), visit(1, 1, 1, 6, [chip("skill", 1, "dodge"), chip("other")])] });
    expect(cut.cancels).toBe(2);
    expect(plain.cancels).toBe(0);
    expect(cut.inputs).toBe(plain.inputs);
    expect(cut.inputs).toBe(5 + 2);
    expect(cut.perMinute).toBe(plain.perMinute);
  });

  it("a chip never counts for less than one press, and a Tune Break and a jump are presses", () => {
    const e = effortOf({ visits: [visit(0, 0, 1, 5, [chip("tune", 0), chip("jump"), chip("echo"), chip("plunge"), chip("air"), chip("other")])] });
    expect(e.presses).toBe(6);
  });

  it("the fight's cut last swap-in is not a loop visit", () => {
    const visits = [visit(0, 0, 1, 5, [chip("basic", 2)]), visit(1, 1, 1, 5, [chip("skill")]), visit(2, 0, 3, 0.4, [chip("intro")], { wrap: true })];
    expect(effortVisits({ visits }).visits.map((v) => v.index)).toEqual([0, 1]);
    expect(effortOf({ visits }).quickSwaps).toBe(0);
  });

  it("a run with no loop is measured over the whole fight, and one member alone makes no swap", () => {
    const e = effortOf({ visits: [visit(0, 0, 0, 20, [chip("basic", 10)])] });
    expect(e.basis).toBe("fight");
    expect(e.swaps).toBe(0);
    expect(e.swapEvery).toBeNull();
    expect(e.perMinute).toBe(30);
  });

  it("a fight measured whole starts with its first member on field: two stays are one swap, where a loop's two are two", () => {
    const fight = effortOf({ visits: [visit(0, 0, 0, 10, [chip("basic", 4)]), visit(1, 1, 0, 10, [chip("skill")])] });
    expect(fight.basis).toBe("fight");
    expect(fight.swaps).toBe(1);
    expect(fight.inputs).toBe(5 + 1);
    expect(fight.swapEvery).toBe(20);
    const loop = effortOf({ visits: [visit(0, 0, 1, 10, [chip("basic", 4)]), visit(1, 1, 1, 10, [chip("skill")])] });
    expect(loop.swaps).toBe(2);
  });

  it("a stay under the quick-swap length is counted as one", () => {
    const visits = [visit(0, 0, 1, QUICK_SWAP_SECONDS - 0.1, [chip("skill")]), visit(1, 1, 1, QUICK_SWAP_SECONDS, [chip("skill")])];
    expect(effortOf({ visits }).quickSwaps).toBe(1);
  });

  it("no visits at all reads as nothing, not as a division by zero", () => {
    const e = effortOf({ visits: [] });
    expect(e.perMinute).toBe(0);
    expect(e.inputs).toBe(0);
    expect(e.shortestVisit).toBeNull();
    expect(e.level).toBe("light");
    expect(Number.isFinite(e.percentile)).toBe(true);
  });
});

describe("effort: the level and the place among wuwa_calc's teams", () => {
  it("the percentile table rises all the way and the cuts are its quartiles", () => {
    expect(EFFORT_PERCENTILES).toHaveLength(21);
    for (let i = 1; i < EFFORT_PERCENTILES.length; i++) expect(EFFORT_PERCENTILES[i]!).toBeGreaterThan(EFFORT_PERCENTILES[i - 1]!);
    expect(EFFORT_CUTS.moderate).toBe(EFFORT_PERCENTILES[5]);
    expect(EFFORT_CUTS.busy).toBe(EFFORT_PERCENTILES[10]);
    expect(EFFORT_CUTS.intense).toBe(EFFORT_PERCENTILES[15]);
  });

  it("a level starts at its cut, and the word agrees with the percentile on both sides of every cut", () => {
    expect(levelOf(0)).toBe("light");
    expect(levelOf(EFFORT_CUTS.moderate - 0.01)).toBe("light");
    expect(levelOf(EFFORT_CUTS.moderate)).toBe("moderate");
    expect(levelOf(EFFORT_CUTS.busy)).toBe("busy");
    expect(levelOf(EFFORT_CUTS.intense - 0.01)).toBe("busy");
    expect(levelOf(EFFORT_CUTS.intense)).toBe("intense");
    expect(levelOf(999)).toBe("intense");
    // the word and the "busier than N %" beside it must never disagree
    for (let x = 50; x <= 140; x += 0.37) {
      const p = effortPercentile(x);
      const level = levelOf(x);
      const quarter = p >= 0.75 ? "intense" : p >= 0.5 ? "busy" : p >= 0.25 ? "moderate" : "light";
      expect(level, `at ${x.toFixed(2)} inputs a minute`).toBe(quarter);
    }
  });

  it("the percentile is 0 at or under the lowest team, 1 at or over the highest, and never falls as inputs rise", () => {
    expect(effortPercentile(-5)).toBe(0);
    expect(effortPercentile(EFFORT_PERCENTILES[0]!)).toBe(0);
    expect(effortPercentile(EFFORT_PERCENTILES[20]!)).toBe(1);
    expect(effortPercentile(1e6)).toBe(1);
    expect(effortPercentile(Number.NaN)).toBe(0);
    expect(effortPercentile(EFFORT_PERCENTILES[10]!)).toBeCloseTo(0.5, 9);
    expect(effortPercentile((EFFORT_PERCENTILES[10]! + EFFORT_PERCENTILES[11]!) / 2)).toBeCloseTo(0.525, 9);
    let last = -1;
    for (let x = 40; x <= 150; x += 0.5) {
      const p = effortPercentile(x);
      expect(p).toBeGreaterThanOrEqual(last);
      last = p;
    }
  });

  it("every level has a label and a meaning, in rising order", () => {
    expect(EFFORT_LEVELS.map((l) => l.level)).toEqual(["light", "moderate", "busy", "intense"]);
    for (const l of EFFORT_LEVELS) {
      expect(effortLabel(l.level)).toBe(l.label);
      expect(l.means.length).toBeGreaterThan(10);
    }
  });
});

describe("effort: on a real run (the fixture)", () => {
  const e = effortOf(model);

  it("measures the loops, and its counts add up", () => {
    expect(e.basis).toBe("loop");
    const loops = model.visits.filter((v) => v.section >= 1 && !v.wrap);
    expect(e.seconds).toBeCloseTo(loops.reduce((a, v) => a + v.seconds, 0), 9);
    expect(e.swaps).toBe(loops.length);
    expect(e.inputs).toBe(e.presses + e.swaps);
    expect(e.cancels).toBeLessThan(e.presses);
    expect(e.presses).toBeGreaterThan(e.swaps);
    expect(e.perMinute).toBeGreaterThan(30);
    expect(e.perMinute).toBeLessThan(300);
    expect(e.level).toBe(levelOf(e.perMinute));
    expect(e.percentile).toBeGreaterThanOrEqual(0);
    expect(e.percentile).toBeLessThanOrEqual(1);
  });

  it("presses are at least the cue card's own press chips: no chip the card shows goes uncounted", () => {
    const loops = model.visits.filter((v) => v.section >= 1 && !v.wrap);
    const shown = loops.flatMap((v) => v.chips).filter((c) => c.kind !== "intro" && c.kind !== "outro" && c.kind !== "wait").length;
    expect(e.presses).toBeGreaterThanOrEqual(shown);
  });

  it("every press a dodge or a jump cuts is followed by the press that cut it, so the cut is no button of its own", () => {
    const loops = model.visits.filter((v) => v.section >= 1 && !v.wrap);
    let cuts = 0;
    for (const v of loops) {
      v.chips.forEach((c, i) => {
        if (c.cancel !== "dodge" && c.cancel !== "jump") return;
        cuts++;
        const next = v.chips[i + 1];
        expect(next, `${c.name} is cut by a ${c.cancel} and nothing follows it`).toBeTruthy();
        const row = RUN.rows[next!.rows[0]!]!;
        // the Dash or the Jump as a press of its own, or a press the jump button starts (a leap attack)
        if (c.cancel === "dodge") expect(row.cast).toBe("Dash");
        else expect(row.cast === "Jump" || next!.kind === "basic" || next!.kind === "air" || next!.kind === "plunge", `${c.name} → ${row.action}`).toBe(true);
      });
    }
    expect(cuts).toBe(e.cancels);
    expect(cuts).toBeGreaterThan(0);
  });

  it("the one-line text names the level, the count and the swaps", () => {
    const text = effortLine(e);
    expect(text.startsWith(`${effortLabel(e.level)}: ${perMinuteText(e)}`)).toBe(true);
    expect(text).toContain("a swap every");
    expect(text).not.toMatch(/NaN|undefined|Infinity/);
  });
});

describe("span: a stretch of the fight, measured", () => {
  it("the whole fight is the fight: every hit, the run's own DPS, shares adding to one", () => {
    const s = spanOf(model, 0, END);
    expect(s.hits).toBe(RUN.hits.length);
    expect(s.damage).toBe(model.fightTotal);
    // the header's DPS, to the unit: a whole fight that read otherwise would be two figures for one thing
    expect(Math.round(s.dps)).toBe(Math.round(RUN.total));
    expect(s.seconds).toBe(RUN.seconds);
    expect(s.vsFight).toBeCloseTo(1, 9);
    expect(s.shareOfFight).toBeCloseTo(1, 9);
    expect(s.parts.reduce((a, p) => a + p.share, 0)).toBeCloseTo(1, 9);
    expect(vsFightText(s)).toBe("the fight's own DPS");
    // most damage first, and a member's part points at that member
    for (let i = 1; i < s.parts.length; i++) expect(s.parts[i - 1]!.damage).toBeGreaterThanOrEqual(s.parts[i]!.damage);
    for (const p of s.parts) expect(p.member).toBe(RUN.members.findIndex((m) => m.name === p.name));
  });

  it("spans that tile the fight add up to it: no hit counted twice and none dropped at a boundary", () => {
    const cuts = [0, 137, 1000, Math.round(END / 2), model.frames, END - 1, END];
    let damage = 0;
    let hits = 0;
    for (let i = 1; i < cuts.length; i++) {
      const s = spanOf(model, cuts[i - 1]!, cuts[i]!);
      damage += s.damage;
      hits += s.hits;
    }
    expect(hits).toBe(RUN.hits.length);
    expect(damage).toBe(model.fightTotal);
  });

  it("the opener and the loops, as the timeline's own ranges cut them, add up to no more than the fight", () => {
    const ranges = rangesOf(model, cuePlan(model)).filter((r) => r.key !== "fight");
    expect(ranges.length).toBeGreaterThan(1);
    const sum = ranges.reduce((a, r) => a + spanOf(model, r.from, r.to).damage, 0);
    expect(sum).toBeLessThanOrEqual(model.fightTotal);
    expect(sum).toBeGreaterThan(model.fightTotal * 0.9);
  });

  it("a hit landing on a boundary belongs to the span that starts there", () => {
    const at = RUN.hits[Math.floor(RUN.hits.length / 2)]![0];
    const before = spanOf(model, 0, at);
    const after = spanOf(model, at, END);
    const onIt = RUN.hits.filter((h) => h[0] === at).length;
    expect(onIt).toBeGreaterThan(0);
    expect(before.hits + after.hits).toBe(RUN.hits.length);
    expect(after.hits).toBe(RUN.hits.filter((h) => h[0] >= at).length);
  });

  it("takes its ends in either order, stays inside the fight, and an empty span is nothing", () => {
    const a = spanOf(model, 600, 1800);
    const b = spanOf(model, 1800, 600);
    expect(b).toEqual(a);
    expect(a.seconds).toBe(20);
    const wide = spanOf(model, -500, END + 9000);
    expect(wide.from).toBe(0);
    expect(wide.to).toBe(END);
    expect(wide.damage).toBe(model.fightTotal);
    // both ends past the fight: nothing, not a negative length
    const past = spanOf(model, END + 100, END + 900);
    expect(past.seconds).toBe(0);
    expect(past.damage).toBe(0);
    const none = spanOf(model, 900, 900);
    expect(none.seconds).toBe(0);
    expect(none.dps).toBe(0);
    expect(none.parts).toEqual([]);
    expect(Number.isFinite(none.shareOfFight)).toBe(true);
  });

  it("the lanes end with the last full loop, and what the cut rotation lands after them is still the fight's", () => {
    expect(model.frames).toBeLessThanOrEqual(END);
    const lanes = spanOf(model, 0, model.frames);
    const tail = spanOf(model, model.frames, END);
    expect(lanes.damage + tail.damage).toBe(model.fightTotal);
    expect(lanes.hits + tail.hits).toBe(RUN.hits.length);
  });

  it("says above or below the fight's DPS in whole percents", () => {
    expect(vsFightText({ vsFight: 1.124 })).toBe("12% above the fight's DPS");
    expect(vsFightText({ vsFight: 0.92 })).toBe("8% below the fight's DPS");
    expect(vsFightText({ vsFight: 1.004 })).toBe("the fight's own DPS");
    expect(vsFightText({ vsFight: null })).toBeNull();
  });

  it("a slot that is no member (Tune Break) is a part with member -1", () => {
    const run = { ...RUN, slots: [...RUN.members.map((m) => m.name), "Tune Break"], hits: [[10, RUN.members.length, -1, 500], [20, 0, 0, 1500]] as RunLite["hits"] };
    const s = spanOf({ run: { ...run, seconds: 10 }, fps: 60, fightTotal: 2000 }, 0, 600);
    expect(s.parts.map((p) => [p.name, p.member, p.damage])).toEqual([[RUN.members[0]!.name, 0, 1500], ["Tune Break", -1, 500]]);
    expect(s.parts[1]!.share).toBe(0.25);
  });
});

describe("the busiest five seconds", () => {
  const at = (kind: CueChip["kind"], second: number, cancel?: CueChip["cancel"]): CueChip => ({ ...chip(kind, 1, cancel), frame: second * 60 });

  it("runs over a loop's end, takes the first of two equal stretches, and leaves the opener out", () => {
    const visits = [
      visit(0, 0, 0, 10, [0, 1, 2, 3, 4].map((s) => at("basic", s))), // the opener: five in five seconds, not counted
      visit(1, 0, 1, 10, [at("skill", 10), at("basic", 17), at("basic", 18, "jump")]),
      visit(2, 1, 2, 10, [at("intro", 19), at("jump", 19), at("liberation", 21), at("skill", 26), at("basic", 27), at("basic", 28, "dodge"), at("other", 29)]),
    ];
    const b = busiest({ visits })!;
    // 0:17, 0:18, 0:19 and 0:21: four presses from loop 1 into loop 2; 0:26 to 0:29 is four as well, and later
    expect(b).toEqual({ start: 17 * 60, end: 22 * 60, presses: 4, dodges: 0, jumps: 1 });
    expect(busiestText(b)).toBe("0:17 to 0:22, 4 presses, 1 jump cancel");
  });

  it("counts a chain's stages where they are pressed", () => {
    const visits = [visit(0, 0, 1, 20, [{ ...chip("basic", 3), rows: [1, 2, 3], frame: 0 }])];
    expect(busiest({ visits }, 5, (row) => row * 240)!.presses).toBe(2);
    expect(busiest({ visits })!.presses).toBe(3);
    expect(busiest({ visits: [] })).toBeNull();
  });

  it("never holds more presses than the loops, on wuwa_calc's own run", () => {
    const b = busiest(model, 5, (row) => RUN.rows[row]?.frame)!;
    expect(b.presses).toBeGreaterThan(0);
    expect(b.presses).toBeLessThanOrEqual(effortOf(model).presses);
  });
});
