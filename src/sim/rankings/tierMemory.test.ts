// Wuthering Tools+: /rankings opens on the last tier picked, else My account once something is set up (tierMemory.ts).
import { describe, expect, it } from "vitest";
import { initialTierHash, mineSubs, rememberSubs, rememberTier, SUBS_KEY, TIER_KEY } from "./tierMemory";

const memory = () => {
  const m = new Map<string, string>();
  return { m, store: { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) } };
};

describe("/rankings opening tier", () => {
  it("leaves a link with a hash as it is", () => {
    const { store } = memory();
    expect(initialTierHash("#team=t12", 5, 0, store)).toBeNull();
    expect(initialTierHash("#r=Aemeath", 0, 0, store)).toBeNull();
  });
  it("opens on My account once something is set up, on Riley's default otherwise", () => {
    const { store } = memory();
    expect(initialTierHash("", 24, 0, store)).toBe("#tc=mine");
    expect(initialTierHash("#", 0, 0, store)).toBeNull();
  });
  it("opens on the tier last picked, Riley's default included", () => {
    const { m, store } = memory();
    rememberTier("s6r5", store);
    expect(m.get(TIER_KEY)).toBe("s6r5");
    expect(initialTierHash("", 24, 0, store)).toBe("#tc=s6r5");
    rememberTier("", store);
    expect(initialTierHash("", 24, 0, store)).toBeNull();
    rememberTier("mine", store);
    expect(initialTierHash(null, 0, 0, store)).toBe("#tc=mine");
  });
  it("opens My account on the player's own echoes, once a resonator wears any", () => {
    const { store } = memory();
    expect(initialTierHash("", 24, 20, store)).toBe("#tc=mine&sb=m");
    expect(initialTierHash("", 24, 0, store)).toBe("#tc=mine");
    expect(initialTierHash("", 0, 0, store)).toBeNull();
  });
  it("remembers the substats picked at My account, the standard ones included", () => {
    const { m, store } = memory();
    rememberSubs("", store);
    expect(m.get(SUBS_KEY)).toBe("standard");
    expect(initialTierHash("", 24, 20, store)).toBe("#tc=mine");
    rememberSubs("h", store);
    expect(initialTierHash("", 24, 0, store)).toBe("#tc=mine&sb=h");
    rememberSubs("m", store);
    expect(mineSubs(20, store)).toBe("m");
    expect(mineSubs(0, store)).toBe("");
  });
  it("never puts a spread on Riley's tiers", () => {
    const { store } = memory();
    rememberSubs("m", store);
    rememberTier("s6r5", store);
    expect(initialTierHash("", 24, 20, store)).toBe("#tc=s6r5");
    expect(initialTierHash("#tc=s6r5", 24, 20, store)).toBeNull();
  });
  it("opens the app's links to My account on the same spread, and leaves a team's link and a named spread as written", () => {
    const { store } = memory();
    expect(initialTierHash("#tc=mine", 24, 20, store)).toBe("#tc=mine&sb=m");
    expect(initialTierHash("#tc=mine&r=Aemeath,Lupa", 24, 20, store)).toBe("#tc=mine&r=Aemeath,Lupa&sb=m");
    expect(initialTierHash("#tc=mine&sb=h", 24, 20, store)).toBeNull();
    expect(initialTierHash("#tc=mine&t=0-1-2", 24, 20, store)).toBeNull();
    rememberSubs("", store);
    expect(initialTierHash("#tc=mine", 24, 20, store)).toBeNull();
  });
});
