import { mount, RouterLinkStub } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import { nextTick } from "vue";
import { RESTORE_BACKUP, RESTORE_BACKUP_TO } from "../display/terms";
import EmptyState, { ACCOUNT_WAYS } from "./EmptyState.vue";
import InfoPop from "./InfoPop.vue";
import Notice from "./Notice.vue";
import PageGroupTabs from "./PageGroupTabs.vue";
import PlusPageHeader from "./PlusPageHeader.vue";
import SegControl from "./SegControl.vue";
import StatTile from "./StatTile.vue";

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
    expect(ACCOUNT_WAYS.map((x) => x.to)).toEqual(["/inventory", "/", RESTORE_BACKUP_TO]);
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
