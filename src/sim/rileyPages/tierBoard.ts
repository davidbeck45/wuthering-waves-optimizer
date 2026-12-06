// Wuthering Tools+ — the Tier list's Board view (TierBoard.vue): Riley's tier list as portraits in T0 to T4 bands.
//
// One source of truth: the board is read off the table his tierlist.ts has just drawn (`parseTierTable`), after each
// of his redraws, never computed a second time. His tierlist.ts exports nothing (compute() and render() are private
// to his module), so the drawn rows are the only place his tiers exist outside it; reading them means the board can
// only show what his table shows, at the same Team Cost, Matrix setting and "My account" state. DOM-free apart from
// `parseTierTable`, which takes any element (a jsdom one in the tests).

import { costLabel } from "../kits/kits";

export const BLOCKS = ["Main DPS", "Sub DPS", "Support"] as const;
export const TIER_NAMES = ["T0", "T1", "T2", "T3", "T4"] as const;
/** His tier colours (tierlist.ts TIERS, read through his index.css :root since 97e3b9d: T0 --red, T2 --amber, T3 --mint,
 *  T4 --accent), the accents of the bands; the image uses them as they are. tierBoard.test.ts reads his two files. */
export const TIER_COLORS: Record<string, string> = { T0: "#e5484d", T1: "#f0883e", T2: "#f0b444", T3: "#3ddc7a", T4: "#5b9cff" };

export interface BoardEntry {
  /** his resonator name ("Havoc Rover") */
  name: string;
  /** his portrait's address as he drew it (`./images/resonators/80/<id>.webp`), or "" */
  icon: string;
  /** the figure as he printed it ("1.23M"), his Matrix arrow left off */
  figure: string;
  /** what they cost in that team as he prints it over the portrait ("S0", "R1", "S2R1"), or "" */
  cost: string;
  /** his arrow: Matrix Buffs are on and their kit has one */
  matrixUp: boolean;
  /** his card's link (`./#m=…`, the resonator's teams in that role since 87afee7; `./team#…` before), or "" where he drew none */
  href: string;
  /** the team that placed them, his key (`data-team`, 87afee7), or "" where the card has none */
  team: string;
}
export interface BoardBand { tier: string; entries: BoardEntry[] }
export interface BoardBlock { title: string; bands: BoardBand[] }
export interface TierBoardModel {
  /** what the figures are: the best team's DPR or DPS, his switch (options.ts `teamMode`, back in 87afee7) */
  mode: "DPR" | "DPS";
  blocks: BoardBlock[];
}

/**
 * A card's resonator. Since 87afee7 his card carries the name as its `aria-label` (no `title`); before it the `title` was
 * the name and the cost ("Carlotta S2R1"). The controller replaces his aria-label with a sentence for a screen reader
 * (cardLabel) and keeps the bare name in `data-wt-name`, which is read first.
 */
export function cardName(card: Element, cost: string): string {
  const kept = card.getAttribute("data-wt-name")?.trim();
  if (kept) return kept;
  const label = card.getAttribute("aria-label")?.trim();
  if (label) return label;
  const title = card.getAttribute("title")?.trim() ?? "";
  return cost && title.endsWith(` ${cost}`) ? title.slice(0, -cost.length - 1) : title;
}

/**
 * His drawn table → the board (his tierlist.ts render(), c37c7f4). His grid: one `.trow` per tier he draws, a
 * `.c.tier` with its name, then per block (Main DPS, Sub DPS, Support, in order) a `.c.tiergap` and a `.c.tiercards`
 * holding that block's `.tcard`s: an `a` to the best team (a `div` where none), `title` the name and cost, the portrait
 * in `.tcard-art`, the cost in `.tcard-cost`, the figure in `.tcard-dpr` (with a `.tcard-up` arrow under Matrix).
 * Band for band: once ranked he leaves an empty tier out, and so does the board; a tier he draws with no card in a
 * block is an empty band of that block, as his cell is empty.
 */
export function parseTierTable(root: ParentNode, mode: TierBoardModel["mode"] = "DPR"): TierBoardModel {
  const rows = [...root.querySelectorAll(".trow:not(.thead)")].flatMap((row) => {
    const tier = row.querySelector(":scope > .c.tier")?.textContent?.trim() ?? "";
    return TIER_NAMES.includes(tier as (typeof TIER_NAMES)[number]) ? [{ tier, row }] : [];
  });
  const blocks: BoardBlock[] = BLOCKS.map((title) => ({ title, bands: rows.map(({ tier }) => ({ tier, entries: [] })) }));
  rows.forEach(({ row }, t) => {
    [...row.querySelectorAll(":scope > .c.tiercards")].forEach((cell, b) => {
      if (!blocks[b]) return;
      for (const card of cell.querySelectorAll(":scope > .tcard")) {
        const cost = card.querySelector(".tcard-cost")?.textContent?.trim() ?? "";
        const name = cardName(card, cost);
        if (!name) continue;
        const dpr = card.querySelector(".tcard-dpr");
        const up = dpr?.querySelector(".tcard-up");
        blocks[b]!.bands[t]!.entries.push({
          name,
          icon: card.querySelector(".tcard-art img")?.getAttribute("src") ?? "",
          figure: [...(dpr?.childNodes ?? [])].filter((n) => n !== up).map((n) => n.textContent ?? "").join("").trim(),
          cost,
          matrixUp: !!up,
          href: card.tagName === "A" ? card.getAttribute("href") ?? "" : "",
          team: card.getAttribute("data-team") ?? "",
        });
      }
    });
  });
  return { mode, blocks };
}

/** Where each resonator sits: "Main DPS/T1/Camellya" lines, the test's way to hold the board against the table. */
export function placements(model: TierBoardModel): string[] {
  return model.blocks.flatMap((b) => b.bands.flatMap((band) => band.entries.map((e) => `${b.title}/${band.tier}/${e.name}`)));
}

export const isEmpty = (model: TierBoardModel | null): boolean => !model || placements(model).length === 0;

/** "damage per rotation of the best team" / "damage per second …", the figure's label in words. */
export const figureLabel = (mode: TierBoardModel["mode"]): string =>
  mode === "DPS" ? "damage per second of the best team" : "damage per rotation of the best team";

/** The block's owned line: "You own 4 of the 6 main DPS in T0 and T1." Null without an account. */
export function ownedLine(block: BoardBlock, owned: ReadonlySet<string> | null): string | null {
  if (!owned) return null;
  const top = block.bands.filter((b) => b.tier === "T0" || b.tier === "T1").flatMap((b) => b.entries);
  if (!top.length) return null;
  const mine = top.filter((e) => owned.has(e.name)).length;
  const what = block.title === "Support" ? "supports" : block.title.replace(/^(\w+) DPS$/, (_m, w: string) => `${w.toLowerCase()} DPS`);
  return `You own ${mine} of the ${top.length} ${what} in T0 and T1.`;
}

/** His Team Cost in words, for the picture's footer: the chip /rankings shows for it ("S6R5 all"). */
export function costWords(cost: string): string {
  if (cost === "mine") return "Team Cost: My account (own sequences and weapons)";
  return `Team Cost: ${costLabel(cost)}`;
}

/** The footer line of the saved picture. `date` as the reader's own calendar day (YYYY-MM-DD). */
export function imageFooter(cost: string, matrix: boolean, date: string, marked = false): string {
  // a picture with the account's rings says what a ring means: a posted image has no page around it
  const key = marked ? " · Ringed: in my account" : "";
  return `${costWords(cost)} · Matrix Buffs ${matrix ? "on" : "off"}${key} · ${date} · Tiers by Riley31415's wuwa_calc · made with Wuthering Tools+`;
}

/** The day in the reader's time zone, "2026-11-23". */
export function localDay(d: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** A resonator's brief, `/kit/<slug>`, where one exists. */
export function kitPathFor(name: string, briefs: ReadonlySet<string>): string | null {
  if (!briefs.has(name)) return null;
  return `/kit/${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "")}`;
}

/**
 * A card of his table in words, for a screen reader: his card is a link whose only text is the cost tag and the
 * figure ("R1 2,911,308"; the portrait has an empty alt and the name sits in `title`, which is read after, if at all).
 * "Hsin, R1: 2,911,308 damage per rotation of the best team". Null where the card has no name.
 */
export function cardLabel(card: Element, mode: TierBoardModel["mode"] = "DPR"): string | null {
  const cost = card.querySelector(".tcard-cost")?.textContent?.trim() ?? "";
  const name = cardName(card, cost);
  if (!name) return null;
  const dpr = card.querySelector(".tcard-dpr");
  const up = dpr?.querySelector(".tcard-up");
  const figure = [...(dpr?.childNodes ?? [])].filter((n) => n !== up).map((n) => n.textContent ?? "").join("").trim();
  return `${name}${cost ? `, ${cost}` : ""}${figure ? `: ${figure} ${figureLabel(mode)}` : ""}${up ? ", lifted by Matrix Buffs" : ""}`;
}
