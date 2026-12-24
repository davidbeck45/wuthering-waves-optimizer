// Wuthering Tools+: whose pictures scripts/skittle-sync.mjs may copy. Released content only: Riley's engine holds
// resonators ahead of the game, and the app's own list (src/characters/characters.ts, where Ryan adds a resonator with
// their release) is what says who is out. Nobody keeps a list by hand: a new resonator of Riley's stays out by itself and
// comes in by itself.
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { allCharactersList } from "../src/characters/characters.ts";
import { appKeyOf } from "../src/sim/rankings/rileyNames.ts";

const walk = (dir) => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)) : [join(dir, f)]));

/** Everybody the engine at `sub` has a kit for: `{ id, name }`, read off the source. */
export function rosterOf(sub) {
  return walk(join(sub, "src/resonators")).filter((f) => f.endsWith(".ts")).flatMap((f) =>
    [...readFileSync(f, "utf8").matchAll(/new Resonator\(\{\s*id: (\d+),[^{}]*?name: "([^"]+)"/g)].map((m) => ({ id: m[1], name: m[2] })));
}

/** `{ allows, heldBack }`: whether a picture's file name may be copied from a kind's folder, and whom it keeps out (the
 *  engine's own stand-in for the enemy among them, who has no picture).
 *  A portrait whose id no kit carries is kept out too: nobody can say whose it is. */
export function releasedOf(roster, appKeys = new Set(allCharactersList.map((c) => c.key))) {
  if (roster.length < 40) throw new Error(`skittle-sync: only ${roster.length} resonators read from the engine's source: its kits are written another way now, look at rosterOf()`);
  const isOut = (r) => appKeys.has(appKeyOf(r.name));
  const ids = new Set(roster.filter(isOut).map((r) => r.id));
  const held = roster.filter((r) => !isOut(r));
  const heldNames = new Set(held.flatMap((r) => [r.id, r.name.toLowerCase().replace(/ /g, "_"), r.name.toLowerCase().replace(/ /g, "")]));
  return {
    allows(kind, file) {
      const base = file.replace(/\.[a-z]+$/, "");
      if (heldNames.has(base)) return false;
      return kind !== "resonators" || !/^\d+$/.test(base) || ids.has(base);
    },
    heldBack: held,
  };
}
