// Wuthering Tools+ — what plus adds to Ryan's calculator screen from outside his files (src/sim/README.md, "The
// shared page pieces"). PlusShell calls `installCalculatorPlus()` once when the app mounts, so a guard or a default
// for the calculator has one place to be installed and neither main.ts nor PlusShell.vue changes for it. Each thing
// installed here is its own module in this folder with its own test; it must cost nothing until the calculator is on
// screen (a listener on the document, a lazy import), because this runs on every page.
// What needs to watch the calculator while it is on screen starts with it instead: onScreen.ts.

import { installActionDeleteGuard } from "./actionDeleteGuard";
import { installEchoResetGuard } from "./echoResetGuard";
import { installFirstRunDefaults } from "./firstRunDefaults";
import { installOptimizerAnnounce } from "./optimizerAnnounce";

/** Runs once per app mount. Returns what undoes it (the shell calls that when it unmounts). */
export function installCalculatorPlus(): () => void {
  const undo: Array<() => void> = [];
  // batch 21's calculator lane adds its installs here: undo.push(installSomething());
  undo.push(installFirstRunDefaults());
  undo.push(installActionDeleteGuard());
  undo.push(installOptimizerAnnounce());
  undo.push(installEchoResetGuard());
  return () => undo.splice(0).forEach((stop) => stop());
}
