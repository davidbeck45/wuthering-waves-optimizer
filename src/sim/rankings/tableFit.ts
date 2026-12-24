// Wuthering Tools+ (batch 36): Riley's team table on a page it is too wide for: a tablet, half a desktop's screen, the
// page beside the docked Ask panel. With the three Personal columns it opens itself beside its Weapon columns it is
// 1,156 px wide, so at 820 px the team's damage, the figure the page is for, was cut in half at the right edge and the way
// into a team stood outside it. Three steps, each only as far as it has to go: the Personal columns shut, "view rotation"
// is its arrow alone and stays at the edge, and the three names share what is left before the damage. Before any of them the
// Weapon columns nobody asked for fold (`wordsShut`): what they say stands on the team's own page too.
// controller.ts `fitPass` measures the table and does what this says; a phone (under 768 px) has the cards instead.

/** what a heading of Riley's table stands over */
export type HeadKind = "name" | "personal" | "gear" | "total" | "share" | "way" | "pin";
export interface Head {
  kind: HeadKind;
  width: number;
  /** a Weapon column nobody asked for: it opened for a weapon that is not the resonator's usual one */
  word?: boolean;
}
export interface TableFit {
  /** the slots (Riley's 0 to 2) whose Personal column shuts */
  shut: number[];
  /** "view rotation" is its arrow, at the page's right edge */
  arrow: boolean;
  /** the three name columns' width, null: as wide as their names, sharing what is left */
  name: number | null;
}
export const ARROW_PX = 36;
/** a portrait and about twelve letters ("Aemeath (Rup…"). Narrower than this, unless the names are that short themselves,
 *  and the table scrolls sideways as it always did */
export const NAME_MIN_PX = 130;

/** The headings by slot: a name and what stands behind it, up to the next name or the team's damage. */
function slots(heads: Head[]): Head[][] {
  const out: Head[][] = [];
  for (const head of heads) {
    if (head.kind === "name") out.push([head]);
    else if (head.kind === "total") break;
    else out[out.length - 1]?.push(head);
  }
  return out;
}
const sum = (heads: Head[]): number => heads.reduce((a, h) => a + h.width, 0);

/**
 * What the table has to give up to fit.
 * @param room   the width the table may take without scrolling sideways
 * @param reach  from the table's left edge to the page's right edge: the arrow stands there when the rest runs on
 * @param held   the reader pressed a Slot heading or compares something: the Personal columns are theirs, none is shut
 */
export function fitTable(heads: Head[], { room, reach, held }: { room: number; reach: number; held: boolean }): TableFit {
  const fits: TableFit = { shut: [], arrow: false, name: null };
  if (sum(heads) <= room + 1) return fits;
  const bySlot = slots(heads);
  const shut = held ? [] : bySlot.flatMap((slot, i) => (slot.some((h) => h.kind === "personal") ? [i] : []));
  const left = heads.filter((h) => !(h.kind === "personal" && shut.some((i) => bySlot[i]!.includes(h))));
  if (sum(left) <= room + 1) return { ...fits, shut };
  const short = left.map((h) => (h.kind === "way" ? { ...h, width: ARROW_PX } : h));
  if (sum(short) <= room + 1) return { shut, arrow: true, name: null };
  // still too wide: the share of the top row and the pin are left to a scroll sideways, the damage ends at the arrow
  const names = short.filter((h) => h.kind === "name");
  const total = short.find((h) => h.kind === "total")?.width ?? 0;
  const between = sum(slots(short).flatMap((slot) => slot.slice(1)));
  const name = names.length ? Math.floor((reach - total - ARROW_PX - between) / names.length) : 0;
  return { shut, arrow: true, name: name >= Math.min(NAME_MIN_PX, ...names.map((n) => n.width)) ? name : null };
}

/** Whether the Weapon columns nobody asked for have to go: the table is too wide with them. */
export const wordsShut = (heads: Head[], room: number): boolean => heads.some((h) => h.word) && sum(heads) > room + 1;

/** Whether Personal columns shut for want of room go back up: there is room for all that stood before. */
export const fitsAgain = (stood: number, room: number): boolean => stood <= room + 1;
