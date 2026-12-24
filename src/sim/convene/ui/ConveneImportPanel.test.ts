// Wuthering Tools+ — the import panel's phone steps and its Paste button (batch 36, P4).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { createPinia, setActivePinia } from "pinia";
import { setBeta } from "../../beta/useBeta";
import ConveneImportPanel from "./ConveneImportPanel.vue";

const LINK =
  "https://aki-gm-resources-oversea.aki-game.net/aki/gacha/index.html#/record?svr_id=76402e5b20be2c39f095a152090afddc&player_id=500123456&lang=en&gacha_id=100001&gacha_type=1&svr_area=global&record_id=a1b2c3d4e5f60718293a4b5c6d7e8f90&resources_id=917dfa695d6c6634ee4e972bb9168f6a";
/** what "Select all" on the game's error page gives: words around the address */
const COPIED = `Webpage not available\nThe webpage at ${LINK} could not be loaded because:\nnet::ERR_INTERNET_DISCONNECTED`;

const clipboard = (readText?: () => Promise<string>): void => {
  Object.defineProperty(navigator, "clipboard", { configurable: true, value: readText ? { readText } : undefined });
};
const field = (w: ReturnType<typeof open>): string => w.get<HTMLInputElement>("[data-test-convene-link]").element.value;
const RouterLink = { props: ["to"], template: "<a :href='to'><slot /></a>" };
const open = () => mount(ConveneImportPanel, { props: { hasHistory: false }, global: { stubs: { RouterLink } } });

describe("the import panel on a phone", () => {
  beforeEach(() => {
    localStorage.clear();
    setActivePinia(createPinia());
  });
  afterEach(() => {
    clipboard();
    vi.unstubAllGlobals();
  });

  it("offers the steps nobody here has tried only behind their switch, and says where it is", async () => {
    const w = open();
    for (const [platform, device] of [["phone", "an Android phone"], ["console", "a PlayStation and an Xbox"]]) {
      await w.get(`[data-test-convene-platform='${platform}']`).trigger("click");
      expect(w.get(`[data-test-convene-steps='${platform}']`).text()).toContain(`steps for ${device} that we have not tried ourselves`);
      expect(w.get("[data-test-convene-untried]").attributes("href")).toBe("/settings?section=labs#beta-phonePulls");
      expect(w.text()).not.toMatch(/airplane|Page Information/);
    }
  });

  it("shows the steps for Android only, with the word that we have not tried them", async () => {
    setBeta("phonePulls", true);
    const w = open();
    await w.get("[data-test-convene-platform='phone']").trigger("click");
    expect(w.findAll("[data-test-convene-steps='android'] li")).toHaveLength(6);
    expect(w.text()).toContain("not tried by us");
    await w.get("[data-test-convene-phone='iphone']").trigger("click");
    expect(w.find("[data-test-convene-steps='android']").exists()).toBe(false);
    expect(w.get("[data-test-convene-steps='iphone']").text()).not.toContain("airplane");
    await w.get("[data-test-convene-platform='console']").trigger("click");
    expect(w.get("[data-test-convene-steps='console']").text()).toContain("Page Information");
  });

  it("has no Paste button where the browser cannot read the clipboard", () => {
    expect(open().find("[data-test-convene-paste]").exists()).toBe(false);
  });

  it("Paste takes the copied text with words around the link, Import sends only its ids to Kuro, and the field is empty again", async () => {
    clipboard(async () => COPIED);
    const asked = vi.fn(async () => new Response(JSON.stringify({ code: 0, message: "success", data: [] })));
    vi.stubGlobal("fetch", asked);
    const w = open();
    await w.get("[data-test-convene-paste]").trigger("click");
    await flushPromises();
    expect(field(w)).toContain("record_id=a1b2");
    expect(asked).not.toHaveBeenCalled();
    await w.get("[data-test-convene-import-link]").trigger("click");
    await vi.waitFor(() => expect(asked).toHaveBeenCalled());
    await vi.waitFor(() => expect(field(w)).toBe(""), { timeout: 15000 }); // Kuro is asked pool by pool
    expect(JSON.stringify(localStorage)).not.toContain("a1b2c3d4e5f6");
    w.unmount();
  }, 20000);

  it("anything else that was copied stays out of the field", async () => {
    clipboard(async () => "my bank password");
    const w = open();
    await w.get("[data-test-convene-paste]").trigger("click");
    await flushPromises();
    expect(field(w)).toBe("");
    expect(w.get("[data-test-convene-import-message]").text()).toContain("There is no Convene link in what you copied.");
    expect(w.html()).not.toContain("my bank password");
  });

  it("says what to do when the browser refuses", async () => {
    clipboard(async () => {
      throw new DOMException("denied", "NotAllowedError");
    });
    const w = open();
    await w.get("[data-test-convene-paste]").trigger("click");
    await flushPromises();
    expect(w.get("[data-test-convene-import-message]").text()).toContain("Paste it into the field yourself.");
  });
});
