// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { ERROR_CARD, closeErrorCard } from "./errorCard";

/** The box as showError() leaves it: on <body>, lifted, the message in it. */
function lifted(rootClass = "skittle-root"): HTMLElement {
  document.body.innerHTML = `<div class="${rootClass}"></div><div id="loading" popover="manual">${ERROR_CARD}</div>`;
  const box = document.getElementById("loading")!;
  const message = box.querySelector<HTMLElement>(".loading-error")!;
  message.hidden = false;
  message.textContent = "Error: rotation: no such action";
  return box;
}

describe("the error card of Riley's pages", () => {
  beforeEach(() => { document.body.innerHTML = ""; });

  it("says what happened in words, with the message under Details and two ways on", () => {
    const box = lifted();
    expect(box.querySelector(".wt-error-hint")!.textContent).toContain("Reload the page to try again");
    expect(box.querySelector("details .loading-error")!.textContent).toContain("no such action");
    expect([...box.querySelectorAll("button")].map((b) => b.textContent)).toEqual(["Reload the page", "Close"]);
  });

  it("Close takes it down and back into its page", () => {
    const box = lifted();
    box.querySelector<HTMLElement>('[data-wt-error="close"]')!.click();
    expect(box.parentElement!.className).toBe("skittle-root");
    expect(box.hidden).toBe(true);
    expect(box.hasAttribute("popover")).toBe(false);
    expect(box.querySelector<HTMLElement>(".loading-error")!.hidden).toBe(true);
  });

  it("while teams are still being worked out the box stays as their progress", () => {
    const box = lifted("skittle-root wt-sofar");
    closeErrorCard(box);
    expect(box.hidden).toBe(false);
    expect(box.querySelector<HTMLElement>(".loading-error")!.hidden).toBe(true);
  });

  it("does not fail with no page of Riley's in the document", () => {
    const box = lifted("something-else");
    closeErrorCard(box);
    expect(box.hidden).toBe(true);
  });
});
