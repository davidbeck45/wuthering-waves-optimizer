// Wuthering Tools+ (batch 21, inventory-07): the watcher that removes an echo "Add echo" created when its panel
// closes with nothing chosen. It deletes data, so the predicate is tested field by field first.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createPinia, setActivePinia } from "pinia";
import { useInventoryStore } from "../../stores/inventory";
import { installDropBlankNewEcho, isBlankEcho } from "./dropBlankNewEcho";

/** what Ryan's createEcho saves */
const blank = (echoId = "new1"): Record<string, unknown> => ({
  echo: null,
  type: null,
  rank: 5,
  stat: null,
  echoId,
  echoSet: null,
  echoSubStatsType1: null,
  echoSubStatsValue1: null,
  echoSubStatsType2: null,
  echoSubStatsValue2: null,
  echoSubStatsType3: null,
  echoSubStatsValue3: null,
  echoSubStatsType4: null,
  echoSubStatsValue4: null,
  echoSubStatsType5: null,
  echoSubStatsValue5: null,
});

const flush = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

function openPanel(): HTMLElement {
  const el = document.createElement("div");
  el.setAttribute("data-test-echo-edit-panel", "");
  document.body.appendChild(el);
  return el;
}

describe("isBlankEcho", () => {
  it("is true for what Add echo creates", () => {
    expect(isBlankEcho(blank())).toBe(true);
  });

  const chosen: Array<[string, unknown]> = [
    ["echo", "HavocDrake"],
    ["type", 4],
    ["type", 1],
    ["stat", "CritRate"],
    ["echoSet", "MoltenRift"],
    ["rank", 4],
    ["echoSubStatsType1", "CritRate"],
    ["echoSubStatsValue1", 6.3],
    ["echoSubStatsType5", "ATK"],
    ["echoSubStatsValue5", 40],
    ["echoSubStatsValue3", 0],
    ["locked", true],
    ["trash", false],
    ["someFieldAddedLater", "x"],
  ];
  for (const [field, value] of chosen) {
    it(`is false once ${field} is ${JSON.stringify(value)}`, () => {
      expect(isBlankEcho({ ...blank(), [field]: value })).toBe(false);
    });
  }

  it("is false for nothing at all", () => {
    expect(isBlankEcho(null)).toBe(false);
    expect(isBlankEcho(undefined)).toBe(false);
  });
});

describe("installDropBlankNewEcho", () => {
  let stop: () => void = () => {};
  beforeEach(() => {
    setActivePinia(createPinia());
    document.body.innerHTML = "";
  });
  afterEach(() => stop());

  it("removes an echo added here and closed with nothing chosen", async () => {
    const store = useInventoryStore();
    stop = installDropBlankNewEcho();
    store.saveEcho(blank("new1"));
    const panel = openPanel();
    await flush();
    panel.remove();
    await flush();
    expect(store.echoes.map((e: { echoId: string }) => e.echoId)).toEqual([]);
  });

  it("keeps it once any field was chosen", async () => {
    const store = useInventoryStore();
    stop = installDropBlankNewEcho();
    store.saveEcho(blank("new1"));
    const panel = openPanel();
    await flush();
    store.patchEcho("new1", { echoSet: "MoltenRift" });
    panel.remove();
    await flush();
    expect(store.echoes).toHaveLength(1);
  });

  it("never touches a blank echo it did not see being added", async () => {
    const store = useInventoryStore();
    store.saveEcho(blank("old1"));
    stop = installDropBlankNewEcho();
    const panel = openPanel();
    await flush();
    panel.remove();
    await flush();
    expect(store.echoes).toHaveLength(1);
  });

  it("never touches a blank echo saved again under an id the inventory already had", async () => {
    const store = useInventoryStore();
    store.saveEcho({ ...blank("old1"), echoSet: "MoltenRift" });
    stop = installDropBlankNewEcho();
    store.saveEcho(blank("old1"));
    const panel = openPanel();
    await flush();
    panel.remove();
    await flush();
    expect(store.echoes).toHaveLength(1);
  });

  it("does nothing while the panel stays open, and nothing after it stops", async () => {
    const store = useInventoryStore();
    stop = installDropBlankNewEcho();
    store.saveEcho(blank("new1"));
    const panel = openPanel();
    await flush();
    expect(store.echoes).toHaveLength(1);
    stop();
    panel.remove();
    await flush();
    expect(store.echoes).toHaveLength(1);
  });
});
