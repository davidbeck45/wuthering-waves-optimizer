// Wuthering Tools+: the command palette's items, fuzzy ranking and the "Ask Claude" row.
import { describe, expect, it } from "vitest";
import { CORE_PAGES, SECTION_PAGES, characterRowsOf, fuzzyScore, looksLikeQuestion, pageTitleOf, paletteItems, rankPalette, type PaletteItem, type PaletteSources } from "./paletteItems";
import { contextTargetOf, paletteWithCommands, themeTitle, type PaletteContext } from "./paletteCommands";
import { THEME_OPTIONS, getThemeStyle } from "../../composables/useTheme";
import { PLUS_PAGES } from "./plusPages";

const sources = (over: Partial<PaletteSources> = {}): PaletteSources => ({
  hasRoute: (p) => p !== "/account", // a plus page whose route isn't registered in this checkout is skipped
  characters: [
    { key: "Aemeath", name: "Aemeath", rarity: 5, element: "Fusion", weapon: "Sword", setUp: true, sequence: 6 },
    { key: "Mornye", name: "Mornye", rarity: 5, element: "Fusion", weapon: "Rectifier", setUp: true, sequence: 1 },
    { key: "RoverAero", name: "Rover Aero (Male)", rarity: 5, element: "Aero", weapon: "Sword", setUp: false },
    { key: "Yangyang", name: "Yangyang", rarity: 4, element: "Aero", weapon: "Sword", setUp: false },
  ],
  teams: [{ id: "t1", name: "Aemeath hypercarry", members: ["Aemeath", "Mornye", "Lynae"] }],
  themeStyle: "dark",
  classicUi: false,
  aiKeySet: false,
  aiChat: false,
  mod: "Ctrl",
  ...over,
});

describe("paletteItems", () => {
  it("lists core + plus pages with a route, the actions, characters (set up first) and saved teams", () => {
    const items = paletteItems(sources());
    const pages = items.filter((i) => i.group === "page").map((i) => i.run);
    expect(pages).toContainEqual({ kind: "route", path: "/my-rankings" });
    expect(pages).not.toContainEqual({ kind: "route", path: "/account" });
    expect(pages).toHaveLength(CORE_PAGES.length + PLUS_PAGES.length - 1 + SECTION_PAGES.length);
    const actions = items.filter((i) => i.group === "action").map((i) => i.title);
    expect(actions).toEqual(["Rank my roster", "Open the assistant", "AI settings", "Switch to light theme", "Switch to the classic UI"]);
    expect(items.filter((i) => i.group === "character").map((i) => [i.title, i.badge])).toEqual([
      ["Aemeath", "S6"],
      ["Mornye", "S1"],
      ["Rover Aero (Male)", undefined],
      ["Yangyang", undefined],
    ]);
    expect(items.find((i) => i.group === "team")).toMatchObject({ title: "Aemeath hypercarry", subtitle: "Aemeath · Mornye · Lynae", run: { kind: "team", id: "t1" } });
  });

  it("offers a new chat only when a conversation exists and flips the toggles' wording", () => {
    const items = paletteItems(sources({ aiChat: true, themeStyle: "light", classicUi: true }));
    const titles = items.filter((i) => i.group === "action").map((i) => i.title);
    expect(titles).toContain("New chat with Claude");
    expect(titles).toContain("Switch to dark theme");
    expect(titles).toContain("Switch to the v3 UI");
  });
});

describe("rankPalette", () => {
  const items = paletteItems(sources());

  it("shows pages, actions, set-up characters and teams for an empty query", () => {
    const groups = rankPalette("", items).map((i) => i.group);
    expect(groups.indexOf("page")).toBe(0);
    expect(groups.filter((g) => g === "character")).toHaveLength(2);
    expect(groups[groups.length - 1]).toBe("team");
  });

  it("finds every plus page by the short name its phone header shows, ahead of the Ask row", () => {
    // "Tower check" (/endgame) found only "Ask Claude: Tower check", and Enter sent a paid question (journeys J7)
    for (const p of PLUS_PAGES.filter((pg) => "short" in pg && pg.short)) {
      const short = (p as { short: string }).short;
      const top = rankPalette(short, items)[0];
      expect(top?.run, short).toEqual({ kind: "route", path: p.path });
    }
  });

  it("opens each page by the name the bar and the rail give it, and by the names it had", () => {
    const first = (q: string) => rankPalette(q, items).find((i) => i.group === "page")?.run;
    const opens = { teams: "/teams", Teams: "/teams", "team rotations": "/teams", "saved teams": "/teams", convene: "/convene", "convene odds": "/convene", "tower of adversity": "/endgame", "tower check": "/endgame", tower: "/endgame", "cue cards": "/rotation", "team rankings": "/rankings", rankings: "/rankings" };
    for (const [q, path] of Object.entries(opens)) expect(first(q), q).toEqual({ kind: "route", path });
  });

  it("puts the best match first, grouped, without scattered-letter noise", () => {
    const ranked = rankPalette("aem", items);
    expect(ranked[0]).toMatchObject({ group: "character", title: "Aemeath" });
    expect(ranked.some((i) => i.title === "Rover Aero (Male)")).toBe(false);
    const groups = ranked.map((i) => i.group);
    // each group appears as one run
    expect(groups.filter((g, i) => i > 0 && g !== groups[i - 1]).length).toBe(new Set(groups).size - 1);
    expect(ranked[ranked.length - 1]).toMatchObject({ group: "ask", run: { kind: "ask", question: "aem" } });
  });

  it("reaches Convene's tabs and the Settings sections by search, without listing them in an empty palette", () => {
    const first = (q: string) => rankPalette(q, items).find((i) => i.group === "page")?.run;
    expect(first("pull advisor")).toEqual({ kind: "route", path: "/convene?tab=advisor" });
    expect(first("pity")).toEqual({ kind: "route", path: "/convene?tab=pulls" });
    expect(first("banners")).toEqual({ kind: "route", path: "/convene?tab=banners" });
    expect(first("wavescan")).toEqual({ kind: "route", path: "/settings?section=wavescan" });
    // "backup" opens the Backups page (the automatic ones, restore, a copy outside); Ryan's Settings section, where a
    // file is exported and imported by hand, is the next row and still first under its own name
    expect(first("backup")).toEqual({ kind: "route", path: "/backups" });
    expect(rankPalette("backup", items).filter((i) => i.group === "page").map((i) => i.run.kind === "route" && i.run.path).slice(0, 2)).toEqual(["/backups", "/settings?section=backup-restore"]);
    expect(first("backup & restore")).toEqual({ kind: "route", path: "/settings?section=backup-restore" });
    expect(first("import echoes")).toEqual({ kind: "route", path: "/settings?section=wavescan" });
    expect(rankPalette("", items).some((i) => i.run.kind === "route" && i.run.path.includes("?"))).toBe(false);
    expect(pageTitleOf("/convene?tab=advisor")).toBe("Convene");
  });

  it("opens a calculator section by its name: 'optimizer' lands on the Optimizer, not the calculator's Character", () => {
    const first = (q: string) => rankPalette(q, items).find((i) => i.group === "page")?.run;
    expect(first("optimizer")).toEqual({ kind: "route", path: "/?screen=optimizer" });
    expect(first("rotations")).toEqual({ kind: "route", path: "/?screen=rotations" });
    expect(first("build card")).toEqual({ kind: "route", path: "/?screen=build-card" });
    expect(first("enemy")).toEqual({ kind: "route", path: "/?screen=enemy" });
    expect(first("team buffs")).toEqual({ kind: "route", path: "/?screen=party" });
    // the pages they could shadow still come first for their own names
    expect(first("weapon value")).toEqual({ kind: "route", path: "/weapons" });
    expect(first("calculator")).toEqual({ kind: "route", path: "/" });
    expect(first("import echoes")).toEqual({ kind: "route", path: "/settings?section=wavescan" });
    expect(pageTitleOf("/?screen=optimizer")).toBe("Calculator");
  });

  it("a bare word opens the page it means, with the calculator's section still in the list", () => {
    const pages = (q: string) => rankPalette(q, items).filter((i) => i.group === "page").map((i) => (i.run as { path: string }).path);
    expect(pages("weapon")[0]).toBe("/weapons");
    expect(pages("weapon")).toContain("/?screen=weapon");
    expect(pages("team")[0]).toBe("/teams"); // the page the rail and the bar call Teams (batch 36)
    expect(pages("team")).toContain("/rankings");
    expect(pages("team")).toContain("/?screen=party");
    expect(pages("build")[0]).not.toBe("/?screen=build-card");
    expect(pages("build")).toContain("/?screen=build-card");
    // "buffs" is the Buff finder's own word (batch 14); the calculator's two buff sections stay in the list. A keyword
    // counts in full: the word must not open Rotation cue cards, whose uptime table merely mentions them
    expect(pages("buffs")[0]).toBe("/buffs");
    expect(pages("buffs")).toContain("/?screen=custom-buffs");
    expect(pages("buffs")).toContain("/?screen=party");
    expect(pages("buff finder")[0]).toBe("/buffs");
    // nothing else answers to these, so the section stays first
    expect(pages("custom buffs")[0]).toBe("/?screen=custom-buffs");
    expect(pages("equipped")[0]).toBe("/?screen=echoes");
  });

  it("finds /my-rankings by its words and keywords", () => {
    expect(rankPalette("roster rank", items)[0].run).toEqual({ kind: "route", path: "/my-rankings" });
    expect(rankPalette("my rankings", items).find((i) => i.group === "page")?.run).toEqual({ kind: "route", path: "/my-rankings" });
  });

  it("puts a command whose title reads as what was typed first: ahead of a page with the words as a keyword, and of Ask Claude", () => {
    const items = paletteWithCommands(sources());
    expect(rankPalette("which set", items)[0]?.key).toBe("command:set-lab");
    expect(rankPalette("which echo", items)[0]?.key).toBe("command:farm");
    // a bare "transducer" opens Echo Lab, the page it has always meant, with the ranking right under it
    expect(rankPalette("transducer", items).slice(0, 3).map((i) => i.key)).toContain("command:transducers");
    expect(rankPalette("which set", items).at(-1)?.group).toBe("ask");
    // a question no row is called: the page that answers it, then Claude
    expect(rankPalette("which set should aemeath wear", items).slice(0, 2).map((i) => i.title)).toEqual(["Set lab", "Ask Claude: which set should aemeath wear"]);
    expect(rankPalette("why is my team so low", items)[0]?.group).toBe("ask");
  });

  it("finds the Transducer ranking by what a player would type, on its tab", () => {
    const items = paletteWithCommands(sources());
    for (const q of ["transducer ranking", "best use of transducer", "transducers"]) {
      expect(rankPalette(q, items)[0]?.run, q).toEqual({ kind: "route", path: "/echo-lab?tab=transducers" });
    }
    // a question keeps Ask Claude first (the palette's rule); the ranking is the first place it offers after it
    expect(rankPalette("which echo to transduce", items).find((i) => i.group !== "ask")?.run).toEqual({ kind: "route", path: "/echo-lab?tab=transducers" });
    expect(rankPalette("which echo", items)[0]?.key).toBe("command:farm");
    // a bare "transducer" opens Echo Lab, the page it has always meant, with the ranking right under it
    expect(rankPalette("transducer", items).slice(0, 3).map((i) => i.key)).toContain("command:transducers");
    // what a player types for it in their own words
    expect(rankPalette("which echo should get my transducer", items)[0]?.run).toEqual({ kind: "route", path: "/echo-lab?tab=transducers" });
    for (const q of ["reroll ranking", "re-roll ranking"]) expect(rankPalette(q, items).find((i) => i.group !== "ask")?.run, q).toEqual({ kind: "route", path: "/echo-lab?tab=transducers" });
  });

  it("finds Set lab by its name, on the tab rather than the page's first one", () => {
    const items = paletteWithCommands(sources());
    expect(rankPalette("set lab", items)[0]?.run).toEqual({ kind: "route", path: "/echo-lab?tab=sets" });
  });

  it("finds Cost to max per character, and opens it on that character", () => {
    const items = paletteWithCommands(sources());
    const ranked = rankPalette("cost to max", items);
    expect(ranked[0]?.title).toMatch(/^Cost to max: /);
    expect(ranked.find((i) => i.title === "Cost to max: Aemeath")).toMatchObject({ group: "command", run: { kind: "route", path: "/account?focus=Aemeath&section=cost" } });
    expect(ranked.at(-1)?.group).toBe("ask");
    expect(rankPalette("cost to max morn", items)[0]?.title).toBe("Cost to max: Mornye");
    expect(rankPalette("materials", items).some((i) => i.title === "Cost to max: Aemeath")).toBe(true);
  });

  it("finds What to level first per character, and opens the drawer at that section", () => {
    const items = paletteWithCommands(sources());
    expect(rankPalette("what to level first", items)[0]?.title).toMatch(/^What to level first: /);
    expect(rankPalette("what to level first aemeath", items)[0]).toMatchObject({ title: "What to level first: Aemeath", group: "command", run: { kind: "route", path: "/account?focus=Aemeath&section=levels" } });
    expect(rankPalette("skill priority", items).some((i) => i.title === "What to level first: Mornye")).toBe(true);
    // by the section's own name, too
    expect(rankPalette("what each level is worth", items).find((i) => i.group === "command")?.title).toMatch(/^What to level first: /);
    // Cost to max keeps its own line
    expect(rankPalette("cost to max", items)[0]?.title).toMatch(/^Cost to max: /);
  });

  it("answers a player's own words with the page, and Ask Claude last (batch 31, journeys-10)", () => {
    const WORDS: Record<string, string> = {
      "new phone": "/backups",
      "move account": "/backups",
      "is this echo good": "/echo-lab",
      "compare teams": "/rankings",
      "best team": "/rankings",
      "who to pull": "/roster-value",
      "how to play": "/kit",
      "what next": "/account",
      "why weaker": "/build-history",
      "best weapon": "/weapons",
      // batch 36, day-08
      dailies: "/today",
      resin: "/today",
      sync: "/rankings?sync=1#tc=mine",
      "sync my teams": "/rankings?sync=1#tc=mine",
      "team damage": "/rankings",
      dupes: "/inventory",
      duplicates: "/inventory",
      "abyss end": "/endgame",
      er: "/energy",
    };
    const FIRST = ["dailies", "resin", "sync", "sync my teams", "team damage", "dupes", "duplicates", "abyss end", "er"];
    const all = paletteItems(sources({ hasRoute: () => true }));
    for (const [words, path] of Object.entries(WORDS)) {
      const ranked = rankPalette(words, all);
      const pages = ranked.filter((i) => i.group === "page").map((i) => (i.run.kind === "route" ? i.run.path : ""));
      expect(FIRST.includes(words) ? pages.slice(0, 1) : pages.slice(0, 2), words).toContain(path);
      expect(ranked[0]!.group, words).not.toBe("ask");
      expect(ranked.at(-1)!.group, words).toBe("ask");
    }
  });

  it("on Team rankings itself 'sync' names that page: its own button stands there", () => {
    const here = paletteItems(sources({ hasRoute: () => true, context: { path: "/rankings", query: {}, hash: "", activeCharacter: null, openTeamId: null } }));
    expect(rankPalette("sync", here)[0]!.run).toEqual({ kind: "route", path: "/rankings" });
  });

  it("offers Sync my teams only with a team saved: the question is not asked without one", () => {
    const none = rankPalette("sync my teams", paletteItems(sources({ hasRoute: () => true, teams: [] })));
    expect(none[0]!.run).toEqual({ kind: "route", path: "/rankings" });
    expect(none.some((i) => i.title === "Sync my teams")).toBe(false);
  });

  it("starts the empty list with the pages opened last, each listed once, without the page shown now", () => {
    const ranked = rankPalette("", items, { recent: ["/today", "/energy", "/gone", "/backups"], here: "/today" });
    expect(ranked.filter((i) => i.group === "recent").map((i) => i.title)).toEqual(["Energy check", "Backups"]);
    expect(ranked.slice(0, 2).every((i) => i.group === "recent")).toBe(true);
    const keys = ranked.map((i) => i.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(ranked.find((i) => i.title === "Today")?.group).toBe("page");
  });

  it("puts 'Ask Claude' first when nothing matches well, and leaves it out on request", () => {
    expect(rankPalette("why is my team lower than riley's?", items)[0]).toMatchObject({ group: "ask", title: "Ask Claude: why is my team lower than riley's?" });
    expect(rankPalette("zzzz qqq", items)[0].group).toBe("ask");
    // a name with a letter left out: Enter opens it, and sends nothing to Claude
    for (const [typed, title] of [["aemeth", "Aemeath"], ["wepon value", "Weapon value"], ["optimiser", "Optimizer"], ["import export", "Backup & restore"]]) {
      const ranked = rankPalette(typed!, paletteItems(sources({ hasRoute: () => true })));
      expect(ranked[0]!.title, typed).toBe(title);
      expect(ranked.at(-1)!.group, typed).toBe("ask");
    }
    expect(rankPalette("aem", items, { ask: false }).some((i) => i.group === "ask")).toBe(false);
  });
});

describe("helpers", () => {
  it("scores exact > prefix > word prefix > initials > substring > subsequence", () => {
    const s = (q: string, t: string): number => fuzzyScore(q, t);
    expect(s("inventory", "Inventory")).toBe(1);
    expect(s("inv", "Inventory")).toBeGreaterThan(s("rot", "Team rotations"));
    expect(s("rot", "Team rotations")).toBeGreaterThan(s("tr", "Team rotations") - 0.2);
    expect(s("ntor", "Inventory")).toBeGreaterThan(0);
    expect(s("xyz", "Inventory")).toBe(0);
  });

  it("recognises questions, page titles and character rows", () => {
    expect(looksLikeQuestion("who should I pull for")).toBe(true);
    expect(looksLikeQuestion("inventory")).toBe(false);
    expect(pageTitleOf("/my-rankings?x=1")).toBe("My roster rankings");
    expect(pageTitleOf("/nowhere")).toBeNull();
    const rows = characterRowsOf(
      [{ key: "Aemeath", name: "Aemeath" }, { key: "Aemeath", name: "dup" }, { key: "Lumi", name: "Lumi" }],
      [{ key: "Aemeath", rarity: 5, element: "Fusion", weapon: "Sword" }],
      { Aemeath: { weapon: "EverbrightPolestar", resonanceChains: { SequenceNode2: { isEnabled: true } } }, Lumi: { echoes: {} } },
      (k) => `/img/${k}.png`,
    );
    expect(rows).toEqual([
      { key: "Aemeath", name: "Aemeath", rarity: 5, element: "Fusion", weapon: "Sword", setUp: true, sequence: 2, portrait: "/img/Aemeath.png" },
      { key: "Lumi", name: "Lumi", rarity: null, element: null, weapon: null, setUp: false, sequence: null, portrait: "/img/Lumi.png" },
    ]);
  });
});

describe("commands (paletteCommands.ts)", () => {
  const teams = [
    { id: "t1", name: "Aemeath hypercarry", members: ["Aemeath", "Mornye", "Lynae"], memberKeys: ["Aemeath", "Mornye", "Lynae"] },
    { id: "t2", name: "Two only", members: ["Aemeath", "Mornye"], memberKeys: ["Aemeath", "Mornye"] },
  ];
  const ctx = (path: string, over: Partial<PaletteContext> = {}): PaletteContext => ({ path, query: {}, hash: "", activeCharacter: null, openTeamId: null, ...over });
  const withCtx = (context: PaletteContext | undefined, over: Partial<PaletteSources> = {}) =>
    paletteWithCommands(sources({ teams, context, characters: [...sources().characters, { key: "Lynae", name: "Lynae", rarity: 5, element: "Spectro", weapon: "Pistols", setUp: true, sequence: 0 }], ...over }));
  const runs = (items: PaletteItem[], group: string) => items.filter((i) => i.group === group).map((i) => i.run);

  it("every set-up character and three-member saved team gets its commands, all waiting for a query", () => {
    const items = withCtx(undefined, { autoTeamBuffs: true });
    const commands = items.filter((i) => i.group === "command");
    expect(commands.every((c) => c.queryOnly)).toBe(true);
    expect(items.some((i) => i.group === "context")).toBe(false);
    const titles = commands.map((c) => c.title);
    expect(titles).toEqual(expect.arrayContaining(["Share Aemeath's build", "Weapon value: Aemeath", "Substats & what-if: Mornye", "Rotation cue card: Aemeath + Mornye + Lynae", "Build from my echoes: Aemeath + Mornye + Lynae", "Energy check: Aemeath + Mornye + Lynae", "Share team: Aemeath + Mornye + Lynae", "ToA clear check for my teams", "Which selector pick is best for me?", "Turn team-aware buffs off"]));
    // not set up (Rover, Yangyang) and a two-member team get none; a kit brief is offered set up or not (below), and
    // Yangyang has one since Riley's 2026-11-21 kits
    expect(titles.filter((t) => !t.startsWith("Kit brief: ")).some((t) => /Rover|Yangyang|Two only/.test(t))).toBe(false);
    expect(commands.find((c) => c.title === "Weapon value: Aemeath")?.run).toEqual({ kind: "route", path: "/weapons?focus=Aemeath" });
    expect(commands.find((c) => c.title === "Substats & what-if: Aemeath")?.run).toEqual({ kind: "route", path: "/my-rankings?focus=Aemeath&tab=substats" });
    expect(commands.find((c) => c.title.startsWith("Rotation cue card"))?.run).toEqual({ kind: "route", path: "/rotation#chars=Aemeath,Mornye,Lynae" });
    expect(commands.find((c) => c.title.startsWith("Build from my echoes"))?.run).toEqual({ kind: "route", path: "/build-team?team=t1" });
    expect(commands.find((c) => c.title.startsWith("Energy check"))?.run).toEqual({ kind: "route", path: "/energy?team=t1" });
    expect(commands.find((c) => c.title === "Share Aemeath's build")?.run).toEqual({ kind: "share", source: { kind: "build", charId: "Aemeath" } });
    expect(commands.find((c) => c.title.startsWith("Share team"))?.run).toEqual({ kind: "share", source: { kind: "team", teamId: "t1" } });
    expect(withCtx(undefined, { autoTeamBuffs: false }).find((i) => i.key === "command:team-buffs")?.title).toBe("Turn team-aware buffs on");
    expect(withCtx(undefined).some((i) => i.key === "command:team-buffs")).toBe(false);
  });

  it("'why this number' opens the sheet for a set-up character, and leads the page's own character's commands", () => {
    const items = paletteWithCommands(sources({ context: { path: "/my-rankings", query: { focus: "Aemeath" }, hash: "", activeCharacter: null, openTeamId: null } }));
    const here = items.find((i) => i.key === "context:character:Aemeath:anatomy")!;
    expect(here.title).toBe("Why this number: Aemeath");
    expect(here.run).toEqual({ kind: "anatomy", characterId: "Aemeath" });
    expect(here.queryOnly).toBeFalsy();
    // the same run isn't listed again under Commands; another set-up character waits for a query; one with no weapon has none
    expect(items.filter((i) => JSON.stringify(i.run) === JSON.stringify(here.run))).toHaveLength(1);
    expect(items.find((i) => i.key === "command:character:Mornye:anatomy")?.queryOnly).toBe(true);
    expect(items.some((i) => i.key.endsWith("RoverAero:anatomy"))).toBe(false);
    // "why" reads as a question, but the command's title is what was typed: Enter opens the sheet, not Claude
    expect(rankPalette("why this number morn", items)[0]?.key).toBe("command:character:Mornye:anatomy");
    expect(rankPalette("why this number", items)[0]?.key).toBe("context:character:Aemeath:anatomy");
    expect(rankPalette("why is my team so low", items)[0]?.group).toBe("ask");
    expect(rankPalette("damage formula", items).some((i) => i.key.endsWith(":anatomy"))).toBe(true);
  });

  it("the empty list leaves the commands out; a query finds them, a character's own before its teams'", () => {
    const items = withCtx(undefined);
    expect(rankPalette("", items).some((i) => i.group === "command")).toBe(false);
    // the character itself still comes first
    expect(rankPalette("aem", items)[0]).toMatchObject({ group: "character", title: "Aemeath" });
    const share = rankPalette("share aem", items);
    expect(share.find((i) => i.group === "command")).toMatchObject({ title: "Share Aemeath's build" });
    const aem = rankPalette("aemeath", items).filter((i) => i.group === "command").map((i) => i.title);
    expect(aem.slice(0, 3).sort()).toEqual(["Share Aemeath's build", "Substats & what-if: Aemeath", "Weapon value: Aemeath"]);
    expect(rankPalette("toa", items).find((i) => i.group === "command")?.run).toEqual({ kind: "route", path: "/endgame" });
    expect(rankPalette("energy lynae", items).find((i) => i.group === "command")?.title).toBe("Energy check: Aemeath + Mornye + Lynae");
  });

  it("reads the page: the calculator's character, the open team, a ?focus=, ?team=, ?members= or #chars=", () => {
    const s = { characters: [...sources().characters, { key: "Lynae", name: "Lynae", setUp: true }], teams };
    expect(contextTargetOf(ctx("/", { activeCharacter: "Aemeath" }), s)).toEqual({ character: "Aemeath", team: null });
    expect(contextTargetOf(ctx("/", { activeCharacter: "Yangyang" }), s).character).toBeNull(); // not set up
    expect(contextTargetOf(ctx("/weapons", { query: { focus: "Mornye" } }), s).character).toBe("Mornye");
    expect(contextTargetOf(ctx("/my-rankings", { query: { focus: "Aemeath", tab: "substats" } }), s).character).toBe("Aemeath");
    expect(contextTargetOf(ctx("/build-history", { query: { char: "Mornye" }, activeCharacter: "Aemeath" }), s).character).toBe("Mornye");
    expect(contextTargetOf(ctx("/build-history", { activeCharacter: "Aemeath" }), s).character).toBe("Aemeath"); // no ?char= yet
    expect(contextTargetOf(ctx("/build-history", { query: { char: "Yangyang" } }), s).character).toBeNull(); // not set up
    expect(contextTargetOf(ctx("/teams", { openTeamId: "t1" }), s).team).toEqual({ id: "t1", name: "Aemeath hypercarry", members: ["Aemeath", "Mornye", "Lynae"] });
    expect(contextTargetOf(ctx("/teams"), s).team).toBeNull();
    expect(contextTargetOf(ctx("/energy", { query: { team: "t1" } }), s).team?.id).toBe("t1");
    expect(contextTargetOf(ctx("/build-team", { query: { members: "Lynae,Aemeath,Mornye" } }), s).team?.id).toBe("t1"); // a saved team of the same three
    expect(contextTargetOf(ctx("/build-team", { query: { members: "Aemeath,Mornye,Yangyang" } }), s).team).toEqual({ id: null, name: "", members: ["Aemeath", "Mornye", "Yangyang"] });
    expect(contextTargetOf(ctx("/rotation", { hash: "#chars=Mornye,Lynae,Aemeath&tab=timeline" }), s).team?.id).toBe("t1");
    // a #team= key or code is read by Riley's list in the worker, never here
    expect(contextTargetOf(ctx("/rotation", { hash: "#team=t404" }), s).team).toBeNull();
    expect(contextTargetOf(ctx("/inventory"), s)).toEqual({ character: null, team: null });
    expect(contextTargetOf(undefined, s)).toEqual({ character: null, team: null });
  });

  it("lists the page's commands first, leaves out the one that reopens this page, and never twice", () => {
    const calc = withCtx(ctx("/", { activeCharacter: "Aemeath" }));
    const empty = rankPalette("", calc);
    expect(empty[0].group).toBe("context");
    expect(empty.filter((i) => i.group === "context").map((i) => i.title)).toEqual(["Share Aemeath's build", "Weapon value: Aemeath", "Why this number: Aemeath", "Substats & what-if: Aemeath", "Ask Claude how to raise Aemeath's damage"]);
    expect(runs(calc, "context")).toContainEqual({ kind: "ask", question: "How can I raise Aemeath's damage on my account? What should I change first?" });
    // the same command isn't listed again under Commands
    expect(calc.filter((i) => i.title === "Share Aemeath's build")).toHaveLength(1);
    expect(calc.filter((i) => i.title === "Share Mornye's build")).toHaveLength(1);

    const weapons = withCtx(ctx("/weapons", { query: { focus: "Aemeath" } })).filter((i) => i.group === "context").map((i) => i.title);
    expect(weapons).not.toContain("Weapon value: Aemeath");
    expect(weapons).toContain("Substats & what-if: Aemeath");
    // /build-history is about the character it shows (?char=): share their build, their weapon, their substats
    const history = withCtx(ctx("/build-history", { query: { char: "Aemeath" } })).filter((i) => i.group === "context").map((i) => i.title);
    expect(history).toEqual(expect.arrayContaining(["Share Aemeath's build", "Weapon value: Aemeath", "Substats & what-if: Aemeath"]));

    const teamsPage = withCtx(ctx("/teams", { openTeamId: "t1" })).filter((i) => i.group === "context");
    expect(teamsPage.map((i) => i.title)).toEqual(["Rotation cue card for this team", "Build from my echoes for this team", "Energy check for this team", "Share this team"]);
    expect(teamsPage[0].subtitle).toMatch(/^Aemeath \+ Mornye \+ Lynae · /);
    // on another page the open-in-the-editor jump is offered too
    const rotation = withCtx(ctx("/rotation", { hash: "#chars=Aemeath,Mornye,Lynae" })).filter((i) => i.group === "context");
    expect(rotation.map((i) => i.run)).toContainEqual({ kind: "team", id: "t1" });
    expect(rotation.some((i) => i.title.startsWith("Rotation cue card"))).toBe(false);
    expect(rotation.find((i) => i.run.kind === "team")?.title).toBe("Open this team in Teams");
    // a composition with no saved team: rotation and build only (energy and share need a saved team)
    const preset = withCtx(ctx("/build-team", { query: { members: "Aemeath,Mornye,Yangyang" } })).filter((i) => i.group === "context");
    expect(preset.map((i) => i.run)).toEqual([{ kind: "route", path: "/rotation#chars=Aemeath,Mornye,Yangyang" }]);
  });
});

describe("palette theme rows", () => {
  // the list the app's own theme menu shows (useTheme.ts), with the look each one has: never a copy of it
  const themes = THEME_OPTIONS.map((name) => ({ name, style: getThemeStyle(name) }));
  const withThemes = (theme: string | null) => paletteWithCommands(sources({ themes, theme }));

  it("one row per theme in useTheme's own order, the one in use marked, each switching to its own name", () => {
    const rows = withThemes("dark").filter((i) => i.group === "theme");
    expect(rows.map((i) => i.run)).toEqual(THEME_OPTIONS.map((theme) => ({ kind: "theme", theme })));
    expect(rows.map((i) => i.title)).toContain("Gruvbox theme");
    expect(rows.filter((i) => i.badge).map((i) => [i.title, i.badge])).toEqual([["Dark theme", "Now"]]);
    expect(rows.find((i) => i.title === "Dark theme")!.subtitle).toBe("In use now · dark background, light text");
    expect(rows.find((i) => i.title === "Nord theme")!.subtitle).toBe("Switch the app's colours · light background, dark text");
    expect(themeTitle("synthwave")).toBe("Synthwave");
    // the mark follows the theme in use; a theme no row has marks none
    expect(withThemes("gruvbox").filter((i) => i.badge === "Now").map((i) => i.key)).toEqual(["theme:gruvbox"]);
    expect(withThemes(null).some((i) => i.group === "theme" && i.badge)).toBe(false);
    // no list handed in, no rows (the light / dark toggle stays)
    expect(paletteWithCommands(sources()).some((i) => i.group === "theme")).toBe(false);
  });

  it("'gruvbox' finds its row first; 'theme' lists every theme (past the six a group shows); the empty list shows none", () => {
    const items = withThemes("dark");
    expect(rankPalette("gruvbox", items)[0]).toMatchObject({ key: "theme:gruvbox", run: { kind: "theme", theme: "gruvbox" } });
    const theme = rankPalette("theme", items, { ask: false });
    expect(theme.map((i) => i.key)).toContain("action:theme");
    expect(theme.filter((i) => i.group === "theme").map((i) => i.run)).toEqual(THEME_OPTIONS.map((t) => ({ kind: "theme", theme: t })));
    expect(rankPalette("", items).some((i) => i.group === "theme")).toBe(false);
    // "light" finds the light themes as well as the toggle
    const light = rankPalette("light", items, { ask: false }).filter((i) => i.group === "theme").map((i) => i.key);
    expect(light).toEqual(expect.arrayContaining(["theme:light", "theme:pastel", "theme:nord"]));
  });

  it("answers to the start of a word, so a short search on the way to a name or page is not buried under nine rows", () => {
    const items = withThemes("dark");
    const rows = (q: string) => rankPalette(q, items, { ask: false }).filter((i) => i.group === "theme").map((i) => i.key);
    // on the way to Danjin / Lingyang: its own name's row at most
    expect(rows("da")).toEqual(["theme:dark"]);
    expect(rows("li")).toEqual(["theme:light"]);
    // one letter, a fragment inside a word ("appearance", "theme"), or a word of the subtitle: none
    for (const q of ["d", "n", "co", "ba", "ran", "pe", "he", "te", "text", "background", "switch"]) expect(rows(q), q).toEqual([]);
    // what the rows are for still finds them
    expect(rows("light")).toEqual(["theme:light", "theme:pastel", "theme:nord"]);
    expect(rows("dark")).toEqual(["theme:dark", "theme:black", "theme:synthwave", "theme:night", "theme:dracula", "theme:gruvbox"]);
    for (const q of ["theme", "themes", "colours", "colors", "appearance"]) expect(rows(q), q).toHaveLength(THEME_OPTIONS.length);
    expect(rows("dark theme")[0]).toBe("theme:dark");
    expect(rows("gru")).toEqual(["theme:gruvbox"]);
  });
});

describe("kit brief commands", () => {
  it("offers a brief for a character wuwa_calc has a kit for, set up or not, and none for one it lacks", () => {
    const items = paletteWithCommands(
      sources({
        characters: [
          { key: "Aemeath", name: "Aemeath", rarity: 5, element: "Fusion", weapon: "Sword", setUp: true, sequence: 6 },
          { key: "Jiyan", name: "Jiyan", rarity: 5, element: "Aero", weapon: "Broadblade", setUp: false },
          { key: "RoverAeroMale", name: "Rover Aero (Male)", rarity: 5, element: "Aero", weapon: "Sword", setUp: false },
          { key: "Yangyang", name: "Yangyang", rarity: 4, element: "Aero", weapon: "Sword", setUp: false }, // a kit since his 2026-11-21 update
          { key: "Chixia", name: "Chixia", rarity: 4, element: "Fusion", weapon: "Pistols", setUp: false }, // no kit in Riley's engine
        ],
      }),
    );
    const kit = (key: string) => items.find((i) => i.key === `command:character:${key}:kit`);
    expect(kit("Aemeath")).toMatchObject({ title: "Kit brief: Aemeath", run: { kind: "route", path: "/kit/aemeath" } });
    expect(kit("Jiyan")).toMatchObject({ title: "Kit brief: Jiyan", run: { kind: "route", path: "/kit/jiyan" } }); // not set up: still offered
    expect(kit("RoverAeroMale")).toMatchObject({ run: { kind: "route", path: "/kit/aero-rover" } }); // either Rover form is his one kit
    expect(kit("Yangyang")).toMatchObject({ run: { kind: "route", path: "/kit/yangyang" } });
    expect(kit("Chixia")).toBeUndefined();
    // "kit jiyan" finds it, and the briefs page answers to "kit" and to "briefs"
    expect(rankPalette("kit jiyan", items)[0]?.key).toBe("command:character:Jiyan:kit");
    expect(rankPalette("kit", items).find((i) => i.group === "page")?.run).toEqual({ kind: "route", path: "/kit" });
    expect(rankPalette("resonator briefs", items)[0]?.run).toEqual({ kind: "route", path: "/kit" });
    // nothing typed: the list is not flooded with a row per character
    expect(rankPalette("", items).some((i) => i.key.endsWith(":kit"))).toBe(false);
  });
});
