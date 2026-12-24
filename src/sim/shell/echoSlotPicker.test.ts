// Wuthering Tools+: Echo Lab's way to the slot an echo goes in. The page here answers the way Ryan's does.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { openEchoPicker } from "./echoSlotPicker";

let used = 0;
let filterOn = false;
/** the Echoes section with a Browse per slot; Browse opens the picker, whose list follows its search and a kept filter */
function calculator(): void {
  document.body.innerHTML = `<button data-test-echo-item-browse="3">Browse</button><dialog><button data-test-filter-panel-clear>Clear</button>
    <input data-test-workspace-echoes-browser-search /><div data-test-workspace-echoes-browser-list></div></dialog>`;
  const dialog = document.querySelector("dialog")!;
  const field = document.querySelector("input")!;
  const list = document.querySelector("[data-test-workspace-echoes-browser-list]")!;
  const draw = (): void => {
    list.innerHTML = filterOn || field.value !== "Mourning Aix" ? "" : `<div id="card"><button data-test-workspace-echoes-browser-use="e7">Use Echo</button></div>`;
    list.querySelector("button")?.addEventListener("click", () => used++);
  };
  document.querySelector("[data-test-echo-item-browse]")!.addEventListener("click", () => (dialog.open = true));
  document.querySelector("[data-test-filter-panel-clear]")!.addEventListener("click", () => {
    filterOn = false;
    field.value = "";
    draw();
  });
  field.addEventListener("input", draw);
}

describe("the picker of the slot an echo goes in", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("CSS", { escape: (s: string) => s }); // not in jsdom
    Element.prototype.scrollIntoView = vi.fn();
    document.body.innerHTML = "";
    used = 0;
    filterOn = false;
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("waits for the section, opens the slot's picker on the echo, and equips nothing", () => {
    openEchoPicker(3, "e7", "Mourning Aix");
    vi.advanceTimersByTime(2_000);
    calculator();
    vi.advanceTimersByTime(1_000);
    expect(document.querySelector("dialog")!.open).toBe(true);
    expect(document.activeElement).toBe(document.querySelector("[data-test-workspace-echoes-browser-use]"));
    expect(used).toBe(0);
    // done: a player who closes it is not sent back, and the next slot is not left with this echo's name in its search
    expect(document.querySelector("input")!.value).toBe("Mourning Aix");
    document.querySelector("dialog")!.open = false;
    document.querySelector("dialog")!.dispatchEvent(new Event("close"));
    expect(document.querySelector("input")!.value).toBe("");
    vi.advanceTimersByTime(20_000);
    expect(document.querySelector("dialog")!.open).toBe(false);
  });

  it("clears a filter kept from before only when it hides the echo", () => {
    filterOn = true;
    calculator();
    openEchoPicker(3, "e7", "Mourning Aix");
    vi.advanceTimersByTime(3_000);
    expect(filterOn).toBe(false);
    expect(document.querySelector("#card")).not.toBeNull();
  });

  it("an echo further down than the first page is found there, and the kept filter stays", () => {
    calculator();
    const list = document.querySelector("[data-test-workspace-echoes-browser-list]")!;
    const pages = document.createElement("div");
    list.before(pages);
    let page = 1;
    const draw = (): void => {
      pages.innerHTML = `<div class="join">${[1, 2, 3].map((n) => `<button ${n === page ? 'aria-current="page"' : ""}>${n}</button>`).join("")}<button ${page === 3 ? "disabled" : ""}>»</button></div>`;
      pages.querySelectorAll("button").forEach((b, i) => b.addEventListener("click", () => ((page = Math.min(3, i + 1)), draw())));
      list.innerHTML = page === 3 ? `<div id="card"><button data-test-workspace-echoes-browser-use="e7">Use Echo</button></div>` : "";
    };
    document.querySelector("input")!.addEventListener("input", draw);
    const clear = vi.fn();
    document.querySelector("[data-test-filter-panel-clear]")!.addEventListener("click", clear);
    openEchoPicker(3, "e7", "Mourning Aix");
    vi.advanceTimersByTime(3_000);
    expect(page).toBe(3);
    expect(document.activeElement).toBe(document.querySelector("[data-test-workspace-echoes-browser-use]"));
    expect(clear).not.toHaveBeenCalled();
  });

  it("the player's own hand ends it", () => {
    openEchoPicker(3, "e7", "Mourning Aix");
    window.dispatchEvent(new Event("pointerdown"));
    calculator();
    vi.advanceTimersByTime(5_000);
    expect(document.querySelector("dialog")!.open).toBe(false);
  });
});
