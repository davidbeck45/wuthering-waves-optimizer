// The "ER" pill of a row on My roster rankings, for an account with both forms of a Rover set up. The team's figures are
// of the form that counts (`ownId`); the row of the other form read them as its own: "ER ok, 158.0%" on a build without
// echoes (batch 36, reader rover3).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref } from "vue";
import { mount } from "@vue/test-utils";
import type { MemberCheck } from "./energyCheck";
import { checkOf, type MemberEnergy } from "./energyNeed";
import type { TeamView } from "./useEnergyNeeds";

const state = vi.hoisted(() => ({ energy: null as unknown }));
vi.mock("./useEnergyNeeds", () => ({ useEnergyNeeds: () => state.energy }));
vi.mock("vue-router", async (real) => ({ ...(await real<typeof import("vue-router")>()), useRoute: () => ({ path: "/my-rankings" }) }));

import EnergyCharacterFloor from "./EnergyCharacterFloor.vue";
import EnergyBreakdown from "./EnergyBreakdown.vue";

const IDS = ["Cartethyia", "RoverAeroFemale", "Ciaccona"];
const member = { name: "Aero Rover", appKey: "RoverAeroFemale", sequence: 6, refinement: 5, weapon: "Bloodpact's Pledge", weaponApproximated: false, owned: true, need: 126.8, bar: 126.8, cost: 125, setBy: "loop", spread: "43311 Aero Aero" } as unknown as MemberEnergy;
// the saved team names the female form; the male one, S6 R5 with five echoes, is the one its figures are of
const line: MemberCheck = { ...checkOf(126.8, 158), characterId: "RoverAeroFemale", ownId: "RoverAeroMale", member, buildName: null };
const view = { key: "k", id: "mine", name: "Cartethyia, Rover, Ciaccona", source: "saved", characterIds: IDS, state: null, energy: null, checks: [line] } as unknown as TeamView;
const floor = { characterId: "RoverAeroFemale", need: 126.8, team: { id: "mine", name: view.name, characterIds: IDS, source: "saved" }, setBy: "loop", all: [] };

const pillOf = (characterId: string, inline = true) => mount(EnergyCharacterFloor, { props: { characterId, inline }, global: { stubs: { EnergySheet: true } } });

describe("the Energy Regen pill of a Rover with both forms set up", () => {
  beforeEach(() => {
    state.energy = {
      activate: () => undefined,
      release: () => undefined,
      havesReady: ref(true),
      haves: { RoverAeroMale: 158, RoverAeroFemale: 112.8 },
      savedTeams: ref([view]),
      floorFor: (id: string) => (id.startsWith("RoverAero") ? floor : null),
    };
  });

  it("the row of the form the figures are of has them, and opens their breakdown", async () => {
    const chip = pillOf("RoverAeroMale").get("[data-test-energy-chip]");
    expect(chip.attributes("data-test-energy-status")).toBe("ok");
    expect(chip.attributes("title")).toContain("158.0%");
    expect(chip.element.tagName).toBe("BUTTON");
  });

  it("the other form's row reads that form's own build, and opens nothing that is of the build beside it", () => {
    const chip = pillOf("RoverAeroFemale").get("[data-test-energy-chip]");
    expect(chip.attributes("data-test-energy-status")).toBe("short");
    expect(chip.text()).toContain("short 14.0%");
    expect(chip.attributes("title")).toContain("112.8%");
    expect(chip.attributes("title")).not.toContain("158.0%");
    expect(chip.element.tagName).toBe("SPAN");
  });

  it("neither row names the Rover among the partners", () => {
    for (const id of ["RoverAeroMale", "RoverAeroFemale"]) expect(pillOf(id, false).get("[data-test-energy-floor-need]").text().replace(/\s+/g, " ")).toBe("needs 126.8% with Cartethyia + Ciaccona");
  });

  it("anyone else: the team's check, and no pill where no team asks", async () => {
    (state.energy as { floorFor: unknown }).floorFor = (id: string) => (id === "Verina" ? null : { ...floor, characterId: id });
    (state.energy as { haves: unknown }).haves = { Ciaccona: 130 };
    expect(pillOf("Verina").find("[data-test-energy-chip]").exists()).toBe(false);
    expect(pillOf("Ciaccona").get("[data-test-energy-chip]").attributes("title")).toContain("130.0%");
    await nextTick();
  });
});

describe("the breakdown behind it", () => {
  const text = (characterId: string): string => mount(EnergyBreakdown, { props: { view, characterId }, global: { stubs: { RouterLink: true } } }).text().replace(/\s+/g, " ");

  it("is found under the form the figures are of, and under the one the team names", () => {
    expect(text("RoverAeroMale")).toContain("158.0%");
    expect(text("RoverAeroFemale")).toContain("158.0%");
  });
});
