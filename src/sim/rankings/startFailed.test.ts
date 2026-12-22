// @vitest-environment jsdom
// Team rankings whose engine files do not arrive, and the start after that (batch 31). The old message stood over the
// next start's grey teams for as long as its files took, and a second failure wrote its text twice. In a browser the
// next start may not even get to ask: some keep a file that failed as failed until the page is reloaded (Chrome 138 does,
// Chrome 159 asks again), so what the page shows meanwhile is tested here, with the imports in the test's hand.
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Router } from "vue-router";

/** The imports asked for so far, oldest first: each ends when the test says so. */
const asked: Array<(err: Error) => void> = [];
vi.mock("./pageImports", () => ({
  importForPage: () => new Promise((_resolve, reject) => asked.push(reject)),
  takeOffPage: (el: HTMLElement) => el.remove(),
}));

const router = { currentRoute: { value: { hash: "", query: {}, path: "/rankings" } } } as unknown as Router;
const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
const refused = (n: number) => Object.assign(new Error(`file ${n} refused`), { stack: `file ${n} refused` });

describe("Team rankings whose files do not arrive", () => {
  beforeAll(() => {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal("ResizeObserver", class { observe() {} disconnect() {} });
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  beforeEach(() => {
    asked.length = 0;
    document.body.innerHTML = "";
    vi.resetModules();
  });

  async function page() {
    const { mountRankings, unmountRankings, rankingsRun } = await import("./controller");
    const host = document.body.appendChild(document.createElement("div"));
    const said = () => {
      const message = host.querySelector<HTMLElement>(".loading-error")!;
      return message.hidden ? "" : message.textContent;
    };
    const grey = () => host.querySelector(".skittle-root")!.classList.contains("wt-first-load");
    return { open: () => void mountRankings(host, router), leave: unmountRankings, said, grey, run: rankingsRun };
  }

  it("shows its grey teams again on the next start, without the old message, and says a second failure once", async () => {
    const { open, leave, said, grey, run } = await page();
    open();
    expect(grey()).toBe(true);
    asked[0](refused(1));
    await settle();
    expect([said(), grey(), run.value.failed]).toEqual(["file 1 refused", false, true]);

    leave();
    open();
    expect([said(), grey(), run.value.busy]).toEqual(["", true, true]);
    asked[1](refused(2));
    await settle();
    expect([said(), grey()]).toEqual(["file 2 refused", false]);
  });

  it("left and opened again while its files are on their way: the old start's failure does not cover the new one", async () => {
    const { open, leave, said, grey, run } = await page();
    open();
    leave();
    open();
    asked[0](refused(1));
    await settle();
    expect([said(), grey(), run.value.busy]).toEqual(["", true, true]);
    asked[1](refused(2));
    await settle();
    expect([said(), grey(), run.value.failed]).toEqual(["file 2 refused", false, true]);
  });
});
