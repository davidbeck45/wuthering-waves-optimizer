import { afterEach, describe, expect, it, vi } from "vitest";
import { entryState, keepInEntry } from "./entryState";

afterEach(() => vi.restoreAllMocks());

describe("what a page keeps with its history entry", () => {
  it("stands beside the router's own keys, and a new entry has none of it", () => {
    history.replaceState({ position: 3 }, "");
    expect(entryState("echoLabOpen")).toBeNull();
    keepInEntry("echoLabOpen", "e1");
    expect(history.state).toEqual({ position: 3, echoLabOpen: "e1" });
    expect(entryState("echoLabOpen")).toBe("e1");
    history.pushState({ position: 4 }, "");
    expect(entryState("echoLabOpen")).toBeNull();
  });
  it("a browser that refuses to write breaks nothing", () => {
    vi.spyOn(history, "replaceState").mockImplementation(() => {
      throw new Error("SecurityError");
    });
    expect(() => keepInEntry("echoLabOpen", "e2")).not.toThrow();
  });
});
