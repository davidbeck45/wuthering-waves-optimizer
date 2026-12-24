import { describe, expect, it } from "vitest";
import { mineIntro } from "./basisText";

describe("the sentence under Team rankings' title at My account", () => {
  it("names the substats the rows run on, and only the fieldable teams when only those are listed", () => {
    expect(mineIntro("", true)).toBe("Every team you can field, at your own sequences and weapons, with standard substats instead of yours.");
    expect(mineIntro("h", false)).toBe("Every team, at your own sequences and weapons, with high-investment substats instead of yours.");
    expect(mineIntro("m", true)).toBe("Every team you can field, at your own sequences and weapons, with your own substats on the best set.");
  });
});
