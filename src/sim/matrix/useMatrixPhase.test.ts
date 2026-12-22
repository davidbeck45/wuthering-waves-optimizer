// Wuthering Tools+ — /matrix's running phase on a page that stays open: 4.0's first phase opens a week after the update
// (2026-12-29 04:00 on the player's server), and the page has to notice that by itself. No request leaves this test.
import { mount } from "@vue/test-utils";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { defineComponent, h } from "vue";
import { useMatrixPhase, type MatrixPhaseState } from "./useMatrixPhase";

const OPENS = Date.parse("2026-12-29T04:00:00-05:00");

describe("useMatrixPhase across the opening", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    localStorage.setItem("wtplus:convene:prefs", JSON.stringify({ v: 1, server: "america" }));
  });
  afterEach(() => {
    vi.useRealTimers();
    localStorage.clear();
  });

  it("says when the phase opens and asks nothing; past that minute the line is gone and the feed is asked", async () => {
    vi.setSystemTime(OPENS - 60_000);
    const fetchImpl = vi.fn(() => Promise.reject(new Error("offline")));
    let state!: MatrixPhaseState;
    const page = mount(defineComponent({ setup: () => ((state = useMatrixPhase({ fetchImpl: fetchImpl as unknown as typeof fetch })), () => h("p")) }));
    await vi.advanceTimersByTimeAsync(0);
    expect(state.opens.value).toEqual({ cycle: "Nightmare's End", number: 1, atMs: OPENS });
    expect(fetchImpl).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(state.opens.value).not.toBeNull();
    expect(state.now.value).toBe(OPENS - 30_000);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(state.opens.value).toBeNull();
    expect(fetchImpl).toHaveBeenCalled();
    // out of reach: the page says so, does not ask at every tick, and asks again after five minutes
    expect(state.error.value).toBeTruthy();
    const first = fetchImpl.mock.calls.length;
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    expect(fetchImpl.mock.calls.length).toBe(first);
    await vi.advanceTimersByTimeAsync(2 * 60_000);
    const second = fetchImpl.mock.calls.length;
    expect(second).toBeGreaterThan(first);
    page.unmount();
    await vi.advanceTimersByTimeAsync(20 * 60_000);
    expect(fetchImpl.mock.calls.length).toBe(second);
    expect(vi.getTimerCount()).toBe(0);
  });
});
