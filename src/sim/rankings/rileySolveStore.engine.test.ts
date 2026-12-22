// The shipped solves against Riley's own file and the shipped files (vendor/wuwa_calc/dist/solves): two passes, the
// second starting while the first one's file is still on its way. Each test takes a Team Cost of its own, because that
// store remembers what it has read.
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

const SOLVES = path.resolve(__dirname, "../../../vendor/wuwa_calc/dist/solves");
const answer = (file: string): Response => new Response(readFileSync(path.join(SOLVES, file)));
/** The files asked for and not yet delivered. */
let onTheWay: { file: string; arrive: () => void; fail: () => void }[] = [];
let asked: string[] = [];

vi.stubGlobal("fetch", (url: string): Promise<Response> => {
  if (!url.startsWith("./dist/solves/")) return Promise.resolve(new Response("", { status: 404 }));
  const file = url.slice("./dist/solves/".length);
  asked.push(file);
  if (file === "index.json" || file === "default.json") return Promise.resolve(answer(file));
  return new Promise((resolve, reject) => onTheWay.push({ file, arrive: () => resolve(answer(file)), fail: () => reject(new TypeError("Failed to fetch")) }));
});
const waitingFor = async (file: string): Promise<(typeof onTheWay)[number]> => {
  await vi.waitFor(() => expect(onTheWay.map((r) => r.file)).toContain(file));
  return onTheWay.find((r) => r.file === file)!;
};

let store: any;
let rileys: any;
let model: any;
let solver: any;
let teams: [string, any[]][];
beforeAll(async () => {
  store = await import("./rileySolveStore");
  rileys = await import("@skittle/page/solvestore");
  model = await import("@skittle/page/model");
  solver = await import("@skittle/solve/solver");
  teams = Object.entries(model.TEAMS) as [string, any[]][];
  await store.loadSolves(); // the index, and the state a visit opens on
}, 120_000);
afterEach(() => {
  vi.useRealTimers();
  onTheWay = [];
  asked = [];
});

/** A filter state: a Team Cost, with Matrix off or on for every resonator the table can put it on. */
const state = (cost: string, matrix = false): any => {
  const f = { ...solver.defaultFilters(), cost };
  if (matrix) {
    const signature = Object.keys((JSON.parse(readFileSync(path.join(SOLVES, "index.json"), "utf8")) as { states: object }).states)
      .find((s) => s.split(",")[1] === cost && s.split(",")[0])!;
    f.matrix = signature.split(",")[0]!.split("+");
  }
  return f;
};
/** Teams a pass under `f` would work out on the player's device: those without an answer in hand, and with a build at
 *  all (a team none of whose weapons or chain levels fit the Team Cost drops out), as Riley's `solveMissing` counts them. */
const toWorkOut = (f: any): number => teams.filter(([key, members]) =>
  !model.bestPicks.has(solver.bestKey(key, members, f)) && members.every((m) => solver.hasBuild(m, f))).length;

describe("two passes that want the same shipped solves", () => {
  it("Riley's own read sends the second one on to work out every team (what the stand-in is for)", async () => {
    // green means the stand-in is still needed: the day that store waits for a file under way, this one says so
    const f = state("s2r1mdps");
    const first = rileys.loadShipped(f);
    await rileys.loadShipped(f);
    expect(toWorkOut(f)).toBeGreaterThan(1000);
    (await waitingFor("s2r1mdps.json")).arrive();
    await first;
    expect(toWorkOut(f)).toBe(0);
  });

  it("the second waits for the file the first is fetching, and has nothing to work out", async () => {
    const f = state("s3r1mdps");
    const first = store.loadShipped(f);
    let second = -1;
    const done = store.loadShipped(f).then(() => { second = toWorkOut(f); });
    const file = await waitingFor("s3r1mdps.json");
    await new Promise((r) => setTimeout(r, 30));
    expect(second, "still waiting").toBe(-1);
    file.arrive();
    await Promise.all([first, done]);
    expect(second).toBe(0);
    expect(asked).toEqual(["s3r1mdps.json"]);
  });

  it("Team Cost, then Matrix at once: the second state reads the first one's file too", async () => {
    const cost = state("s6r5mdps");
    const both = state("s6r5mdps", true);
    const first = store.loadShipped(cost);
    let second = -1;
    const done = store.loadShipped(both).then(() => { second = toWorkOut(both); });
    (await waitingFor("s6r5mdps.json")).arrive();
    (await waitingFor("s6r5mdps_mx.json")).arrive();
    await Promise.all([first, done]);
    expect(second).toBe(0);
    expect(asked).toEqual(["s6r5mdps.json", "s6r5mdps_mx.json"]);
  });

  it("a download that breaks off lets the next pass go on at once", async () => {
    const first = store.loadShipped(state("s6r1mdps"));
    let went = false;
    const second = store.loadShipped(state("s6r1mdps")).then(() => { went = true; });
    (await waitingFor("s6r1mdps.json")).fail();
    await Promise.all([first, second]);
    expect(went).toBe(true);
  });

  it("one that hangs holds the next pass for WAIT_MS and no longer, and the pass after that not at all", async () => {
    vi.useFakeTimers();
    void store.loadShipped(state("s6r5"));
    let went = false;
    void store.loadShipped(state("s6r5")).then(() => { went = true; });
    await vi.advanceTimersByTimeAsync(store.WAIT_MS - 1);
    expect(went).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(went).toBe(true);
    let third = false;
    void store.loadShipped(state("s0r1")).then(() => { third = true; }); // read at the start: nothing to fetch
    await vi.advanceTimersByTimeAsync(0);
    expect(third).toBe(true);
  });
});
