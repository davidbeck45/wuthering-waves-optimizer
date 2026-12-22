// Wuthering Tools+: no generated file may name a resonator the app has no character for.
// Riley's wuwa_calc carries kits ahead of the game (Anna and Lucielle on his c37c7f4, Hsin and Suoming before their
// release); the generators in wuwa-tools leave them out by one rule (a team the app cannot field counts for nothing).
// This reads his roster off his kit files, keeps the names the app does not register, and fails if any of them shows
// up in a file this app ships from those generators.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { isRosterCharacter } from "../display/names";

const ROOT = join(__dirname, "../../../");
const walk = (dir: string, ext: string): string[] =>
  readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p, ext) : p.endsWith(ext) ? [p] : [];
  });

// the same app keys the generators use (rotation-port's ALIAS)
const ALIAS: Record<string, string> = {
  Xuanling: "YangyangXuanling", "Electro Rover": "Roverelectrofemale", "Aero Rover": "RoverAeroFemale",
  "Spectro Rover": "RoverSpectroFemale", "Havoc Rover": "RoverHavocFemale", "Luuk Herssen": "LuukHerssen", "Xiangli Yao": "XiangliYao",
};
const appKeyOf = (name: string): string => ALIAS[name] ?? name.replace(/ /g, "");

const rileyRoster = (): string[] => {
  const names = new Set<string>();
  // his playable resonators live in the element folders (aero/, electro/ …); the files beside them are the engine's own
  // stand-ins (tunebreak.ts's "Tune Break" enemy, status.ts)
  const dir = join(ROOT, "vendor/wuwa_calc/src/resonators");
  const kitFiles = readdirSync(dir).filter((f) => statSync(join(dir, f)).isDirectory()).flatMap((f) => walk(join(dir, f), ".ts"));
  for (const file of kitFiles) {
    // the fields ahead of `name` are read past (his 87afee7 put `release: 1.0,` between `id` and `name`)
    for (const m of readFileSync(file, "utf8").matchAll(/new Resonator\(\{[^}]*?\bname:\s*"([^"]+)"/g)) names.add(m[1]!);
  }
  return [...names];
};

const GENERATED = [
  ...walk(join(ROOT, "src/sim/presets/data"), ".json"),
  ...walk(join(ROOT, "src/sim/kits/data"), ".json"),
  join(ROOT, "src/sim/rankings/__fixtures__/wuwaCalcLoops.json"),
  // the upgrade costs come from the game's own tables, which hold what is to be released too: version 4.0's first run
  // wrote Lucielle's
  join(ROOT, "src/sim/materials/data/materials.json"),
];

describe("generated data names only resonators the app has", () => {
  const roster = rileyRoster();
  const missing = roster.filter((name) => !isRosterCharacter(appKeyOf(name)));

  it("reads Riley's roster off his kit files", () => {
    expect(roster.length).toBeGreaterThan(50);
    expect(roster).toContain("Calcharo");
    expect(roster).not.toContain("Tune Break");
  });

  it("no generated file names a resonator the app has no character for", () => {
    const hits: string[] = [];
    for (const file of GENERATED) {
      let text = readFileSync(file, "utf8");
      // the one place the names stand on purpose: the manifest's release tripwire (`notInApp`, wuwaCalcPresets.test.ts),
      // which no page reads and which fails once the app registers one of them, saying "regenerate the presets"
      if (file.endsWith("presets/data/manifest.json")) {
        const { notInApp: _tripwire, ...rest } = JSON.parse(text) as Record<string, unknown>;
        text = JSON.stringify(rest);
      }
      for (const name of missing) {
        if (new RegExp(`\\b${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(text)) hits.push(`${file.slice(ROOT.length)}: ${name}`);
      }
    }
    expect(hits).toEqual([]);
  });
});
