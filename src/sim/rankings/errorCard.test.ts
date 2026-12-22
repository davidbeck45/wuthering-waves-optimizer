// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { ERROR_CARD, ERROR_CLOSED, closeErrorCard, dropErrorMessage, offerClose } from "./errorCard";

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

  it("tells the page when it was closed, and is spoken when it comes up", () => {
    const box = lifted();
    expect(box.querySelector(".wt-error-hint")!.getAttribute("role")).toBe("alert");
    let told = 0;
    const count = (): void => void told++;
    document.addEventListener(ERROR_CLOSED, count);
    box.querySelector<HTMLElement>('[data-wt-error="close"]')!.click();
    document.removeEventListener(ERROR_CLOSED, count);
    expect(told).toBe(1);
  });

  it("offers Close only over a page with something on it", () => {
    const box = lifted();
    const close = box.querySelector<HTMLElement>('[data-wt-error="close"]')!;
    offerClose(box, false);
    expect(close.style.display).toBe("none");
    offerClose(box, true);
    expect(close.style.display).toBe("");
  });

  it("is Riley's progress box again once the start after a failed one went through", () => {
    const box = lifted();
    const message = box.querySelector<HTMLElement>(".loading-error")!;
    dropErrorMessage(box);
    // Riley's overlayHide() takes the box down only with no error up on it
    expect(message.hidden).toBe(true);
    expect(message.textContent).toBe("");
    expect(box.hidden).toBe(false);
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
