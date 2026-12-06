// Wuthering Tools+ — persist/hash.ts: the move out of rankingCache.ts changed no hash (values taken before the move).
import { describe, expect, it } from "vitest";
import * as rankingCache from "../myRankings/rankingCache";
import { cyrb53, stableStringify } from "./hash";

describe("the hash helpers, moved byte for byte", () => {
  const value = { b: [3, { z: 1, a: "x" }], a: null, c: { y: true, x: 1.5 } };

  it("stableStringify sorts every object's keys, arrays keep their order", () => {
    expect(stableStringify(value)).toBe('{"a":null,"b":[3,{"a":"x","z":1}],"c":{"x":1.5,"y":true}}');
    expect(stableStringify(undefined)).toBe("");
  });

  it("cyrb53 gives the hashes it gave from rankingCache.ts", () => {
    expect(cyrb53("")).toBe("wvjl67o803");
    expect(cyrb53("hello")).toBe("19jqrdkps12");
    expect(cyrb53(stableStringify(value))).toBe("1ajn05wr28z");
    expect(cyrb53("Jiyan ✓ 漂泊者", 7)).toBe("2bb4v19tqav");
  });

  it("rankingCache still hands out the same two functions", () => {
    expect(rankingCache.cyrb53).toBe(cyrb53);
    expect(rankingCache.stableStringify).toBe(stableStringify);
  });
});
