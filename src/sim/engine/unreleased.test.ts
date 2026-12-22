// @vitest-environment node
// Released content only: every resonator of Riley's team list is either an app character or blocked, by rule (the app
// has no character for it → blocked), and the seam never solves, traces or times a team with a blocked member.
import { beforeAll, describe, expect, it } from "vitest";
import { allCharactersList } from "../../characters/characters";
import { rileyHeadless, type HeadlessRiley } from "./rileyNode";
import { fightCurve, type RunError } from "./rileyRun";

const LOAD = 60_000;
let h: HeadlessRiley;
beforeAll(async () => {
  h = await rileyHeadless(null);
}, LOAD);

const ZERO = { weapon: 0, echo: 0, mainstat: 0, sequence: 0, refine: 0, matrix: false, highSubs: false, mySubs: false };

describe("resonators the app has not released", () => {
  it("are every resonator of his list without an app character — today exactly the two his c37c7f4 added", () => {
    const app = new Set(allCharactersList.map((c) => c.key));
    const keys = [...new Set(h.teams.flatMap((t) => t.members.map((m) => m.appKey)))];
    expect(keys.filter((k) => !app.has(k)).sort()).toEqual(h.blocked);
    for (const k of keys) expect(app.has(k) || h.blocked.includes(k), k).toBe(true);
    // the day his list names someone new the app lacks, this fails: check the game's release first (CONTEXT: released
    // content only), then add them here — the seam already blocks them by the rule above
    expect(h.blocked).toEqual(["Lucielle"]);
    // Calcharo and Taoqi, new in his roster too, are released and map onto the app's characters
    expect(keys).toEqual(expect.arrayContaining(["Calcharo", "Taoqi"]));
    expect(app.has("Calcharo") && app.has("Taoqi")).toBe(true);
  });

  it("leave 1,210 of Riley's 1,369 teams fieldable in the app", () => {
    // 1,210 since version 4.0 (2026-12-22): Anna is released, so the 114 teams that waited for Anna alone are open.
    // 1,096 before it. 1,040 of 1,297 on his f63d70a. His 87afee7: +72 teams, +56 fieldable, +16 with Anna or Lucielle (Aalto in seven
    // lines, Lily on the orSupport() benches of Sigrika, Qiuyuan and Galbrena lines, Hiyuki's and Amy's lines
    // regrouped, a Denia + Anna line removed).
    // 1,016 of 1,245 on his 4745416. His f63d70a rewrites Phrolova's block (three loadouts, PHRO_5fba / _4fba / _3fba),
    // regroups Galbrena's and Zani's lines, adds the CHISA_FAST, ROVER_SPECTRO_FAST and ZANI_SWAP loadouts and comments
    // out one Hiyuki + Lingyang line: +52 teams, +24 fieldable, +28 with Anna or Lucielle. 1,021 of 1,250 on his c37c7f4. His 4745416: two Carlotta + Hiyuki lines commented out (−2), Roccia dropped from
    // Phrolova's two Qiuyuan lines (−7 fieldable, −1 with Lucielle), a new Cartethyia line with Lynae (+4 fieldable,
    // +1 with Lucielle); Luuk's Sanhua / Denia line became two lines with the same two teams
    const open = h.teams.filter((t) => !t.members.some((m) => h.blocked.includes(m.appKey)));
    expect([h.teams.length, open.length]).toEqual([1369, 1210]);
  });

  it("are never solved, traced or timed", () => {
    const shut = h.teams.filter((t) => t.members.some((m) => h.blocked.includes(m.appKey))).slice(0, 5);
    expect(shut.length).toBe(5);
    for (const s of h.solveMine(shut.map((t) => t.key))) expect([s.status, s.reason, s.best]).toEqual(["skipped", "notInApp", null]);
    const key = shut[0]!.key;
    const picks = shut[0]!.members.map(() => ZERO);
    expect(() => h.tracedRun(key, picks)).toThrow(expect.objectContaining({ reason: "notInApp" }) as unknown as RunError);
    expect(() => fightCurve(h.engine, key, picks, { blocked: h.blocked })).toThrow(/not released yet/);
  }, LOAD);

  it("are never named in the words a skipped team carries (a page, the energy check and the assistant repeat them)", () => {
    const shut = h.teams.filter((t) => t.members.some((m) => h.blocked.includes(m.appKey))).slice(0, 5);
    const words: string[] = h.solveMine(shut.map((t) => t.key)).map((s) => s.message ?? "");
    const picks = shut[0]!.members.map(() => ZERO);
    for (const run of [() => h.tracedRun(shut[0]!.key, picks), () => fightCurve(h.engine, shut[0]!.key, picks, { blocked: h.blocked })]) {
      try { run(); } catch (e) { words.push((e as Error).message); }
    }
    expect(words.length).toBe(7);
    for (const w of words) {
      expect(w).toMatch(/resonator the game has not released yet/);
      for (const name of [...h.blocked, ...shut.flatMap((t) => t.members.map((m) => m.name))]) expect(w).not.toContain(name);
    }
  }, LOAD);
});
