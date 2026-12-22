// Wuthering Tools+ — the calculator's headline damage waits until it is right (batch 31, audit ryan-01).
//
// Ryan's Calculator.vue ends `isLoading` 10 ms after the character's module is in. The weapon's module is fetched only
// after that (the character says which kind it is), and the panel reports it, then its passives, a moment later. So
// every opening showed the damage without a weapon first (1,714,698), then counted up to the real figure (7,477,944)
// under a green "+5,763,246" for something the player never did.
//
// What this does: on opening and on a change of character the bar stays in its own loading state ("–") until the
// character is in, the weapon it holds has reported, and the figure has stood still for five looks 50 ms apart. Looks,
// not one timer: a busy machine makes few of them, so it cannot run out while the sums are still waiting for their turn.
// After LIMIT_LOOKS the bar shows what there is, whatever is missing, and says so when that is the weapon (its file has
// not arrived, or not yet): the damage without it looked as final as any other. That limit counts looks as well: five
// seconds by the clock ran out on a phone slowed four times, before the weapon was in, and the wrong figure was back.
//
// Later changes (an echo, a level, another build) never come here: their count-up and badge are the point of the bar.
//
// Wiring without a line of its own in Calculator.vue's setup: `useCalculatorScreenLink`, already called there, starts
// it and hands the answer to the template as `$heroSettling()`.
import { getCurrentInstance, onBeforeUnmount, ref, watch, type Ref } from "vue";

export const LOOK_MS = 50;
export const STILL_LOOKS = 5;
/** about ten seconds on an idle machine, longer on a busy one */
export const LIMIT_LOOKS = 200;

export interface HeroSettlingSource {
  character: Ref<string>;
  isLoading: Ref<boolean>;
  /** the weapon panel has reported the weapon this character holds */
  weaponIn: Ref<boolean>;
  /** a weapon is equipped, so a report is on its way */
  weaponHeld: () => boolean;
  /** the figure the bar would show now */
  figure: () => number | null;
  /** the wait is over and the weapon never came: the figure shown is without it */
  withoutWeapon?: () => void;
}

declare module "vue" {
  interface ComponentCustomProperties {
    /** true while the calculator's headline damage is not final yet (src/sim/calculator/heroSettling.ts) */
    $heroSettling: () => boolean;
  }
}

/** True from now, and from every change of character, until the figure is final. */
export function useHeroSettling(source: HeroSettlingSource): Ref<boolean> {
  const settling = ref(true);
  let timer: ReturnType<typeof setInterval> | undefined;
  const stop = (): void => {
    clearInterval(timer);
    timer = undefined;
  };
  const start = (): void => {
    stop();
    settling.value = true;
    let looks = 0;
    let last: number | null | undefined;
    let still = 0;
    timer = setInterval(() => {
      const figure = source.figure();
      const waiting = source.isLoading.value || (source.weaponHeld() && !source.weaponIn.value);
      still = waiting || figure !== last ? 0 : still + 1;
      last = figure;
      looks += 1;
      if (still < STILL_LOOKS && looks < LIMIT_LOOKS) return;
      stop();
      settling.value = false;
      if (!source.isLoading.value && source.weaponHeld() && !source.weaponIn.value) source.withoutWeapon?.();
    }, LOOK_MS);
  };
  // sync: the bar must not draw one frame of the new character's half-made figure
  watch(source.character, start, { immediate: true, flush: "sync" });
  onBeforeUnmount(stop);

  const app = getCurrentInstance()?.appContext.app;
  if (app) app.config.globalProperties.$heroSettling = () => settling.value;
  return settling;
}
