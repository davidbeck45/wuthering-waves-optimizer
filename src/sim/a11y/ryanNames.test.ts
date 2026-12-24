// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { hasName, patchNames, resetRyanNames, setNameMaps, syncRouteHeading, syncRyanNames } from "./ryanNames";

// Ryan's markup, trimmed to what the patcher reads (WorkspaceForteRail, WorkspaceResonanceChain, InventoryEchoesBrowser,
// WorkspaceCharacterBrowser, UpdatesWorkspace)
const FIXTURE = `
<div class="calculations__screens">
  <div class="flex flex-col gap-1.5">
    <div class="flex items-center gap-2"><button type="button" class="size-5" data-test-workspace-forte-details="basic"><img src="/basic.webp" alt=""></button>
      <button type="button" class="flex-1 text-left">Basic Attack</button><span>10</span></div>
    <input type="range" data-test-workspace-forte-slider="basic">
  </div>
  <div class="flex items-start gap-2.5"><div><h4>Morning Star</h4><div>text</div></div>
    <input type="checkbox" class="toggle" data-test-workspace-rc-toggle="s2"></div>
  <div class="card"><h4>Seraphic Duet</h4><div><input type="checkbox" class="toggle" id="buff-toggle"></div>
    <div class="flex"><span class="caps">Stacks</span><input type="range" id="stacks"></div></div>
  <label>Own label <input type="checkbox" id="labelled"></label>
</div>
<div class="echoes__filters__sets">
  <button type="button" class="rounded mr-1 FreezingFrost btn-active"><img src="/sets/FreezingFrost.webp" class="size-7 FreezingFrost"></button>
  <button type="button" class="rounded mr-1 LawOfHarmony"><img src="/sets/LawOfHarmony.webp" class="size-7 LawOfHarmony"></button>
</div>
<div class="characters__filters__sets"><button type="button" class="rounded mr-1 element"><img src="https://x/images/MoltenRift.webp"></button></div>
<div class="characters__filter__weapon"><button type="button" class="rounded mr-1 weapon btn-active"><img src="https://x/images/broadblade.webp"></button></div>
<input data-test-updates-search placeholder="Search">
<p><img id="deco" src="/icon.webp"> Freezing Frost</p>
<button id="named" aria-label="Ryan's own name"><img src="/x.webp"></button>
<button id="lonely" type="button"><img id="only" src="/y.webp"></button>
<div class="drawer"><input id="my-drawer-4" type="checkbox" class="drawer-toggle"></div>`;

beforeEach(() => {
  document.body.innerHTML = FIXTURE;
});
afterEach(() => {
  resetRyanNames();
  document.body.innerHTML = "";
  document.documentElement.removeAttribute("data-wt-plus");
  vi.useRealTimers();
});

const name = (sel: string): string | null => document.querySelector(sel)!.getAttribute("aria-label");

describe("patchNames", () => {
  it("names the selection box of an echo and of a saved team (a11y-12)", () => {
    document.body.innerHTML = `<div class="echo__item-wrap"><label aria-label="Select echo 8l4l"><input type="checkbox" data-test-echo-select="8l4l"></label>
      <div class="echo__item__image"></div><span class="badge">4</span><span class="font-bold truncate">Reminiscence: Fleurdelys</span></div>
      <label aria-label="Select team My team"><input type="checkbox" data-test-team-select="My team"></label>`;
    patchNames(document);
    const names = Array.from(document.querySelectorAll("input")).map((b) => b.getAttribute("aria-label"));
    expect(names).toEqual(["Select Reminiscence: Fleurdelys, cost 4", "Select My team"]);
  });
  it("names a Labs switch after the experiment beside it, and leaves one with a label alone (reach-08)", () => {
    document.body.innerHTML = `<div class="bg-base-200"><div><div><span class="font-bold text-base">Share code v2</span><span class="badge">Labs</span></div><p>Text</p></div>
      <input type="checkbox" class="toggle" data-test-lab-toggle="v2"></div>
      <label><input type="checkbox" data-test-lab-toggle="old"><span class="label-text font-bold">Old</span></label>`;
    patchNames(document);
    expect(Array.from(document.querySelectorAll("input")).map((b) => b.getAttribute("aria-label"))).toEqual(["Share code v2", null]);
  });
  it("names the calculator's Forte sliders and icon buttons from the row's skill", () => {
    patchNames(document);
    expect(name("[data-test-workspace-forte-slider=basic]")).toBe("Basic Attack level");
    expect(name("[data-test-workspace-forte-details=basic]")).toBe("Basic Attack details");
  });

  it("names a Resonance Chain toggle after its node, and other toggles and sliders after their heading", () => {
    patchNames(document);
    expect(name("[data-test-workspace-rc-toggle=s2]")).toBe("Morning Star");
    expect(name("#buff-toggle")).toBe("Seraphic Duet");
    expect(name("#stacks")).toBe("Seraphic Duet stacks");
    expect(name("#labelled")).toBeNull(); // has a <label>
  });

  it("names the enemy panel's sliders by their own caption, not by another box's heading (check-a11y)", () => {
    // WorkspaceEnemy (trimmed): the panel's h3 "Enemy" and the identity card's h4 sit in other boxes than the sliders
    document.body.insertAdjacentHTML(
      "beforeend",
      `<div class="calculations__screens"><div class="enemy"><div class="enemy__header"><h3>Enemy</h3></div>
        <div data-test-enemy-workspace-identity><h4>No enemy selected</h4>
          <div class="border-t"><span class="caps">Enemy Resistance</span><input type="range" id="resist"><span>10%</span></div></div>
        <div class="grid"><div class="box"><div class="flex"><span class="caps">Enemy Level</span><span>90</span></div>
          <input type="range" id="level"><div class="range-ticks"><span class="range-tick__label">1</span></div></div></div>
        <div data-test-enemy-workspace-status><span>Status Effects</span><div class="grid">
          <div class="row"><div class="flex"><span>Tune Strain <small>Interfered Stacks</small></span><span>0</span></div><input type="range" id="strain"></div>
          <div class="row"><div class="flex"><span>Havoc Bane <small>Stacks</small></span><span>0</span></div><input type="range" id="havoc"></div>
        </div></div></div></div>`,
    );
    patchNames(document);
    expect(name("#level")).toBe("Enemy Level");
    expect(name("#strain")).toBe("Tune Strain Interfered Stacks");
    expect(name("#havoc")).toBe("Havoc Bane Stacks");
    // the resistance caption sits beside its slider, so it joins the identity card's heading (the enemy's name)
    expect(name("#resist")).toBe("No enemy selected enemy resistance");
    expect(name("#stacks")).toBe("Seraphic Duet stacks"); // a caption beside the slider still joins its card's heading
  });

  it("names the same sliders on the Teams page, and the checkbox that opens its enemy section (#775)", () => {
    document.body.insertAdjacentHTML(
      "beforeend",
      `<div data-test-team-rotation-enemy-collapse><input type="checkbox" id="open" data-test-team-rotation-enemy-collapse-toggle>
        <div><h3 data-test-team-rotation-enemy-title>Enemy Settings</h3></div>
        <div><div class="grid"><div class="box"><div class="flex"><span>Enemy Level</span><span>90</span></div><input type="range" id="teamLevel" data-test-enemy-workspace-level-input><button>80</button><button>90</button></div></div></div></div>`,
    );
    patchNames(document);
    expect(name("#teamLevel")).toBe("Enemy Level");
    expect(name("#open")).toBe("Enemy Settings");
  });

  it("names the inventory card's equipped-on portrait after the character instead of marking it decorative (check-a11y)", () => {
    // InventoryEchoesBrowser's foot: the portrait is the only place the card says who holds the echo
    document.body.insertAdjacentHTML(
      "beforeend",
      `<div class="echoes__items__foot__equipped"><div class="avatar-group"><div class="avatar"><div class="w-12">
        <img id="eq" src="https://x/images/RoverHavoc.png"></div></div></div></div>
       <div data-test-inventory-echo-tile><div class="avatar-group"><div class="avatar"><div><img id="v3" src="https://x/images/Changli.png"></div></div></div></div>
       <div class="avatar"><div><img id="other" src="https://x/images/Cartethyia.png"></div></div>`,
    );
    patchNames(document);
    expect(document.querySelector("#eq")!.getAttribute("alt")).toBe("Equipped on Rover Havoc");
    expect(document.querySelector("#v3")!.getAttribute("alt")).toBe("Equipped on Changli"); // the v3 tile
    expect(document.querySelector("#other")!.getAttribute("alt")).toBe(""); // a portrait elsewhere stays decorative
    // Ryan re-uses the node for another character: the next pass follows
    document.querySelector("#eq")!.setAttribute("src", "https://x/images/Phoebe.png");
    patchNames(document);
    expect(document.querySelector("#eq")!.getAttribute("alt")).toBe("Equipped on Phoebe");
  });

  it("names the sonata set filters from the label map (words from the key until it loads) and says which are on", () => {
    patchNames(document);
    const [frost, law] = Array.from(document.querySelectorAll(".echoes__filters__sets > button"));
    expect(frost!.getAttribute("aria-label")).toBe("Freezing Frost");
    expect(law!.getAttribute("aria-label")).toBe("Law Of Harmony");
    expect(frost!.getAttribute("aria-pressed")).toBe("true");
    expect(law!.getAttribute("aria-pressed")).toBe("false");
    setNameMaps({ setLabel: { FreezingFrost: "Freezing Frost", LawOfHarmony: "Law of Harmony" }, elementByIcon: new Map([["MoltenRift", "Fusion"]]) });
    law!.classList.add("btn-active");
    patchNames(document);
    expect(law!.getAttribute("aria-label")).toBe("Law of Harmony");
    expect(law!.getAttribute("aria-pressed")).toBe("true");
  });

  it("names the picker's element filter from its icon (Ryan's class is the literal word) and the weapon filter", () => {
    setNameMaps({ setLabel: {}, elementByIcon: new Map([["MoltenRift", "Fusion"]]) });
    patchNames(document);
    expect(name(".characters__filters__sets > button")).toBe("Fusion");
    expect(name(".characters__filter__weapon > button")).toBe("Broadblade");
    expect(document.querySelector(".characters__filter__weapon > button")!.getAttribute("aria-pressed")).toBe("true");
  });

  it("takes the calculator's invisible drawer checkbox out of the Tab order (a11y-16)", () => {
    patchNames(document);
    const box = document.getElementById("my-drawer-4")!;
    expect(box.tabIndex).toBe(-1);
    expect(box.getAttribute("aria-hidden")).toBe("true");
  });

  it("names Updates' search box (a placeholder is not a name)", () => {
    patchNames(document);
    expect(name("[data-test-updates-search]")).toBe("Search updates");
  });

  it("marks an image beside text decorative, but not the only thing that could name its button", () => {
    patchNames(document);
    expect(document.getElementById("deco")!.getAttribute("alt")).toBe("");
    expect(document.querySelector("#named img")!.getAttribute("alt")).toBe("");
    expect(document.getElementById("only")!.hasAttribute("alt")).toBe(false);
    expect(document.querySelector(".echoes__filters__sets img")!.getAttribute("alt")).toBe(""); // its button is named now
  });

  it("never overrides Ryan's own names, never touches text, and a second pass changes nothing", () => {
    const before = document.body.textContent;
    const first = patchNames(document);
    expect(first).toBeGreaterThan(10);
    expect(name("#named")).toBe("Ryan's own name");
    expect(document.body.textContent).toBe(before);
    expect(patchNames(document)).toBe(0);
  });

  it("hasName reads aria-label, labelledby, title, a label, text and an image's alt", () => {
    document.body.innerHTML = `<button id="a" title="t"></button><button id="b">x</button><button id="c"><img alt="Pic"></button><button id="d"><img alt=""></button><img id="e" alt=""><input id="f">`;
    expect(["a", "b", "c", "d", "e", "f"].map((id) => hasName(document.getElementById(id)!))).toEqual([true, true, true, false, true, false]);
  });
});

describe("syncRyanNames", () => {
  it("patches on Ryan's pages after a throttled pass, and new nodes get names too", async () => {
    vi.useFakeTimers();
    syncRyanNames(document, true);
    expect(name("[data-test-updates-search]")).toBeNull(); // not synchronous: one pass per 250 ms
    await vi.advanceTimersByTimeAsync(300);
    expect(name("[data-test-updates-search]")).toBe("Search updates");
    const late = document.createElement("div");
    late.innerHTML = `<input data-test-updates-search id="late">`;
    document.body.appendChild(late);
    await vi.advanceTimersByTimeAsync(300);
    expect(name("#late")).toBe("Search updates");
  });

  it("follows a filter's pressed state right after the press, not a throttled pass later (check-a11y)", async () => {
    vi.useFakeTimers();
    syncRyanNames(document, true);
    await vi.advanceTimersByTimeAsync(300);
    const btn = document.querySelector<HTMLElement>(".echoes__filters__sets > button.LawOfHarmony")!;
    expect(btn.getAttribute("aria-pressed")).toBe("false");
    await vi.advanceTimersByTimeAsync(300); // the throttle window is clear: a press now must not wait 250 ms
    btn.addEventListener("click", () => btn.classList.add("btn-active")); // Ryan's handler (Vue re-renders the class)
    btn.click();
    await vi.advanceTimersByTimeAsync(1);
    expect(btn.getAttribute("aria-pressed")).toBe("true");
  });

  it("a maps load that ends after a reset schedules no pass: the next install's timer is its own (the unit suite's one flake under load)", async () => {
    vi.useFakeTimers();
    syncRyanNames(document, true);
    vi.advanceTimersByTime(300); // the first pass runs and starts the import of Ryan's maps; nothing has resolved yet
    resetRyanNames();
    vi.useRealTimers();
    await Promise.all([import("../../echoes/stats"), import("../../characters/characters")]);
    await new Promise((r) => setTimeout(r, 0)); // the old load's callback has run by now: it left a real 250 ms timer behind
    document.body.innerHTML = FIXTURE;
    vi.useFakeTimers();
    syncRyanNames(document, true);
    await vi.advanceTimersByTimeAsync(300);
    expect(document.querySelector(".echoes__filters__sets > button.LawOfHarmony")!.getAttribute("aria-pressed")).toBe("false");
  });

  it("does nothing on a plus page: the observer is off", async () => {
    vi.useFakeTimers();
    document.documentElement.setAttribute("data-wt-plus", "");
    syncRyanNames(document, false);
    document.body.appendChild(document.createElement("div"));
    await vi.advanceTimersByTimeAsync(600);
    expect(name("[data-test-updates-search]")).toBeNull();
  });
});

describe("syncRouteHeading (a11y-13, shell-14)", () => {
  const page = (inner: string): HTMLElement => {
    document.body.innerHTML = `<div class="contain"><div class="content" data-wt-main>${inner}</div></div>`;
    return document.querySelector(".content") as HTMLElement;
  };
  it("gives a page with no h1 a hidden one with the page's name, first in the main box", () => {
    const content = page(`<h3>Forte</h3><dialog><h1>Managing presets</h1></dialog>`);
    const h1 = syncRouteHeading(document, "Calculator");
    expect(content.firstElementChild).toBe(h1);
    expect(h1!.textContent).toBe("Calculator");
    expect(h1!.getAttribute("style")).toContain("clip");
    expect(h1!.lang).toBe("en");
    expect(syncRouteHeading(document, "Calculator")).toBe(h1); // a second pass keeps it
    expect(document.querySelectorAll("h1[data-wt-route-h1]").length).toBe(1);
  });
  it("takes it away when the page shows its own h1, on the next route, and on a plus page", () => {
    const content = page(`<p>loading</p>`);
    syncRouteHeading(document, "Teams");
    expect(content.querySelector("[data-wt-route-h1]")).not.toBeNull();
    content.insertAdjacentHTML("beforeend", "<h1>Teams</h1>");
    expect(syncRouteHeading(document, "Teams")).toBeNull();
    expect(content.querySelector("[data-wt-route-h1]")).toBeNull();
    content.querySelector("h1")!.remove();
    syncRouteHeading(document, "Echo inventory");
    expect(syncRouteHeading(document, "Settings")!.textContent).toBe("Settings");
    expect(document.querySelectorAll("[data-wt-route-h1]").length).toBe(1);
    syncRyanNames(document, false, "Account");
    expect(document.querySelectorAll("[data-wt-route-h1]").length).toBe(0);
  });
});
