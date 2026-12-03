// @vitest-environment node
// The Matrix plan on the fork's real engine, loaded the way the CLI loads it: what the seam's `matrix` option does to a
// solve (and does not do to a team with no Matrix kit), the figure the plan packs against the traced run's, the
// client's shared memo, and the whole pass through Riley's own packing. A made-up account: the seam fixture's three
// (engine/__fixtures__/syntheticAccount.ts) plus one team of his with a Matrix kit in it, at S0.
import { beforeAll, describe, expect, it } from "vitest";
import { accountKeyOf, type RileyAccountEntry } from "../account/accountState";
import { SYNTHETIC_ACCOUNT, SYNTHETIC_TEAM } from "../engine/__fixtures__/syntheticAccount";
import { createRileyClient, type WorkerLike } from "../engine/rileyClient";
import { rileyHeadless, type HeadlessRiley } from "../engine/rileyNode";
import { teamDprOf, type MineSolve, type RileyAccount, type RileyEngine } from "../engine/rileyRun";
import { createRileyHandler } from "../engine/rileyWorker";
import { headlessRunner, nodePacker } from "./matrixCli";
import { planMatrix, vigorOf, vigorPool } from "./matrixPlan";
import { fieldableKeys, runMatrixCheck } from "./matrixRun";

/* eslint-disable @typescript-eslint/no-explicit-any */
const LOAD = 60_000;
let h: HeadlessRiley;
let E: RileyEngine;
let account: RileyAccount;
/** a team of his with a Matrix kit, solved with the buffs on and off; and the fixture's team, which has none */
let mxKey: string;
let on: MineSolve;
let off: MineSolve;
let plainKey: string;

beforeAll(async () => {
  const first = await rileyHeadless(SYNTHETIC_ACCOUNT);
  // the first Matrix-kit team of his that solves at S0 with nobody of the fixture in it (its three stay as they are)
  const fixture = new Set(SYNTHETIC_TEAM);
  const candidates = first.teams.filter((t) => t.members.length === 3 && t.members.some((m) => m.matrix) && !t.members.some((m) => fixture.has(m.name))).slice(0, 12);
  for (const t of candidates) {
    const entries: Record<string, RileyAccountEntry> = { ...SYNTHETIC_ACCOUNT.entries };
    for (const m of t.members) entries[m.name] = { sequence: 0, weapon: null, refine: 1, owned: true };
    const acc: RileyAccount = { ...SYNTHETIC_ACCOUNT, key: accountKeyOf(entries), entries };
    const tried = await rileyHeadless(acc);
    const solved = tried.solveMine([t.key], { matrix: true })[0]!;
    if (solved.status !== "ok") continue;
    h = tried;
    account = acc;
    mxKey = t.key;
    on = solved;
    break;
  }
  if (!h) throw new Error("no Matrix-kit team of his solves at S0: pick the test's team by hand");
  E = h.engine;
  off = h.solveMine([mxKey])[0]!;
  plainKey = h.bestFor(SYNTHETIC_TEAM)!.teamKey;
}, LOAD);

/** A worker in this thread: the handler the solver worker runs, messages structured-cloned both ways. */
function inProcessWorker(engine: RileyEngine, sent: any[]): WorkerLike {
  const w: WorkerLike = {
    onmessage: null,
    onerror: null,
    postMessage(message) {
      sent.push(message);
      handle(structuredClone(message));
    },
    terminate() {},
  };
  const handle = createRileyHandler(engine, (msg) => setTimeout(() => w.onmessage?.({ data: structuredClone(msg) }), 0));
  return w;
}

describe("his team list, as the plan reads it", () => {
  it("flags the kits that carry a Matrix Buff: exactly his MATRIX_RESONATORS", () => {
    const fielded = new Set(h.teams.flatMap((t) => t.members.map((m) => m.name)));
    const flagged = new Set(h.teams.flatMap((t) => t.members.filter((m) => m.matrix).map((m) => m.name)));
    const his = [...(E.model.MATRIX_RESONATORS as Iterable<string>)].filter((n) => fielded.has(n));
    expect([...flagged].sort()).toEqual(his.sort());
    // the game's own "Enhanced Resonators" of this cycle are among them (the wiki's list, Adversity Vanguard)
    for (const name of ["Camellya", "Carlotta", "Jinhsi", "Zhezhi"]) expect(flagged, name).toContain(name);
    expect(flagged).not.toContain("Shorekeeper");
  });

  it("gives two Vigor to exactly his TWO_VIGOR", () => {
    const fielded = new Set(h.teams.flatMap((t) => t.members.map((m) => m.name)));
    const two = new Set(h.teams.flatMap((t) => t.members.filter((m) => m.vigor === 2).map((m) => m.name)));
    expect([...two].sort()).toEqual([...(E.model.TWO_VIGOR as Iterable<string>)].filter((n) => fielded.has(n)).sort());
    for (const name of ["Shorekeeper", "Verina", "Baizhi"]) expect(two, name).toContain(name);
    expect(two).not.toContain("Camellya");
  });
});

describe("a solve with every Matrix Buff on", () => {
  it("dresses the Matrix kit in its buff, and nobody else", () => {
    const kits = h.teams.find((t) => t.key === mxKey)!.members.map((m) => !!m.matrix);
    expect(on.best!.members.map((m) => m.matrix)).toEqual(kits);
    expect(on.best!.picks.map((p) => p.matrix)).toEqual(kits);
    expect(off.best!.members.map((m) => m.matrix)).toEqual([false, false, false]);
  });

  it("hits harder than the same team without it", () => {
    expect(on.best!.dpr!).toBeGreaterThan(off.best!.dpr!);
    expect(on.best!.total).toBeGreaterThan(off.best!.total);
  });

  it("leaves a team with no Matrix kit exactly as it was", () => {
    expect(h.solveMine([plainKey], { matrix: true })).toEqual(h.solveMine([plainKey]));
  });

  it("keeps his Team Avg DPR: the traced run's rotations, averaged and floored", () => {
    for (const s of [on, off, h.solveMine([plainKey])[0]!]) {
      const run = h.tracedRun(s.teamKey, s.best!.picks);
      expect(run.sectionTotals.length).toBeGreaterThan(0);
      // the run's rotations are rounded one by one, so the mean can sit a point off the solve's
      expect(Math.abs(teamDprOf(run.sectionTotals) - s.best!.dpr!), s.names.join(" + ")).toBeLessThanOrEqual(1);
      expect(Number.isInteger(s.best!.dpr)).toBe(true);
      expect(s.best!.dpr!).toBeGreaterThan(0);
    }
  });

  it("the traced run on those picks is the solve's fight: the buff rides on the picks", () => {
    const run = h.tracedRun(mxKey, on.best!.picks);
    expect(run.members.map((m) => m.matrix)).toEqual(on.best!.members.map((m) => m.matrix));
    expect(Math.abs(run.total - on.best!.total)).toBeLessThan(1);
  });
});

describe("the browser client", () => {
  it("asks the worker with the flag, and shares a team with no Matrix kit with every other screen's solve", async () => {
    const sent: any[] = [];
    const client = createRileyClient({ createWorker: () => inProcessWorker(E, sent) });
    const asked = (): any[] => sent.filter((m) => m.op === "solveMine");
    const viaMatrix = await client.solveMine([plainKey, mxKey], { account, matrix: true });
    expect(asked()).toHaveLength(1);
    expect(asked()[0].opts.matrix).toBe(true);
    expect(viaMatrix).toEqual(h.solveMine([plainKey, mxKey], { matrix: true }));
    // the plain team is remembered under the plain key: the Tower check's ask is answered from the memo
    expect(await client.solveMine([plainKey], { account })).toEqual([viaMatrix[0]]);
    expect(asked()).toHaveLength(1);
    // the Matrix team is another solve without the buffs
    const plain = await client.solveMine([mxKey], { account });
    expect(asked()).toHaveLength(2);
    expect(asked()[1].opts.matrix).toBeUndefined();
    expect(plain).toEqual([off]);
    // and both are remembered
    await client.solveMine([plainKey, mxKey], { account, matrix: true });
    await client.solveMine([plainKey, mxKey], { account });
    expect(asked()).toHaveLength(2);
    client.dispose();
  }, LOAD);
});

describe("the whole pass on the made-up account", () => {
  it("solves what it can field and packs it with his own packing: a legal plan, the Matrix team in it with its buff", async () => {
    const check = await runMatrixCheck(headlessRunner(h), { account });
    expect(check.scanned).toBe(fieldableKeys(h.teams, account).length);
    expect(check.teams.length).toBeGreaterThan(1);
    for (const t of check.teams) {
      expect(t.members).toHaveLength(3);
      expect(t.dpr).toBeGreaterThan(0);
      expect(new Set(t.appKeys).size).toBe(3);
    }
    expect(new Set(check.teams.map((t) => t.id)).size).toBe(check.teams.length);
    const plan = planMatrix(check.teams, check.roster, await nodePacker());
    expect(plan.teams.length).toBeGreaterThan(0);
    const cap = vigorOf(check.roster, null);
    const used = new Map<string, number>();
    for (const t of plan.teams) for (const k of t.appKeys) used.set(vigorPool(k), (used.get(vigorPool(k)) ?? 0) + 1);
    for (const [pool, count] of used) expect(count, pool).toBeLessThanOrEqual(cap.get(pool) ?? 0);
    expect(plan.total).toBe(plan.teams.reduce((s, t) => s + t.dpr, 0));
    expect(plan.score).toBeGreaterThan(0);
    // the strongest candidate of the Matrix trio is the solve with the buffs on, never the plain one
    const trio = check.teams.find((t) => t.teamKey === mxKey || [...t.appKeys].sort().join() === [...on.appKeys].sort().join())!;
    expect(trio.dpr).toBeGreaterThanOrEqual(on.best!.dpr!);
    expect(trio.members.some((m) => m.matrix)).toBe(true);
    // everyone of the fixture's three with a build of their own says so; the S0 extras have none
    const iuno = check.teams.flatMap((t) => t.members).find((m) => m.name === "Iuno");
    expect(iuno?.ownEchoes).toBe(true);
    expect(trio.members.every((m) => m.ownEchoes === false)).toBe(true);
  }, LOAD);
});
