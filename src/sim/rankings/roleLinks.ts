// Wuthering Tools+ — a /rankings link written before Riley's 87afee7, read in his roles.
//
// Until 87afee7 his resonator filter had no roles: `r=Name` was "teams with Name" and `x=Name` "teams without Name".
// Since then every filter names one role (vendor/wuwa_calc/src/page/hash.ts `TAG_PARAMS`): `m=` includes a resonator as
// the team's main DPS, `r=` as anyone else, `xm=` / `xr=` hide them in that role. Read as written, a live-site link
// such as `#r=Cartethyia` opened every team (Cartethyia is nobody's support, so his `r=` names no build) and
// `#r=Phrolova` only the teams Phrolova supports. Every old link (a pasted address, a bookmark, a saved view, a writer
// in plus that offers one resonator with no role) is translated once, before his `applyHash()` reads it:
//
//   x=Name  → xm=Name and xr=Name (out in every role, as it was)
//   r=Name  → m=Name where the resonator leads some team at the link's Team Cost, else r=Name
//
// Only a bare name moves. A build ("PhrolovaR1") is what his own page writes into `r=` for a teammate, and a hash his
// `syncHash()` wrote must read back as itself on a reload or Back. (Where a cost's teammate build is the bare name
// itself, an S0 build at S0R0 all or S0R1 DPS · R0 supports, a reload reads it as the main DPS: the one case left.)
//
// A link is old when it has no role parameter of his (`m=`, `xm=`, `xr=`) and no `rl=1`. Plus's own chips write `rl=1`
// beside a role-explicit `r=` (a "With" chip on a resonator who also leads must stay `r=`); a marked link is read as
// written, and his `syncHash()` drops the mark on its next write, by which time the names are builds. Pure.

/** Plus's mark on a link whose `r=` already means his role (a teammate, not the main DPS). */
export const ROLE_MARK = "rl";
/** His role parameters (87afee7): a link carrying one was written in roles. */
const ROLE_PARAMS = ["m", "xm", "xr"] as const;

const tokens = (p: URLSearchParams, key: string): string[] => (p.get(key) ?? "").split(",").filter(Boolean);
const put = (p: URLSearchParams, key: string, list: string[]): void => {
  const uniq = [...new Set(list)];
  if (uniq.length) p.set(key, uniq.join(","));
  else p.delete(key);
};

/**
 * The link's parameters in his roles, or null where nothing changes. `leads(token, cost)` is true where the token is a
 * bare resonator name ("Phrolova", never a build such as "PhrolovaS2R1") that leads some team at that Team Cost code
 * (`tc=`, "" for his default).
 */
export function legacyRoleParams(params: URLSearchParams, leads: (token: string, cost: string) => boolean, ledWith?: LedWith): URLSearchParams | null {
  const p = new URLSearchParams(params);
  let changed = false;
  // the mark stays in the link (his next `syncHash()` drops it): a reload or Back must read a marked link the same way
  if (p.has(ROLE_MARK)) return null;
  const roled = ROLE_PARAMS.some((k) => p.has(k));
  // `x=` is never his any more (he writes `xr=`): every one is an old Without, in every role
  const out = tokens(p, "x");
  if (out.length || p.has("x")) {
    put(p, "xm", [...tokens(p, "xm"), ...out]);
    put(p, "xr", [...tokens(p, "xr"), ...out]);
    p.delete("x");
    changed = true;
  }
  if (!roled) {
    const cost = p.get("tc") ?? "";
    const named = tokens(p, "r");
    let main = named.filter((t) => leads(t, cost));
    // a team's names (plus's "find a team with these three"): a team has one main DPS, so where two of them lead, the
    // one who leads the most teams fielding the others is the main DPS and the rest are subs; none at all keeps all
    if (main.length > 1 && ledWith) {
      const score = main.map((t) => ledWith(t, named.filter((o) => o !== t), cost));
      const best = Math.max(...score);
      if (best > 0) main = [main[score.indexOf(best)]!];
    }
    if (main.length) {
      put(p, "m", [...tokens(p, "m"), ...main]);
      put(p, "r", named.filter((t) => !main.includes(t)));
      changed = true;
    }
  }
  if (!changed) return null;
  // his own order puts the resonator params first; keep the rest where they were
  const first = ["m", "r", "xm", "xr"].filter((k) => p.has(k)).map((k): [string, string] => [k, p.get(k)!]);
  const rest = [...p].filter(([k]) => !["m", "r", "xm", "xr"].includes(k));
  return new URLSearchParams([...first, ...rest]);
}

/** How many teams at Team Cost code `cost` the resonator `main` names leads with every one of `others` on the team. */
export type LedWith = (main: string, others: string[], cost: string) => number;

/** `legacyRoleParams` over a hash string ("#tc=s6r5&r=Cartethyia"); the hash as given where nothing changes. */
export function legacyRoleHash(hash: string, leads: (token: string, cost: string) => boolean, ledWith?: LedWith): string {
  const p = legacyRoleParams(new URLSearchParams(hash.replace(/^#/, "")), leads, ledWith);
  if (!p) return hash;
  const text = p.toString().replace(/%2C/gi, ",");
  return text ? `#${text}` : "";
}

/** A link plus writes from a resonator chip or picker, already in his roles: the mark keeps a teammate `r=` as it is. */
export function markRoles(params: URLSearchParams): URLSearchParams {
  const p = new URLSearchParams(params);
  if (p.has("r") && !ROLE_PARAMS.some((k) => p.has(k))) p.set(ROLE_MARK, "1");
  else p.delete(ROLE_MARK);
  return p;
}
