// Wuthering Tools+ a long list of teams shared between the app's solver and its helpers (batch 31, perf-05). Workers
// that answer when told, so who gets which teams, and when, is what is under test.
import { afterEach, describe, expect, it, vi } from "vitest";
import { createRileyClient, SHARE_FROM, solversHere, type WorkerLike } from "./rileyClient";
import { RILEY_CANCEL, RILEY_MESSAGE, RILEY_PROGRESS } from "./rileyWorker";

interface Sent {
  type: string;
  id: number;
  op?: string;
  teamKeys?: string[];
}
class Solver implements WorkerLike {
  onmessage: WorkerLike["onmessage"] = null;
  onerror: WorkerLike["onerror"] = null;
  sent: Sent[] = [];
  closed = false;
  postMessage(m: unknown): void {
    this.sent.push(m as Sent);
  }
  terminate(): void {
    this.closed = true;
  }
  parts = (): string[][] => this.sent.filter((m) => m.op === "solveMine").map((m) => m.teamKeys!);
  cancels = (): number => this.sent.filter((m) => m.type === RILEY_CANCEL).length;
  up(): void {
    const ask = this.sent.find((m) => m.op === "teams")!;
    this.onmessage!({ data: { type: RILEY_MESSAGE, id: ask.id, ok: true, result: { teams: [] } } });
  }
  /** answers the last part it was given, or the one named by its place */
  answer(at = -1): void {
    const part = this.sent.filter((m) => m.op === "solveMine").at(at)!;
    part.teamKeys!.forEach((_, i) => this.onmessage!({ data: { type: RILEY_PROGRESS, id: part.id, done: i + 1, total: part.teamKeys!.length } }));
    this.onmessage!({ data: { type: RILEY_MESSAGE, id: part.id, ok: true, result: part.teamKeys!.map((teamKey) => ({ teamKey, by: solvers.indexOf(this) })) } });
  }
}
let solvers: Solver[] = [];
const flush = async (): Promise<void> => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};
const list = (n: number): string[] => Array.from({ length: n }, (_, i) => `t${i}`);

async function client(solversAtMost = 3) {
  solvers = [];
  const c = createRileyClient({
    solvers: solversAtMost,
    createWorker: () => {
      const s = new Solver();
      solvers.push(s);
      return s;
    },
  });
  const teams = c.teams();
  solvers[0]!.up();
  await teams;
  return c;
}

describe("a long list of teams is shared out", () => {
  afterEach(() => vi.useRealTimers());

  it("a short list stays with the app's own solver, and no helper is started", async () => {
    const c = await client();
    void c.solveMine(list(SHARE_FROM - 1));
    await flush();
    expect(solvers).toHaveLength(1);
    expect(solvers[0]!.parts()).toEqual([list(SHARE_FROM - 1)]);
  });

  it("four teams at a time; a helper joins when its engine is up; answers come back in the order asked, progress adds up", async () => {
    const c = await client();
    const seen: number[] = [];
    const all = c.solveMine(list(14), { onProgress: (done, total) => (seen.push(done), expect(total).toBe(14)) });
    await flush();
    expect(solvers).toHaveLength(3); // itself and two helpers
    expect(solvers.map((s) => s.parts().length)).toEqual([1, 0, 0]);
    solvers[1]!.up();
    await flush();
    expect(solvers[1]!.parts()).toEqual([["t4", "t5", "t6", "t7"]]);
    solvers[1]!.answer(); // the helper first
    await flush();
    solvers[0]!.answer();
    await flush();
    expect(solvers[1]!.parts()[1]).toEqual(["t8", "t9", "t10", "t11"]);
    expect(solvers[0]!.parts()[1]).toEqual(["t12", "t13"]);
    solvers[0]!.answer();
    solvers[1]!.answer();
    const got = await all;
    expect(got.map((s) => s.teamKey)).toEqual(list(14));
    expect(seen).toEqual(Array.from({ length: 14 }, (_, i) => i + 1));
    expect(solvers[2]!.parts()).toEqual([]); // its engine never came up: nobody waited for it
  });

  it("a helper that fails hands its teams back, and nobody calls another one", async () => {
    const c = await client(2);
    const all = c.solveMine(list(8));
    await flush();
    solvers[1]!.up();
    await flush();
    solvers[0]!.answer(); // the app's solver has run out
    await flush();
    solvers[1]!.onerror!({ message: "out of memory" });
    await flush();
    expect(solvers[1]!.closed).toBe(true);
    expect(solvers[0]!.parts()[1]).toEqual(["t4", "t5", "t6", "t7"]);
    solvers[0]!.answer();
    expect((await all).map((s) => s.teamKey)).toEqual(list(8));
    void c.solveMine(list(20).map((k) => `other-${k}`));
    await flush();
    expect(solvers).toHaveLength(2);
    expect(solvers[0]!.parts().at(-1)).toHaveLength(4);
  });

  it("a device with one solver works through a long list in parts too: another page's question waits for one part", async () => {
    const c = await client(1);
    const all = c.solveMine(list(10));
    await flush();
    expect(solvers).toHaveLength(1);
    expect(solvers[0]!.parts()).toEqual([["t0", "t1", "t2", "t3"]]);
    // asked by another page meanwhile: it stands behind the part being solved, not behind the list
    const other = c.solveMine(["mine"]);
    await flush();
    solvers[0]!.answer(0);
    await flush();
    expect(solvers[0]!.parts().slice(1, 3)).toEqual([["mine"], ["t4", "t5", "t6", "t7"]]);
    solvers[0]!.answer(1);
    expect((await other).map((s) => s.teamKey)).toEqual(["mine"]);
    solvers[0]!.answer(2);
    await flush();
    solvers[0]!.answer(3);
    expect((await all).map((s) => s.teamKey)).toEqual(list(10));
  });

  it("a helper whose script would not load costs nothing", async () => {
    const c = await client(2);
    const all = c.solveMine(list(8));
    await flush();
    solvers[1]!.onerror!({});
    solvers[0]!.answer();
    await flush();
    solvers[0]!.answer();
    expect(await all).toHaveLength(8);
  });

  it("a cancel reaches every solver, and the next ask starts over", async () => {
    const c = await client(2);
    const stop = new AbortController();
    const all = c.solveMine(list(12), { signal: stop.signal });
    await flush();
    solvers[1]!.up();
    await flush();
    stop.abort();
    await expect(all).rejects.toMatchObject({ name: "AbortError" });
    expect(solvers.map((s) => s.cancels())).toEqual([1, 1]);
    await flush();
    expect(solvers.map((s) => s.parts().length)).toEqual([1, 1]); // nobody took another part
    void c.solveMine(list(12));
    await flush();
    expect(solvers[0]!.parts()).toHaveLength(2);
  });

  it("the app's own solver failing is the caller's failure, as before", async () => {
    const c = await client(2);
    const all = c.solveMine(list(12));
    await flush();
    solvers[0]!.onerror!({ message: "gone" });
    await expect(all).rejects.toThrow("gone");
  });

  it("helpers close when nobody has needed one for a while, and open again for the next long list", async () => {
    vi.useFakeTimers();
    const c = await client(2);
    const all = c.solveMine(list(8));
    await flush();
    solvers[0]!.answer();
    await flush();
    solvers[0]!.answer();
    await all;
    expect(solvers[1]!.closed).toBe(false);
    vi.advanceTimersByTime(21_000);
    await flush();
    expect(solvers[1]!.closed).toBe(true);
    void c.solveMine(list(8).map((k) => `other-${k}`));
    await flush();
    expect(solvers).toHaveLength(3);
  });

  it("asks for as many solvers as the device can carry", () => {
    expect(solversHere({ hardwareConcurrency: 16 })).toBe(4);
    expect(solversHere({ hardwareConcurrency: 4 })).toBe(3);
    expect(solversHere({ hardwareConcurrency: 8, deviceMemory: 4 })).toBe(2);
    expect(solversHere({ hardwareConcurrency: 2 })).toBe(1);
    expect(solversHere({})).toBe(1);
  });
});
