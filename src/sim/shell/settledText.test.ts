import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { effectScope, ref } from "vue";
import { SETTLE_MS, useSettledText } from "./settledText";

describe("useSettledText", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("follows typing once it pauses, not at each letter", () => {
    const text = ref("");
    const settled = useSettledText(text);
    text.value = "c";
    vi.advanceTimersByTime(SETTLE_MS - 1);
    text.value = "cr";
    vi.advanceTimersByTime(SETTLE_MS - 1);
    expect(settled.value).toBe("");
    vi.advanceTimersByTime(1);
    expect(settled.value).toBe("cr");
  });

  it("takes a cleared box, a pasted name and a link's search at once, and drops the letter that was waiting", () => {
    const text = ref("crow");
    const settled = useSettledText(text);
    expect(settled.value).toBe("crow");
    text.value = "crown";
    text.value = "";
    expect(settled.value).toBe("");
    vi.advanceTimersByTime(SETTLE_MS);
    expect(settled.value).toBe("");
    text.value = "Crownless";
    expect(settled.value).toBe("Crownless");
  });

  it("stops with its page", () => {
    const text = ref("");
    const scope = effectScope();
    const settled = scope.run(() => useSettledText(text))!;
    text.value = "c";
    scope.stop();
    vi.advanceTimersByTime(SETTLE_MS);
    expect(settled.value).toBe("");
  });
});
