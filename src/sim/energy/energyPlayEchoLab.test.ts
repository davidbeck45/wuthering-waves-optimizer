// Wuthering Tools+ batch 8: a team marked as played changes the Energy Regen needs while the account stays the same.
// `needsEpoch` moves, and the Echo Lab's benchmarks and Set lab follow it: the next time a tab asks for them they are
// worked out again on the new needs (the re-roll advice is forgotten as well; that part is the seams commit's).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick, ref, watch } from "vue";

const h = vi.hoisted(() => ({
  floors: new Map<string, { need: number }>(),
  epoch: null as unknown as { value: string },
  stored: null as Record<string, unknown> | null,
  run: vi.fn(),
}));

vi.mock("../../stores/character", () => ({ useCharacterStore: () => ({ characters: { Cartethyia: { weapon: { id: "w" } } } }) }));
vi.mock("../../stores/inventory", () => ({ useInventoryStore: () => ({ echoes: [{ echoId: "e1" }], equipped: {} }) }));
vi.mock("../../stores/teamRotations", () => ({ useTeamRotationsStore: () => ({ teams: [] }) }));
vi.mock("../echoLab/echoLabClient", () => ({ getEchoLabClient: () => ({ run: h.run }), labAccountOf: (source: unknown) => source }));
vi.mock("./useEnergyNeeds", () => ({
  useEnergyNeeds: () => ({ ready: async () => undefined, floors: { value: h.floors }, busy: { value: false }, savedTeams: { value: [] }, playedTeams: { value: [] }, needsEpoch: h.epoch }),
}));
vi.mock("../persist/savedResults", () => ({
  onSavedResultsCleared: () => () => undefined,
  tabCopyStamp: () => "build-a|",
  savedSlot: () => ({ read: async () => null, write: async () => true }),
}));

const PASS = { bestOwner: { echoes: [], characters: [{ id: "Cartethyia" }], skipped: [] } };
const jobs = (kind: string) => h.run.mock.calls.filter(([job]) => job.kind === kind);
const flush = async (): Promise<void> => {
  await nextTick();
  await new Promise((r) => setTimeout(r, 0));
};

async function visit() {
  vi.resetModules();
  const { useEchoLab } = await import("../echoLab/useEchoLab");
  return useEchoLab();
}

beforeEach(() => {
  sessionStorage.clear();
  h.floors.clear();
  h.epoch = ref("");
  h.run.mockReset();
  h.run.mockImplementation(async (job: { kind: string; options?: { erNeeds?: Record<string, number> } }) => {
    if (job.kind === "benchmark") return { results: [{ characterId: "Cartethyia", score: job.options?.erNeeds?.Cartethyia ?? 0 }] };
    if (job.kind === "setLab") return { rows: [] };
    if (job.kind === "reroll") return { lines: [] };
    return PASS;
  });
});

describe("the Echo Lab after a team is marked as played", () => {
  it("scores the benchmarks again on the new needs the next time the tab asks, and not before the needs move", async () => {
    const lab = await visit();
    await lab.refresh();
    await lab.runBenchmarks();
    expect(jobs("benchmark")).toHaveLength(1);
    expect(jobs("benchmark")[0]![0].options.erNeeds).toEqual({});
    await lab.runBenchmarks();
    expect(jobs("benchmark")).toHaveLength(1);
    // Cartethyia's played team needs 130 %
    h.floors.set("Cartethyia", { need: 130 });
    h.epoch.value = "Cartethyia+Ciaccona+Mornye=Cartethyia:130";
    await flush();
    await lab.runBenchmarks();
    expect(jobs("benchmark")).toHaveLength(2);
    expect(jobs("benchmark")[1]![0].options.erNeeds).toEqual({ Cartethyia: 130 });
    expect(lab.benchmarks.value).toEqual({ results: [{ characterId: "Cartethyia", score: 130 }] });
  });

  it("runs the Set lab again on the new need, and the re-roll advice too", async () => {
    const lab = await visit();
    await lab.refresh();
    await lab.runSetLab("Cartethyia");
    const signal = new AbortController().signal;
    await lab.runReroll("Cartethyia", 0, signal);
    await lab.runSetLab("Cartethyia");
    await lab.runReroll("Cartethyia", 0, signal);
    expect(jobs("setLab")).toHaveLength(1);
    expect(jobs("reroll")).toHaveLength(1);
    h.floors.set("Cartethyia", { need: 130 });
    h.epoch.value = "x=Cartethyia:130";
    await flush();
    // what was shown stays until it is asked for again
    expect(lab.setLabOf("Cartethyia")).toEqual({ rows: [] });
    await lab.runSetLab("Cartethyia");
    await lab.runReroll("Cartethyia", 0, signal);
    expect(jobs("setLab")).toHaveLength(2);
    expect(jobs("setLab")[1]![0].options.erNeed).toBe(130);
    expect(jobs("reroll")).toHaveLength(2);
  });

  it("forgets the advice before a page's own watch on the epoch runs: the page then finds the echoes unread and reads them", async () => {
    const lab = await visit();
    await lab.refresh();
    // the Transducers tab watches the epoch from its setup, before the first needs lookup starts Echo Lab's own watch
    const seen: unknown[] = [];
    watch(() => h.epoch.value, () => seen.push(lab.rerollOf("Cartethyia", 0)));
    await lab.runReroll("Cartethyia", 0, new AbortController().signal);
    expect(lab.rerollOf("Cartethyia", 0)).toEqual({ lines: [] });
    h.epoch.value = "x=Cartethyia:130";
    await flush();
    expect(seen).toEqual([null]);
  });
});
