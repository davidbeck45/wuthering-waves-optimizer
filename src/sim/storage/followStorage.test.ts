import { afterEach, describe, expect, it, vi } from "vitest";
import { effectScope } from "vue";
import { followStorage } from "./followStorage";

const KEY = "wtplus:test:followed";
let visibility: "visible" | "hidden" = "visible";
Object.defineProperty(document, "visibilityState", { configurable: true, get: () => visibility });
const show = (state: "visible" | "hidden"): void => {
  visibility = state;
  document.dispatchEvent(new Event("visibilitychange"));
};
/** another tab's write, as this tab hears of it */
const fromAnotherTab = (key: string | null, newValue: string | null, oldValue: string | null = null): void => {
  if (key) newValue === null ? localStorage.removeItem(key) : localStorage.setItem(key, newValue);
  window.dispatchEvent(new StorageEvent("storage", { key, newValue, oldValue }));
};

describe("followStorage", () => {
  afterEach(() => {
    show("visible");
    localStorage.clear();
  });

  it("hands over what another tab wrote, and only for its own entry", () => {
    const seen = vi.fn();
    const stop = followStorage(KEY, seen);
    fromAnotherTab("wtplus:test:other", "x");
    expect(seen).not.toHaveBeenCalled();
    fromAnotherTab(KEY, "[1]");
    expect(seen).toHaveBeenLastCalledWith("[1]");
    fromAnotherTab(KEY, null, "[1]");
    expect(seen).toHaveBeenLastCalledWith(null);
    stop();
    fromAnotherTab(KEY, "[2]");
    expect(seen).toHaveBeenCalledTimes(2);
  });

  it("reads another tab's clear() as removed", () => {
    const seen = vi.fn();
    const stop = followStorage(KEY, seen);
    fromAnotherTab(null, null);
    expect(seen).toHaveBeenCalledWith(null);
    stop();
  });

  it("finds what changed while a phone had the tab frozen, once, and nothing when nothing did", () => {
    const seen = vi.fn();
    const stop = followStorage(KEY, seen);
    localStorage.setItem(KEY, "mine");
    show("hidden");
    localStorage.setItem(KEY, "theirs"); // no event reached this tab
    show("visible");
    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen).toHaveBeenLastCalledWith("theirs");
    show("hidden");
    show("visible");
    expect(seen).toHaveBeenCalledTimes(1);
    stop();
  });

  it("does not hand the same write over twice when the event did arrive while hidden", () => {
    const seen = vi.fn();
    const stop = followStorage(KEY, seen);
    show("hidden");
    fromAnotherTab(KEY, "theirs");
    show("visible");
    expect(seen).toHaveBeenCalledTimes(1);
    stop();
  });

  it("goes with the scope it was called in", () => {
    const seen = vi.fn();
    const scope = effectScope();
    scope.run(() => followStorage(KEY, seen));
    scope.stop();
    fromAnotherTab(KEY, "late");
    expect(seen).not.toHaveBeenCalled();
  });
});
