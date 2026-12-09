// Wuthering Tools+: which saved /rankings view (RankingsAccountBar.vue, `wtplus:rankings:views`) the page is showing.
import { markRoles } from "./roleLinks";

/** The hash parameters that name resonators, which Riley's e7a10a9 suffixed with a chain level (`r=CartethyiaS6`) and
 *  his c37c7f4 with a build (`r=CartethyiaS6R5`); his 87afee7 split them by role (`m=`, `r=`, `xm=`, `xr=`). */
const RESONATOR_PARAMS = new Set(["m", "r", "xm", "xr", "x"]);

/** A hash's parameters in a fixed order, without a team page's own (`team=`, `t=`): his `syncHash()` writes them in
 *  his own order, so a view saved from the bar still reads as the current one once his page has rewritten the URL. */
export function canonHash(h: string): string {
  const p = [...new URLSearchParams(h.replace(/^#/, ""))].filter(([k]) => k !== "team" && k !== "t");
  return p.sort(([a], [b]) => a.localeCompare(b) || 0).map(([k, v]) => `${k}=${v}`).join("&");
}

/** A list's entries by resonator. An entry is the compact name, then a build ("PhrolovaS2R1", "CartethyiaR1",
 *  "CartethyiaS2 Cosmic Ripples R3", "Cartethyia Cosmic Ripples R3"); a compact name has no space in it. */
function byOwner(list: string): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const token of list.split(",").filter(Boolean)) {
    const owner = token.split(" ")[0]!.replace(/(?:S\d(?:R\d)?|R\d)$/, "");
    out.set(owner, (out.get(owner) ?? new Set()).add(token));
  }
  return out;
}

/**
 * Whether the page at `now` is the saved view `saved`. A view saved before his level filters reads `r=Cartethyia`; the
 * page settles that to the tier's level (`r=CartethyiaS6` at S6R5) as it opens it, so a resonator saved without a
 * level matches that resonator at any level (the tier, `tc=`, is compared as it is). Everything else must be equal.
 */
export function viewMatches(saved: string, now: string): boolean {
  // a With (sub) view saved before batch 26 reads `r=CiacconaR1` with no role mark: the page opens it with plus's `rl=1`
  // put back (controller.ts keepRoleMark), so both hashes are read with the same mark
  const marked = (h: string): string => canonHash(markRoles(new URLSearchParams(h.replace(/^#/, ""))).toString());
  const a = marked(saved), b = marked(now);
  if (a === b) return true;
  const pa = a ? a.split("&") : [], pb = b ? b.split("&") : [];
  if (pa.length !== pb.length) return false;
  return pa.every((kv, i) => {
    if (kv === pb[i]) return true;
    const [ka, va = ""] = kv.split("="), [kb, vb = ""] = pb[i]!.split("=");
    if (ka !== kb || !RESONATOR_PARAMS.has(ka!)) return false;
    // since his c37c7f4 the page settles a bare name to the tier's build ("CartethyiaS6R5", "CartethyiaR1"), and to two
    // builds where the tier's upgrade goes to one main DPS ("PhrolovaS2R1,PhrolovaS6R5", plus's costTags.ts until 1cf521c): the entries are
    // read resonator by resonator, in any order
    const kept = byOwner(va), shown = byOwner(vb);
    if (kept.size !== shown.size) return false;
    return [...kept].every(([owner, was]) => {
      const is = shown.get(owner);
      if (!is) return false;
      // since his 1cf521c the page writes a chip bare ("Calcharo") whatever builds the view saved ("CalcharoS6"); a build
      // the view picked beside the chip reads back with its cost chip (`c=`), another parameter, so it is told apart there
      return (was.size === 1 && was.has(owner)) || (is.size === 1 && is.has(owner))
        || (was.size === is.size && [...was].every((t) => is.has(t)));
    });
  });
}
