// Wuthering Tools+ — Roster value's answer, read off the table Riley's value.ts has just drawn (its compute() and
// render() are private to it, as the Tier list's are: tierBoard.ts), never computed a second time: who would add the
// most of the resonators not ticked, and who the account leans on most of the ticked ones. DOM in, plain data out.
import { rankingsTargetOf } from "./links";

export interface RosterPick {
  /** Riley's resonator name ("Havoc Rover") */
  name: string;
  /** the name as the table writes it, with the way they are played and what they cost ("Hsin (Flare) R1") */
  label: string;
  icon: string;
  /** the figure as printed ("9,012") */
  figure: string;
  /** the /rankings address of the team that earns it, or null */
  team: string | null;
}
export interface RosterAnswer {
  /** what the figures are: the heading's click switches them */
  mode: "score" | "dpr";
  /** the account's own figure as printed ("87,116") */
  total: string;
  notOwned: RosterPick[];
  owned: RosterPick[];
}

export const ANSWER_ROWS = 3;

/** null until a table with resonators in it is drawn. */
export function parseRoster(app: ParentNode): RosterAnswer | null {
  if (!app.querySelector("input[data-name]")) return null;
  const mode = /DPR/.test(app.querySelector(".modehead")?.textContent ?? "") ? "dpr" : "score";
  const total = /([\d,.]+[KMB]?)\s*$/.exec(app.querySelector(".summary-label .hint")?.textContent?.trim() ?? "")?.[1] ?? "";
  const side = (n: 0 | 1): RosterPick[] => {
    const out: RosterPick[] = [];
    for (const row of app.querySelectorAll(".trow:not(.thead)")) {
      const sec = row.querySelectorAll(":scope > .sec")[n];
      const name = sec?.querySelector("input[data-name]")?.getAttribute("data-name");
      if (!sec || !name) continue;
      const cell = sec.querySelector(".total");
      const figure = cell?.textContent?.trim() ?? "";
      // sorted by the figure: the first that adds nothing ends the list
      if (!/[1-9]/.test(figure)) break;
      const href = cell?.querySelector("a")?.getAttribute("href");
      out.push({
        name,
        label: sec.querySelector(".res-label")?.textContent?.trim() || name,
        icon: sec.querySelector("img")?.getAttribute("src") ?? "",
        figure,
        team: href ? rankingsTargetOf(href) : null,
      });
      if (out.length === ANSWER_ROWS) break;
    }
    return out;
  };
  return { mode, total, notOwned: side(0), owned: side(1) };
}
