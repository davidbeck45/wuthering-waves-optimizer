// Wuthering Tools+ — the season card /endgame and /wastes share: dates on the player's server clock, the hooks' names.
import { createApp, h, nextTick, ref } from "vue";
import { describe, expect, it } from "vitest";
import SeasonCard from "./SeasonCard.vue";

const start = Date.UTC(2026, 11, 6, 20); // Dec 7, 04:00 at UTC+8
const end = start + 28 * 86_400_000;

function mount(props: Record<string, unknown>) {
  const el = document.createElement("div");
  const region = ref("asia");
  const app = createApp({ render: () => h(SeasonCard, { mode: "Tower of Adversity", hooks: "toa", now: end - 90 * 60_000, region: region.value as never, "onUpdate:region": (r: string) => (region.value = r), ...props }) });
  app.mount(el);
  return { el, region, text: (part: string) => el.querySelector(`[data-test-toa-${part}]`)?.textContent?.trim() ?? null };
}

describe("SeasonCard", () => {
  it("says the season, what is left and its days on the server's clock", async () => {
    const m = mount({ name: "Season 43", startsAt: start, endsAt: end });
    expect(m.text("season-badge")).toBe("Season 43");
    expect(m.text("countdown")).toBe("1h 30m");
    expect(m.text("dates")).toBe("Dec 7 – Jan 4, 4:00 AM server time");
    const select = m.el.querySelector<HTMLSelectElement>("[data-test-toa-region]")!;
    select.value = "america";
    select.dispatchEvent(new Event("change"));
    await nextTick();
    expect(m.region.value).toBe("america");
  });
  it("counts nothing down once the season is over, and says when none runs", () => {
    const over = mount({ name: "Season 43", startsAt: start, endsAt: end, ended: true });
    expect(over.text("countdown")).toBeNull();
    expect(over.el.textContent).toContain("ended");
    expect(mount({}).text("no-reset")).toBe("No season is running");
    expect(mount({ waiting: true }).text("no-reset")).toBeNull();
  });
});
