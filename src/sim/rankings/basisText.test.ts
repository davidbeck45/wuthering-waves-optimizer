import { describe, expect, it } from "vitest";
import { cardsSpread, mineIntro } from "./basisText";

describe("the sentence under Team rankings' title at My account", () => {
  it("names the substats the rows run on, and only the fieldable teams when only those are listed", () => {
    expect(mineIntro("", true)).toBe("The teams you can field, at your own sequences and weapons, with standard substats instead of yours.");
    expect(mineIntro("h", false)).toBe("Every team, at your own sequences and weapons, with high-investment substats instead of yours.");
    expect(mineIntro("m", true)).toBe("The teams you can field, at your own sequences and weapons, with your own substats on the best set.");
  });

  it("does not call them yours while nobody wears an echo", () => {
    for (const mode of ["", "m"]) {
      expect(mineIntro(mode, true, 0)).toBe("The teams you can field, at your own sequences and weapons, with standard substats: nobody wears echoes yet.");
      expect(cardsSpread(mode, 0)).toBe("standard substats");
    }
    expect(cardsSpread("m", 1)).toBe("your substats where you have them, a standard build for the rest");
    expect(cardsSpread("", 1)).toBe("standard substats (not yours)");
    expect(cardsSpread("h", 0)).toBe("high-investment substats (not yours)");
  });
});
