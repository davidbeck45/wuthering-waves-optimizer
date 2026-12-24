/**
 * Wuthering Tools+: how the Tools+ specs (the root ones in cypress/e2e that Ryan's app does not have) are cut into
 * jobs. Kept out of e2eShards.ts so that a merge meets three lines there, not a list.
 *
 * `plus-dev-*` run on the dev server: their tests hold or name a source file (/src/..., the plus worker), which a
 * build serves under another name. Everything else runs on the built site. A spec without a time counts as a minute,
 * so a new one always lands somewhere and nothing has to be listed by hand. The times (e2ePlusTimes.json) are seconds
 * on GitHub's dev server on 2026-12-23; only their proportions matter. A new root spec of Ryan's lands in a plus job
 * until its name stands in RYAN.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import times from "./e2ePlusTimes.json";

const DEV = new Set(`backups bootHold buffFinder buildAccount buildTeam buildTeamErTies damageAnatomy kit optimizerExact
 optimizerRunEnds rankingsFloating rankingsSoFar rileyLeftEarly rileyNoContact rosterCard savedResults
 shellRouteProgress shellToastsPhone toa todayAccount`.split(/\s+/));
const RYAN = new Set(`contentLanguage dialogHeader dialogScrollbarGutter guideDrawer infoGuides infoWorkspaceFlagged navLogo
 navUtilityMenuFlagged navV3 pageTitles scanners settingsWorkspaceFlagged toastOverModal uiVersion updatesWorkspaceFlagged`.split(/\s+/));
const seconds = times as Record<string, number>;

function bins(specs: string[], count: number): string[][] {
  const out = Array.from({ length: count }, () => ({ sum: 0, specs: [] as string[] }));
  const time = (s: string) => seconds[s] ?? 60;
  for (const spec of [...specs].sort((a, b) => time(b) - time(a) || a.localeCompare(b))) {
    const least = out.reduce((m, b) => (b.sum < m.sum ? b : m));
    least.sum += time(spec);
    least.specs.push(`cypress/e2e/${spec}.cy.ts`);
  }
  return out.map((b) => b.specs);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../cypress/e2e");
const all = fs.readdirSync(root).filter((f) => f.endsWith(".cy.ts")).map((f) => f.slice(0, -6)).filter((s) => !RYAN.has(s));
const named = (prefix: string, cut: string[][]) => Object.fromEntries(cut.map((specs, i) => [`${prefix}-${i + 1}`, specs]));

export const PLUS_SHARDS: Record<string, string[]> = {
  ...named("plus-dev", bins(all.filter((s) => DEV.has(s)), 3)),
  ...named("plus", bins(all.filter((s) => !DEV.has(s)), 5)),
};
export const RYAN_ROOT_SPECS = [...RYAN];
