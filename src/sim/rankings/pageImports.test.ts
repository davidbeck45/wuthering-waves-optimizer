// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { importForPage, takeOffPage } from "./pageImports";

const page = (name: string): HTMLElement => {
  const root = document.createElement("div");
  root.innerHTML = `<div id="app" data-of="${name}"></div>`;
  return root;
};
const appOf = (): string | undefined => document.getElementById("app")?.dataset.of;
/** An import that ends when told to, and says which `#app` it finds then (what Riley's modules do when they run). */
function slow() {
  let end!: () => void;
  const until = new Promise<void>((r) => { end = r; });
  return { end, load: async () => { await until; return appOf(); } };
}
const turn = () => new Promise((r) => setTimeout(r));

describe("Riley's page modules are imported while their page stands in the document", () => {
  let host: HTMLElement;
  beforeEach(() => {
    document.body.innerHTML = "<div id='host'></div>";
    host = document.getElementById("host")!;
  });

  it("a page left before its modules have arrived still finds its own elements, then leaves the document", async () => {
    const root = page("rankings"), it = slow();
    host.append(root);
    const done = importForPage(root, it.load);
    await turn();
    takeOffPage(root);
    expect(host.contains(root)).toBe(false);
    expect(root.isConnected).toBe(true);
    expect(root.closest("[hidden]")).not.toBeNull();
    it.end();
    expect(await done).toBe("rankings");
    expect(root.isConnected).toBe(false);
    expect(document.querySelector("[data-wt-page-shelf]")).toBeNull();
  });

  it("two of these pages one after the other each find their own", async () => {
    const a = page("roster-value"), b = page("rankings"), first = slow(), second = slow();
    host.append(a);
    const doneA = importForPage(a, first.load);
    await turn();
    takeOffPage(a);
    host.append(b);
    const doneB = importForPage(b, second.load);
    second.end();
    await turn();
    first.end();
    expect(await doneA).toBe("roster-value");
    expect(await doneB).toBe("rankings");
    expect(a.isConnected).toBe(false);
    expect(host.contains(b)).toBe(true);
  });

  it("a page opened again meanwhile keeps its place on the screen", async () => {
    const root = page("rankings"), it = slow();
    host.append(root);
    const done = importForPage(root, it.load);
    await turn();
    takeOffPage(root);
    host.append(root);
    it.end();
    expect(await done).toBe("rankings");
    expect(host.contains(root)).toBe(true);
  });

  it("a page left while it waits for its turn is found when the turn comes", async () => {
    const a = page("tier-list"), b = page("roster-value"), first = slow(), second = slow();
    host.append(a);
    const doneA = importForPage(a, first.load);
    await turn();
    takeOffPage(a);
    host.append(b);
    const doneB = importForPage(b, second.load);
    takeOffPage(b);
    expect(b.isConnected).toBe(false);
    first.end();
    await doneA;
    second.end();
    expect(await doneB).toBe("roster-value");
  });

  it("an import that fails says so, and the next page still loads", async () => {
    const a = page("tier-list"), b = page("rankings");
    host.append(a);
    await expect(importForPage(a, () => Promise.reject(new Error("offline")))).rejects.toThrow("offline");
    takeOffPage(a);
    expect(a.isConnected).toBe(false);
    host.append(b);
    expect(await importForPage(b, async () => appOf())).toBe("rankings");
  });
});
