// The words after a team's DPS on /energy's lists (batch 36): "on your echoes (Buling and Sanhua wear none)".
import { describe, expect, it } from "vitest";
import { echoBasisText } from "./echoBasis";

const none = [{ what: "echoes" as const, worn: "no echoes", counted: "a standard set" }];
const main = [{ what: "mainEcho" as const, worn: "a", counted: "b" }];

describe("echoBasisText", () => {
  it("everyone wears some", () => {
    expect(echoBasisText([{ appKey: "Aemeath" }, { appKey: "Lynae", off: [] }])).toBe("on your echoes");
    expect(echoBasisText(undefined)).toBe("on your echoes");
  });
  it("some wear none: a standard build for them, and the nearest gear for the rest", () => {
    expect(echoBasisText([{ appKey: "Aemeath" }, { appKey: "Buling", off: none }, { appKey: "Sanhua", off: none }])).toBe("on your echoes, a standard build for Buling and Sanhua");
    expect(echoBasisText([{ appKey: "Lynae", off: main }, { appKey: "Buling", off: none }])).toBe("on your echoes, a standard build for Buling (nearest gear on wuwa_calc's lists for Lynae)");
  });
  it("nobody wears any: not said to be on your echoes", () => {
    expect(echoBasisText([{ appKey: "Buling", off: none }, { appKey: "Sanhua", off: none }])).toBe("on standard builds: nobody here wears echoes");
  });
});
