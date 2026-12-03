// Wuthering Tools+ — Riley31415's account packing (vendor/wuwa_calc/src/solve/packing.ts `accountGains`: DOM-free, no
// engine) as the Matrix plan's `Packer`. The one place that reads his function's shape: `packerOf`. The browser loads
// his module through the `@skittle` alias, lazily, on the page's own chunk (loadPacker.ts); Node (the CLI, the tests)
// hands `packerOf` the module it loaded from the submodule (matrixCli.ts `nodePacker`).
import type { Packer } from "./matrixPlan";

/* eslint-disable @typescript-eslint/no-explicit-any */

/** His `accountGains(teams, groupOf, capacity, owned)` → `{ total, chosen, gains, via, lps }`, as a `Packer`. */
export function packerOf(mod: any): Packer {
  if (typeof mod?.accountGains !== "function") throw new Error("wuwa_calc's solve/packing has no accountGains: the Matrix plan needs it");
  return (teams, groupOf, capacity, owned) => {
    const r = mod.accountGains(
      teams.map((t) => ({ members: [...t.members], weight: t.weight })),
      [...groupOf],
      [...capacity],
      [...owned],
    );
    return { total: Number(r.total), chosen: [...r.chosen].map(Number), gains: [...r.gains].map(Number) };
  };
}
