// "Build your first resonator" ends at the open picker (batch 36, newcomer-08).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CHOOSE_RESONATOR_TO, asksForResonator, openResonatorPicker } from "./resonatorPicker";

describe("asksForResonator", () => {
  it("only the calculator with its own word asks for the picker", () => {
    const url = new URL(CHOOSE_RESONATOR_TO, "http://x");
    expect(asksForResonator({ path: url.pathname, query: Object.fromEntries(url.searchParams) })).toBe(true);
    expect(asksForResonator({ path: "/", query: {} })).toBe(false);
    expect(asksForResonator({ path: "/teams", query: { choose: "resonator" } })).toBe(false);
  });
});

describe("openResonatorPicker", () => {
  let presses = 0;
  const calculator = (): void => {
    document.body.innerHTML = `<div data-test-workspace-avatar="Aemeath"></div><dialog><input data-test-character-browser-search></dialog>`;
    document.querySelector("[data-test-workspace-avatar]")!.addEventListener("click", () => {
      presses++;
      document.querySelector("dialog")!.setAttribute("open", "");
    });
  };
  beforeEach(() => {
    presses = 0;
    document.body.innerHTML = "";
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.runOnlyPendingTimers();
    vi.useRealTimers();
  });

  it("waits for the calculator, presses its portrait once and leaves the open picker alone", () => {
    openResonatorPicker();
    vi.advanceTimersByTime(2_000);
    calculator();
    vi.advanceTimersByTime(8_000);
    expect(presses).toBe(1);
  });

  it("does nothing more once the player does something", () => {
    openResonatorPicker();
    window.dispatchEvent(new Event("pointerdown"));
    calculator();
    vi.advanceTimersByTime(5_000);
    expect(presses).toBe(0);
  });
});
