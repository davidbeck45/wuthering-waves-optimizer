import { afterEach, describe, expect, it, vi } from "vitest";
import { slicer } from "../account/investPlan";
import { mainThreadTurn } from "./mainThreadTurn";

afterEach(() => vi.useRealTimers());

describe("mainThreadTurn", () => {
  it("lets the watched work go first, and the other go on when nothing is watched", () => {
    const plan = mainThreadTurn();
    const weapons = mainThreadTurn();
    expect([plan.mayWork(), weapons.mayWork()]).toEqual([true, true]); // both left behind: nobody waits for either
    const leave = weapons.watch();
    expect([plan.mayWork(), weapons.mayWork()]).toEqual([false, true]);
    const leavePlan = plan.watch(); // two windows of the page: both are looked at
    expect([plan.mayWork(), weapons.mayWork()]).toEqual([true, true]);
    leavePlan();
    leave();
    leave(); // a second call changes nothing
    expect([plan.mayWork(), weapons.mayWork()]).toEqual([true, true]);
    expect(weapons.watch()).toBeTypeOf("function");
    expect(plan.mayWork()).toBe(false);
  });

  it("holds a slicer between two slices until its turn comes", async () => {
    vi.useFakeTimers();
    let may = false;
    const pause = slicer(true, 12, () => may);
    let on = false;
    void pause().then(() => (on = true));
    await vi.advanceTimersByTimeAsync(1000);
    expect(on).toBe(false);
    may = true;
    await vi.advanceTimersByTimeAsync(250);
    expect(on).toBe(true);
  });
});
