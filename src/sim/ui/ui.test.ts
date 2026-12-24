import { mount, RouterLinkStub } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { nextTick } from "vue";
import { RESTORE_BACKUP, RESTORE_BACKUP_TO } from "../display/terms";
import { createMemoryHistory, createRouter } from "vue-router";
import { PLUS_PAGES } from "../shell/plusPages";
import { CHOOSE_RESONATOR_TO } from "../shell/resonatorPicker";
import EmptyState, { ACCOUNT_WAYS, accountWays } from "./EmptyState.vue";
import FilterBar from "./FilterBar.vue";
import Fold from "./Fold.vue";
import InfoPop from "./InfoPop.vue";
import NextLinks from "./NextLinks.vue";
import Notice from "./Notice.vue";
import PageGroupTabs from "./PageGroupTabs.vue";
import PlusPageHeader from "./PlusPageHeader.vue";
import ProgressCard from "./ProgressCard.vue";
import RunStatus from "./RunStatus.vue";
import SectionHead from "./SectionHead.vue";
import SegControl from "./SegControl.vue";
import StatTile from "./StatTile.vue";
import TeamFaces from "./TeamFaces.vue";
import WorkFailed from "./WorkFailed.vue";

const stubs = { RouterLink: RouterLinkStub };
const key = (el: Element, k: string): boolean => el.dispatchEvent(new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true }));

describe("SegControl", () => {
  const options = [
    { value: "a", label: "Alpha" },
    { value: "b", label: "Beta", disabled: true },
    { value: "c", label: "Gamma", count: 3 },
  ];
  const make = (modelValue = "a") => mount(SegControl, { props: { modelValue, options, label: "Sort by" }, attachTo: document.body });

  it("is a named radio group with one Tab stop, on the chosen option", () => {
    const w = make("c");
    expect(w.attributes("role")).toBe("radiogroup");
    expect(w.attributes("aria-label")).toBe("Sort by");
    const radios = w.findAll("[role=radio]");
    expect(radios.map((r) => r.attributes("aria-checked"))).toEqual(["false", "false", "true"]);
    expect(radios.map((r) => r.attributes("tabindex"))).toEqual(["-1", "-1", "0"]);
    expect(radios[2]!.text()).toContain("3");
    w.unmount();
  });

  it("gives the Tab stop to the first option that can be chosen when the value matches none", () => {
    const w = make("zzz");
    expect(w.findAll("[role=radio]").map((r) => r.attributes("tabindex"))).toEqual(["0", "-1", "-1"]);
    w.unmount();
  });

  it("chooses on click, not a disabled option and not the chosen one again", async () => {
    const w = make("a");
    const radios = w.findAll("[role=radio]");
    await radios[0]!.trigger("click");
    await radios[1]!.trigger("click");
    expect(w.emitted("update:modelValue")).toBeUndefined();
    await radios[2]!.trigger("click");
    expect(w.emitted("update:modelValue")).toEqual([["c"]]);
    w.unmount();
  });

  it("brings the chosen option into view when the switch scrolls sideways, at first and when something else chooses", async () => {
    // jsdom lays nothing out: a 200 px switch over 600 px of options, "Gamma" 400 px in and 100 px wide
    const spies = [
      vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(600),
      vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(200),
      vi.spyOn(HTMLElement.prototype, "offsetWidth", "get").mockReturnValue(100),
      vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
        return { left: this.dataset.testSegOption === "c" ? 400 : 0 } as DOMRect;
      }),
    ];
    const w = make("c");
    expect(w.element.scrollLeft).toBe(350);
    w.element.scrollLeft = 0;
    await w.setProps({ modelValue: "a" });
    await nextTick();
    w.element.scrollLeft = 0;
    await w.setProps({ modelValue: "c" });
    await nextTick();
    expect(w.element.scrollLeft).toBe(350);
    w.unmount();
    spies.forEach((s) => s.mockRestore());
  });

  it("moves and chooses with the arrow keys, skipping a disabled option and wrapping", async () => {
    const w = make("a");
    const radios = w.findAll("[role=radio]").map((r) => r.element as HTMLButtonElement);
    radios[0]!.focus();
    expect(key(radios[0]!, "ArrowRight")).toBe(false); // handled: the page does not scroll
    expect(document.activeElement).toBe(radios[2]);
    expect(w.emitted("update:modelValue")).toEqual([["c"]]);
    await w.setProps({ modelValue: "c" });
    key(radios[2]!, "ArrowRight");
    expect(document.activeElement).toBe(radios[0]);
    key(radios[0]!, "End");
    expect(document.activeElement).toBe(radios[2]);
    key(radios[2]!, "Home");
    expect(document.activeElement).toBe(radios[0]);
    expect(key(radios[0]!, "a")).toBe(true); // any other key is left alone
    w.unmount();
  });
});

describe("PageGroupTabs", () => {
  it("marks the current page and links the other two, Team rankings at the account's own state", () => {
    const w = mount(PageGroupTabs, { props: { current: "my-rankings" }, global: { stubs } });
    expect(w.attributes("aria-label")).toBe("Account pages");
    const current = w.get("[aria-current=page]");
    expect(current.text()).toBe("My roster");
    expect(current.element.tagName).toBe("SPAN");
    const links = w.findAllComponents(RouterLinkStub);
    expect(links.map((l) => l.text())).toEqual(["Account", "Team rankings"]);
    expect(links[0]!.props("to")).toBe("/account");
    expect(links[1]!.props("to")).toEqual({ path: "/rankings", hash: "#tc=mine" });
  });

  it("names each item for a test by its page", () => {
    const w = mount(PageGroupTabs, { props: { current: "rankings", rankingsHash: "#tc=mine&r=Zani" }, global: { stubs } });
    expect(w.findAll("[data-test-page-group-item]").map((i) => i.attributes("data-test-page-group-item"))).toEqual(["account", "my-rankings", "rankings"]);
    expect(w.get("[aria-current=page]").text()).toBe("Team rankings");
  });
});

describe("PlusPageHeader", () => {
  it("has one h1, the intro, and the slots in their places", () => {
    const w = mount(PlusPageHeader, {
      props: { title: "Energy check", intro: "Whether each team member's Energy Regen is enough." },
      slots: { badge: '<span class="b">Live</span>', actions: '<button class="a">Go</button>', nav: '<nav class="n"></nav>' },
    });
    expect(w.findAll("h1")).toHaveLength(1);
    expect(w.get("h1").text()).toBe("Energy check");
    expect(w.get("h1").classes()).not.toContain("plus-h1--keep");
    expect(w.get(".plus-head__title .b").text()).toBe("Live");
    expect(w.get(".plus-head__actions .a").text()).toBe("Go");
    expect(w.find(".n").exists()).toBe(true);
    expect(w.get(".plus-head__text").text()).toContain("Energy Regen");
  });

  it("draws no intro row and no actions row when the page gives none", () => {
    const w = mount(PlusPageHeader, { props: { title: "Backups", keepTitle: true } });
    expect(w.find(".plus-head__sub").exists()).toBe(false);
    expect(w.find(".plus-head__actions").exists()).toBe(false);
    expect(w.get("h1").classes()).toContain("plus-h1--keep");
  });

  it("opens and closes the intro, and says so to a screen reader", async () => {
    const w = mount(PlusPageHeader, { props: { title: "Energy check" }, slots: { default: "A long intro with <a href='/x'>a link</a>." } });
    const more = w.get("[data-test-plus-head-more]");
    expect(more.attributes("aria-expanded")).toBe("false");
    expect(more.attributes("aria-controls")).toBe(w.get(".plus-head__text").attributes("id"));
    expect(more.text()).toBe("More");
    await more.trigger("click");
    expect(more.attributes("aria-expanded")).toBe("true");
    expect(more.text()).toBe("Less");
    expect(w.get(".plus-head__sub").classes()).toEqual(expect.arrayContaining(["plus-head__sub--open", "plus-head__sub--long"]));
    await more.trigger("click");
    expect(w.get(".plus-head__sub").classes()).not.toContain("plus-head__sub--open");
  });
});

describe("EmptyState", () => {
  it("says what is missing and offers a new player's three first steps, one wording and one destination", () => {
    const w = mount(EmptyState, { props: { title: "Rank your characters", text: "Nothing to rank yet.", account: true }, global: { stubs } });
    expect(w.get("h2").text()).toBe("Rank your characters");
    const ways = w.findAllComponents(RouterLinkStub);
    expect(ways.map((l) => l.attributes("data-test-empty-way"))).toEqual(["echoes", "build", "restore"]);
    expect(ways[2]!.text()).toContain(RESTORE_BACKUP);
    expect(ways[2]!.props("to")).toBe(RESTORE_BACKUP_TO);
    expect(ACCOUNT_WAYS.map((x) => x.to)).toEqual(["/inventory", CHOOSE_RESONATOR_TO, RESTORE_BACKUP_TO]);
  });

  it("does not ask for echoes again once some are in the inventory", () => {
    expect(accountWays().map((w) => w.id)).toEqual(["echoes", "build", "restore"]);
    const second = accountWays({ setUp: 1 });
    expect(second.map((w) => w.id)).toEqual(["echoes", "build", "restore"]);
    expect(second[1]).toMatchObject({ title: "Set up another resonator", to: CHOOSE_RESONATOR_TO });
    const left = accountWays({ echoes: 6 });
    expect(left.map((w) => w.id)).toEqual(["build", "restore"]);
    expect(left[0]).toMatchObject({ title: "Build your first resonator", to: CHOOSE_RESONATOR_TO });
    // set up with a weapon, five echoes missing (Echo Lab): not a first resonator any more, and the page that opens shows the five slots
    expect(accountWays({ echoes: 6, setUp: 1 })[0]).toMatchObject({ title: "Put echoes on your resonator", to: "/?section=echoes" });
  });

  it("sends a finger's device straight to the screenshot import, the other steps as they are", () => {
    vi.stubGlobal("matchMedia", (q: string) => ({ matches: q === "(pointer: coarse)" }));
    const w = mount(EmptyState, { props: { title: "Rank your characters", account: true }, global: { stubs } });
    const ways = w.findAllComponents(RouterLinkStub);
    expect(ways.map((l) => l.props("to"))).toEqual(["/inventory?open=import", CHOOSE_RESONATOR_TO, RESTORE_BACKUP_TO]);
    expect(ways[0]!.text()).toContain("Pick screenshots");
    vi.unstubAllGlobals();
  });

  it("puts a page's own ways first, and none at all when it gives none", () => {
    const own = [{ id: "teams", title: "Save a team", action: "Open Teams", to: "/teams" }];
    const both = mount(EmptyState, { props: { title: "No team yet", ways: own, account: true, level: 3 }, global: { stubs } });
    expect(both.get("h3").text()).toBe("No team yet");
    expect(both.findAllComponents(RouterLinkStub).map((l) => l.attributes("data-test-empty-way"))).toEqual(["teams", "echoes", "build", "restore"]);
    const none = mount(EmptyState, { props: { title: "No echo matches", compact: true }, slots: { actions: "<button>Clear filters</button>" }, global: { stubs } });
    expect(none.find(".plus-empty__ways").exists()).toBe(false);
    expect(none.get(".plus-empty__actions button").text()).toBe("Clear filters");
    expect(none.classes()).toContain("plus-empty--compact");
  });
});

describe("Notice", () => {
  it("is one line with its body shown when it is not collapsible, and has no live-region role of its own", () => {
    const w = mount(Notice, { props: { tone: "error", title: "The file could not be read", summary: "Not an export" }, slots: { default: "<p>Nothing was changed.</p>" } });
    expect(w.attributes("role")).toBeUndefined();
    expect(w.attributes("data-tone")).toBe("error");
    expect(w.find("[data-test-notice-toggle]").exists()).toBe(false);
    expect(w.get(".plus-notice__body").text()).toBe("Nothing was changed.");
    expect(w.classes()).toContain("plus-notice--open");
  });

  it("keeps the body behind the line when collapsible, and the actions too unless they are asked to stay", async () => {
    const slots = { default: "<p>Details.</p>", actions: "<button>Fix</button>" };
    const w = mount(Notice, { props: { title: "Two buffs do not stack", collapsible: true }, slots });
    const toggle = w.get("[data-test-notice-toggle]");
    expect(toggle.attributes("aria-expanded")).toBe("false");
    expect(w.find(".plus-notice__body").exists()).toBe(false);
    expect(w.find(".plus-notice__actions").exists()).toBe(false);
    await toggle.trigger("click");
    expect(toggle.attributes("aria-expanded")).toBe("true");
    expect(toggle.attributes("aria-controls")).toBe(w.get(".plus-notice__body").attributes("id"));
    expect(w.get(".plus-notice__actions button").text()).toBe("Fix");
    expect(w.emitted("update:open")).toEqual([[true]]);
    const stay = mount(Notice, { props: { title: "Scores are old", collapsible: true, actionsAlways: true }, slots });
    expect(stay.find(".plus-notice__body").exists()).toBe(false);
    expect(stay.get(".plus-notice__actions button").text()).toBe("Fix");
  });

  it("is a row, its buttons at the end of the line, while it is one text; a body under the line keeps them below", async () => {
    const row = (props: Record<string, unknown>, slots: Record<string, string>) => mount(Notice, { props, slots: { actions: "<button>Fix</button>", ...slots } }).classes().includes("plus-notice--row");
    expect(row({ title: "No copy outside this browser" }, {})).toBe(true);
    expect(row({}, { default: "Your saved teams are behind." })).toBe(true);
    expect(row({ title: "The file could not be read" }, { default: "<p>Nothing was changed.</p>" })).toBe(false);
    const more = mount(Notice, { props: { title: "Two buffs do not stack", collapsible: true, actionsAlways: true }, slots: { default: "<p>Details.</p>", actions: "<button>Fix</button>" } });
    expect(more.classes()).toContain("plus-notice--row");
    await more.get("[data-test-notice-toggle]").trigger("click");
    expect(more.classes()).not.toContain("plus-notice--row");
  });

  it("follows a page that holds the open state itself, and asks to be dismissed", async () => {
    const w = mount(Notice, { props: { title: "What's new", collapsible: true, open: true, dismissible: true, dismissLabel: "Hide What's new" }, slots: { default: "x" } });
    expect(w.find(".plus-notice__body").exists()).toBe(true);
    await w.get("[data-test-notice-dismiss]").trigger("click");
    expect(w.emitted("dismiss")).toHaveLength(1);
    expect(w.get("[data-test-notice-dismiss]").attributes("aria-label")).toBe("Hide What's new");
  });
});

describe("StatTile", () => {
  it("writes the label, the figure, its unit and the line under it", () => {
    const w = mount(StatTile, { props: { label: "Characters set up", value: "24", unit: "of 39", sub: "15 have no weapon yet", tone: "warn" }, global: { stubs } });
    expect(w.get(".plus-stat__label").text()).toBe("Characters set up");
    expect(w.get(".plus-stat__value").text()).toBe("24of 39");
    expect(w.get(".plus-stat__sub").text()).toBe("15 have no weapon yet");
    expect(w.classes()).toContain("plus-stat--warn");
    expect(w.findComponent(RouterLinkStub).exists()).toBe(false);
  });

  it("is one link named by its label when it leads somewhere, with the info button outside the link", () => {
    const w = mount(StatTile, { props: { label: "Teams you can field", value: 46, to: "/my-rankings" }, slots: { info: '<button class="i">i</button>' }, global: { stubs } });
    const link = w.getComponent(RouterLinkStub);
    expect(link.text()).toBe("Teams you can field");
    expect(link.props("to")).toBe("/my-rankings");
    // a figure that filters the open page is no "current page" to a screen reader
    expect(link.attributes("aria-current-value")).toBe("false");
    expect(link.find(".i").exists()).toBe(false);
    expect(w.find(".plus-stat__info .i").exists()).toBe(true);
  });
});

describe("InfoPop (in place: jsdom has no Popover API)", () => {
  const make = () =>
    mount(InfoPop, { props: { id: "score", label: "Build score" }, slots: { default: "<p>How close the substats are.</p>" }, attachTo: document.body });
  const flush = async (): Promise<void> => {
    await nextTick();
    await nextTick();
  };

  it("is a named button, and the explanation is not in the page until it is asked for", () => {
    const w = make();
    const button = w.get("[data-test-info-pop=score]");
    expect(button.attributes("aria-label")).toBe("Build score");
    expect(button.attributes("aria-expanded")).toBe("false");
    expect(w.find("[data-test-info-pop-panel]").exists()).toBe(false);
    expect(document.body.textContent).not.toContain("How close");
    w.unmount();
  });

  it("opens with the keyboard in the panel, and Escape closes it and gives the keyboard back to the button", async () => {
    const w = make();
    const button = w.get("[data-test-info-pop=score]");
    (button.element as HTMLElement).focus();
    await button.trigger("click");
    await flush();
    const panel = w.get("[data-test-info-pop-panel=score]");
    expect(button.attributes("aria-expanded")).toBe("true");
    expect(button.attributes("aria-controls")).toBe(panel.attributes("id"));
    expect(panel.attributes("aria-label")).toBe("Build score");
    expect(panel.text()).toContain("How close the substats are.");
    expect(document.activeElement).toBe(panel.element);
    expect(w.emitted("open")).toHaveLength(1);
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    await flush();
    expect(w.find("[data-test-info-pop-panel]").exists()).toBe(false);
    expect(document.activeElement).toBe(button.element);
    expect(w.emitted("close")).toHaveLength(1);
    w.unmount();
  });

  it("closes on a click elsewhere without taking the keyboard, on its own close button, and on a second press", async () => {
    const outside = document.createElement("button");
    document.body.appendChild(outside);
    const w = make();
    const button = w.get("[data-test-info-pop=score]");
    await button.trigger("click");
    await flush();
    outside.focus();
    outside.click();
    await flush();
    expect(w.find("[data-test-info-pop-panel]").exists()).toBe(false);
    expect(document.activeElement).toBe(outside);

    await button.trigger("click");
    await flush();
    await w.get("[data-test-info-pop-close]").trigger("click");
    await flush();
    expect(w.find("[data-test-info-pop-panel]").exists()).toBe(false);

    await button.trigger("click");
    await flush();
    await button.trigger("click");
    await flush();
    expect(w.find("[data-test-info-pop-panel]").exists()).toBe(false);
    expect(w.emitted("close")).toHaveLength(3);
    w.unmount();
    outside.remove();
  });

  it("a click inside the panel leaves it open, and it removes its listeners with the page", async () => {
    const w = make();
    await w.get("[data-test-info-pop=score]").trigger("click");
    await flush();
    await w.get(".plus-info__body").trigger("click");
    await flush();
    expect(w.find("[data-test-info-pop-panel]").exists()).toBe(true);
    w.unmount();
    expect(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }))).not.toThrow();
  });

  it("takes a word as its trigger, which then names the button itself", () => {
    const w = mount(InfoPop, { props: { id: "cost", label: "Team Cost" }, slots: { trigger: "S2R1", default: "x" } });
    const button = w.get("[data-test-info-pop=cost]");
    expect(button.text()).toBe("S2R1");
    expect(button.attributes("aria-label")).toBeUndefined();
    expect(button.classes()).toContain("plus-info__btn--text");
  });
});

describe("PlusPageHeader's icon", () => {
  const at = async (path: string) => {
    const router = createRouter({ history: createMemoryHistory(), routes: [{ path: "/:all(.*)*", component: { template: "<i/>" } }] });
    await router.push(path);
    return mount(PlusPageHeader, { props: { title: "A page" }, global: { plugins: [router] } });
  };

  it("is the page's own from the registry, also on an address below it", async () => {
    const energy = PLUS_PAGES.find((p) => p.path === "/energy")!;
    expect((await at("/energy")).get(".plus-head__icon path").attributes("d")).toBe(energy.icon);
    const kit = PLUS_PAGES.find((p) => p.path === "/kit")!;
    expect((await at("/kit/aemeath")).get(".plus-head__icon path").attributes("d")).toBe(kit.icon);
  });

  it("is left out where the address is no plus page, and without a router", async () => {
    expect((await at("/kitchen")).find(".plus-head__icon").exists()).toBe(false);
    expect(mount(PlusPageHeader, { props: { title: "A page" } }).find(".plus-head__icon").exists()).toBe(false);
  });
});

describe("RunStatus", () => {
  it("says how far the work is, and waits with the button", async () => {
    const w = mount(RunStatus, { props: { state: "working", busyVerb: "Scoring", done: 12, total: 26, again: "Score again" } });
    expect(w.get(".plus-status").text()).toBe("Scoring 12 of 26");
    expect(w.get("[data-test-run-again]").attributes("disabled")).toBeDefined();
    await w.get("[data-test-run-again]").trigger("click");
    expect(w.emitted("again")).toBeUndefined();
  });

  it("offers a stop instead when the page can stop", async () => {
    const w = mount(RunStatus, { props: { state: "working", again: "Score again", stop: "Stop" } });
    expect(w.find("[data-test-run-again]").exists()).toBe(false);
    await w.get("[data-test-run-stop]").trigger("click");
    expect(w.emitted("stop")).toHaveLength(1);
  });

  it("says when the figures were worked out, and runs again", async () => {
    const w = mount(RunStatus, { props: { state: "fresh", verb: "Scored", at: Date.now() - 4 * 60_000, again: "Score again" } });
    expect(w.get(".plus-status").text()).toBe("Scored 4 min ago");
    await w.get("[data-test-run-again]").trigger("click");
    expect(w.emitted("again")).toHaveLength(1);
  });

  it("makes the button stand out once the account moved, and says nothing while there is nothing to say", async () => {
    const w = mount(RunStatus, { props: { state: "changed", again: "Score again" } });
    expect(w.get(".plus-status").text()).toBe("Your account changed");
    expect(w.get("[data-test-run-again]").classes()).toContain("plus-run__btn--due");
    await w.setProps({ state: "idle" });
    expect(w.find(".plus-status").exists()).toBe(false);
  });

  it("passes a page's own test hooks to the chip and the button", () => {
    const w = mount(RunStatus, { props: { state: "fresh", again: "Again", stateAttrs: { "data-test-x-state": "" }, againAttrs: { "data-test-x-run": "" } } });
    expect(w.find("[data-test-x-state]").exists()).toBe(true);
    expect(w.find("button[data-test-x-run]").exists()).toBe(true);
  });
});

describe("ProgressCard", () => {
  it("counts, estimates and stops", async () => {
    const w = mount(ProgressCard, { props: { title: "Working out your teams", done: 248, total: 472, secondsLeft: 11, stop: "Stop" } });
    expect(w.get(".plus-progress__count").text()).toBe("248 of 472, about 10s left");
    const bar = w.get("[role=progressbar]");
    expect(bar.attributes("aria-valuenow")).toBe("248");
    expect(bar.attributes("aria-label")).toBe("Working out your teams");
    await w.get("[data-test-progress-stop]").trigger("click");
    expect(w.emitted("stop")).toHaveLength(1);
  });

  it("shows no count and no share before the size of the work is known", () => {
    const w = mount(ProgressCard, { props: { title: "Starting", done: 0, total: 0 } });
    expect(w.find(".plus-progress__count").exists()).toBe(false);
    expect(w.get("[role=progressbar]").attributes("aria-valuenow")).toBeUndefined();
  });
});

describe("FilterBar", () => {
  const groups = [
    { id: "from", label: "From", all: "all", options: [{ value: "all", label: "All" }, { value: "weapons", label: "Weapons" }, { value: "echoes", label: "Echoes" }] },
    { id: "raises", label: "Raises", all: "any", options: [{ value: "any", label: "All" }, { value: "crit", label: "Crit" }] },
  ];
  const make = (values: Record<string, string> = { from: "all", raises: "any" }, query = "") => mount(FilterBar, { props: { label: "Filter the buffs", groups, values, query } });

  it("chooses a chip, and pressed again goes back to no filter", async () => {
    const w = make();
    await w.findAll(".plus-chip")[1]!.trigger("click");
    expect(w.emitted("update:values")!.at(-1)).toEqual([{ from: "weapons", raises: "any" }]);
    await w.setProps({ values: { from: "weapons", raises: "any" } });
    expect(w.findAll(".plus-chip")[1]!.attributes("aria-pressed")).toBe("true");
    await w.findAll(".plus-chip")[1]!.trigger("click");
    expect(w.emitted("update:values")!.at(-1)).toEqual([{ from: "all", raises: "any" }]);
  });

  it("counts the filters that are on, and clears them with the search", async () => {
    const w = make({ from: "echoes", raises: "crit" }, "havoc");
    expect(w.get("[data-test-filter-count]").text()).toBe("2");
    await w.get("[data-test-filter-clear]").trigger("click");
    expect(w.emitted("update:values")!.at(-1)).toEqual([{ from: "all", raises: "any" }]);
    expect(w.emitted("update:query")!.at(-1)).toEqual([""]);
    expect(w.emitted("clear")).toHaveLength(1);
  });

  it("offers nothing to clear when nothing is filtered, and keeps the page's own keys", async () => {
    const w = make({ from: "all", raises: "any", other: "x" });
    expect(w.find("[data-test-filter-clear]").exists()).toBe(false);
    expect(w.find("[data-test-filter-count]").exists()).toBe(false);
    await w.findAll(".plus-chip")[2]!.trigger("click");
    expect(w.emitted("update:values")!.at(-1)).toEqual([{ from: "echoes", raises: "any", other: "x" }]);
  });

  it("puts the page's own first choice before the search", () => {
    const w = mount(FilterBar, { props: { label: "Filter your echoes", values: {}, query: "" }, slots: { lead: "<b>All</b>" } });
    expect([...w.get(".plus-filter__row").element.children].map((e) => e.className)).toEqual(["plus-filter__lead", "plus-filter__search"]);
    expect(make().find(".plus-filter__lead").exists()).toBe(false);
  });
});

describe("the small pieces", () => {
  it("StatTile draws a meter inside its bounds", () => {
    const w = mount(StatTile, { props: { label: "Echoes equipped", value: 300, unit: "of 267", meter: 1.2 }, global: { stubs } });
    expect(w.get(".plus-meter__fill").attributes("style")).toContain("width: 100%");
    expect(mount(StatTile, { props: { label: "A", value: 1 }, global: { stubs } }).find(".plus-meter").exists()).toBe(false);
    // nothing of the whole: an empty track, not the shortest bar (/today, Waveplates "Not set")
    const none = mount(StatTile, { props: { label: "A", value: "Not set", meter: 0 }, global: { stubs } });
    expect(none.find(".plus-meter").exists()).toBe(true);
    expect(none.find(".plus-meter__fill").exists()).toBe(false);
  });

  it("SectionHead names its level and shows a count of 0", () => {
    const w = mount(SectionHead, { props: { title: "Your teams", count: 0, level: 3 } });
    expect(w.get("h3").text()).toBe("Your teams0");
  });

  it("TeamFaces is one picture, named after its members", () => {
    const w = mount(TeamFaces, { props: { ids: ["Aemeath", "Mornye", "Lynae"] } });
    expect(w.attributes("role")).toBe("img");
    expect(w.attributes("aria-label")).toBe("Aemeath, Mornye, Lynae");
  });

  it("Fold keeps its words in the page while it is closed", () => {
    const w = mount(Fold, { props: { title: "How this is worked out" }, slots: { default: "the method" } });
    expect((w.element as HTMLDetailsElement).open).toBe(false);
    expect(w.text()).toContain("the method");
  });

  it("NextLinks takes the page's icon from the registry, whatever follows the address", () => {
    const icon = PLUS_PAGES.find((p) => p.path === "/build-team")!.icon;
    const w = mount(NextLinks, { props: { links: [{ title: "Re-gear", to: "/build-team?only=x" }, { title: "Elsewhere", to: "/teams" }] }, global: { stubs } });
    expect(w.findAll(".plus-next__icon")).toHaveLength(1);
    expect(w.get(".plus-next__icon path").attributes("d")).toBe(icon);
    expect(mount(NextLinks, { props: { links: [] }, global: { stubs } }).find("nav").exists()).toBe(false);
  });
});

describe("WorkFailed", () => {
  it("says what failed in the page's words, offers it again, and keeps the raw message behind Details", async () => {
    const w = mount(WorkFailed, { props: { what: "The energy check", error: new Error("The rankings engine worker failed: boom"), againAttrs: { "data-test-energy-retry-all": "" } } });
    expect(w.get(".plus-notice__title").text()).toBe("The energy check could not run.");
    expect(w.get(".plus-notice__line").text()).not.toContain("worker");
    expect((w.get("details").element as HTMLDetailsElement).open).toBe(false);
    expect(w.get("details").text()).toContain("boom");
    await w.get("[data-test-energy-retry-all]").trigger("click");
    expect(w.emitted("again")).toHaveLength(1);
  });

  it("offers a reload when a file of the site did not arrive", () => {
    const w = mount(WorkFailed, { props: { what: "The plan", error: "Failed to fetch dynamically imported module: /assets/x.js" } });
    expect(w.find("[data-test-work-failed-reload]").exists()).toBe(true);
    expect(w.find("[data-test-work-failed-again]").exists()).toBe(false);
  });
});
