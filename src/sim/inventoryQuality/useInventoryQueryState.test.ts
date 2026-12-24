import { describe, expect, it } from "vitest";
import { INVENTORY_FLAGS, inventoryQueryFor, parseInventoryQuery, type InventoryQueryValues } from "./useInventoryQueryState";

const LIMITS = {
  sets: ["FreezingFrost", "MoltenRift"],
  mainStats: ["CritRate", "ATK%"],
  substats: ["CritRate", "CritDMG", "ATK"],
  costs: [1, 3, 4],
  cvMax: 50,
  rvMax: 300,
};

const plain = (): InventoryQueryValues => ({
  q: "",
  set: null,
  cost: null,
  main: null,
  sub: [],
  flags: Object.fromEntries(INVENTORY_FLAGS.map((f) => [f, false])) as InventoryQueryValues["flags"],
  cvMin: 0,
  cvMax: 50,
  rvMin: 0,
  rvMax: 300,
  page: 1,
  fresh: false,
});

describe("inventory query state", () => {
  it("leaves the plain inventory with a plain address", () => {
    expect(inventoryQueryFor(plain(), LIMITS)).toEqual({});
    expect(parseInventoryQuery({}, LIMITS)).toEqual({});
  });

  it("round-trips every filter and the page", () => {
    const v = plain();
    v.q = "drake";
    v.set = "MoltenRift";
    v.cost = 4;
    v.main = "CritRate";
    v.sub = ["CritRate", "CritDMG"];
    v.flags.locked = true;
    v.flags.unfinished = true;
    v.cvMin = 20;
    v.rvMax = 200;
    v.page = 3;
    v.fresh = true;
    const query = inventoryQueryFor(v, LIMITS);
    expect(query).toEqual({ q: "drake", set: "MoltenRift", cost: "4", main: "CritRate", sub: "CritRate,CritDMG", only: "locked,unfinished", cv: "20-50", rv: "0-200", page: "3", new: "1" });
    const back = parseInventoryQuery(query, LIMITS);
    expect(back).toEqual({ q: "drake", set: "MoltenRift", cost: 4, main: "CritRate", sub: ["CritRate", "CritDMG"], flags: v.flags, cvMin: 20, cvMax: 50, rvMin: 0, rvMax: 200, page: 3, fresh: true });
  });

  it("drops what the inventory does not have, so a shared link opens the plain inventory", () => {
    const back = parseInventoryQuery(
      { set: "GoneSet", cost: "2", main: "Nope", sub: "Nope,ATK", only: "locked,bogus", cv: "40-90", rv: "x", page: "0" },
      LIMITS,
    );
    expect(back.set).toBeUndefined();
    expect(back.cost).toBeUndefined();
    expect(back.main).toBeUndefined();
    expect(back.sub).toEqual(["ATK"]);
    expect(back.flags?.locked).toBe(true);
    expect(Object.values(back.flags ?? {}).filter(Boolean)).toHaveLength(1);
    expect(back.cvMin).toBeUndefined();
    expect(back.rvMin).toBeUndefined();
    expect(back.page).toBeUndefined();
  });

  it("ignores a range that is the whole range, a reversed one and a page that is not a whole number", () => {
    expect(parseInventoryQuery({ cv: "0-50", rv: "200-100", page: "2.5" }, LIMITS)).toEqual({});
  });

  it("takes the first of a repeated key", () => {
    expect(parseInventoryQuery({ q: ["a", "b"] }, LIMITS)).toEqual({ q: "a" });
  });
});
