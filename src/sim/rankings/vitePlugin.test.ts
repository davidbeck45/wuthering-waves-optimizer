import path from "node:path";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { skittlePageShims } from "./vitePlugin";

const root = path.resolve(__dirname, "../../..");
const pageDir = path.join(root, "vendor/wuwa_calc/src/page");
const pool = path.join(root, "src/sim/rankings/rileyPool.ts");
const solvestore = path.join(root, "src/sim/rankings/rileySolveStore.ts");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const resolve = (source: string, importer?: string): unknown => (skittlePageShims(pageDir, { pool, solvestore }).resolveId as any)(source, importer);
const rileys = (file: string): string => readFileSync(path.join(pageDir, file), "utf8");

describe("skittlePageShims", () => {
  it("points Riley's page modules' ./pool.js and ./solvestore.js at the app's", () => {
    expect(resolve("./pool.js", path.join(pageDir, "loading.ts"))).toBe(pool);
    expect(resolve("./pool.js", `${path.join(pageDir, "index.ts")}?v=1`)).toBe(pool);
    for (const page of ["loading.ts", "value.ts", "tierlist.ts"]) expect(resolve("./solvestore.js", path.join(pageDir, page))).toBe(solvestore);
  });

  it("leaves every other import alone, the stand-in's own import of Riley's file among them", () => {
    expect(resolve("./model.js", path.join(pageDir, "loading.ts"))).toBeNull();
    expect(resolve("./pool.js", path.join(root, "src/sim/other/thing.ts"))).toBeNull();
    expect(resolve("./pool.js")).toBeNull();
    expect(resolve("./constructor.js", path.join(pageDir, "loading.ts"))).toBeNull();
    // Vite turns `@skittle/…` into the file's path before this plugin is asked
    expect(resolve(path.join(pageDir, "solvestore"), solvestore)).toBeNull();
  });

  it("vite.config.ts stands in for both", () => {
    const config = readFileSync(path.join(root, "vite.config.ts"), "utf8");
    expect(config).toMatch(/skittlePageShims\([^)]*wuwa_calc\/src\/page"\), \{\s*pool: [^\n]*rileyPool\.ts"\),\s*solvestore: [^\n]*rileySolveStore\.ts"\),\s*\}\)/);
  });

  it("Riley's pool.ts still exports what the stand-in does, and loading.ts still asks for it", () => {
    // the next sync: a rename on his side shows here, not as a page that will not load
    expect(rileys("loading.ts")).toMatch(/from "\.\/pool\.js"/);
    for (const name of ["paint", "breathe", "workerPool", "cancelQueued", "solveAll"]) {
      expect(rileys("pool.ts")).toMatch(new RegExp(`export (async )?(function|const) ${name}\\b`));
    }
  });

  it("Riley's solve store still exports the two reads the stand-in takes in turn, and the pages still ask it for them", () => {
    for (const name of ["loadShipped", "loadSolves"]) expect(rileys("solvestore.ts")).toMatch(new RegExp(`export async function ${name}\\b`));
    expect(rileys("loading.ts")).toMatch(/import \{[^}]*\bloadShipped\b[^}]*\} from "\.\/solvestore\.js"/);
    for (const page of ["value.ts", "tierlist.ts"]) expect(rileys(page)).toMatch(/import \{[^}]*\bloadSolves\b[^}]*\} from "\.\/solvestore\.js"/);
  });
});
