// Wuthering Tools+ — the pull plan as a player uses it (batch 36, P1): the sum follows what is typed, a line can be
// taken out, the wishes move and are kept, and nobody is named while no banner runs.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { mount } from "@vue/test-utils";
import { wallClockMs } from "../banners";
import type { AdviceTarget } from "../advisor";
import { defaultConvenePrefs } from "../prefs";
import ConvenePullPlan from "./ConvenePullPlan.vue";
import { fmtChance } from "./format";
import { useConvenePrefs } from "./useConvene";

const PHASE_END = wallClockMs("2027-01-14 09:59", 8);
const COLLAB_END = wallClockMs("2027-02-01 11:59", 8);
const item = (name: string, kind: AdviceTarget["kind"], poolType: number, endMs: number): AdviceTarget => ({
  id: `b|${name}`,
  bannerId: "b",
  bannerLabel: "4.0 Phase I",
  bannerTitle: null,
  endMs,
  poolType,
  kind,
  alwaysFeatured: kind === "weapon",
  item: { name, key: null },
});
const TARGETS = [item("Anna", "resonator", 1, PHASE_END), item("Nightmare's Desire", "weapon", 2, PHASE_END), item("Lucy", "resonator", 10, COLLAB_END)];

const prefs = useConvenePrefs();
const plan = (targets: AdviceTarget[] = TARGETS) => mount(ConvenePullPlan, { props: { targets, pity: {} }, attachTo: document.body });
const pulls = (w: ReturnType<typeof plan>): string => w.get("[data-test-convene-plan-pulls]").text();
const names = (w: ReturnType<typeof plan>): string[] => w.findAll("[data-test-convene-plan-target]").map((x) => x.attributes("data-test-convene-plan-target")!);

describe("the pull plan", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.useFakeTimers({ toFake: ["Date"], now: wallClockMs("2026-12-24 12:00", 8) });
    prefs.value = { ...defaultConvenePrefs(), server: "asia" };
  });
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = "";
  });

  it("answers before anything is typed, and counts what is", async () => {
    const w = plan();
    expect(w.get("[data-test-convene-plan-answer]").text()).toBe("About 18 pulls by Jan\u00a014");
    await w.get("[data-test-convene-advisor-budget]").setValue("3200");
    expect(pulls(w)).toBe("38"); // 3,200 + 2,940 = 6,140
    await w.get("[data-test-convene-plan-subscription]").setValue(true);
    expect(pulls(w)).toBe("50"); // + 1,890
    await w.get("[data-test-seg-option='2027-02-01']").trigger("click");
    expect(pulls(w)).toBe("80"); // 3,200 + 9,610
    expect(prefs.value).toMatchObject({ budgetAstrite: 3200, plan: { by: "2027-02-01", subscription: true } });
  });

  it("a line comes out and goes back in; without the Tower its last reset is out as well", async () => {
    prefs.value = { ...prefs.value, plan: { by: "2027-02-01", subscription: false, off: [], extra: 0, radiant: 0, forging: 0, targets: [] } };
    const w = plan();
    expect(pulls(w)).toBe("38"); // 6,100
    const tick = (id: string) => w.get(`[data-test-convene-plan-line='${id}'] input`);
    expect(w.get("[data-test-convene-plan-line='toa-late']").text()).toContain("Resets 7h 59m before the end");
    await tick("toa-late").setValue(false);
    expect(pulls(w)).toBe("33"); // 5,300
    await tick("toa").setValue(false);
    expect(pulls(w)).toBe("28"); // 4,500
    await tick("toa-late").setValue(true);
    expect(pulls(w)).toBe("38");
  });

  it("the field shows what is counted, and a half-typed year does not move the plan", async () => {
    const w = plan();
    const have = w.get<HTMLInputElement>("[data-test-convene-advisor-budget]");
    await have.setValue("-500");
    expect(have.element.value).toBe("");
    await have.setValue("3200.9");
    expect(have.element.value).toBe("3200");
    await w.get("[data-test-seg-option='own']").trigger("click");
    const day = w.get<HTMLInputElement>("[data-test-convene-plan-own]");
    await day.setValue("0002-01-20");
    expect(prefs.value.plan!.by).toBe("own:2027-01-14");
    expect(w.find("[data-test-convene-plan-own]").exists()).toBe(true);
    await day.trigger("blur");
    expect(day.element.value).toBe("2027-01-14");
    await day.setValue("2027-01-20");
    expect(w.get("[data-test-convene-plan-answer]").text()).toContain("by Jan\u00a020");
  });

  it("counts while an amount is typed, leaves the player's text alone until the field is left, and tidies it then", async () => {
    const w = plan();
    const have = w.get<HTMLInputElement>("[data-test-convene-advisor-budget]");
    have.element.focus();
    have.element.value = "3200.9";
    await have.trigger("input");
    await vi.waitFor(() => expect(pulls(w)).toBe("38"));
    expect(have.element.value).toBe("3200.9");
    await have.trigger("blur");
    expect(have.element.value).toBe("3200");
    // left before the count: nothing typed is lost
    have.element.value = "6400";
    await have.trigger("input");
    w.unmount();
    expect(prefs.value.budgetAstrite).toBe(6400);
  });

  it("a small chance is not 0%", () => {
    expect([0, 0.004, 0.5, 0.995, 1].map(fmtChance)).toEqual(["0%", "under 1%", "50%", "over 99%", "100%"]);
  });

  it("a tide is not a pull for everything, and is said apart", async () => {
    const w = plan();
    await w.get("[data-test-convene-plan-radiant]").setValue("10");
    expect(pulls(w)).toBe("18");
    expect(w.get("[data-test-convene-plan-sum]").text()).toContain("plus 10 Radiant Tides for resonators only");
  });

  it("wishes in order: added, moved with the focus, removed, and kept", async () => {
    const w = plan();
    const add = w.get<HTMLSelectElement>("[data-test-convene-plan-add]");
    await add.setValue("b|Anna");
    await add.setValue("b|Nightmare's Desire");
    await add.setValue("b|Anna");
    expect(names(w)).toEqual(["Anna", "Nightmare's Desire", "Anna"]);
    expect(w.text()).toContain("Anna, copy 2");
    await w.findAll("[data-test-convene-plan-down]")[0]!.trigger("click");
    await nextTick();
    expect(names(w)).toEqual(["Nightmare's Desire", "Anna", "Anna"]);
    expect(document.activeElement).toBe(w.findAll("[data-test-convene-plan-down]")[1]!.element);
    await w.findAll("[data-test-convene-plan-remove]")[2]!.trigger("click");
    expect(prefs.value.plan!.targets).toEqual(["b|Nightmare's Desire", "b|Anna"]);
  });

  it("each wish is counted to the end of its own banner, and a later one is never the likelier", async () => {
    prefs.value = { ...prefs.value, budgetAstrite: 8000, plan: { by: "2027-02-01", subscription: false, off: [], extra: 0, radiant: 0, forging: 0, targets: ["b|Anna", "b|Lucy"] } };
    const w = plan();
    const rows = w.findAll("[data-test-convene-plan-target]").map((r) => r.text());
    expect(rows[0]).toContain("by Jan 14");
    expect(rows[1]).toContain("by Feb 1");
    const chances = w.findAll("[data-test-convene-plan-chance]").map((c) => parseFloat(c.text().replace("under ", "")));
    expect(chances[1]!).toBeLessThanOrEqual(chances[0]!);
  });

  it("between two banners: a resonator and a weapon, nobody by name, until the version ends", () => {
    const w = plan([]);
    expect(w.findAll("[data-test-convene-plan-add] option").map((o) => o.text())).toEqual(["Add what you want first", "A resonator", "A weapon"]);
    expect(w.get("[data-test-convene-plan-answer]").text()).toContain("by Feb\u00a02");
  });
});
