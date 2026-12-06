// Wuthering Tools+ — WhatsNewDay: one release day's list, and the fold a long day gets (batch 21: one night's 22
// entries made the page nine screens long on a phone, the newest day being always open).
import { describe, expect, it } from "vitest";
import { mount } from "@vue/test-utils";
import WhatsNewDay from "./WhatsNewDay.vue";
import type { WhatsNewEntry } from "./entries";
import { DAY_SHOWN, dateLabel } from "./whatsNew";

const DATE = "2026-12-06";
const entries = (n: number): WhatsNewEntry[] =>
  Array.from({ length: n }, (_, i) => ({ id: `e${i + 1}`, date: DATE, title: `Thing ${i + 1}`, text: "what it does", where: "Tools+ menu", link: "/account", tag: "better" as const }));
const day = (n: number, opts: { fold?: boolean; fresh?: string[] } = {}) =>
  mount(WhatsNewDay, {
    props: { group: { date: DATE, label: dateLabel(DATE), entries: entries(n) }, fresh: new Set(opts.fresh ?? []), linkOf: (l: string) => l, fold: opts.fold },
    global: { stubs: { RouterLink: { props: ["to"], template: '<a :href="to"><slot /></a>' } } },
  });
const ids = (els: { attributes: (name: string) => string | undefined }[]) => els.map((el) => el.attributes("data-test-whats-new-entry"));

describe("WhatsNewDay", () => {
  it("a day of a few things is one open list, with the day's count", () => {
    const w = day(11, { fold: true });
    expect(w.find("[data-test-whats-new-more]").exists()).toBe(false);
    expect(w.findAll("[data-test-whats-new-entry]")).toHaveLength(11);
    expect(w.find("h2").text()).toContain("11 things");
  });

  it("a long day shows its first things and keeps the rest, in order, under one closed line that says how many", () => {
    const w = day(23, { fold: true });
    const more = w.find("details[data-test-whats-new-more]");
    expect(more.exists()).toBe(true);
    expect((more.element as HTMLDetailsElement).open, "shut until asked").toBe(false);
    expect(more.find("summary").text()).toBe(`${23 - DAY_SHOWN} more from this day`);
    expect(ids(more.findAll("[data-test-whats-new-entry]"))).toEqual(entries(23).slice(DAY_SHOWN).map((e) => e.id));
    const all = ids(w.findAll("[data-test-whats-new-entry]"));
    expect(all, "every thing is on the page once, in the file's order").toEqual(entries(23).map((e) => e.id));
    expect(w.find("h2").text(), "the heading counts the whole day").toContain("23 things");
    // a folded thing is whole: its text, where it is and its Open link
    const last = more.findAll("[data-test-whats-new-entry]").at(-1)!;
    expect(last.find("[data-test-whats-new-where]").text()).toContain("Tools+ menu");
    expect(last.find("[data-test-whats-new-open]").attributes("href")).toBe("/account");
  });

  it("says on the line how many of the folded things are new on this visit", () => {
    const w = day(23, { fold: true, fresh: ["e1", "e9", "e23"] });
    expect(w.find("[data-test-whats-new-more-fresh]").text()).toBe("2 new");
    expect(w.findAll("[data-test-whats-new-fresh]")).toHaveLength(3);
    expect(day(23, { fold: true, fresh: ["e1"] }).find("[data-test-whats-new-more-fresh]").exists()).toBe(false);
  });

  it("without the fold (a search's matches) a long day is listed whole", () => {
    const w = day(23);
    expect(w.find("[data-test-whats-new-more]").exists()).toBe(false);
    expect(w.findAll("[data-test-whats-new-entry]")).toHaveLength(23);
  });
});
