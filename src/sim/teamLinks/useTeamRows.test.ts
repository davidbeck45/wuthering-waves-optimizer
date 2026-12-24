import { expect, it } from "vitest";
import { orderRows, unsetOf } from "./useTeamRows";

it("the team last looked at first, then the strongest, those without a figure last", () => {
  const row = (id: string, dps: number | null, last = false) => ({ id, dps, last });
  expect(orderRows([row("none", null), row("weak", 100), row("strong", 300), row("mine", 50, true)]).map((r) => r.id)).toEqual(["mine", "strong", "weak", "none"]);
});

it("a Rover is set up in the form the account plays, whichever one the team names (\"not set up: Aero Rover\", 2026-12-24)", () => {
  const team = ["Cartethyia", "Ciaccona", "RoverAeroFemale"];
  expect(unsetOf(team, { Cartethyia: { weapon: "w" }, Ciaccona: { weapon: "w" }, RoverAeroMale: { weapon: "w" } })).toEqual([]);
  expect(unsetOf(team, { Cartethyia: { weapon: "w" }, RoverAeroMale: {} })).toEqual(["Ciaccona", "Aero Rover"]);
  expect(unsetOf(team, { Cartethyia: { weapon: "w" }, Ciaccona: { weapon: "w" }, RoverSpectroMale: { weapon: "w" } })).toEqual(["Aero Rover"]); // another kit
});
