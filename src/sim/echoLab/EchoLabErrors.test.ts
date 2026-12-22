// @vitest-environment jsdom
// Wuthering Tools+: when Echo Lab's work fails, a tab says what failed and what to do, and the worker's own words wait
// behind "Details" (batch 31, states-10).
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import EchoLabBenchmark from "./EchoLabBenchmark.vue";
import EchoLabFarm from "./EchoLabFarm.vue";
import EchoLabPlan from "./EchoLabPlan.vue";
import { errorWords } from "./echoLabView";

const RAW = "Echo Lab worker failed: Cannot read properties of undefined (reading 'subs')";
const status = { running: false, cancelled: false, progress: null, error: RAW, ms: null, cached: false };

describe("Echo Lab's work that failed", () => {
  it.each([
    ["The Tuner plan could not run.", EchoLabPlan, {}],
    ["Farm next could not run.", EchoLabFarm, { teamOf: () => null }],
    ["The build benchmark could not run.", EchoLabBenchmark, {}],
  ])("%s", async (title, component, props) => {
    const wrapper = mount(component as never, { props: { result: null, status, ...props } as never, global: { stubs: { RouterLink: true } } });
    const alert = wrapper.get('[role="alert"]');
    expect(alert.text()).toContain(title);
    // the raw message is in the fold and nowhere else
    expect(alert.get("details").text()).toContain(RAW);
    alert.element.querySelector("details")!.remove();
    expect(wrapper.text()).not.toContain("worker");
    await alert.get("[data-test-work-failed-again]").trigger("click");
    expect(wrapper.emitted("run")).toEqual([[true]]);
  });

  it("keeps a sentence meant for a player, and replaces a crash's", () => {
    expect(errorWords("This echo has 3 of 5 lines: finish tuning it first (Tune or Feed)")).toContain("finish tuning it first");
    expect(errorWords(RAW)).toBe("This could not be worked out. Reload the page to try again.");
    expect(errorWords("No echo 3f2a-99 in the inventory")).toBe("This echo is not in your inventory any more.");
  });
});
