// @vitest-environment jsdom
// Tier list or Roster value left and opened again while the files are on their way, and the first of the two starts
// fails (batch 31): its message had nobody to take it down and stayed over the page the second start then showed.
import { expect, it, vi } from "vitest";
import type { Router } from "vue-router";

const asked: Array<(err: Error) => void> = [];
vi.mock("../rankings/pageImports", () => ({
  importForPage: () => new Promise((_resolve, reject) => asked.push(reject)),
  takeOffPage: (el: HTMLElement) => el.remove(),
}));

it("only the newest start of a page says that it failed", async () => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.spyOn(console, "error").mockImplementation(() => {});
  const { mountRileyPage, rileyFailed, rileyRun, unmountRileyPage } = await import("./controller");
  const host = document.body.appendChild(document.createElement("div"));
  const router = { currentRoute: { value: { hash: "", query: {} } } } as unknown as Router;
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

  void mountRileyPage("value", host, router, null);
  unmountRileyPage("value");
  void mountRileyPage("value", host, router, null);
  asked[0](new Error("the first start's file refused"));
  await settle();
  expect(rileyFailed.value).toBeNull();
  expect(rileyRun.value.state).not.toBe("failed");

  asked[1](new Error("the second start's file refused"));
  await settle();
  expect((rileyFailed.value as Error).message).toContain("second start");
  expect(rileyRun.value.state).toBe("failed");
});
