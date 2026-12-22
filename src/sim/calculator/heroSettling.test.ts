import { createApp, defineComponent, h, nextTick, ref } from "vue";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LIMIT_LOOKS, LOOK_MS, STILL_LOOKS, useHeroSettling } from "./heroSettling";

const SETTLED = LOOK_MS * (STILL_LOOKS + 1);

function mount(held = true) {
  const character = ref("Zani");
  const isLoading = ref(true);
  const weaponIn = ref(false);
  const figure = ref<number | null>(null);
  let settling!: { value: boolean };
  const withoutWeapon = vi.fn();
  const app = createApp(
    defineComponent({
      setup() {
        settling = useHeroSettling({ character, isLoading, weaponIn, weaponHeld: () => held, figure: () => figure.value, withoutWeapon });
        return () => h("div");
      },
    }),
  );
  app.mount(document.createElement("div"));
  return { app, character, isLoading, weaponIn, figure, settling, withoutWeapon };
}

describe("useHeroSettling", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("waits for the weapon and for the figure to stand still", () => {
    const c = mount();
    c.isLoading.value = false;
    c.figure.value = 1_714_698; // the sum without the weapon
    vi.advanceTimersByTime(1000);
    expect(c.settling.value).toBe(true);
    c.weaponIn.value = true;
    c.figure.value = 6_000_000;
    vi.advanceTimersByTime(LOOK_MS * 3);
    c.figure.value = 7_477_944; // its passives
    vi.advanceTimersByTime(LOOK_MS * 3);
    expect(c.settling.value).toBe(true);
    vi.advanceTimersByTime(SETTLED);
    expect(c.settling.value).toBe(false);
    expect(c.app.config.globalProperties.$heroSettling()).toBe(false);
  });

  it("holds nothing back for a character without a weapon, and starts again on another character", () => {
    const c = mount(false);
    c.isLoading.value = false;
    c.figure.value = 10;
    vi.advanceTimersByTime(SETTLED);
    expect(c.settling.value).toBe(false);
    c.figure.value = 20; // the player changed something: no wait
    vi.advanceTimersByTime(LOOK_MS);
    expect(c.settling.value).toBe(false);
    c.character.value = "Aemeath";
    expect(c.settling.value).toBe(true);
  });

  it("a slow phone gets its time: the clock alone never ends the wait", () => {
    const c = mount();
    c.isLoading.value = false;
    c.figure.value = 1_714_698; // the sum without the weapon
    vi.advanceTimersByTime(LOOK_MS * 3);
    vi.setSystemTime(Date.now() + 60_000); // the machine was busy for a minute and made no looks
    vi.advanceTimersByTime(LOOK_MS);
    expect(c.settling.value).toBe(true);
    c.weaponIn.value = true;
    c.figure.value = 7_477_944;
    vi.advanceTimersByTime(SETTLED);
    expect(c.settling.value).toBe(false);
  });

  it("says so when the weapon never came, and only then", () => {
    const lost = mount();
    lost.isLoading.value = false;
    lost.figure.value = 1_714_698;
    vi.advanceTimersByTime(LOOK_MS * LIMIT_LOOKS);
    expect(lost.settling.value).toBe(false);
    expect(lost.withoutWeapon).toHaveBeenCalledTimes(1);

    const fine = mount();
    fine.isLoading.value = false;
    fine.weaponIn.value = true;
    fine.figure.value = 7_477_944;
    vi.advanceTimersByTime(LOOK_MS * LIMIT_LOOKS);
    expect(fine.withoutWeapon).not.toHaveBeenCalled();

    const bare = mount(false); // no weapon equipped: nothing is missing
    bare.isLoading.value = false;
    bare.figure.value = 10;
    vi.advanceTimersByTime(LOOK_MS * LIMIT_LOOKS);
    expect(bare.withoutWeapon).not.toHaveBeenCalled();
  });

  it("never hangs, and leaves no timer behind", async () => {
    const c = mount();
    c.isLoading.value = false;
    vi.advanceTimersByTime(LOOK_MS * (LIMIT_LOOKS - 1));
    expect(c.settling.value).toBe(true);
    vi.advanceTimersByTime(LOOK_MS);
    expect(c.settling.value).toBe(false);
    c.character.value = "Aemeath";
    await nextTick();
    c.app.unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});
