import { describe, expect, it } from "vitest";
import { goodTry } from "./transducerRank";
import { filterCount, rareTopText, noRowsText, bestHeading, critErBoundText, jointErRows, chanceText, DEFAULT_VIEW, NO_GOOD_TRY, goodTryText, costOfKeep, extraOf, notWorthText, oneIn, readCharacters, rerollExtraKey, runQueue, unfinished, viewFromQuery, viewToQuery, withCost, withKeep, keptErNote, neededErNote, shortErNote, budgetShortErNotes, critRerollFacts } from "./transducerView";

const five = [1, 2, 3, 4, 5];

describe("transducerView", () => {
  it("adds nothing to the cache key for the Re-roll tab's own job", () => {
    expect(rerollExtraKey()).toBe("");
    expect(rerollExtraKey({})).toBe("");
    expect(rerollExtraKey({ canRepeat: true, rerollUnknownEr: false })).toBe("");
    expect(rerollExtraKey({ canRepeat: false })).toBe("|norepeat");
    expect(rerollExtraKey({ canRepeat: false, rerollUnknownEr: true })).toBe("|norepeat,rerollEr");
    // the default view keeps Energy Regen the app knows no need for, as the Re-roll tab's own job does: no extra
    expect(DEFAULT_VIEW.keepEr).toBe(true);
    expect(extraOf(DEFAULT_VIEW)).toBeUndefined();
    expect(extraOf({ repeat: false, keepEr: true })).toEqual({ canRepeat: false });
    expect(extraOf({ repeat: true, keepEr: false })).toEqual({ rerollUnknownEr: true });
    expect(extraOf({ repeat: false, keepEr: false })).toEqual({ canRepeat: false, rerollUnknownEr: true });
  });

  it("says when a resonator's build is under its Energy Regen need, how far, and that part of the gain is closing it", () => {
    // Cartethyia on one account, once the strongest team that fields Cartethyia was marked: 106.8 % against 112.6 %
    expect(shortErNote("Cartethyia", 112.6, 106.8)).toBe(
      "Cartethyia's build has 106.8% Energy Regen, 5.8 points under the 112.6% the teams you save or play need of them. Part of the gain here is a re-rolled line landing Energy Regen; an echo that holds Energy Regen already can close the gap without a Transducer.",
    );
    // at or above the need, or no need known: nothing to say
    expect(shortErNote("Aemeath", 111.22, 118.4)).toBeNull();
    expect(shortErNote("Aemeath", 111.22, 111.3)).toBeNull();
    expect(shortErNote("Phrolova", null, 110)).toBeNull();
    expect(shortErNote("Phrolova", 120, null)).toBeNull();
  });

  it("says a budget's steps do not add up when two or more are echoes of one resonator under its Energy Regen need", () => {
    const step = (characterId: string, erNeed: number | null, erHave: number | null) => ({ characterId, name: characterId, erNeed, erHave });
    // four steps on Cartethyia (5.8 points short), one on Aemeath (at their need), one on Phrolova (no need)
    const notes = budgetShortErNotes([step("Cartethyia", 112.6, 106.8), step("Cartethyia", 112.6, 106.8), step("Aemeath", 111.22, 118.4), step("Cartethyia", 112.6, 106.8), step("Phrolova", null, null), step("Cartethyia", 112.6, 106.8)]);
    expect(notes).toHaveLength(1);
    expect(notes[0]).toMatch(/^4 of these steps are echoes of Cartethyia, whose build is 5\.8 points under its Energy Regen need\./);
    expect(notes[0]).toMatch(/add up to less than the sum above/);
    // one step on a short resonator: the row's own note covers it
    expect(budgetShortErNotes([step("Cartethyia", 112.6, 106.8), step("Aemeath", 111.22, 118.4)])).toEqual([]);
    expect(budgetShortErNotes([])).toEqual([]);
  });

  it("says which Energy Regen line a known need holds up, with the need and what the build has", () => {
    expect(neededErNote([], "Galbrena", 118.25, 118.4)).toBeNull();
    expect(neededErNote(["ER 8.4%"], "Galbrena", null, 118.4)).toBeNull();
    // the need rounds up as the game's screen would have to show it (118.25 asks for 118.3)
    expect(neededErNote(["ER 8.4%"], "Galbrena", 118.25, 118.4)).toBe(
      "Keeps ER 8.4%: without it Galbrena falls under the 118.3% Energy Regen the teams you save or play need of them (the build has 118.4%).",
    );
    expect(neededErNote(["ER 8.4%", "ER 10%"], "X", 120, null)).toBe("Keeps ER 8.4% and ER 10%: without them X falls under the 120.0% Energy Regen the teams you save or play need of them.");
  });

  it("says which Energy Regen lines are kept for a resonator the app knows no need for, and how to read without the rule", () => {
    expect(keptErNote([], "Galbrena")).toBeNull();
    const note = keptErNote(["ER 8.4%"], "Galbrena") as string;
    expect(note).toMatch(/^Keeps ER 8\.4%: the app knows no Energy Regen need for Galbrena \(in no saved team and no team you play\)\./);
    expect(note).toMatch(/Turn "Keep Energy Regen where the app knows no need" off/);
    expect(note).toMatch(/mark the team you play them in under "Which team do you play them in\?"/);
    expect(keptErNote(["ER 8.4%", "ER 10%"], "X")).toMatch(/^Keeps ER 8\.4% and ER 10%:/);
  });

  it("says what a plan that re-rolls a crit line weighed", () => {
    const line = (field: number, key: string, worth: number) => ({ field, key, value: 10, worth });
    // a low Crit DMG roll beside a high ATK % and Crit Rate: the two lines worth most are kept
    const lines = [line(1, "CritRate", 0.03), line(2, "ATK", 0.026), line(3, "CritDMG", 0.021), line(4, "DEF_FLAT", 0), line(5, "HP", 0)];
    const facts = critRerollFacts(lines, { lockedFields: [2, 1], rerolledFields: [3, 4, 5] });
    expect(facts?.crit).toMatchObject({ key: "CritDMG", worth: 0.021 });
    expect(facts?.kept.map((l) => l.key)).toEqual(["CritRate", "ATK"]);
    expect(facts?.keptWorthMore).toBe(true);
    // a kept line worth less than the crit line that goes: the facts say so, the row then makes no "worth most" claim
    expect(critRerollFacts(lines, { lockedFields: [1, 4], rerolledFields: [2, 3, 5] })?.keptWorthMore).toBe(false);
    // both crit lines re-rolled: the one worth most is named
    expect(critRerollFacts(lines, { lockedFields: [2], rerolledFields: [1, 3, 4, 5] })?.crit.key).toBe("CritRate");
    // a plan that keeps both crit lines, and no plan: nothing to say
    expect(critRerollFacts(lines, { lockedFields: [1, 3], rerolledFields: [2, 4, 5] })).toBeNull();
    expect(critRerollFacts(lines, null)).toBeNull();
    expect(critRerollFacts(lines, { lockedFields: [], rerolledFields: [1, 2, 3, 4, 5] })).toMatchObject({ kept: [], keptWorthMore: false });
  });

  it("costs a try by the game's rule", () => {
    expect([0, 1, 2, 3, 4].map(costOfKeep)).toEqual([1, 1, 1, 2, 3]);
  });

  it("reads a view from the address and writes back only what differs", () => {
    expect(viewFromQuery({})).toEqual(DEFAULT_VIEW);
    expect(viewToQuery(DEFAULT_VIEW)).toEqual({});
    const q = { character: "Zani", cost: "2", keep: "3", who: "everyone", sort: "chance", have: "7", repeat: "0", keepEr: "0" };
    const v = viewFromQuery(q);
    expect(v).toEqual({ character: "Zani", cost: 2, keep: 3, who: "everyone", sort: "chance", have: 7, repeat: false, keepEr: false });
    // only "0" turns the keep off: a link from before the default changed (keepEr=1) still keeps
    expect(viewFromQuery({ keepEr: "1" }).keepEr).toBe(true);
    expect(viewFromQuery({ keepEr: "x" }).keepEr).toBe(true);
    expect(viewToQuery(v)).toEqual(q);
    // nonsense falls back to the default
    expect(viewFromQuery({ cost: "9", keep: "x", sort: "nope", have: "0", who: "all" })).toEqual(DEFAULT_VIEW);
    expect(viewFromQuery({ have: "61" }).have).toBe(3);
    // a cost the lines kept cannot have: the lines kept win
    expect(viewFromQuery({ cost: "3", keep: "1" })).toMatchObject({ cost: null, keep: 1 });
  });

  it("clears the other filter when cost and lines kept cannot go together, and only then", () => {
    expect(withKeep({ ...DEFAULT_VIEW, cost: 1 }, 4)).toMatchObject({ keep: 4, cost: null });
    expect(withKeep({ ...DEFAULT_VIEW, cost: 1 }, 2)).toMatchObject({ keep: 2, cost: 1 });
    expect(withCost({ ...DEFAULT_VIEW, keep: 0 }, 3)).toMatchObject({ cost: 3, keep: null });
    expect(withCost({ ...DEFAULT_VIEW, keep: 3 }, 2)).toMatchObject({ cost: 2, keep: 3 });
    expect(withCost({ ...DEFAULT_VIEW, keep: 3 }, null)).toMatchObject({ cost: null, keep: 3 });
  });

  it("queues damage dealers first, biggest rotation first, five-line echoes only", () => {
    const characters = [
      { id: "Sup", base: 9e6, slots: [{ slot: 0, lines: five }] },
      { id: "Small", base: 1e5, slots: [{ slot: 0, lines: five }, null, { slot: 2, lines: [1, 2] }] },
      { id: "Big", base: 5e5, slots: [{ slot: 1, lines: five }, { slot: 3, lines: five }] },
    ];
    const queue = runQueue(characters, (id) => id !== "Sup");
    expect(queue).toEqual([
      { characterId: "Big", slot: 1 },
      { characterId: "Big", slot: 3 },
      { characterId: "Small", slot: 0 },
      { characterId: "Sup", slot: 0 },
    ]);
    expect(unfinished(characters)).toEqual([{ characterId: "Small", slot: 2, lines: 2 }]);
    const answered = new Set(["Big|1", "Big|3", "Small|0"]);
    expect([...readCharacters(queue, (i) => answered.has(`${i.characterId}|${i.slot}`))].sort()).toEqual(["Big", "Small"]);
    answered.delete("Big|3");
    expect([...readCharacters(queue, (i) => answered.has(`${i.characterId}|${i.slot}`))]).toEqual(["Small"]);
  });

  it("says in words why a row does not pay and how rare a result is", () => {
    expect(notWorthText({ pays: true, blocked: null, plan: null })).toBeNull();
    expect(notWorthText({ pays: false, blocked: "erFloor", plan: null })).toContain("Energy Regen the build needs");
    expect(notWorthText({ pays: false, blocked: null, plan: null })).toContain("under 0.05 %");
    expect(oneIn(0)).toBeNull();
    expect(oneIn(0.8)).toBe("almost every try");
    expect(oneIn(0.01)).toBe("1 try in 100");
    expect(oneIn(1 / 12345)).toBe("1 try in 12,345");
  });

  it("says in words when fewer than one try in ten beats the echo, never +0.00%", () => {
    // 8 % chance to improve: the tenth-best try is no better than the lines the echo has
    expect(goodTryText(goodTry({ pImprove: 0.08, p90: 0 }))).toBe(NO_GOOD_TRY);
    expect(goodTryText(goodTry({ pImprove: 0.08, p90: 0.0001 }))).toBe(NO_GOOD_TRY);
    expect(goodTryText(goodTry({ pImprove: 0.4, p90: 0.0336 }))).toBe("+3.36%");
    expect(goodTryText(goodTry({ pImprove: 0.4, p90: 0 }))).not.toContain("0.00");
  });

  it("never prints a chance that is not certain as 100 %, nor one that is not zero as 0 %", () => {
    // 12 tries at 61 %: 99.999 %
    expect(chanceText(1 - 0.39 ** 12)).toBe("over 99%");
    expect(chanceText(0.996)).toBe("over 99%");
    expect(chanceText(0.994)).toBe("99%");
    expect(chanceText(1)).toBe("100%");
    expect(chanceText(0.003)).toBe("under 1%");
    expect(chanceText(0)).toBe("0%");
    expect(chanceText(0.61)).toBe("61%");
  });

  it("flags rows of one resonator that each re-roll Energy Regen the build can lose alone but not together", () => {
    const er = (field: number, value: number) => ({ field, key: "EnergyRegen", value });
    const row = (characterId: string, slot: number, value: number, erHave: number | null, erNeed: number | null, pays = true) => ({
      key: `${characterId}|${slot}`,
      pays,
      plan: { rerolledFields: [2, 3] },
      advice: { characterId, erHave, erNeed, lines: [{ field: 1, key: "CritRate", value: 8.1 }, er(2, value)] },
    });
    // Lynae on David's account: 130.8 against 118.9, three 10 to 10.8 lines (each alone fine, together 100 %)
    const rows = [row("Lynae", 2, 10, 130.8, 118.9), row("Lynae", 3, 10.8, 130.8, 118.9), row("Lynae", 4, 10, 130.8, 118.9), row("Mornye", 0, 10, 287, 260), row("Mornye", 1, 10, 287, 260), row("Phrolova", 0, 10.8, null, null), row("Phrolova", 1, 10.8, null, null)];
    const flagged = jointErRows(rows);
    expect([...flagged.keys()].sort()).toEqual(["Lynae|2", "Lynae|3", "Lynae|4"]);
    expect(flagged.get("Lynae|3")).toBe(3);
    // one row alone, or a row that does not pay, is never flagged
    expect(jointErRows([row("Lynae", 2, 10, 130.8, 118.9), row("Lynae", 3, 10.8, 130.8, 118.9, false)]).size).toBe(0);
  });

  it("says how many echoes the crit check left out for Energy Regen, and why", () => {
    expect(critErBoundText(0)).toBeNull();
    expect(critErBoundText(1)).toBe("1 echo is left out: keeping exactly the crit lines there would re-roll Energy Regen the build needs, so the rule cannot be followed on it.");
    expect(critErBoundText(2)).toContain("2 echoes are left out");
  });

  it("says the best use may still change while echoes are being read", () => {
    expect(bestHeading(true, 12, 114)).toBe("Best use so far: 12 of 114 echoes read, it may still change");
    expect(bestHeading(false, 114, 114)).toBe("Best use of a Transducer");
    expect(bestHeading(true, 114, 114)).toBe("Best use of a Transducer");
  });

  it("says to choose Everyone when only supports are set up and the ranking is for damage dealers", () => {
    expect(noRowsText(false, "dealers", 2)).toContain('choose "Everyone"');
    expect(noRowsText(false, "everyone", 2)).toBe("No echo under these filters.");
    expect(noRowsText(false, "dealers", 0)).toBe("No echo under these filters.");
    expect(noRowsText(true, "dealers", 2)).toBe("The first resonator is being read…");
  });

  it("says a best result of one try in millions is a ceiling, not a plan", () => {
    expect(rareTopText(1 / 6_483_278)).toBe("a ceiling, not something to plan on");
    expect(rareTopText(0.01)).toBeNull();
    expect(rareTopText(0)).toBeNull();
  });
});

describe("the filters' fold on a phone (filterCount)", () => {
  it("counts the filters and switches that differ from the defaults, never the budget", () => {
    expect(filterCount(DEFAULT_VIEW)).toBe(0);
    expect(filterCount({ ...DEFAULT_VIEW, have: 9 })).toBe(0);
    expect(filterCount({ ...DEFAULT_VIEW, character: "Galbrena", cost: 2 })).toBe(2);
    expect(filterCount({ ...DEFAULT_VIEW, who: "everyone", sort: "chance", repeat: false, keepEr: false, keep: 1 })).toBe(5);
  });
});
