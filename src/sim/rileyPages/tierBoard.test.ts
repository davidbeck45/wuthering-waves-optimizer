// Wuthering Tools+ — the Tier list's Board view model (tierBoard.ts): his drawn table → bands, owned counts, footer.
import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { cardLabel, costWords, imageFooter, kitPathFor, ownedLine, parseTierTable, placements, TIER_COLORS } from "./tierBoard";

/** A table in the shape his tierlist.ts render() draws since c37c7f4: a row per tier he draws (an empty one left out once
 *  ranked), each block a gap and a cell of cards; a card's title is the name and cost, its figure under the portrait. */
function table(): HTMLElement {
  const card = (name: string, cost = "", up = false, link = true) => {
    const tag = link ? "a" : "div";
    return `<${tag} class="tcard"${link ? ` href="./team#t=abc"` : ""} style="--mem:#888" title="${name}${cost ? ` ${cost}` : ""}">`
      + `<span class="tcard-art"><img class="tcard-img" data-res="${name.length}" data-portrait src="./images/resonators/80/${name.length}.webp" alt="">`
      + `${cost ? `<span class="tcard-cost">${cost}</span>` : ""}</span>`
      + `<span class="tcard-dpr">1.00M${up ? `<span class="tcard-up" title="Matrix Buff">▲</span>` : ""}</span></${tag}>`;
  };
  const row = (tier: string, ...cells: string[][]) =>
    `<div class="trow"><div class="c tier" style="--tier:#e5484d">${tier}</div>`
    + cells.map((cs) => `<div class="c tiergap"></div><div class="c tiercards">${cs.join("")}</div>`).join("") + `</div>`;
  const el = document.createElement("div");
  el.innerHTML = `<div class="tgrid"><div class="trow thead"><div class="c"></div>`
    + `<div class="c tiergap"></div><div class="c tierhead">Main DPS</div><div class="c tiergap"></div><div class="c tierhead">Sub DPS</div>`
    + `<div class="c tiergap"></div><div class="c tierhead">Support</div></div>`
    + row("T0", [card("Camellya", "S0", true), card("Carlotta", "S2R1")], [card("Shorekeeper", "R1")], [card("Verina", "S6")])
    + row("T1", [card("Jinhsi")], [card("Zhezhi", "S0")], [])
    + row("T3", [], [card("Havoc Rover", "S6", false, false)], [card("Aero Rover", "S6")])
    + `</div>`;
  return el;
}

describe("parseTierTable: the board is his drawn table, read back", () => {
  it("puts every drawn name in the block and tier it is drawn in", () => {
    const m = parseTierTable(table());
    expect(m.mode).toBe("DPR");
    expect(placements(m)).toEqual([
      "Main DPS/T0/Camellya", "Main DPS/T0/Carlotta", "Main DPS/T1/Jinhsi",
      "Sub DPS/T0/Shorekeeper", "Sub DPS/T1/Zhezhi", "Sub DPS/T3/Havoc Rover",
      "Support/T0/Verina", "Support/T3/Aero Rover",
    ]);
    const cam = m.blocks[0]!.bands[0]!.entries[0]!;
    expect(cam).toEqual({ name: "Camellya", icon: "./images/resonators/80/8.webp", figure: "1.00M", cost: "S0", matrixUp: true, href: "./team#t=abc", team: "" });
    expect(m.blocks[0]!.bands[0]!.entries[1]).toMatchObject({ name: "Carlotta", cost: "S2R1", matrixUp: false });
    // a card he draws as a div (no team page) has no link; a card with no cost keeps its whole title as the name
    expect(m.blocks[1]!.bands[2]!.entries[0]).toMatchObject({ name: "Havoc Rover", href: "" });
    expect(m.blocks[0]!.bands[1]!.entries[0]).toMatchObject({ name: "Jinhsi", cost: "" });
  });
  it("draws band for band what his table draws: a tier he leaves out is not on the board", () => {
    const m = parseTierTable(table());
    // T2 and T4 drawn by none of his rows: no band; T1 drawn with an empty Support cell: an empty band, as his cell is
    expect(m.blocks.map((b) => b.bands.map((x) => x.tier).join())).toEqual(["T0,T1,T3", "T0,T1,T3", "T0,T1,T3"]);
    expect(m.blocks[2]!.bands[1]!.entries).toEqual([]);
  });
});

describe("parseTierTable on his 87afee7 cards", () => {
  // his render() since 87afee7: the name is the card's aria-label (no title), the card links to the resonator's teams in
  // that role (`./#m=…`) and names the team that placed them in data-team; the figure is the full number
  function table87(): HTMLElement {
    const card = (name: string, team: string, cost: string, fig: string) =>
      `<a class="tcard" href="./#m=${name}${cost}" data-team="${team}" aria-label="${name}"><span class="tcard-art" style="--mem:#888">`
      + `<img class="tcard-img" src="./images/resonators/80/1.webp" alt=""><span class="tcard-cost">${cost}</span></span>`
      + `<span class="tcard-dpr">${fig}</span></a>`;
    const el = document.createElement("div");
    el.innerHTML = `<div class="tgrid"><div class="trow thead"><div class="c"></div></div>`
      + `<div class="trow"><div class="c tier" style="--tier:var(--red)">T0</div>`
      + `<div class="c tiergap"></div><div class="c tiercards">${card("Hsin", "t54", "R1", "2,907,606")}</div>`
      + `<div class="c tiergap"></div><div class="c tiercards">${card("Chisa", "t12", "S2R1", "1,000,000")}</div>`
      + `<div class="c tiergap"></div><div class="c tiercards"></div></div></div>`;
    return el;
  }
  it("reads the name off the aria-label, the team off data-team, and the mode it is given", () => {
    const m = parseTierTable(table87(), "DPS");
    expect(m.mode).toBe("DPS");
    expect(placements(m)).toEqual(["Main DPS/T0/Hsin", "Sub DPS/T0/Chisa"]);
    expect(m.blocks[0]!.bands[0]!.entries[0]).toEqual({
      name: "Hsin", icon: "./images/resonators/80/1.webp", figure: "2,907,606", cost: "R1", matrixUp: false, href: "./#m=HsinR1", team: "t54",
    });
  });
  it("keeps the bare name once the controller has put a sentence in the aria-label", () => {
    const el = table87();
    const c = el.querySelector(".tcard")!;
    const label = cardLabel(c, "DPS");
    expect(label).toBe("Hsin, R1: 2,907,606 damage per second of the best team");
    c.setAttribute("data-wt-name", "Hsin");
    c.setAttribute("aria-label", label!);
    expect(placements(parseTierTable(el))[0]).toBe("Main DPS/T0/Hsin");
  });
});

describe("the owned line", () => {
  const m = parseTierTable(table());
  it("counts the owned among T0 and T1 of the block", () => {
    expect(ownedLine(m.blocks[0]!, new Set(["Camellya", "Jinhsi", "Verina"]))).toBe("You own 2 of the 3 main DPS in T0 and T1.");
    expect(ownedLine(m.blocks[2]!, new Set(["Verina"]))).toBe("You own 1 of the 1 supports in T0 and T1.");
    expect(ownedLine(m.blocks[1]!, new Set())).toBe("You own 0 of the 2 sub DPS in T0 and T1.");
  });
  it("says nothing without an account", () => {
    expect(ownedLine(m.blocks[0]!, null)).toBeNull();
  });
});

describe("the picture's footer", () => {
  it("names the Team Cost in words, the Matrix, the date and the credit", () => {
    expect(imageFooter("s6r5", true, "2026-11-23")).toBe(
      "Team Cost: S6R5 all · Matrix Buffs on · 2026-11-23 · Tiers by Riley31415's wuwa_calc · made with Wuthering Tools+",
    );
    expect(costWords("s0r1")).toBe("Team Cost: S0R1 all");
    // with the account's marks in the picture, the picture says what a ring means (a posted image has no page around it)
    expect(imageFooter("s0r1", false, "2026-11-23", true)).toBe(
      "Team Cost: S0R1 all · Matrix Buffs off · Ringed: in my account · 2026-11-23 · Tiers by Riley31415's wuwa_calc · made with Wuthering Tools+",
    );
    expect(costWords("mine")).toContain("My account");
  });
  it("links a brief only where one exists", () => {
    expect(kitPathFor("Havoc Rover", new Set(["Havoc Rover"]))).toBe("/kit/havoc-rover");
    expect(kitPathFor("Nobody", new Set())).toBeNull();
  });
});

describe("cardLabel: a card of his table in words for a screen reader", () => {
  it("names the resonator, the cost tag and what the figure is; the Matrix arrow in words", () => {
    const cards = [...table().querySelectorAll(".tcard")];
    expect(cardLabel(cards[0]!)).toBe("Camellya, S0: 1.00M damage per rotation of the best team, lifted by Matrix Buffs");
    expect(cardLabel(cards[1]!)).toBe("Carlotta, S2R1: 1.00M damage per rotation of the best team");
    expect(cardLabel(cards.find((c) => c.getAttribute("title") === "Jinhsi")!)).toBe("Jinhsi: 1.00M damage per rotation of the best team");
    const blank = document.createElement("a");
    expect(cardLabel(blank)).toBeNull();
  });
});

describe("TIER_COLORS: his tier colours, as his tier list draws them", () => {
  it("matches tierlist.ts TIERS, each variable read from his index.css :root", () => {
    const tiers = readFileSync("vendor/wuwa_calc/src/page/tierlist.ts", "utf8");
    const css = readFileSync("vendor/wuwa_calc/index.css", "utf8");
    const root = css.slice(css.indexOf(":root"), css.indexOf("}", css.indexOf(":root")));
    const his: Record<string, string> = {};
    for (const [, name, color] of tiers.matchAll(/\{ name: "(T\d)", color: "([^"]+)" \}/g)) {
      const v = /^var\((--[\w-]+)\)$/.exec(color!)?.[1];
      his[name!] = (v ? new RegExp(`${v}:\\s*(#[0-9a-f]{6})`, "i").exec(root)?.[1] ?? `unresolved ${v}` : color!).toLowerCase();
    }
    expect(Object.keys(his)).toEqual(["T0", "T1", "T2", "T3", "T4"]);
    expect(TIER_COLORS).toEqual(his);
  });
});
