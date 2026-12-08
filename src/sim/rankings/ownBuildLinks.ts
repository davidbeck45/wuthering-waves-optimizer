// Wuthering Tools+ — an older link's Main DPS tag that names the cost's own build, read as the bare chip.
//
// Since Riley's 1cf521c a chip is the bare resonator in a role, and his `applyHash()` reads an older tag through
// `splitTag()`: its chip, plus a cost chip where the build it names is not the cost's own. Under a tier whose grant goes
// to one main DPS (S6R5 DPS, S6R1 DPS, …) his `tagWeapon()` reads a bare standard weapon at the rank a member WITHOUT the
// grant runs, so the main DPS's own build ("Calcharo S6 (main)" at S6R5 DPS, the standard weapon at R5) came back as a
// cost chip for R1 beside it: `#m=CalcharoS6&tc=s6r5m`, which production lists as 3 teams, listed each twice. Links and
// saved views written before 2026-12-08 carry such tags in `m=` / `xm=` (production wrote every chip as its build), and
// a tag at a level the main DPS cannot reach under the tier, which production settled to the tier's build. This writes
// such a token as the bare name before his reader sees it; any other build is left for his reader.
//
// Pure over his modules: `M` is his page model (model.ts), `S` his solver (solve/solver.ts); `cost` a full Team Cost.

/* eslint-disable @typescript-eslint/no-explicit-any */
const MAIN_PARAMS = ["m", "xm"];

/** The bare compact name where compact `token` ("CalcharoS6") is one of the main DPS's cost builds under `cost`, or
 *  that build's weapon at a level out of their reach there; else null. */
export function ownMainBuild(M: any, S: any, token: string, cost: string): string | null {
  const byCompact = M.RESONATOR_NAME_BY_COMPACT as Map<string, string>;
  let compact: string | null = null;
  for (const c of byCompact.keys()) if (token.startsWith(c) && (!compact || c.length > compact.length)) compact = c;
  if (!compact || compact === token) return null;
  const name = byCompact.get(compact)!;
  const tag = `${name} ${token.slice(compact.length).trim()} (main)`;
  const m = M.memberNamed(name, true);
  if (!m) return null;
  // his tags drop the S0 on an older link ("Sigrika R1"): parseTag reads that as S0
  const t = M.parseTag(tag);
  if (t.owner !== name) return null;
  const levels: number[] = M.memberLevels(m, { ...M.filters, cost });
  // either of the tier's cost builds, holding its grant or not: production named both for a main DPS chip
  // (`#m=SigrikaS2R1&tc=s6r5ms2` listed the teams Sigrika leads at S6R5) ...
  for (const holds of [true, false]) {
    const b = S.costBuild(m, cost, holds);
    if (!b) continue;
    const part: string = M.weaponPart(m, m.loadout.refinements[b.weapon][b.refine], cost);
    if (t.part !== part) continue;
    // ... at its own level, or at a level the main DPS cannot reach under the tier: production settled such a level
    // to the tier's (`#m=Sigrika%20R1&tc=s2m` is Sigrika S2R1 there, 22 teams)
    if (t.sequence === b.sequence || !levels.includes(t.sequence)) return compact;
  }
  return null;
}

/** `hash` with each `m=` / `xm=` token that is its main DPS's own build under the hash's tier (`costOf(tc)`) as the
 *  bare name; the hash as given where nothing moved. */
export function ownBuildHash(M: any, S: any, hash: string, costOf: (code: string | null) => string): string {
  const p = new URLSearchParams(hash.replace(/^#/, ""));
  const cost = costOf(p.get("tc"));
  let moved = false;
  for (const key of MAIN_PARAMS) {
    const v = p.get(key);
    if (!v) continue;
    const next = v.split(",").map((t) => ownMainBuild(M, S, t, cost) ?? t);
    if (next.join(",") !== v) { p.set(key, [...new Set(next)].join(",")); moved = true; }
  }
  return moved ? `#${p.toString().replace(/%2C/g, ",")}` : hash;
}
