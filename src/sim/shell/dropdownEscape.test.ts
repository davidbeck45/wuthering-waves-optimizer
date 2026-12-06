import { afterEach, describe, expect, it } from "vitest";
import { installDropdownEscape, SHUT, triggerOf } from "./dropdownEscape";

const html = `<nav><div class="dropdown" id="dd"><div tabindex="0" role="button" id="t">More</div>
  <ul class="dropdown-content" tabindex="0"><li><a href="#a" id="a">Settings</a></li></ul></div></nav><main><button id="p">x</button></main>`;
const key = (k: string, target: EventTarget = document.activeElement ?? document.body) => {
  const e = new KeyboardEvent("keydown", { key: k, bubbles: true, cancelable: true });
  target.dispatchEvent(e);
  return e;
};

describe("dropdownEscape: Escape closes a chrome dropdown and hands focus to its trigger", () => {
  let stop: () => void = () => undefined;
  afterEach(() => {
    stop();
    document.body.innerHTML = "";
  });

  it("finds the trigger, not a row of the content", () => {
    document.body.innerHTML = html;
    expect(triggerOf(document.getElementById("dd")!)?.id).toBe("t");
  });

  it("from a row inside: shut, focus on the trigger; Enter on the trigger opens it again", () => {
    document.body.innerHTML = html;
    stop = installDropdownEscape(document);
    document.getElementById("a")!.focus();
    const e = key("Escape");
    expect(e.defaultPrevented).toBe(true);
    expect(document.activeElement?.id).toBe("t");
    expect(document.getElementById("dd")!.classList.contains(SHUT)).toBe(true);
    key("Enter");
    expect(document.getElementById("dd")!.classList.contains(SHUT)).toBe(false);
  });

  it("the mark goes when focus leaves the dropdown; an Escape elsewhere is not touched", () => {
    document.body.innerHTML = html;
    stop = installDropdownEscape(document);
    document.getElementById("t")!.focus();
    key("Escape");
    expect(document.getElementById("dd")!.classList.contains(SHUT)).toBe(true);
    document.getElementById("p")!.focus();
    expect(document.getElementById("dd")!.classList.contains(SHUT)).toBe(false);
    const e = key("Escape");
    expect(e.defaultPrevented).toBe(false);
  });
});
