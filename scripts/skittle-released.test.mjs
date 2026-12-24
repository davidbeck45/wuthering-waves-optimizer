// Wuthering Tools+: whose pictures reach the public folder (scripts/skittle-released.mjs).
import { describe, expect, it } from "vitest";
import { releasedOf, rosterOf } from "./skittle-released.mjs";

const filler = Array.from({ length: 40 }, (_, i) => ({ id: String(9000 + i), name: `Filler ${i}` }));
const roster = [...filler, { id: "1210", name: "Aemeath" }, { id: "1406", name: "Aero Rover" }, { id: "1599", name: "Not Out" }];
const app = new Set([...filler.map((r) => r.name.replace(/ /g, "")), "Aemeath", "RoverAeroFemale"]);

describe("whose pictures are copied", () => {
  it("a resonator the app lacks stays out, by id and by name, and is named", () => {
    const released = releasedOf(roster, app);
    expect(released.heldBack.map((r) => r.name)).toEqual(["Not Out"]);
    expect(released.allows("resonators", "1599.webp")).toBe(false);
    expect(released.allows("sonatas", "not_out.webp")).toBe(false);
    expect(released.allows("resonators", "1210.webp")).toBe(true);
  });

  it("a name the app writes another way is the app's own resonator", () => {
    expect(releasedOf(roster, app).allows("resonators", "1406.webp")).toBe(true);
  });

  it("a portrait nobody can name stays out; an echo's or a weapon's number is no resonator's", () => {
    const released = releasedOf(roster, app);
    expect(released.allows("resonators", "1777.webp")).toBe(false);
    expect(released.allows("echoes", "1777.webp")).toBe(true);
  });

  it("stops when the engine's kits can no longer be read, in place of letting everybody in or out", () => {
    expect(() => releasedOf([{ id: "1210", name: "Aemeath" }], app)).toThrow(/only 1 resonators/);
  });

  it("reads the engine in use: every portrait has a kit", () => {
    const names = rosterOf("vendor/wuwa_calc").map((r) => r.name);
    expect(names).toContain("Aemeath");
    expect(new Set(names).size).toBe(names.length);
  });
});
