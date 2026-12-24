import { afterEach, describe, expect, it, vi } from "vitest";
import type { Ask } from "./actionDeleteGuard";
import { fitCardName } from "./buildCardName";
import { markNoNote, NO_NOTE } from "./buildNote";
import { CLAMP, clampTexts, measure, MORE } from "./clampTexts";
import { holdSheet, releaseSheet } from "./damageSheet";
import { nameEchoSets } from "./echoSetNames";
import { equippedEcho, installEchoResetGuard } from "./echoResetGuard";
import { missedMinimums, showVerdict, VERDICT } from "./optimizerVerdict";

const tick = () => new Promise((r) => setTimeout(r, 0));
const sized = (el: Element, props: Record<string, number>): void => {
  for (const [key, value] of Object.entries(props)) Object.defineProperty(el, key, { value, configurable: true });
};
let undo: () => void = () => {};
afterEach(() => {
  undo();
  undo = () => {};
  releaseSheet();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

describe("Reset on an echo", () => {
  function tile(empty: boolean, saved = true) {
    document.body.innerHTML = `<div data-test-echo-item="0"><div class="echo__item__image ${empty ? "echo__item__image--empty" : ""}"></div>
      <span class="font-bold text-sm truncate"> Fog  Lionarch </span>
      <button data-test-echo-item-reset="0">Reset</button><button data-test-echo-item-save="0" ${saved ? "disabled" : ""}>Saved</button></div>`;
    const button = document.querySelector<HTMLButtonElement>("[data-test-echo-item-reset]")!;
    const reset = vi.fn();
    button.addEventListener("click", reset);
    return { button, reset };
  }

  it("asks by name, and takes the echo off only on yes", async () => {
    const asked: string[] = [];
    let answer = false;
    undo = installEchoResetGuard(document, async () => (async (message, o) => (asked.push(`${o.title} ${message}`), answer)) as Ask);
    const { button, reset } = tile(false);
    button.click();
    await tick();
    expect(asked).toEqual(["Take Fog Lionarch off? It stays in your inventory."]);
    expect(reset).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(button);
    answer = true;
    button.click();
    await tick();
    expect(reset).toHaveBeenCalledTimes(1);
    button.click(); // the next press asks again
    await tick();
    expect(asked).toHaveLength(3);
  });

  it("resets an empty slot at once, and knows an echo the inventory does not hold", async () => {
    const ask = vi.fn();
    undo = installEchoResetGuard(document, ask);
    const { button, reset } = tile(true);
    button.click();
    expect(reset).toHaveBeenCalledTimes(1);
    expect(ask).not.toHaveBeenCalled();
    expect(equippedEcho(tile(false, false).button)).toEqual({ name: "Fog Lionarch", saved: false });
  });
});

describe("the optimizer's line above the rows", () => {
  const results = (tone: string): void => {
    document.body.innerHTML = `<div data-test-optimizer-workspace-results><div class="rows">
      <button data-test-optimizer-workspace-leaderboard-row="0"><span data-delta-tone="${tone}">-0.9%</span></button></div></div>`;
  };
  const line = () => document.querySelector(`.${VERDICT}`)?.textContent ?? null;
  const build = (er: number) => () => ({ minStats: [{ stat: "energyRegen", minValue: "111" }], stats: { energyRegen: er } });

  it("says the equipped echoes deal more and names the minimum they miss", () => {
    results("negative");
    showVerdict(document, build(1.1));
    expect(line()).toBe("Your equipped echoes deal more. This run left them out: they miss your minimum, Energy Regen 110.0% of 111%.");
    showVerdict(document, build(1.2));
    expect(line()).toBe("Your equipped echoes deal more than any of these.");
    expect(document.querySelectorAll(`.${VERDICT}`)).toHaveLength(1);
  });

  it("is gone once a loadout is as good or better", () => {
    results("negative");
    showVerdict(document, build(1.1));
    document.querySelector("[data-delta-tone]")!.setAttribute("data-delta-tone", "neutral");
    showVerdict(document, build(1.1));
    expect(line()).toBeNull();
  });

  it("names only minimums it has a figure for, never rounded up to the minimum", () => {
    expect(
      missedMinimums({
        minStats: [
          { stat: "energyRegen", minValue: 111 },
          { stat: "totalAtk", minValue: "4000" },
          { stat: "havoc", minValue: 40 },
          { stat: "totalCritRate", minValue: "" },
        ],
        stats: { energyRegen: 1.10996, totalAtk: 3800.6 },
      }),
    ).toEqual(["Energy Regen 110.9% of 111%", "ATK 3,800 of 4,000"]);
    expect(missedMinimums({ minStats: undefined, stats: {} })).toEqual([]);
  });
});

describe("skill texts on a phone", () => {
  it("gives a cut text a button that opens it without pressing the card", () => {
    document.body.innerHTML = `<div class="screen--character"><article><h4>Unbroken Vow</h4><div class="leading-relaxed opacity-70">long</div></article></div>`;
    const card = vi.fn();
    document.querySelector("article")!.addEventListener("click", card);
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    const clamp = clampTexts(document);
    const text = document.querySelector(".leading-relaxed")!;
    expect(text.getAttribute(CLAMP)).toBe("on");
    sized(text, { clientHeight: 40, scrollHeight: 120 });
    measure(text);
    measure(text);
    const more = document.querySelectorAll<HTMLButtonElement>(`.${MORE}`);
    expect(more).toHaveLength(1);
    expect(more[0].getAttribute("aria-label")).toBe("Show all: Unbroken Vow");
    more[0].click();
    expect(text.getAttribute(CLAMP)).toBe("open");
    expect(more[0].textContent).toBe("Show less");
    expect(card).not.toHaveBeenCalled();
    clamp.stop();
    expect(document.querySelector(`[${CLAMP}], .${MORE}`)).toBeNull();
  });
});

describe("a buff's text on Team Buffs on a phone", () => {
  it("is put away at once, and its arrow opens it without pressing the row", () => {
    document.body.innerHTML = `<div data-test-team-buffs-buff-row="x"><div class="leading-relaxed"><span class="font-semibold">Pack Hunt</span><div class="opacity-70">short</div></div></div>`;
    const row = vi.fn();
    document.querySelector("[data-test-team-buffs-buff-row]")!.addEventListener("click", row);
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    const clamp = clampTexts(document);
    clamp.scan();
    const text = document.querySelector(".opacity-70")!;
    const more = document.querySelectorAll<HTMLButtonElement>(`.${MORE}`);
    expect(more).toHaveLength(1);
    expect([text.getAttribute(CLAMP), more[0].getAttribute("aria-label"), more[0].getAttribute("aria-expanded")]).toEqual(["fold", "Show the text: Pack Hunt", "false"]);
    more[0].click();
    expect([text.getAttribute(CLAMP), more[0].getAttribute("aria-label"), more[0].getAttribute("aria-expanded")]).toEqual(["open", "Hide the text: Pack Hunt", "true"]);
    more[0].click();
    expect(text.getAttribute(CLAMP)).toBe("fold");
    expect(row).not.toHaveBeenCalled();
    clamp.stop();
    expect(document.querySelector(`[${CLAMP}], .${MORE}`)).toBeNull();
  });
});

describe("words Ryan's buttons lack", () => {
  it("marks the note button while there is no note", () => {
    document.body.innerHTML = `<button data-test-workspace-build-notes-toggle><span>Add a build note</span></button>`;
    const button = document.querySelector("button")!;
    markNoNote(document);
    expect(button.hasAttribute(NO_NOTE)).toBe(true);
    button.querySelector("span")!.textContent = "Needs a 4-cost";
    markNoNote(document);
    expect(button.hasAttribute(NO_NOTE)).toBe(false);
  });
  it("names the optimizer's echo sets, and leaves an unknown one", () => {
    document.body.innerHTML = `<button data-test-optimizer-workspace-echo-set="MoltenRift"></button><button data-test-optimizer-workspace-echo-set="NoSuchSet"></button>`;
    nameEchoSets(document);
    expect([...document.querySelectorAll("button")].map((b) => b.title)).toEqual(["Molten Rift", ""]);
  });
});

describe("the build card's name", () => {
  it("shrinks a name wider than its row, and leaves one that fits", () => {
    document.body.innerHTML = `<div><h2 data-test-build-card-name style="font-size:56px">Yangyang: Xuanling</h2></div>`;
    const name = document.querySelector<HTMLElement>("h2")!;
    sized(name.parentElement!, { clientWidth: 478, offsetLeft: 0 });
    sized(name, { clientWidth: 519, scrollWidth: 519, offsetLeft: 48 });
    name.style.fontSize = "";
    const css = document.createElement("style");
    css.textContent = "h2 { font-size: 56px; }";
    document.body.append(css);
    fitCardName(document);
    expect(name.style.fontSize).toBe("46px");
    name.textContent = "Zani";
    sized(name, { clientWidth: 100, scrollWidth: 100 });
    fitCardName(document);
    expect(name.style.fontSize).toBe("");
  });
});

describe("the calculator's sheets", () => {
  it("keeps the page behind inert while one is open, and hands focus back", () => {
    document.body.innerHTML = `<main><button data-test-live-result-bar-sheet-open>open</button></main>
      <div class="command-sheet"><div data-test-command-sheet data-test-command-sheet-section="damage"><button data-test-command-sheet-close>x</button></div></div>`;
    holdSheet(document);
    expect(document.querySelector("main")!.hasAttribute("inert")).toBe(true);
    expect(document.activeElement?.textContent).toBe("x");
    document.querySelector(".command-sheet")!.remove();
    holdSheet(document);
    expect(document.querySelector("main")!.hasAttribute("inert")).toBe(false);
    expect(document.activeElement?.textContent).toBe("open");
  });
});
