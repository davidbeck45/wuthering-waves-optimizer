// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { noteRecentPage, readRecentPages, RECENT_PAGES_KEY } from "./recentPages";

function memory(): Storage {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } as unknown as Storage;
}

describe("the pages opened last", () => {
  let store: Storage;
  beforeEach(() => (store = memory()));

  it("keeps each page once, newest first, six at most", () => {
    for (const p of ["/a", "/b", "/a", "/c", "/d", "/e", "/f", "/g"]) noteRecentPage(p, store);
    expect(readRecentPages(store)).toEqual(["/g", "/f", "/e", "/d", "/c", "/a"]);
  });

  it("reads a broken record as none, and a refused write is not an error", () => {
    store.setItem(RECENT_PAGES_KEY, "{oops");
    expect(readRecentPages(store)).toEqual([]);
    const full = { getItem: () => null, setItem: () => { throw new Error("full"); } } as unknown as Storage;
    expect(() => noteRecentPage("/a", full)).not.toThrow();
  });
});
