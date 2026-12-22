// Wuthering Tools+: the picker's saved teams keep their DPS when the account changes under the open page (another tab, an
// import). The figures of the changed resonator's teams went and never came back: only a new list started a run (batch 31).
import { cleanup, render, waitFor } from "@testing-library/vue";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { computed, reactive } from "vue";
import { useTeamRotationsStore } from "../../stores/teamRotations";

const chars = ["Aemeath", "Mornye", "Lynae"];
const world = reactive({ account: 1, measured: {} as Record<number, number> });
vi.mock("../energy/useEnergyNeeds", () => ({
  useEnergyNeeds: () => ({
    savedTeams: computed(() => [{ id: "t1", state: world.account in world.measured ? { status: "ok" } : null, energy: world.account in world.measured ? { total: world.measured[world.account] } : null }]),
    measure: async () => void (world.measured[world.account] = world.account * 100_000),
  }),
}));
vi.mock("../presets", async (real) => ({ ...(await real<object>()), loadWuwaCalcTeamPresets: async () => [] }));

beforeEach(() => setActivePinia(createPinia()));
afterEach(cleanup);

it("works a team's DPS out again after the account changed", async () => {
  const { default: RotationPicker } = await import("./RotationPicker.vue");
  (useTeamRotationsStore() as unknown as { teams: unknown[] }).teams = [{ id: "t1", name: "", characterIds: chars, actions: [] }];
  const info = { key: "t1", members: chars.map((n) => ({ name: n, appKey: n, mainDps: n === "Aemeath" })) };
  const { container } = render(RotationPicker, {
    props: { teams: [info], blocked: [], loading: false, error: null, hues: new Map(), last: null } as never,
    global: { stubs: { RouterLink: { template: "<a><slot /></a>" }, TeamFaces: true, PlusPageHeader: true } },
  });
  const dps = (): string => container.querySelector("[data-test-rotation-picker-dps]")?.textContent ?? "";
  await waitFor(() => expect(dps()).toBe("100,000 DPS"));
  world.account = 2;
  await waitFor(() => expect(dps()).toBe("200,000 DPS"));
}, 20_000);
