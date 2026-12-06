import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { announce, installAnnouncer } from "./announcer";

const polite = (): HTMLElement | null => document.getElementById("wt-announce-polite");
const urgent = (): HTMLElement | null => document.getElementById("wt-announce-urgent");

describe("announcer", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.body.innerHTML = "";
  });
  afterEach(() => vi.useRealTimers());

  it("puts two empty live regions on the page, once", () => {
    installAnnouncer();
    installAnnouncer();
    expect(document.querySelectorAll("[role=status]")).toHaveLength(1);
    expect(document.querySelectorAll("[role=alert]")).toHaveLength(1);
    expect(polite()!.getAttribute("aria-live")).toBe("polite");
    expect(urgent()!.getAttribute("aria-live")).toBe("assertive");
    expect(polite()!.textContent).toBe("");
  });

  it("says a line in the polite region, a failure in the urgent one", () => {
    installAnnouncer();
    announce("Backup saved");
    expect(polite()!.textContent).toBe("");
    vi.advanceTimersByTime(60);
    expect(polite()!.textContent).toBe("Backup saved");
    expect(urgent()!.textContent).toBe("");
    announce("The file could not be read", true);
    vi.advanceTimersByTime(60);
    expect(urgent()!.textContent).toBe("The file could not be read");
  });

  it("reads the same words again, and only the last of two lines sent together", () => {
    installAnnouncer();
    announce("Copied");
    vi.advanceTimersByTime(60);
    announce("Copied");
    expect(polite()!.textContent).toBe("");
    vi.advanceTimersByTime(60);
    expect(polite()!.textContent).toBe("Copied");
    announce("One");
    announce("Two");
    vi.advanceTimersByTime(60);
    expect(polite()!.textContent).toBe("Two");
  });

  it("works before it was installed, and says nothing for an empty line", () => {
    announce("   ");
    expect(polite()).toBeNull();
    announce("Energy check");
    vi.advanceTimersByTime(60);
    expect(polite()!.textContent).toBe("Energy check");
  });
});
