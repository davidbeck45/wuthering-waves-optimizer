// @vitest-environment jsdom
// Wuthering Tools+ — more than five loadouts in the calculator's optimizer: which rows are listed, and what the press does.
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";
import { nextTick, reactive } from "vue";
import OptimizerWorkspaceResults from "../../components/optimizerWorkspace/OptimizerWorkspaceResults.vue";
import CalculatorOptimizerResults from "../../components/CalculatorOptimizerResults.vue";
import { FIRST_LOADOUTS, listedLoadouts, useMoreLoadouts } from "./moreLoadouts";

const row = (score: number, ids: string) => ({ id: `r${score}`, targetValue: score, loadout: ids.split("").map((echoId) => ({ echoId, type: 1 })), context: { targetType: "Stat" } });
/** `n` full loadouts, best first: four shared echoes and one of their own. */
const full = (n: number) => Array.from({ length: n }, (_, i) => row(1000 - i, `abcd${String.fromCharCode(200 + i)}`));

describe("listedLoadouts", () => {
  it("leaves out a loadout that is a better row with echoes taken out", () => {
    const rows = [...full(6), row(500, "abcd"), row(400, "abxy"), row(300, "ab")];
    expect(listedLoadouts(rows).map((r) => r.targetValue)).toEqual([1000, 999, 998, 997, 996, 995, 400]); // abxy has echoes of its own
  });

  it("never touches the run's first five, and never drops an equal set", () => {
    const small = [row(9, "abc"), row(8, "ab"), row(7, "ac"), row(6, "a"), row(5, "b")];
    expect(listedLoadouts(small)).toEqual(small);
    const twins = [...full(5), row(10, "vwxyz"), row(9, "zyxwv")];
    expect(listedLoadouts(twins)).toHaveLength(7);
  });

  it("keeps a row that holds more echoes than a better one, and stands an empty or odd row", () => {
    const rows = [...full(5), row(50, "mn"), row(40, "mno"), { ...row(30, ""), loadout: [] }];
    expect(listedLoadouts(rows).map((r) => r.targetValue)).toEqual([1000, 999, 998, 997, 996, 50, 40]);
    expect(listedLoadouts([])).toEqual([]);
  });
});

describe("the results", () => {
  const props = (results: unknown[]) => ({ character: "Zani", results, characterElement: "spectro", targetType: "Stat", targetValue: "totalAtk", totalAtk: 900, totalHp: 1, totalDef: 1, totalCritRate: 1, totalCritDmg: 1, energyRegen: 1, totalCombos: 1234, optimizerElapsedMs: 5000 });
  const MORE = "[data-test-optimizer-more-loadouts]";
  const ROW = "[data-test-optimizer-workspace-leaderboard-row]";
  const workspace = (results: unknown[]) => mount(OptimizerWorkspaceResults, { props: props(results), global: { stubs: { OptimizerWorkspaceSpotlight: { props: ["rank"], template: "<i data-rank>{{ rank }}</i>" } } } });

  beforeEach(() => {
    setActivePinia(createPinia());
    useMoreLoadouts(() => []).showAll.value = false;
  });

  it("open on five, show all on a press and go back to five", async () => {
    const view = workspace(reactive(full(50)));
    expect(view.findAll(ROW)).toHaveLength(FIRST_LOADOUTS);
    expect(view.text()).toContain("Top 5 loadouts");
    expect(view.get(MORE).text()).toBe("Show all 50");
    expect(view.get(MORE).attributes("aria-expanded")).toBe("false");
    await view.get(MORE).trigger("click");
    expect(view.findAll(ROW)).toHaveLength(50);
    expect(view.text()).toContain("Top 50 loadouts");
    expect(view.get("[data-test-optimizer-loadout-list]").classes()).toContain("overflow-y-auto");
    expect(view.get(MORE).text()).toBe("Show fewer");
    // a row past the fifth opens below; folding the list goes back to the best
    await view.findAll(ROW)[30]!.trigger("click");
    expect(view.get("[data-rank]").text()).toBe("30");
    await view.get(MORE).trigger("click");
    await nextTick();
    expect(view.findAll(ROW)).toHaveLength(FIRST_LOADOUTS);
    expect(view.get("[data-rank]").text()).toBe("0");
    expect(view.get("[data-test-optimizer-loadout-list]").classes()).not.toContain("overflow-y-auto");
  });

  it("keeps the picked row when the list opens, and stays open for the next run", async () => {
    const view = workspace(full(20));
    await view.findAll(ROW)[3]!.trigger("click");
    await view.get(MORE).trigger("click");
    expect(view.get("[data-rank]").text()).toBe("3");
    expect(workspace(full(12)).findAll(ROW)).toHaveLength(12);
  });

  it("offers nothing when five or fewer came back", () => {
    expect(workspace(full(5)).find(MORE).exists()).toBe(false);
    expect(workspace([...full(5), row(1, "abcd")]).find(MORE).exists()).toBe(false); // the sixth is the first with an echo taken out
  });

  it("the classic screen does the same with its cards", async () => {
    const view = mount(CalculatorOptimizerResults, { props: props(full(8)), global: { stubs: { CalculatorOptimizerResult: { template: "<b />" } } } });
    expect(view.findAll("b")).toHaveLength(5);
    await view.get(MORE).trigger("click");
    expect(view.findAll("b")).toHaveLength(8);
  });
});
