// Wuthering Tools+ — the tags a resonator's name stands for under the Team Cost on screen.
//
// A name in Riley's resonator filter is one build of that resonator ("Sigrika S2R1"). A cost that lifts everyone has
// one build each, so a bare name ("teams with Sigrika") is that build (his `costTag`). A cost whose grant goes to one
// main DPS (`grantToOne`: S2R1 DPS, S3R1 DPS, S6R1 DPS, S6R5 DPS, with or without S2R1 supports) has two: the build
// holding the grant, which a team they lead runs, and the build without it, which every other team runs. His
// `costTag` names the second alone, and his `teamWanted()` strikes out every team whose member reaches no level an
// include of theirs names: "Sigrika S2R1" beside a team she leads at S6 listed no team at all (David, from his phone,
// 2026-12-05: "I filter for a main dps nothing shows up even though I know that there are"), and a resonator who also
// supports kept only the teams they do not lead. His own Team Cost select carries a tag to both (`carryTags`); this
// names both for a bare name, by the same rule: the holding build where some team hands them the grant, the other
// where some team leaves it to somebody else.
//
// Pure over his modules: `M` is his page model (model.ts), `S` his solver (solve/solver.ts).

/* eslint-disable @typescript-eslint/no-explicit-any */
type MemberLike = { name: string; mainDps: boolean; loadout: any };

/** A member's build under the cost on screen as their tag, holding its grant or not (his model.ts `buildTag`, which he
 *  does not export). Null below every level their rotation covers. */
function buildTag(M: any, S: any, m: MemberLike, holds: boolean): string | null {
  const cost = M.filters.cost;
  const b = S.costBuild(m, cost, holds);
  return b ? M.joinTag(m.name, b.sequence, M.weaponPart(m, m.loadout.refinements[b.weapon][b.refine], cost), m.mainDps) : null;
}

/** A resonator's cost builds under the cost on screen, by role: `hold` the builds they run where a team hands them
 *  the cost's grant, `rest` where a team leaves it to somebody else (his `carryTags()` rule). Where the cost lifts
 *  everyone the two are the same builds. Walked over every team, since a resonator may have more than one loadout and
 *  each names its own build (Electro Rover leads on "Electro Rover S6R1" and supports on "Electro Rover S6"). */
export function costRolesOf(M: any, S: any, name: string, mdps?: boolean): { hold: string[]; rest: string[] } {
  const rest = new Set<string>();
  const hold = new Set<string>();
  for (const ms of Object.values(M.TEAMS) as MemberLike[][]) {
    const i = ms.findIndex((m) => m.name === name && (mdps === undefined || m.mainDps === mdps));
    if (i < 0 || !ms.every((m) => S.hasBuild(m, M.filters))) continue;
    const holders: number[] = S.grantHolders(ms, M.filters);
    const h = holders.includes(i) ? buildTag(M, S, ms[i]!, true) : null;
    const r = holders.length === 1 && holders[0] === i ? null : buildTag(M, S, ms[i]!, false);
    if (h) hold.add(h);
    if (r) rest.add(r);
  }
  return { hold: [...hold], rest: [...rest] };
}

/** Every tag `name` runs as a cost build on some team under the cost on screen: the builds without the grant first,
 *  then the builds holding it. Empty for a name no team fields. */
export function costTagsOf(M: any, S: any, name: string, mdps?: boolean): string[] {
  const first: MemberLike | undefined = M.memberNamed(name, mdps);
  if (!first) return [];
  const { hold, rest } = costRolesOf(M, S, name, mdps);
  const tags = [...new Set([...rest, ...hold])];
  return tags.length ? tags : [M.costTag(first)];
}

/** A bare name in the filter ("Sigrika", what plus's chips, links and saved views write) becomes that resonator's cost
 *  builds, as an include or as a Without. A bare name that is itself one of the builds ("Phrolova" under S0R1 DPS ·
 *  R0 supports) stays where it is and the others join it, so a second read moves nothing. */
export function bareNamesToBuilds(M: any, S: any): void {
  const map = M.resonatorFilters as Map<string, "include" | "exclude">;
  for (const [tag, mode] of [...map]) {
    // since his 87afee7 a tag names one role: "Phrolova (main)" or "Phrolova", and becomes that role's builds alone
    if (M.bareTag(tag) !== tag) continue;
    const builds = costTagsOf(M, S, M.tagOwner(tag), M.parseTag(tag).mdps);
    if (!builds.length) continue;
    if (!builds.includes(tag)) map.delete(tag);
    for (const build of builds) if (!map.has(build)) map.set(build, mode);
  }
}

/** What `carryCostBuilds` needs of the tier being left: each tag that was a cost build of its resonator, and in which
 *  role. Read before his `applyHash()` moves the cost. */
export type CostBuilt = Map<string, { owner: string; hold: boolean; rest: boolean }>;
export function costBuiltOf(M: any, S: any): CostBuilt {
  const out: CostBuilt = new Map();
  const roles = new Map<string, { hold: string[]; rest: string[] }>();
  for (const tag of (M.resonatorFilters as Map<string, string>).keys()) {
    const owner: string = M.tagOwner(tag);
    if (!roles.has(owner)) roles.set(owner, costRolesOf(M, S, owner));
    const r = roles.get(owner)!;
    if (r.hold.includes(tag) || r.rest.includes(tag)) out.set(tag, { owner, hold: r.hold.includes(tag), rest: r.rest.includes(tag) });
  }
  return out;
}

/** A tier picked in the account bar: each tag that was the old tier's build of its resonator becomes the new tier's,
 *  role for role (his `carryTags()`): the build that held the grant becomes the build holding it, the other the other,
 *  and where the new tier has no build of theirs in that role, the one it has. A tag in both roles (any tier that
 *  lifts everyone) becomes both. An include stays an include and a Without a Without: "Phrolova S2R1" hidden under
 *  S6R5 DPS · S2R1 supports (the teams she supports) is "Phrolova R1" hidden under S6R5 DPS · S0R1 supports, never
 *  her led teams too. A tag that was no cost build stays as written. */
export function carryCostBuilds(M: any, S: any, built: CostBuilt): void {
  const map = M.resonatorFilters as Map<string, "include" | "exclude">;
  const next = new Map<string, "include" | "exclude">();
  const roles = new Map<string, { hold: string[]; rest: string[] }>();
  for (const [tag, mode] of map) {
    const was = built.get(tag);
    let to = [tag];
    if (was) {
      if (!roles.has(was.owner)) roles.set(was.owner, costRolesOf(M, S, was.owner));
      const now = roles.get(was.owner)!;
      const out = [...(was.rest ? now.rest : []), ...(was.hold ? now.hold : [])];
      // never into the other role (his 87afee7: a tag's " (main)" is its role)
      const same = (t: string): boolean => M.parseTag(t).mdps === M.parseTag(tag).mdps;
      to = out.filter(same).length ? out.filter(same) : [...now.rest, ...now.hold].filter(same);
      if (!to.length) to = [tag];
    }
    for (const t of to) if (!next.has(t)) next.set(t, mode);
  }
  map.clear();
  for (const [tag, mode] of next) map.set(tag, mode);
}

/** After his `settleLevels()`, under a cost whose grant goes to one main DPS: a resonator whose includes are only cost
 *  builds of theirs gets every cost build they run on some team. His `tagHolds()` already reads either cost build as
 *  standing for the other on a row ("Phrolova R1 under s3m is also her S3R1 where she holds it"), but his
 *  `teamWanted()` asks for an include at a level the member reaches on that team, and his settle, his banner click and
 *  a link written before this fix name one build: "Sigrika S2R1" listed nothing, "Phrolova S2R1" only the teams she
 *  does not lead. An include that is no cost build (an S1 of the player's picking, another weapon) is left as set, and
 *  so is a resonator whose Sequences are compared (every level is open there). The result holds under his next
 *  settle: only builds at a level they reach. True where a filter moved. */
export function bothCostBuilds(M: any, S: any): boolean {
  if (!S.grantToOne(M.filters.cost)) return false;
  const map = M.resonatorFilters as Map<string, "include" | "exclude">;
  const reach = new Map<string, Set<number>>();
  for (const ms of Object.values(M.TEAMS) as MemberLike[][]) for (const m of ms) {
    if (!reach.has(m.name)) reach.set(m.name, new Set());
    for (const n of M.memberLevels(m) as number[]) reach.get(m.name)!.add(n);
  }
  let moved = false;
  // one slot at a time: a resonator in one role (his 87afee7 `bareTag`: "Phrolova (main)", "Phrolova")
  for (const slot of new Set([...map.keys()].map((tag) => M.bareTag(tag) as string))) {
    const name: string = M.tagOwner(slot), mdps: boolean = M.parseTag(slot).mdps;
    const levels = reach.get(name);
    const m: MemberLike | undefined = M.memberNamed(name, mdps);
    if (!m || !levels?.size || (M.filters.sequences as string[]).includes(name)) continue;
    const includes = [...map].filter(([tag, mode]) => mode === "include" && M.bareTag(tag) === slot).map(([tag]) => tag);
    const tiers = [buildTag(M, S, m, true), buildTag(M, S, m, false)];
    if (!includes.length || !includes.every((tag) => tiers.includes(tag))) continue;
    const builds = costTagsOf(M, S, name, mdps).filter((tag) => levels.has(M.parseTag(tag).sequence) && map.get(tag) !== "exclude");
    if (!builds.length || (builds.length === includes.length && builds.every((tag) => includes.includes(tag)))) continue;
    for (const tag of includes) map.delete(tag);
    for (const tag of builds) map.set(tag, "include");
    moved = true;
  }
  return moved;
}
