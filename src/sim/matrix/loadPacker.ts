// Wuthering Tools+ — Riley31415's account packing in the browser: his module through Vite's `@skittle` alias, loaded
// lazily on the Matrix page's own chunk, once. A file of its own because vitest has no such alias: a test of the page's
// state mocks this module and hands in `nodePacker()` (matrixCli.ts).
import { packerOf } from "./matrixPacker";
import type { Packer } from "./matrixPlan";

let loaded: Promise<Packer> | null = null;
/** A load that failed (a chunk the network dropped) is tried again by the next call. */
export function loadPacker(): Promise<Packer> {
  loaded ??= import("@skittle/solve/packing").then(packerOf);
  loaded.catch(() => {
    loaded = null;
  });
  return loaded;
}
