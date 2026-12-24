// Wuthering Tools+ — one dead rule of DaisyUI's, taken out of the stylesheet (batch 36).
//
// DaisyUI 4 draws the first of a row of "lifted" tabs with `.tabs-lifted:has(.tab-content[class^="rounded-"]) .tab:first-child…`.
// No page here has lifted tabs, but the rule also names `.tab`, which the optimizer's tabs have, so Tailwind keeps it. While one
// rule in the whole sheet looks for `[class…]` inside `:has()`, the browser asks every `:has()` of the page again at each class
// that changes anywhere, a menu opening or a row marked, and restyles what hangs on them: on a phone at a quarter of a desktop's
// speed one class cost 95 to 215 ms on Team rankings, and under 1 ms without the rule (README, "What a page costs while it works").
//
// `vite dev` and the build both leave it out. A page that starts to use lifted tabs only loses a line under its first tab;
// liftedTabs.test.ts says so before that happens.
import type { Plugin } from "vite";

/** The class no page uses, and how DaisyUI's rule begins. */
const LIFTED = ".tabs-lifted:has(";
const RULE = /[^{}]*\{[^{}]*\}/g;

/** A stylesheet without the rules that only style the inside of `.tabs-lifted:has(…)`. */
export function withoutLiftedTabs(css: string): string {
  if (!css.includes(LIFTED)) return css;
  return css.replace(RULE, (rule) => {
    const head = rule.slice(0, rule.indexOf("{"));
    const at = head.indexOf(LIFTED);
    if (at === -1) return rule;
    // what stands before it in the same stretch (a comment, an `@import …;`) stays
    const before = head.slice(0, at);
    const keep = Math.max(before.lastIndexOf("*/") + 1, before.lastIndexOf(";")) + 1;
    return /[,\w\])]/.test(before.slice(keep)) ? rule : before.slice(0, keep);
  });
}

/** Runs behind Vite's own CSS step, so it sees the sheet with Tailwind's rules written out. */
export function wtPlusNoLiftedTabs(): Plugin {
  return {
    name: "wt-plus-no-lifted-tabs",
    transform(code, id) {
      if (!/\.css(?:$|\?)/.test(id) || !code.includes(LIFTED)) return null;
      return { code: withoutLiftedTabs(code), map: null };
    },
  };
}
