import fs from "node:fs";
import { describe, expect, it } from "vitest";
import { RYAN_ROOT_SPECS } from "../../scripts/e2ePlusShards";
import { allSpecs, shardNames, shardSpecs } from "../../scripts/e2eShards";

/** An address only the dev server has: "/src/…", "/vendor/…", or a pattern on a source file's own name. */
const DEV_ONLY = [/["'`]\**\/(?:src|vendor\/wuwa_calc|wuwa_calc)\//, /\\\/(?:src|vendor\\\/wuwa_calc)\\\//, /["'`]\*\*\/[\w./${}-]+\.(?:ts|vue|json)\*/];
const devLines = (file: string) =>
  fs.readFileSync(file, "utf8").split("\n").filter((l) => !/^\s*(?:\/\/|\*|\/\*|import |} from )/.test(l) && !/readFile/.test(l) && DEV_ONLY.some((re) => re.test(l)));

describe("Tools+ shards", () => {
  it("the app shard holds Ryan's root specs with auth and inventory, and nothing of Tools+", () => {
    const inFolders = allSpecs().filter((f) => /^cypress\/e2e\/(?:auth|inventory)\//.test(f));
    const atRoot = RYAN_ROOT_SPECS.map((s) => `cypress/e2e/${s}.cy.ts`);
    expect(shardSpecs("app")).toEqual([...new Set([...atRoot.filter((f) => allSpecs().includes(f)), ...inFolders])].sort());
    expect(shardSpecs("app").length).toBeGreaterThan(10);
  });

  it("only the plus-dev jobs start the dev server, by the name the workflow asks for", () => {
    const workflow = fs.readFileSync(".github/workflows/e2e.yml", "utf8");
    expect(workflow).toContain('if [[ "${{ matrix.shard }}" == plus-dev-* ]]; then\n            npx vite dev &');
  });

  it("a test that names a dev server's file sits in a plus-dev shard, and every spec there names one", () => {
    const dev = shardNames().flatMap((n) => shardSpecs(n).filter((f) => devLines(f).length));
    expect(dev.sort(), "a spec that names /src/… needs the dev server: its name goes into DEV in scripts/e2ePlusShards.ts, and out again when it stops").toEqual(shardNames().filter((n) => n.startsWith("plus-dev")).flatMap((n) => shardSpecs(n)).sort());
  });
});
