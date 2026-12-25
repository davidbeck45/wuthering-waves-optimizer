// Wuthering Tools+ — when a press of the calculator's Optimize button may start a run (harvest-leftovers, 2026-11-05).
//
// The optimizer panel is on screen while the character's module and then its weapon are still loading (a slow chunk, a
// character just picked). A run reads what the page holds at that moment, so one started then scored a half-loaded
// character, and the rows came back wrong under a normal "Processed 100 of 100 loadouts": with no module
// `buildOptimizerRotationData` drops every action it cannot resolve and the base stats are zero (Zani's top row read 3436
// instead of 1761746); with the module but no weapon yet, her top row read 780811. The weapon comes last because only the
// module says which kind it is (`weaponType`), and the panels fetch it after that and report through `update-weapon`.
//
// So a press too early is held and runs once both are in, on what the page holds by then. A later press replaces it (the
// panel's latest settings win, and one press is one run). A weapon that can never come (none chosen, or one this build
// does not have) holds nothing back: the run then matches the page, which reads that character with no weapon too. Pure:
// Calculator.vue hands in what these mean and calls `settle` when one of them may have changed.
//
// While a picked resonator's file is on its way the page still shows the one before (calculator/pickedKit.ts, batch 36). A
// press then is for the one picked, and the settings in the panel are not: `hold` keeps the press, and once that one and its
// weapon are in, the panel's own button is pressed (`pressOptimize`), which hands over the settings of the one on the page.
// The panel is there only while the Optimizer is open: with another section open the press waits for the way back
// (`pressForPicked`, the calculator's Optimize).
import { nextTick, watch, type Ref } from "vue";

export interface OptimizerPressHooks<Args extends unknown[]> {
  /** the character's module is in, and the page has read it */
  characterIn: () => boolean;
  /** the weapon panel has reported the weapon this character and build hold */
  weaponIn: () => boolean;
  /** a weapon is chosen and its module can be had (the panel's report is then on its way) */
  weaponCanLoad: () => Promise<boolean>;
  // eslint-disable-next-line no-unused-vars -- the parameters of a function type
  run: (...args: Args) => void;
}

export interface OptimizerPress<Args extends unknown[]> {
  /** Optimize was pressed: run now, or hold until the page has what a run reads. */
  // eslint-disable-next-line no-unused-vars -- the parameters of a function type
  press: (...args: Args) => void;
  /** Optimize was pressed before the page had gone over to the resonator picked: `again` presses once everything is in. */
  // eslint-disable-next-line no-unused-vars -- the parameter of a function type
  hold: (again: () => void) => void;
  /** Something a held press waits on may have arrived. */
  settle: () => void;
  /** A press is held. */
  holds: () => boolean;
  /** Forget a held press: the player cancelled, or picked another character (those settings were for the old one). */
  drop: () => void;
}

export function optimizerPress<Args extends unknown[]>(hooks: OptimizerPressHooks<Args>): OptimizerPress<Args> {
  let held: (() => void) | null = null;
  const start = (): void => {
    const go = held!;
    held = null;
    go();
  };
  const settle = (): void => {
    if (!held || !hooks.characterIn()) return;
    if (hooks.weaponIn()) {
      start();
      return;
    }
    const asked = held;
    void hooks.weaponCanLoad().catch(() => false).then((canLoad) => {
      // still the same press, and the page has not moved on to loading another character since
      if (!canLoad && held === asked && hooks.characterIn()) start();
    });
  };
  return {
    press: (...args) => {
      held = () => hooks.run(...args);
      settle();
    },
    hold: (again) => {
      held = again;
    },
    settle,
    holds: () => !!held,
    drop: () => {
      held = null;
    },
  };
}

/** The calculator's Optimize: a press while a picked resonator's file is on its way is for that one. It is made on that one's
 *  page, with that one's settings, once the weapon is in and the Optimizer is open. Another pick drops it: made then, it went
 *  through this function again and was handed on to the one picked last. `kitRead` answers once the kit on the page has been read. */
export function pressForPicked<Args extends unknown[]>(
  gate: OptimizerPress<Args>,
  kit: { waits: Ref<number>; afterwards: (act: () => void) => boolean }, // eslint-disable-line no-unused-vars -- the parameter of a function type
  section: Ref<string>,
  kitRead: () => Promise<unknown>,
): OptimizerPress<Args>["press"] {
  /** the panel has just come and reads the kit: this time, and no earlier one or one of the resonator before */
  let reading: object | null = null;
  const again = (): void => (section.value === "optimizer" && !reading ? pressOptimize() : gate.hold(again));
  watch(kit.waits, () => {
    reading = null;
    gate.drop();
  }, { flush: "sync" });
  // The panel is there one step later. Without a target or a rotation that is there it reads the kit first and takes an attack of
  // it: its button is off until then, and a press on that says nothing. Asked for behind the panel, the kit answers behind it. The
  // weapon may come in meanwhile, and its call to settle finds the press held.
  watch(section, () => {
    if (!gate.holds()) return;
    const mine = (reading = {});
    const read = (): void => {
      if (reading !== mine) return;
      reading = null;
      gate.settle();
    };
    void nextTick(kitRead).then(() => nextTick(read));
  }, { flush: "post" });
  return (...args) => {
    if (!kit.afterwards(() => gate.hold(again))) gate.press(...args);
  };
}

/** Presses the panel's own Optimize, in either interface. A disabled one stays silent: the panel says what is missing. */
export function pressOptimize(): void {
  document.querySelector<HTMLButtonElement>("[data-test-optimizer-workspace-optimize-btn], [data-test-optimizer-optimize-btn]")?.click();
}
