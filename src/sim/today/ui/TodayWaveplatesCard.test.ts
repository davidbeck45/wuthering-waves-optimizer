// /today's Waveplates field (batch 31, second check): what was typed is kept when the page goes without a blur.
import { mount } from "@vue/test-utils";
import { describe, expect, it, vi } from "vitest";
import { ref } from "vue";
import { TODAY_KEY } from "../useToday";
import TodayWaveplatesCard from "./TodayWaveplatesCard.vue";

function card() {
  const setWaveplates = vi.fn();
  const model = { state: ref({ waveplates: null }), waveplates: ref(null), now: ref(0), nowSec: ref(0), timeMode: ref("local"), offsetHours: ref(8), setWaveplates };
  const view = mount(TodayWaveplatesCard, { global: { provide: { [TODAY_KEY as symbol]: model } } });
  return { view, setWaveplates, input: view.find("[data-test-today-wp-input]") };
}

describe("the Waveplates field", () => {
  it("keeps a count that was typed and left with a reload or a closed tab", async () => {
    const { view, setWaveplates, input } = card();
    await input.trigger("focus");
    await input.setValue("77");
    window.dispatchEvent(new Event("pagehide"));
    expect(setWaveplates).toHaveBeenCalledWith(77);
    view.unmount();
  });

  it("writes nothing when nobody was typing", () => {
    const { view, setWaveplates } = card();
    window.dispatchEvent(new Event("pagehide"));
    expect(setWaveplates).not.toHaveBeenCalled();
    view.unmount();
  });
});
