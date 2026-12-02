import { afterEach, describe, expect, it } from "vitest";
import { guardRadioTabs, isAppRadioTabArrow } from "./radioTabs";

/** His page/tabs.ts listener, as it is: on the window, after ours, cancelling an arrow on any tab. */
function hisListener(e: KeyboardEvent): void {
  const tab = (e.target as Element | null)?.closest?.('[role="tab"]');
  if (tab?.closest('[role="tablist"]') && ["ArrowRight", "ArrowLeft", "Home", "End"].includes(e.key)) e.preventDefault();
}

function press(target: Element, key: string): KeyboardEvent {
  const e = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
  target.dispatchEvent(e);
  return e;
}

afterEach(() => { document.body.innerHTML = ""; });

describe("guardRadioTabs: Riley's window-wide tab keys leave the app's radio tabs alone", () => {
  it("keeps an arrow's default on an app radio tab, and still lets his tabs and button tabs have theirs", () => {
    guardRadioTabs();
    window.addEventListener("keydown", hisListener);
    document.body.innerHTML = `
      <div role="tablist" id="app"><input type="radio" role="tab" name="a" checked><input type="radio" role="tab" name="a"></div>
      <div role="tablist" id="btns"><button role="tab">A</button><button role="tab">B</button></div>
      <div class="skittle-root"><div role="tablist" id="his"><input type="radio" role="tab" name="h"><button role="tab">X</button></div></div>`;
    const appRadio = document.querySelector("#app input")!;
    expect(press(appRadio, "ArrowRight").defaultPrevented).toBe(false);
    expect(press(appRadio, "ArrowLeft").defaultPrevented).toBe(false);
    // Home / End are no radio keys: his focus move there is harmless and kept
    expect(press(appRadio, "End").defaultPrevented).toBe(true);
    expect(press(document.querySelector("#btns button")!, "ArrowRight").defaultPrevented).toBe(true);
    expect(press(document.querySelector("#his input")!, "ArrowRight").defaultPrevented).toBe(true);
    expect(press(document.querySelector("#his button")!, "ArrowRight").defaultPrevented).toBe(true);
    window.removeEventListener("keydown", hisListener);
  });

  it("reads only arrows on a radio tab outside his page", () => {
    const r = document.createElement("input");
    r.type = "radio";
    r.setAttribute("role", "tab");
    document.body.append(r);
    expect(isAppRadioTabArrow({ key: "ArrowRight", target: r })).toBe(true);
    expect(isAppRadioTabArrow({ key: "a", target: r })).toBe(false);
    r.removeAttribute("role");
    expect(isAppRadioTabArrow({ key: "ArrowRight", target: r })).toBe(false);
  });
});
