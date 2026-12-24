import { afterEach, describe, expect, it, vi } from "vitest";
import { flushPromises, mount } from "@vue/test-utils";
import { defineComponent, h } from "vue";
import { useToast } from "../../composables/useToast";

const sheet = vi.hoisted(() => ({ there: false, opened: 0 }));
vi.mock("../perf/pageLoad", async (original) => {
  const real = await original<typeof import("../perf/pageLoad")>();
  const Sheet = defineComponent({
    setup(_, { expose }) {
      expose({ open: () => Promise.resolve(void sheet.opened++) });
      return () => h("dialog");
    },
  });
  // the sheet's own file, here or not at the time of the press
  return { ...real, shellPanel: (_: unknown, onFail: (times: number) => void) => real.shellPanel(() => (sheet.there ? Promise.resolve(Sheet) : Promise.reject(new TypeError("Failed to fetch"))), onFail) };
});

describe("Share my roster", () => {
  afterEach(() => (useToast().toasts.value = []));

  it("says that its card could not load, and the next press opens it once: it did nothing until the page was loaded again", async () => {
    const { default: Button } = await import("./RosterShareButton.vue");
    const w = mount(Button, { global: { config: { errorHandler: () => {}, warnHandler: () => {} } } });
    await w.get("button").trigger("click");
    await flushPromises();
    expect(useToast().toasts.value.map((t) => t.message)).toEqual(["The roster card could not load. Check your connection, then open it again."]);
    sheet.there = true;
    await w.get("button").trigger("click");
    await flushPromises();
    expect(sheet.opened).toBe(1);
    await w.get("button").trigger("click");
    await flushPromises();
    expect(sheet.opened).toBe(2);
  });
});
