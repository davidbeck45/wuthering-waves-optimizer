// Wuthering Tools+: ER needs read after the energy check timed out or a team failed are short. A result scored on them
// is fine for this tab but must not be kept: `erNeedsSettled` is how a page tells.
import { describe, expect, it } from "vitest";
import { erFloorScorer, erNeedsOf, erNeedsSettled } from "./energySubstats";

const energy = (busy: boolean, statuses: Array<string | null>) =>
  ({ busy: { value: busy }, savedTeams: { value: statuses.map((status) => ({ state: status ? { status } : null })) } }) as unknown as Parameters<typeof erNeedsSettled>[0];

describe("erNeedsSettled", () => {
  it("holds when every saved team was measured, and with no saved teams at all", () => {
    expect(erNeedsSettled(energy(false, ["ok", "ok"]))).toBe(true);
    expect(erNeedsSettled(energy(false, []))).toBe(true);
  });

  it("holds for a team the engine answered 'not measured': the same answer comes back on every visit, so no floor is missing", () => {
    expect(erNeedsSettled(energy(false, ["ok", "notMeasured"]))).toBe(true);
    expect(erNeedsSettled(energy(false, ["notMeasured"]))).toBe(true);
  });

  it("fails while the check is still running, or when a team failed or was never measured", () => {
    expect(erNeedsSettled(energy(true, ["ok"]))).toBe(false);
    expect(erNeedsSettled(energy(false, ["ok", "error"]))).toBe(false);
    expect(erNeedsSettled(energy(false, ["loading"]))).toBe(false);
    expect(erNeedsSettled(energy(false, [null]))).toBe(false);
  });
});

describe("the needs of a Rover with both forms set up", () => {
  const floors = new Map([
    ["RoverAeroFemale", { need: 126.804, team: { name: "saved" } }],
    ["Aemeath", { need: 111.3, team: { name: "saved" } }],
  ]);
  const needs = (haves: Record<string, number | null>) => ({ ready: async () => undefined, floors: { value: floors }, haves }) as unknown as Parameters<typeof erNeedsOf>[0];

  it("the builds of the form no team names are scored on the need too: it is the kit's", async () => {
    expect(await erNeedsOf(needs({ RoverAeroFemale: 112.8, RoverAeroMale: 158, Aemeath: 120 }))).toEqual({ RoverAeroFemale: 126.8, RoverAeroMale: 126.8, Aemeath: 111.3 });
  });

  it("a form without a build stands in no record, and neither does one the account does not hold", async () => {
    expect(await erNeedsOf(needs({ RoverAeroFemale: 112.8, RoverAeroMale: null, Aemeath: 120 }))).toEqual({ RoverAeroFemale: 126.8, Aemeath: 111.3 });
    expect(await erNeedsOf(needs({ RoverAeroFemale: 112.8 }))).toEqual({ RoverAeroFemale: 126.8, Aemeath: 111.3 });
  });

  it("with no need in the team, either form hears that it asks none, not that there is no team", async () => {
    const energy = { ready: async () => undefined, haves: { RoverAeroMale: 158 }, floorFor: () => null, savedTeams: { value: [{ characterIds: ["Cartethyia", "RoverAeroFemale"], state: { status: "ok" } }] } } as unknown as Parameters<typeof erFloorScorer>[0];
    const score = (async () => 1) as unknown as Parameters<typeof erFloorScorer>[2];
    expect((await erFloorScorer(energy, "RoverAeroMale", score)).reason).toBe("noGate");
    expect((await erFloorScorer(energy, "RoverSpectroMale", score)).reason).toBe("noTeam");
  });
});
