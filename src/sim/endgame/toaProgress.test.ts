import { describe, expect, it } from "vitest";
import { memoryResultStore } from "../persist/resultStore";
import { createSavedResults } from "../persist/savedResults";
import { toaProgress, WRITE_EVERY_MS } from "./toaProgress";
import { newToaMemory } from "./toaRun";

const results = () => createSavedResults({ store: memoryResultStore(), build: "b", tabStorage: null });
const settle = () => new Promise((r) => setTimeout(r, 25));
const solve = (teamKey: string) => ({ teamKey, status: "ok" }) as never;

describe("a Tower check cut short goes on after a reload", () => {
  it("hands the next page what this one had worked out, under the same key only", async () => {
    const store = results();
    let t = 0;
    const memory = newToaMemory();
    const run = toaProgress("k1", memory, { results: store, now: () => t });
    await run.recall();
    memory.solves.set("a|t1", solve("t1"));
    memory.timed.set("x|r", [{ floorId: "f", error: undefined } as never]);
    memory.timed.set("y|r", [{ floorId: "f", error: "out of memory" } as never]);
    t = WRITE_EVERY_MS;
    run.keep();
    await settle();
    const after = newToaMemory();
    await toaProgress("k1", after, { results: store }).recall();
    expect([...after.solves.keys()]).toEqual(["a|t1"]);
    expect([...after.timed.keys()], "a team the engine failed on is tried again").toEqual(["x|r"]);
    const other = newToaMemory();
    await toaProgress("k2", other, { results: store }).recall();
    expect(other.solves.size).toBe(0);
  });

  it("writes at most every two seconds, and empties itself once the check is whole", async () => {
    const store = results();
    let t = 0;
    const memory = newToaMemory();
    const run = toaProgress("k", memory, { results: store, now: () => t });
    await run.recall();
    memory.solves.set("a", solve("a"));
    t = WRITE_EVERY_MS - 1;
    run.keep();
    await settle();
    expect((await store.usage()).count).toBe(0);
    t = WRITE_EVERY_MS;
    run.keep();
    await settle();
    expect((await store.usage()).count).toBe(1);
    run.done();
    await settle();
    const after = newToaMemory();
    await toaProgress("k", after, { results: store }).recall();
    expect(after.solves.size).toBe(0);
  });
});
