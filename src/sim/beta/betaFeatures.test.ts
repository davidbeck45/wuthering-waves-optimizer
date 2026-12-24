// Wuthering Tools+: the beta features' list and their switches (betaFeatures.ts, useBeta.ts, PlusBetaLabs.vue).
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useSettingsStore } from "../../stores/settings";
import { RECOMMENDED_TEAMS_LAB } from "../../utils/labs";
import { PLUS_PAGES } from "../shell/plusPages";
import { CORE_PAGES } from "../shell/paletteItems";
import { BETA_FEATURES, betaKey, type BetaFeature } from "./betaFeatures";
import PlusBetaLabs from "./PlusBetaLabs.vue";
import { testerFacts, testerNote } from "./testerNote";
import { asksForOff, betaPaused, isBetaOn, isBetaStillOn, setBeta, useBeta } from "./useBeta";

const features: readonly BetaFeature[] = BETA_FEATURES;
const stubs = { RouterLink: { props: ["to"], template: "<a :href='to'><slot /></a>" } };

beforeEach(() => {
  setActivePinia(createPinia());
  betaPaused.value = false;
});

describe("the list", () => {
  it("has one row per id, none of them a key of Ryan's Labs", () => {
    const ids = features.map((f) => f.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.map(betaKey)).not.toContain(RECOMMENDED_TEAMS_LAB);
    expect(ids.map(betaKey).every((k) => k.startsWith("plus:"))).toBe(true);
  });
  it("says what each one does, where to try it, and by when it is decided", () => {
    const pages = [...PLUS_PAGES, ...CORE_PAGES].map((p) => p.path);
    for (const f of features) {
      expect(f.title && f.details && f.toLabel, f.id).toBeTruthy();
      expect(pages, `${f.id}: ${f.to}`).toContain(f.to.split(/[?#]/)[0]);
      expect(Date.parse(f.until), f.id).toBeGreaterThan(Date.parse(f.since));
      expect(`${f.title} ${f.details} ${f.gaps ?? ""}`, f.id).not.toMatch(/—|\b(commit|engine run|submodule|cache)\b/i);
    }
  });
});

describe("the switches", () => {
  it("are all off for someone who never touched them, also with other labs on", () => {
    useSettingsStore().upsertLab({ [RECOMMENDED_TEAMS_LAB]: { isEnabled: true } });
    expect(BETA_FEATURES.filter((f) => isBetaOn(f.id))).toEqual([]);
  });
  it("turn one feature on and off again, and the page follows without a reload", () => {
    const [first, second] = BETA_FEATURES;
    const on = useBeta(first.id);
    setBeta(first.id, true);
    expect(on.value).toBe(true);
    expect(isBetaOn(second.id)).toBe(false);
    setBeta(first.id, false);
    expect(on.value).toBe(false);
  });
  it("are all off for a visit with ?beta=off, and are as they were afterwards", () => {
    const { id } = BETA_FEATURES[0];
    setBeta(id, true);
    betaPaused.value = true;
    expect(isBetaOn(id)).toBe(false);
    betaPaused.value = false;
    expect(isBetaOn(id)).toBe(true);
  });
  it("?beta=off is read off the address the page was loaded with, not the one two links later", () => {
    const loadedAs = (name?: string): void => void vi.spyOn(performance, "getEntriesByType").mockReturnValue((name ? [{ name }] : []) as never);
    loadedAs("https://site.test/kit?beta=off");
    window.history.replaceState(null, "", "/teams");
    expect(asksForOff()).toBe(true);
    loadedAs("https://site.test/teams"); // loaded again without it
    expect(asksForOff()).toBe(false);
    loadedAs(); // a browser that does not say: the address bar
    expect(asksForOff()).toBe(false);
    window.history.replaceState(null, "", "/teams?beta=off");
    expect(asksForOff()).toBe(true);
    window.history.replaceState(null, "", "/");
    vi.restoreAllMocks();
  });
  it("follow another tab, so that this one's next stored setting does not turn a switch back on", () => {
    const { id } = BETA_FEATURES[0];
    const other = (isEnabled: boolean): string => JSON.stringify({ labs: { [betaKey(id)]: { isEnabled } }, config: { theme: "nord" } });
    const theme = useSettingsStore().config?.theme;
    setBeta(id, true);
    const write = vi.spyOn(Storage.prototype, "setItem");
    window.dispatchEvent(new StorageEvent("storage", { key: "settings", newValue: other(false) }));
    expect(useSettingsStore().labs).toMatchObject({ [betaKey(id)]: { isEnabled: false } });
    expect(isBetaOn(id)).toBe(false);
    window.dispatchEvent(new StorageEvent("storage", { key: "settings", newValue: other(true) }));
    expect(isBetaOn(id)).toBe(true);
    // the switches only, and nothing is written back
    for (const newValue of [null, "{", "3"]) window.dispatchEvent(new StorageEvent("storage", { key: "settings", newValue }));
    expect(isBetaOn(id)).toBe(true);
    expect(useSettingsStore().config?.theme).toBe(theme);
    expect(write).not.toHaveBeenCalled();
    vi.restoreAllMocks();
  });
  it("stay on when a tab of the site from before them stores the settings, and go back into what it stored", () => {
    const [first, second] = BETA_FEATURES;
    setBeta(first.id, true);
    // a theme pressed there; its record has Ryan's lab and no beta switch
    const older = { labs: { [RECOMMENDED_TEAMS_LAB]: { isEnabled: true } }, config: { theme: "nord" } };
    localStorage.setItem("settings", JSON.stringify(older));
    window.dispatchEvent(new StorageEvent("storage", { key: "settings", newValue: JSON.stringify(older) }));
    expect(isBetaOn(first.id)).toBe(true);
    expect(JSON.parse(localStorage.getItem("settings")!)).toEqual({ ...older, labs: { ...older.labs, [betaKey(first.id)]: { isEnabled: true } } });
    localStorage.setItem("settings", JSON.stringify(older));
    expect(isBetaStillOn(first.id)).toBe(true);
    // one that is off is not written, and a switch turned off in a tab that knows it still goes off here
    expect(localStorage.getItem("settings")).not.toContain(betaKey(second.id));
    localStorage.setItem("settings", JSON.stringify({ ...older, labs: { [betaKey(first.id)]: { isEnabled: false } } }));
    expect(isBetaStillOn(first.id)).toBe(false);
    localStorage.clear();
  });
  it("stand in Settings, Labs with a name, and offer the page once they are on", async () => {
    const page = mount(PlusBetaLabs, { global: { stubs } });
    const { id, title } = BETA_FEATURES[0];
    const card = page.get(`[data-test-beta-card="${id}"]`);
    expect(card.get("label").text()).toBe(title);
    expect(card.find("[data-test-beta-try]").exists()).toBe(false);
    await card.get("input").setValue(true);
    expect(isBetaOn(id)).toBe(true);
    expect(card.find("[data-test-beta-try]").exists()).toBe(true);
    await card.get("input").setValue(false);
    expect(isBetaOn(id)).toBe(false);
  });
});

describe("the details for a report", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });
  it("name the version, what is on, the last page without its search, and the browser; nothing of the account", () => {
    const { id, title } = BETA_FEATURES[0];
    setBeta(id, true);
    localStorage.setItem("wtplus:palette:recent", JSON.stringify(["/settings", "/teams?team=my-own-team", "/account"]));
    localStorage.setItem("characters", JSON.stringify({ Aemeath: { note: "private" } }));
    const text = testerNote(testerFacts(useSettingsStore(), false));
    expect(text).toMatch(/^Version: .*\+[0-9a-f]{7}\+/m);
    expect(text).toContain(`Beta features on: ${title}\n`);
    expect(text).toContain("Page before Settings: /teams\n");
    expect(text).toContain(navigator.userAgent);
    expect(text).not.toMatch(/my-own-team|Aemeath|private/);
  });
  it("go on the clipboard, and stand on the page where that is refused", async () => {
    const page = mount(PlusBetaLabs, { global: { stubs } });
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { userAgent: "test", clipboard: { writeText } });
    await page.get("[data-test-beta-note]").trigger("click");
    expect(writeText.mock.calls[0][0]).toContain("Wuthering Tools+\nVersion:");
    expect(page.find("[data-test-beta-note-text]").exists()).toBe(false);
    writeText.mockRejectedValueOnce(new Error("denied"));
    await page.get("[data-test-beta-note]").trigger("click");
    await vi.waitFor(() => expect((page.get("[data-test-beta-note-text]").element as HTMLTextAreaElement).value).toContain("What I saw:"));
  });
});
