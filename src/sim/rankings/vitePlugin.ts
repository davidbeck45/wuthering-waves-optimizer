// Wuthering Tools+ — Riley's page modules (vendor/wuwa_calc/src/page) import two of their own files that the app stands in
// for. This resolves those imports, from that folder only, to the app's modules; every other file of Riley's runs as it is.
// Used by vite.config.ts for the dev server and the build alike.
//  - `./pool.js`, the solver pool, is rileyPool.ts. Riley's pool.ts starts its workers from a URL built from a template string
//    (`./solver.js?v=${Date.now()}` against import.meta.url), which Vite refuses to transform ("not supported in dynamic
//    template string"), so any module that reaches it (loading.ts, and through it detail.ts and pickmenu.ts) fails to
//    load — and it would be a ninth worker entry. The stand-in has the same exports on the app's `solver.worker.ts`.
//  - `./solvestore.js`, the solves kept in hand, is rileySolveStore.ts: Riley's file with the reads taking turns.

import path from "node:path";
import type { Plugin } from "vite";

/** `shims`: the module's name (`pool`) to the app's file that stands in for it. */
export function skittlePageShims(pageDir: string, shims: Record<string, string>): Plugin {
  const dir = path.resolve(pageDir) + path.sep;
  return {
    name: "wt-plus-skittle-page-shims",
    enforce: "pre",
    resolveId(source, importer) {
      const name = importer && /^\.\/([\w-]+?)(\.js|\.ts)?$/.exec(source)?.[1];
      if (!name || !Object.hasOwn(shims, name)) return null;
      return path.resolve(importer.split("?")[0]!).startsWith(dir) ? shims[name] : null;
    },
  };
}
