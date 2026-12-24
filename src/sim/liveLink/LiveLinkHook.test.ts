// Wuthering Tools+: the switch and the words of the live line. Switched off, the calculator is what it was: the line's
// code is not fetched, nothing is drawn and wuwa_calc is not started.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { nextTick, shallowRef } from "vue";
import { useCharacterStore } from "../../stores/character";
import { setBeta } from "../beta/useBeta";
import LiveLinkHook from "./LiveLinkHook.vue";
import type { LiveLine } from "./useLiveLink";

const loaded = vi.hoisted(() => ({ count: 0 }));
const line = shallowRef<LiveLine | null>(null);
const undo = vi.fn();
vi.mock("./useLiveLink", () => {
  loaded.count++;
  return { useLiveLink: () => ({ line, canUndo: shallowRef(true), undo, hide: () => (line.value = null) }) };
});

const team = { id: "t", characterIds: ["Aemeath", "Mornye", "Lynae"] };
const answer = (more: Partial<Extract<LiveLine, { kind: "team" }>> = {}): LiveLine => ({ kind: "team", team, before: 363_552, now: 334_086, text: "", otherRotation: false, warning: "", busy: false, ...more });
const stubs = { RouterLink: { props: ["to"], template: "<a :href='to'><slot /></a>" }, TeamFaces: true };
const hook = () => mount(LiveLinkHook, { props: { character: "Aemeath" }, global: { stubs }, attachTo: document.body });

beforeEach(() => {
  setActivePinia(createPinia());
  line.value = null;
});

describe("the switch", () => {
  it("is off until it is turned on, and off nothing is loaded or drawn", async () => {
    line.value = answer();
    const page = hook();
    await vi.dynamicImportSettled();
    expect([loaded.count, page.element.nodeType]).toEqual([0, Node.COMMENT_NODE]);
    setBeta("liveLink", true);
    await vi.waitFor(() => expect(page.find("[data-test-live-team]").exists()).toBe(true), { timeout: 20_000 });
    setBeta("liveLink", false);
    await nextTick();
    expect(page.find("section").exists()).toBe(false);
    page.unmount();
  });
});

describe("the line", () => {
  const shown = async () => {
    setBeta("liveLink", true);
    const page = hook();
    await vi.waitFor(() => expect(page.find("section").exists()).toBe(true), { timeout: 20_000 });
    return page;
  };
  const text = (page: ReturnType<typeof hook>, id: string) => page.find(`[data-test-live-team-${id}]`).text();

  it("says the change, the figure now and the one before, tagged Beta, and opens the team", async () => {
    const page = await shown();
    expect(page.find("[data-test-live-team]").exists()).toBe(false);
    line.value = answer();
    await nextTick();
    expect([text(page, "change"), text(page, "now"), text(page, "before")]).toEqual(["−8.1%", "334,086", "363,552"]);
    expect(text(page, "said")).toBe("−8.1%: 334,086 DPS, was 363,552. Aemeath with Mornye + Lynae");
    expect(page.text()).toContain("Beta");
    expect(page.find("[data-test-live-team-open]").attributes("href")).toMatch(/^\/rotation#.*Aemeath/);
    page.unmount();
  });

  it("has a sentence and no percentage where wuwa_calc has no entry for the piece", async () => {
    const page = await shown();
    line.value = answer({ text: "wuwa_calc has no such set for Aemeath" });
    await nextTick();
    expect(text(page, "off")).toBe("wuwa_calc has no such set for Aemeath");
    expect(page.find("[data-test-live-team-change]").exists()).toBe(false);
    expect(page.text()).not.toMatch(/%|DPS/);
    page.unmount();
  });

  it("says no change where there is none, and another rotation where there is one", async () => {
    const page = await shown();
    line.value = answer({ now: 363_560, otherRotation: true });
    await nextTick();
    expect(text(page, "change")).toBe("No change");
    expect(text(page, "warning")).toBe("Another rotation is best now");
    page.unmount();
  });

  it("offers the resonator's tools; Escape closes them and the button has the focus again", async () => {
    useCharacterStore().$patch({ characters: { Aemeath: { weapon: "EverbrightPolestar" } } } as never);
    const page = await shown();
    line.value = answer();
    await nextTick();
    const more = page.find("[data-test-live-team-more]");
    await more.trigger("click");
    expect(page.findAll("[data-test-live-team-tool]").length).toBeGreaterThan(3);
    await page.find("[data-test-live-team-tool]").trigger("keydown", { key: "Escape" });
    await nextTick();
    expect(page.find("[data-test-live-team-menu]").exists()).toBe(false);
    expect(document.activeElement).toBe(more.element);
    page.unmount();
  });

  it("asks once for a team to be saved", async () => {
    const page = await shown();
    line.value = { kind: "note", note: "noTeam", team: null };
    await nextTick();
    expect(text(page, "note")).toBe("Save a team with Aemeath to see its damage move here.");
    page.unmount();
  });
});
