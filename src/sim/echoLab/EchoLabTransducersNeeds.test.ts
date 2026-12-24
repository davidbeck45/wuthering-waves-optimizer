// Wuthering Tools+ batch 8: the Transducers tab's "Which team do you play them in?" block, over a stubbed energy check.
// It lists the resonators whose echoes keep Energy Regen with no need known, suggests the strongest measured team with
// the need there, marks a team as played, and offers the scan when nothing is measured. Nothing when nothing is unknown.
import { mount } from "@vue/test-utils";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { computed, nextTick, reactive, ref } from "vue";
import type { RerollAdviceResult } from "./rerollAdvice";
import type { TeamView } from "../energy/useEnergyNeeds";

const h = vi.hoisted(() => ({ energy: null as unknown as Record<string, unknown> }));
vi.mock("../energy/useEnergyNeeds", () => ({ useEnergyNeeds: () => h.energy }));
vi.mock("vue-router", () => ({ RouterLink: { template: "<a><slot /></a>" } }));

import EchoLabTransducersNeeds from "./EchoLabTransducersNeeds.vue";

const advice = (characterId: string, slot: number, erLine: boolean, erNeed: number | null = null): RerollAdviceResult =>
  ({ characterId, slot, erNeed, lines: [{ key: "EnergyRegen", value: 10.8, field: 0, erFloor: erLine }, { key: "CritRate", value: 8.1, field: 1 }] }) as unknown as RerollAdviceResult;
const member = (appKey: string, need: number | null) => ({ appKey, name: appKey, need });
const team = (ids: string[], total: number, needs: Record<string, number | null>): TeamView =>
  ({ key: [...ids].sort().join("+"), id: [...ids].sort().join("+"), name: ids.join(" + "), source: "checked", characterIds: ids, state: { status: "ok" }, energy: { total, teamKey: "t1", members: ids.map((id) => member(id, needs[id] ?? null)) }, checks: ids.map((id) => ({ characterId: id, have: 105 })) }) as unknown as TeamView;

let played: string[][];
let checked: ReturnType<typeof ref<TeamView[]>>;
const marks: string[][] = [];
/** the `only` each mark was sent with (undefined: a whole-team mark) */
const onlys: Array<readonly string[] | undefined> = [];

beforeEach(() => {
  played = [];
  marks.length = 0;
  onlys.length = 0;
  checked = ref<TeamView[]>([]);
  // each mark with the members it counts for (null: every member)
  const playedRef = ref<Array<{ ids: string[]; only: string[] | null }>>([]);
  const key = (ids: readonly (string | null)[]) => [...ids].filter(Boolean).sort().join("+");
  h.energy = {
    playedTeams: computed(() => []),
    checkedTeams: checked,
    haves: reactive({}),
    scan: reactive({ status: "idle", done: 0, total: 0, message: "" }),
    activate: vi.fn(),
    release: vi.fn(),
    scanAll: vi.fn(),
    cancelScan: vi.fn(),
    isPlayed: (ids: string[], forId?: string) => playedRef.value.some((p) => key(p.ids) === key(ids) && (forId == null || p.only == null || p.only.includes(forId))),
    unmarkPlayed: (ids: string[], options: { only?: readonly string[] } = {}) => {
      playedRef.value = playedRef.value
        .map((p) => (key(p.ids) !== key(ids) ? p : options.only ? { ...p, only: (p.only ?? p.ids).filter((id) => !options.only!.includes(id)) } : null))
        .filter((p): p is { ids: string[]; only: string[] | null } => Boolean(p) && (p!.only == null || p!.only.length > 0));
      played = playedRef.value.map((p) => p.ids);
      return true;
    },
    markPlayed: (ids: string[], options: { only?: readonly string[] } = {}) => {
      marks.push([...ids]);
      onlys.push(options.only);
      const held = playedRef.value.find((p) => key(p.ids) === key(ids));
      if (held) held.only = options.only && held.only ? [...held.only, ...options.only] : null;
      else playedRef.value = [...playedRef.value, { ids: [...ids], only: options.only ? [...options.only] : null }];
      playedRef.value = [...playedRef.value];
      played = playedRef.value.map((p) => p.ids);
      return true;
    },
  };
});

const mountWith = (advices: RerollAdviceResult[]) => mount(EchoLabTransducersNeeds, { props: { advices } });

describe("Which team do you play them in?", () => {
  it("renders nothing when every resonator has a need, or no kept Energy Regen line", () => {
    const view = mountWith([advice("Cartethyia", 0, true, 120), advice("Galbrena", 0, false)]);
    expect(view.find("[data-test-tdx-needs]").exists()).toBe(false);
  });

  it("suggests the strongest measured team with the need and the build's Energy Regen, and marks it as played", async () => {
    checked.value = [team(["Galbrena", "Qiuyuan", "Phrolova"], 300_000, { Galbrena: 118.2 }), team(["Galbrena", "Lupa", "Shorekeeper"], 410_000, { Galbrena: 125 })];
    const view = mountWith([advice("Galbrena", 0, true), advice("Galbrena", 3, true)]);
    const row = view.find('[data-test-tdx-needs-row="Galbrena"]');
    expect(row.text()).toContain("Energy Regen locked on 2 echoes");
    expect(row.find("[data-test-tdx-needs-team]").text()).toContain("Strongest measured team");
    expect(row.find("[data-test-tdx-needs-team]").text()).toContain("410,000");
    expect(row.find("[data-test-tdx-needs-need]").text()).toMatch(/needs 125\.0\s?% Energy Regen; the build has 105\.0\s?%/);
    // another team picked: the button marks that one
    await row.find("[data-test-tdx-needs-select]").setValue(checked.value[0]!.id);
    expect(row.find("[data-test-tdx-needs-team]").text()).toContain("Picked team");
    await row.find("[data-test-tdx-needs-play]").trigger("click");
    expect(marks).toEqual([["Galbrena", "Qiuyuan", "Phrolova"]]);
    await nextTick();
    expect(row.find("[data-test-tdx-needs-play]").attributes("aria-pressed")).toBe("true");
  });

  it("offers the scan when no team with them is measured, and one button for all with what it assumes", async () => {
    checked.value = [team(["Cartethyia", "Ciaccona", "Mornye"], 350_000, { Cartethyia: 130 }), team(["Galbrena", "Qiuyuan", "Phrolova"], 300_000, { Galbrena: 118.2 })];
    const view = mountWith([advice("Cartethyia", 0, true), advice("Galbrena", 0, true), advice("Iuno", 1, true)]);
    expect(view.find('[data-test-tdx-needs-row="Iuno"] [data-test-tdx-needs-none]').exists()).toBe(true);
    await view.find("[data-test-tdx-needs-scan-start]").trigger("click");
    expect(h.energy.scanAll).toHaveBeenCalled();
    const all = view.find("[data-test-tdx-needs-all]");
    expect(all.text()).toContain("most damage per second at your account among the teams measured");
    await all.find("[data-test-tdx-needs-all-btn]").trigger("click");
    expect(marks.map((m) => [...m].sort().join("+"))).toEqual(["Cartethyia+Ciaccona+Mornye", "Galbrena+Phrolova+Qiuyuan"]);
    expect(played).toHaveLength(2);
  });

  it("marks for the row's resonator only, and says so: the other members' needs do not change (follow-up)", async () => {
    checked.value = [
      team(["Verina", "Lynae", "Aemeath"], 314_628, { Verina: 194.79, Lynae: 124.85, Aemeath: 116.41 }),
      team(["Lupa", "Lynae", "Aemeath"], 369_029, { Lupa: 113.03, Lynae: 113.05, Aemeath: 106.08 }),
    ];
    const view = mountWith([advice("Verina", 0, true), advice("Lupa", 0, true)]);
    expect(view.find("[data-test-tdx-needs-lead]").text()).toContain("A mark here is about that resonator: the other members' needs do not change. To say you play a whole team, mark it on the Energy check.");
    expect(view.find("[data-test-tdx-needs-raises]").exists()).toBe(false);
    await view.find('[data-test-tdx-needs-row="Verina"] [data-test-tdx-needs-play]').trigger("click");
    expect(onlys).toEqual([["Verina"]]);
    expect(view.find('[data-test-tdx-needs-row="Verina"] [data-test-tdx-needs-play]').attributes("aria-pressed")).toBe("true");
  });

  it("\"all\" sends one only each", async () => {
    checked.value = [team(["Cartethyia", "Ciaccona", "Mornye"], 350_000, { Cartethyia: 130 }), team(["Galbrena", "Qiuyuan", "Phrolova"], 300_000, { Galbrena: 118.2 })];
    const view = mountWith([advice("Cartethyia", 0, true), advice("Galbrena", 0, true)]);
    expect(view.find("[data-test-tdx-needs-all]").text()).toContain("Each mark counts for that resonator only.");
    expect(view.find("[data-test-tdx-needs-all-raises]").exists()).toBe(false);
    await view.find("[data-test-tdx-needs-all-btn]").trigger("click");
    expect(onlys).toEqual([["Cartethyia"], ["Galbrena"]]);
  });

  it("a team marked for another resonator is not pressed on this row, and pressing it marks it for this one too", async () => {
    // Galbrena and Qiuyuan share their strongest team; it is marked for Qiuyuan already
    checked.value = [team(["Galbrena", "Qiuyuan", "Phrolova"], 300_000, { Galbrena: 118.2, Qiuyuan: 115.6 })];
    const view = mountWith([advice("Galbrena", 0, true), advice("Qiuyuan", 0, true)]);
    await view.find('[data-test-tdx-needs-row="Qiuyuan"] [data-test-tdx-needs-play]').trigger("click");
    expect(view.find('[data-test-tdx-needs-row="Qiuyuan"] [data-test-tdx-needs-play]').attributes("aria-pressed")).toBe("true");
    expect(view.find('[data-test-tdx-needs-row="Galbrena"] [data-test-tdx-needs-play]').attributes("aria-pressed")).toBe("false");
    await view.find('[data-test-tdx-needs-row="Galbrena"] [data-test-tdx-needs-play]').trigger("click");
    expect(onlys).toEqual([["Qiuyuan"], ["Galbrena"]]);
    expect(view.find('[data-test-tdx-needs-row="Galbrena"] [data-test-tdx-needs-play]').attributes("aria-pressed")).toBe("true");
  });

  it("takes the mark off on a second press of the pressed button (second check)", async () => {
    checked.value = [team(["Galbrena", "Qiuyuan", "Phrolova"], 300_000, { Galbrena: 118.2 })];
    const view = mountWith([advice("Galbrena", 0, true)]);
    const button = () => view.find("[data-test-tdx-needs-play]");
    await button().trigger("click");
    expect(button().attributes("aria-pressed")).toBe("true");
    expect(played).toHaveLength(1);
    await button().trigger("click");
    expect(button().attributes("aria-pressed")).toBe("false");
    expect(played).toHaveLength(0);
  });

  it("shows the scan's progress with a cancel", async () => {
    (h.energy.scan as { status: string; done: number; total: number }).status = "running";
    Object.assign(h.energy.scan as object, { done: 12, total: 150 });
    const view = mountWith([advice("Iuno", 1, true)]);
    expect(view.find("[data-test-tdx-needs-scan-progress]").text()).toContain("12 of 150");
    await view.find("[data-test-tdx-needs-scan-cancel]").trigger("click");
    expect(h.energy.cancelScan).toHaveBeenCalled();
  });

  it("says so when the team marked asks no Energy Regen of them: their lines are then free, and the ranking reads again", async () => {
    checked.value = [team(["Galbrena", "Qiuyuan", "Phrolova"], 300_000, { Galbrena: null })];
    const view = mountWith([advice("Galbrena", 0, true)]);
    expect(view.find("[data-test-tdx-needs-nogate]").exists()).toBe(false);
    await view.find("[data-test-tdx-needs-play]").trigger("click");
    expect(view.find("[data-test-tdx-needs-need]").text()).toContain("asks no Energy Regen of Galbrena");
    expect(view.find("[data-test-tdx-needs-nogate]").text()).toContain("their Energy Regen lines now count for their damage alone");
  });

  it("shows the first three resonators until asked for all", async () => {
    const view = mountWith(["A", "B", "C", "D", "E"].map((id) => advice(id, 0, true)));
    expect(view.findAll("[data-test-tdx-needs-row]")).toHaveLength(3);
    await view.find("[data-test-tdx-needs-more]").trigger("click");
    expect(view.findAll("[data-test-tdx-needs-row]")).toHaveLength(5);
    expect(view.find("[data-test-tdx-needs-lead]").text()).toContain("these 5 resonators");
  });
});
