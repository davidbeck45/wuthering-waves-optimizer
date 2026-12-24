// Wuthering Tools+: the beta features' list and their switches (betaFeatures.ts, useBeta.ts, PlusBetaLabs.vue).
import { mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it } from "vitest";
import { useSettingsStore } from "../../stores/settings";
import { RECOMMENDED_TEAMS_LAB } from "../../utils/labs";
import { PLUS_PAGES } from "../shell/plusPages";
import { CORE_PAGES } from "../shell/paletteItems";
import { BETA_FEATURES, betaKey, type BetaFeature } from "./betaFeatures";
import PlusBetaLabs from "./PlusBetaLabs.vue";
import { betaPaused, isBetaOn, setBeta, useBeta } from "./useBeta";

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
