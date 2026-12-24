// Wuthering Tools+: the contracts between the three repositories, in one place (batch 36). The app holds copies of two
// others: Riley's engine as a submodule with files made from it, and data that ~/Projects/wuwa-tools writes. Each check
// says which command makes the file again. What a generated preset or brief SAYS is tested where it lives
// (presets/wuwaCalcPresets.test.ts, kits/kits.test.ts); here is only whether the pieces belong together.
import { createHash } from "node:crypto";
import { execSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import postcss from "postcss";
import { releasedOf, rosterOf } from "../../../scripts/skittle-released.mjs";
import { liftedFrom, makeScope } from "../../../scripts/skittle-scope.mjs";
import { allCharactersList } from "../../characters/characters";
import { WUWA_CALC_COMMIT } from "./engineCommit";
import { engineCommitFromGit } from "./rileyNode";
import { ENGINE_UPDATES, runsOf } from "../syncNotice/syncNotice";
import { weaponRefOf } from "../rankings/weaponIcon";
import { ALIAS, appKeyOf, roverTwinOf } from "../rankings/rileyNames";
import manifest from "../presets/data/manifest.json";
import checked from "../presets/data/checked.json";
import kitIndex from "../kits/data/kitIndex.json";
import runLite from "./__fixtures__/runLite.json";
import materials from "../materials/data/materials.json";
import rules from "../today/data/rules.json";
import bannerSeed from "../convene/data/bannerSeed.json";
import toa from "../endgame/data/toa/index.json";

const ROOT = resolve(__dirname, "../../..");
const ENGINE = join(ROOT, "vendor/wuwa_calc");
const read = (f: string): string => readFileSync(join(ROOT, f), "utf8");
const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)).map((x) => `${f}/${x}`) : [f]));
const hash = (f: string): string => createHash("sha1").update(readFileSync(f)).digest("hex");
/** The files of `made` that are missing from `from`, or whose bytes differ. */
const unlike = (made: string, from: string, files: string[]): string[] => files.filter((f) => !existsSync(join(from, f)) || !existsSync(join(made, f)) || hash(join(made, f)) !== hash(join(from, f)));

const SYNC = "run `node scripts/skittle-sync.mjs`";
const REGEN = "run what `python3 ~/Projects/wuwa-tools/scripts/repos.py plan` prints";

describe("one engine commit in every piece made from Riley's engine", () => {
  // the first 7 characters of the full id, cut here: `git rev-parse --short` answers 7 or 8 by how many objects a clone
  // holds, and a stamp of another length reads as another engine (every saved team "behind")
  afterEach(() => void vi.unstubAllEnvs());
  const pinned = execSync("git rev-parse HEAD", { cwd: ENGINE }).toString().trim().slice(0, 7);

  it("the app's stamp is the submodule's commit, seven characters, and Sync my teams has its date", () => {
    expect(WUWA_CALC_COMMIT, SYNC).toBe(pinned);
    expect(ENGINE_UPDATES[pinned], "add the commit to ENGINE_UPDATES (src/sim/syncNotice/syncNotice.ts)").toMatch(/^\d{4}-\d\d-\d\d$/);
  });

  it("the stamp has seven characters in a clone whose git shortens to more", () => {
    vi.stubEnv("GIT_CONFIG_COUNT", "1");
    vi.stubEnv("GIT_CONFIG_KEY_0", "core.abbrev");
    vi.stubEnv("GIT_CONFIG_VALUE_0", "12");
    expect(engineCommitFromGit()).toBe(pinned);
  });

  it.each([
    // a generated file keeps its old stamp when nothing but the stamp would move; checked.json says it was made again
    ["stock presets, made on this engine (presets/data/checked.json)", checked.presets.engine, REGEN],
    ["sequence breakpoints, made on this engine (presets/data/checked.json)", checked.breakpoints.engine, REGEN],
    ["kit briefs, made on this engine (presets/data/checked.json)", checked.kits.engine, REGEN],
    // the manifest's own stamp goes onto every team made from a stock preset: an old one would read as behind at once
    ["the stamp a stock team is given (presets/data/manifest.json)", manifest.wuwaCalcCommit, REGEN],
    ["run fixture (engine/__fixtures__/runLite.json)", runLite.engine.commit, "run `npx tsx scripts/capture-runlite.mts --write`"],
  ])("%s", (_what, stamp, fix) => {
    // a fork commit that changes no run counts as the one it repeats (SAME_RUNS)
    expect(runsOf(stamp), fix).toBe(runsOf(pinned));
  });
});

describe("copies of the engine's files are the engine's", () => {
  it("the shipped solves", () => {
    const from = join(ENGINE, "dist/solves"), made = join(ROOT, "public/dist/solves");
    expect(readdirSync(made).sort(), SYNC).toEqual(readdirSync(from).filter((f) => f.endsWith(".json")).sort());
    expect(unlike(made, from, readdirSync(made)), SYNC).toEqual([]);
  });

  it("the pictures: each is Riley's, or one of scripts/skittle-extra Riley has none for", () => {
    const made = join(ROOT, "public/images"), extra = join(ROOT, "scripts/skittle-extra");
    const ours = new Set(walk(extra));
    expect(unlike(made, join(ENGINE, "images"), walk(made).filter((f) => !ours.has(f))), SYNC).toEqual([]);
    expect([...ours].filter((f) => existsSync(join(ENGINE, "images", f))), "Riley's repository has these now: delete ours from scripts/skittle-extra, then " + SYNC).toEqual([]);
  });

  it("every released resonator has their portrait, and nobody the app has no character for", () => {
    const portraits = (dir: string): string[] => readdirSync(dir).filter((f) => f.endsWith(".webp"));
    const released = releasedOf(rosterOf(ENGINE));
    const extra = join(ROOT, "scripts/skittle-extra/resonators");
    const wanted = [...portraits(join(ENGINE, "images/resonators")).filter((f) => released.allows("resonators", f)), ...(existsSync(extra) ? portraits(extra) : [])];
    expect(portraits(join(ROOT, "public/images/resonators")).sort(), SYNC).toEqual([...new Set(wanted)].sort());
  });

  it("every other picture of Riley's is there", () => {
    const released = releasedOf(rosterOf(ENGINE));
    const missing = ["weapons", "echoes", "sonatas"].flatMap((kind) => walk(join(ENGINE, "images", kind))
      .filter((f) => f.endsWith(".webp") && released.allows(kind, f.split("/").at(-1)!) && !existsSync(join(ROOT, "public/images", kind, f))).map((f) => `${kind}/${f}`));
    expect(missing, SYNC).toEqual([]);
  });

  it("the scoped stylesheet is what today's index.css gives", () => {
    const css = postcss.parse(readFileSync(join(ENGINE, "index.css"), "utf8"));
    const scope = makeScope(liftedFrom(readFileSync(join(ENGINE, "src/page/layer.ts"), "utf8")));
    css.walkRules((rule) => {
      if (rule.parent?.type === "atrule" && /keyframes$/.test((rule.parent as { name: string }).name)) return;
      rule.selectors = rule.selectors.map(scope);
    });
    const shipped = read("src/sim/skittle.css");
    expect(shipped.slice(shipped.indexOf("*/\n") + 3) === css.toString(), SYNC).toBe(true);
    expect(/wuwa_calc@(\w+)/.exec(shipped)?.[1], SYNC).toBe(WUWA_CALC_COMMIT);
  });
});

/** What a module of the engine exports, read off the source (its page modules touch the document when they load). */
function exportsOf(file: string, seen = new Set<string>()): Set<string> {
  const out = new Set<string>();
  if (seen.has(file)) return out;
  seen.add(file);
  const src = readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");
  for (const m of src.matchAll(/^export (?:declare )?(?:abstract )?(?:async )?(?:const enum|const|let|var|function\*?|class|enum|type|interface)\s+([\w$]+)/gm)) out.add(m[1]!);
  for (const m of src.matchAll(/^export (?:const|let) [^=;]+?(?:,\s*([\w$]+)\s*(?::[^=;]+)?=)/gm)) out.add(m[1]!);
  for (const m of src.matchAll(/export (?:type )?\{([^}]*)\}/g)) for (const n of m[1]!.split(",")) { const name = n.trim().split(/\s+as\s+/).pop()?.replace(/^type\s+/, ""); if (name) out.add(name); }
  for (const m of src.matchAll(/export \* from "([^"]+)"/g)) for (const n of exportsOf(join(dirname(file), m[1]!.replace(/\.js$/, ".ts")), seen)) out.add(n);
  return out;
}

describe("what the app takes from the engine is there", () => {
  // `@skittle/*` is typed `any` (skittle-modules.d.ts), so a renamed one passes the type check and fails on the page
  const sources = walk(join(ROOT, "src/sim")).filter((f) => /\.(ts|vue)$/.test(f) && !/\.test\.ts$/.test(f)).map((f) => [f, read(`src/sim/${f}`)] as const);

  it("every module it names exists", () => {
    const missing = sources.flatMap(([f, text]) => [...text.matchAll(/["'(]@skittle\/([\w/]+)["')]/g)].filter((m) => !existsSync(join(ENGINE, "src", `${m[1]}.ts`))).map((m) => `${f}: @skittle/${m[1]}`));
    expect(missing, "the engine moved or dropped these modules: change the import").toEqual([]);
  });

  it("every member it reads off one is exported", () => {
    const of = (...files: string[]): Set<string> => new Set(files.flatMap((f) => [...exportsOf(join(ENGINE, "src", `${f}.ts`))]));
    // the names rankings/controller.ts, rileyPages/controller.ts, engine/rileyRun.ts and solver.worker.ts give the engine's modules
    const MODULES: Record<string, Set<string>> = {
      solver: of("solve/solver"), teamrun: of("solve/teamrun"), model: of("page/model", "page/hash", "page/solvestore"), display: of("page/display"),
      panels: of("page/panels", "page/popovers"), table: of("page/table", "page/tableview", "page/tableactions", "page/options"), detail: of("page/detail"),
      pickmenu: of("page/pickmenu"), stats: of("engine/def/stats"), substats: of("echoes/substats"), filterbar: of("page/filterbar"), banners: of("page/banners"),
      loading: of("page/loading"), gear: of("engine/def/gear"), context: of("engine/hooks/context"), unison: of("resonators/unison"), profile: of("shared/profile"),
    };
    const missing = new Set<string>();
    let seen = 0;
    for (const [f, text] of sources.filter(([f]) => /^(rankings\/(controller|solver\.worker)|rileyPages\/controller|engine\/riley(Run|Node))\.ts$/.test(f))) {
      const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");
      const reads = [...code.matchAll(/\b(?:mods|shared|E|e)[!?]?\.(\w+)[!?]?\.([A-Za-z_]\w*)/g)].map((m) => [m[1]!, m[2]!] as const);
      for (const m of code.matchAll(/const \{([^}]*)\} = (?:mods|shared|E|e)[!?]?\.(\w+);/g)) for (const n of m[1]!.split(",")) if (n.trim()) reads.push([m[2]!, n.trim().split(":")[0]!.trim()]);
      for (const [module, name] of reads) {
        const have = MODULES[module];
        if (!have) continue;
        seen++;
        if (!have.has(name)) missing.add(`${f}: ${module}.${name}`);
      }
    }
    expect(seen, "the reader still finds the calls").toBeGreaterThan(60);
    expect([...missing], "the engine renamed or dropped these: change the call").toEqual([]);
  });
});

describe("the two rosters are one", () => {
  const app = new Set(allCharactersList.map((c) => c.key));

  it("every name rewritten by hand (ALIAS) leads to a character the app has", () => {
    expect(Object.entries(ALIAS).filter(([, key]) => !app.has(key)), "src/sim/rankings/rileyNames.ts: ALIAS").toEqual([]);
  });

  it("every character the app has carries stock loops, or is named here as one Riley has no kit for", () => {
    const NO_KIT = ["Chixia", "Lumi", "Youhu", "Yuanwu"]; // take a name out when a regeneration brings its loops
    const have = new Set(manifest.characters);
    expect([...app].filter((k) => !have.has(k) && !have.has(roverTwinOf(k) ?? "")).sort(), `${REGEN}; a resonator without a kit there goes into NO_KIT here`).toEqual(NO_KIT.filter((k) => !have.has(k)));
  });

  it("every weapon a brief names is one the app has", () => {
    const text = JSON.parse(read("src/sim/kits/data/kits.json")) as { kits: Record<string, { loadouts?: Array<{ weapons?: Array<{ name: string } | string> }> }> };
    const names = new Set(Object.values(text.kits).flatMap((k) => (k.loadouts ?? []).flatMap((l) => (l.weapons ?? []).map((w) => (typeof w === "string" ? w : w.name)))));
    expect(names.size).toBeGreaterThan(40);
    expect([...names].filter((n) => !weaponRefOf(n)), "add the name to src/sim/rankings/weaponIcon.ts").toEqual([]);
  });

  it("the briefs and the stock presets cover the same resonators", () => {
    expect(new Set(kitIndex.kits.map((k) => appKeyOf(k.name))), "wuwa-tools rotation-port: node export_kits.mjs (after emit_app_presets.py)").toEqual(new Set(manifest.characters));
  });
});

describe("one game version in every hand-kept file", () => {
  const versions = Object.keys(bannerSeed.releases).sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const now = versions.at(-1)!;

  it("the banner seed's newest release is the one the upgrade costs and Today are written for", () => {
    expect(materials.gameVersion, "wuwa-tools: node materials/materials_sync.mjs --game-version " + now).toBe(now);
    expect(Object.keys(rules.versionEnds), "src/sim/today/data/rules.json: versionEnds").toContain(now);
  });

  it("the Tower seasons follow each other without a gap", () => {
    toa.seasons.slice(1).forEach((s, i) => expect([s.season, s.start], "wuwa-tools: node endgame/toa_sync.mjs").toEqual([toa.seasons[i]!.season + 1, toa.seasons[i]!.end]));
  });
});
