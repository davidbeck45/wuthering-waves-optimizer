// @vitest-environment jsdom
// Tier list and Roster value whose engine files do not arrive (the network gone, a tab older than the site): they said
// "Working out teams" for good. The page says it failed, and a second try gets a clean start.
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Router } from "vue-router";

vi.mock("@skittle/solve/solver", () => {
  throw new Error("Failed to fetch dynamically imported module: solver.js");
});

describe("a page of Riley's whose files do not arrive", () => {
  beforeAll(() => {
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("says it failed instead of working for ever, and trying again leaves one loading box", async () => {
    const { mountRileyPage, rileyFailed, rileyRun, unmountRileyPage } = await import("./controller");
    const host = document.body.appendChild(document.createElement("div"));
    const router = { currentRoute: { value: { hash: "", query: {} } } } as unknown as Router;
    await mountRileyPage("value", host, router, null);
    expect(rileyRun.value.state).toBe("failed");
    expect(rileyFailed.value).toBeTruthy();
    await mountRileyPage("value", host, router, null);
    expect(rileyRun.value.state).toBe("failed");
    expect(host.querySelectorAll("#loading").length).toBe(1);
    unmountRileyPage("value");
    host.remove();
  }, 30_000);
});
