// Wuthering Tools+ — what each resonator wears, from the stores' plain data, as `wornPicks.ts` looks it up on
// wuwa_calc's lists. Main thread / Node: it reads this app's echo tables, which the solver worker never loads.
import { resolveCharacterEchoes } from "../../calculator/buildCharacterContext";
import { mainEchoesData } from "../../echoes/index";
import { echoSetLabelMap } from "../../echoes/stats";
import { buildRollsOf } from "../rankings/myBuilds";
import { rileyNameOf, standsForKit } from "../rankings/rileyNames";
import { echoIdOf, setIdOf } from "./gearNames";
import type { WornGear } from "./wornPicks";

interface EchoLike {
  type?: number | string | null;
  echo?: string | null;
  echoSet?: string | null;
  stat?: string | null;
}

/** The set pieces a build counts: the echoes' own sets, or the bonuses the player chose by hand in the calculator
 *  (`setOverride`: "Crown of Valor 3 Set"), which is what its damage counts then. */
function setsOf(data: Record<string, any>, echoes: readonly EchoLike[]): WornGear["sets"] {
  const pieces = new Map<string, number>();
  if (data.setOverride) {
    for (const bonus of Object.values(data.echoSetBonus ?? {})) {
      const m = /^(.+) (\d+) Set$/.exec(String(bonus ?? ""));
      if (m) pieces.set(m[1]!, Math.max(pieces.get(m[1]!) ?? 0, Number(m[2])));
    }
  } else {
    for (const e of echoes) {
      const label = e.echoSet ? echoSetLabelMap[e.echoSet] : null;
      if (label) pieces.set(label, (pieces.get(label) ?? 0) + 1);
    }
  }
  return [...pieces].sort((a, b) => b[1] - a[1]).map(([label, n]) => ({ id: setIdOf(label), label, pieces: n }));
}

function gearOf(data: Record<string, any>, inventoryEchoes: any[]): WornGear | null {
  const slots = resolveCharacterEchoes(data?.echoes, inventoryEchoes) as EchoLike[];
  const worn = slots.filter((e) => e?.echo);
  if (!worn.length) return null;
  const main = slots[0]?.echo ?? null;
  const label = main ? String((mainEchoesData as Record<string, { name: string }>)[main]?.name ?? main).replace(/^Phantom:\s*/i, "") : "";
  return {
    echoes: worn.length,
    sets: setsOf(data, worn),
    main: main ? { id: echoIdOf(label), label } : null,
    stats: worn
      .filter((e) => e.type && e.stat)
      .map((e): [number, string] => [Number(e.type), String(e.stat)])
      .sort((a, b) => b[0] - a[0] || (a[1] < b[1] ? -1 : 1)),
  };
}

/** Each character's worn echoes by wuwa_calc's resonator name; one with none is left out. `builds`: whose substats the
 *  engine gets, the "My build" spreads (`buildRollsOf`), where the caller has them already. */
export function wornGearOf(
  characters: Record<string, Record<string, any>>,
  inventoryEchoes: readonly unknown[],
  builds: ReadonlyArray<{ name: string }> = buildRollsOf(characters ?? {}, inventoryEchoes as any[]),
): Record<string, WornGear> {
  const out: Record<string, WornGear> = {};
  const rolled = new Set(builds.map((b) => b.name));
  for (const [key, data] of Object.entries(characters ?? {})) {
    if (!standsForKit(key, characters)) continue;
    const gear = gearOf(data, inventoryEchoes as any[]);
    const name = rileyNameOf(key);
    if (gear) out[name] = rolled.has(name) ? gear : { ...gear, noSubstats: true };
  }
  return out;
}
