// Wuthering Tools+ (batch 24): the Whimpering Wastes page (/wastes, src/sim/wastes/) on the game-data feed's real
// answers of 2026-12-07 (src/sim/wastes/__fixtures__), with the clock pinned: a season page is all dates. The support
// file answers the feed with a 503 unless a test registers its own answers here (a later intercept wins).
//
// Server clocks: Asia is UTC+8, America UTC−5. Season 24 runs 2026-11-23 to 2026-12-21, 04:00 server time; Season 25
// is in the feed already and must not be asked for or shown before it begins on the player's server.
import { decodeWastesSeason } from "../../src/sim/wastes/wastesData";
import { configOptimizer } from "./calculator/data/Cartethyia/data";
import { WASTES_SEASONS } from "../../src/sim/gameData/seasons";

const API = "https://api-v2.encore.moe/api/en";
const LIST = "src/sim/wastes/__fixtures__/seasonList.json";
const S24 = "src/sim/wastes/__fixtures__/season24.json";
const S25 = "src/sim/wastes/__fixtures__/season25.json";

/** Cartethyia's own loop as a saved team of three */
function account(): { character: string; inventory: string; teamRotations: string } {
  const character = JSON.parse(configOptimizer.data.character);
  character.characters.Ciaccona = { weapon: "WoodlandAria" };
  character.characters.Chisa = { weapon: "Kumokiri", weapons: { Kumokiri: { refinement: "5" } } };
  character.characters.Cartethyia.teamBuffs.selectedCharacter2 = "RoverAeroFemale";
  const rotation = character.characters.Cartethyia.rotations[0];
  const actions = rotation.actions.map((a: { order: number; key: string; type: string; id: string }) => ({ slot: 0, order: a.order, key: a.key, type: a.type, count: 1, buffs: [], isDisabled: false, id: `wr-${a.id}` }));
  const enemyConfig = { enemyLevel: 100, enemyResist: 0.2, enemyType: "Calamity", enemyBrowserKey: null, spectroFrazzleStacks: 0, aeroErosionStacks: 0, havocBaneStacks: 0, fusionBurstStacks: 0, electroFlareStacks: 0, electroRageStacks: 0, glacioChafeStacks: 0, strainStacks: 0 };
  const team = { id: "w1", name: "Mine", characterIds: ["Cartethyia", "Ciaccona", "Chisa"], buildIds: [null, null, null], actions, duration: 20, enemyConfig };
  return {
    character: JSON.stringify(character),
    inventory: configOptimizer.data.inventory,
    teamRotations: JSON.stringify({ teams: [team], favoriteTeamIds: [], favoritePresetNames: [] }),
  };
}

/** 2026-12-21 04:00 on the Asia server */
const ASIA_RESET = Date.UTC(2026, 11, 20, 20);
const MINUTE = 60_000;

/** one visit per test with the clock pinned at `now` (a second visit in the same test kept the first visit's time) */
function visitAt(now: number, server: "asia" | "america" | null, extra?: (win: Window) => void) {
  cy.clock(now, ["Date"]);
  cy.visit("/wastes", {
    onBeforeLoad(win) {
      if (server) win.localStorage.setItem("wtplus:convene:prefs", JSON.stringify({ v: 1, tab: "simulator", server }));
      extra?.(win);
    },
  });
}

/** the list and both seasons answered; counts what was asked for */
function feedUp(asked: string[]) {
  cy.readFile(LIST).then((body) => {
    cy.intercept("GET", `${API}/whiwa`, (req) => {
      asked.push("list");
      req.reply({ body, headers: { "access-control-allow-origin": "*" } });
    });
  });
  for (const [n, file] of [
    [24, S24],
    [25, S25],
  ] as const) {
    cy.readFile(file).then((body) => {
      cy.intercept("GET", `${API}/whiwa/${n}`, (req) => {
        asked.push(String(n));
        req.reply({ body, headers: { "access-control-allow-origin": "*" } });
      });
    });
  }
}

describe("Whimpering Wastes: the running season from the game's data", () => {
  // journeys-07: the page named the enemies and left the player to work out which of their teams to bring
  it("lists the player's own ranked teams for each half, none whose main DPS deals what is listed there most, with their cue cards", () => {
    feedUp([]);
    const data = account();
    visitAt(Date.UTC(2026, 11, 7, 12), "asia", (win) => {
      win.localStorage.setItem("character", data.character);
      win.localStorage.setItem("inventory", data.inventory as string);
      win.localStorage.setItem("teamRotations", data.teamRotations);
    });
    // no ranking kept yet: the saved team answers, with the way to the full list
    cy.get("[data-test-wastes-teams-note]", { timeout: 30000 }).should("contain.text", "Rank your teams once").find("a").should("have.attr", "href", "/my-rankings");
    cy.get('[data-test-wastes-stage="Infinite Torrents"] [data-test-wastes-bring]', { timeout: 60000 }).should("have.length", 1).and("contain.text", "Cartethyia");
    // ranked once on the page that does it, the team stands under each half its main DPS (Aero) suits
    cy.get("[data-test-wastes-teams-note] a").click();
    cy.get('[data-test-my-rankings-team="Mine"]', { timeout: 60000 }).should("exist");
    cy.get("[data-test-my-rankings-team-skeleton]", { timeout: 60000 }).should("not.exist");
    cy.go("back");
    cy.get('[data-test-wastes-stage="Infinite Torrents"] a[data-test-wastes-team]', { timeout: 30000 }).should("have.length.at.least", 1).first().should("contain.text", "Cartethyia").and("have.attr", "href").and("match", /^\/rotation/);
    cy.get('[data-test-wastes-stage="Infinite Torrents"] [data-test-wastes-basis]').should("have.length", 1).and("contain.text", "the game's data has no HP or resistances here");
    cy.get("[data-test-wastes-teams-note]").should("not.exist");
  });

  // the enemies jumped 287 px down a phone (210 on a desktop) half a second after the page opened, as the teams came in
  it("keeps the teams' room while they are being read: the first enemy stands where it will stay", () => {
    feedUp([]);
    const data = account();
    visitAt(Date.UTC(2026, 11, 7, 12), "asia", (win) => {
      win.localStorage.setItem("character", data.character);
      win.localStorage.setItem("inventory", data.inventory);
      win.localStorage.setItem("teamRotations", data.teamRotations);
      const seen = ((win as any).__tops = [] as Array<{ top: number; teams: number; read: string }>);
      win.setInterval(() => {
        const enemy = win.document.querySelector("[data-test-wastes-enemy]");
        if (enemy?.getClientRects().length) seen.push({ top: Math.round(enemy.getBoundingClientRect().top + win.scrollY), teams: win.document.querySelectorAll("[data-test-wastes-team]").length, read: win.document.querySelector("[data-test-wastes-coming]")?.closest("[aria-hidden]") ? "coming" : "" });
      }, 20);
    });
    cy.get("[data-test-wastes-team]", { timeout: 60000 }).should("have.length.at.least", 1);
    cy.get("[data-test-wastes-coming]").should("not.exist");
    cy.window().then((win) => {
      const seen = (win as any).__tops as Array<{ top: number; teams: number; read: string }>;
      expect(seen.some((s) => !s.teams), "the enemies were on the page before the teams").to.equal(true);
      expect(Math.max(...seen.map((s) => s.top)) - Math.min(...seen.map((s) => s.top)), "how far the first enemy moved, in px").to.be.at.most(2);
      expect(seen.filter((s) => !s.teams).every((s) => s.read === "coming"), "the room is empty for a screen reader").to.equal(true);
    });
  });

  it("shows Season 24's stages, ranks, rules, enemies by attribute and tokens, and never asks for Season 25", () => {
    const asked: string[] = [];
    feedUp(asked);
    visitAt(Date.UTC(2026, 11, 7, 12), "asia");
    cy.get("[data-test-wastes-season-badge]", { timeout: 30000 }).should("have.text", "Season 24");
    cy.title().should("eq", "Whimpering Wastes — Wuthering Waves Calculator & Optimizer");
    cy.get("[data-test-wastes-countdown]").should("have.text", "13d 8h");
    cy.get("[data-test-wastes-dates]").should("contain.text", "Nov 23 – Dec 21, 4:00 AM server time");
    // the endless stage stands open above the others, which keep the game's groups
    cy.get("[data-test-wastes-lead]").should("contain.text", "Infinite Torrents").and("contain.text", "Respawning Waters: Torrents");
    cy.get("[data-test-wastes-group]").should("have.length", 1).first().should("contain.text", "Respawning Waters: Chasm");
    cy.get("[data-test-wastes-stage]").should("have.length", 6);
    cy.get('[data-test-wastes-stage="Doomstrand"] [data-test-wastes-ranks]').should("have.text", "Score for B 1,500 · A 2,000 · S 2,500");
    cy.get('[data-test-wastes-stage="Infinite Torrents"]').should("contain.text", "endless").find("[data-test-wastes-ranks]").should("contain.text", "SSS 5,500");
    cy.get('[data-test-wastes-stage="Doomstrand"] [data-test-wastes-rule]').should("contain.text", "Mistune").and("not.contain.text", "<");
    cy.get('[data-test-wastes-stage="Tempest"] [data-test-wastes-half]').should("have.length", 2).last().within(() => {
      cy.get("h4").should("have.text", "Second half");
      cy.get("[data-test-wastes-mix]").should("have.text", "Mostly Havoc: 4 of 8 listed");
      cy.get("[data-test-wastes-attr]").first().should("have.text", "Havoc");
    });
    cy.get('[data-test-wastes-stage="Riptide"]').should("contain.text", "Electro RES: Increase Electro RES by 20%");
    cy.get("[data-test-wastes-token]").should("have.length", 4).first().should("contain.text", "Reveler Captain's Seal · 4-star");
    cy.get("[data-test-wastes-next]").should("not.exist"); // it follows at once: the season's own countdown says it
    cy.get("[data-test-wastes-down]").should("not.exist");
    cy.get("body").should(($b) => expect($b.text()).not.to.match(/encore|datamine/i));
    cy.then(() => expect(asked).not.to.include("25"));
  });

  it("Asia, a minute before 2026-12-21 04:00 server time: Season 24, and Season 25 not asked for", () => {
    const asked: string[] = [];
    feedUp(asked);
    visitAt(ASIA_RESET - MINUTE, "asia");
    cy.get("[data-test-wastes-season-badge]", { timeout: 30000 }).should("have.text", "Season 24");
    cy.get("[data-test-wastes-stage]").should("have.length", 6);
    cy.get("[data-test-wastes-countdown]").should("have.text", "1m");
    cy.then(() => expect(asked).not.to.include("25"));
  });

  it("Asia, a minute after: asks for and shows Season 25", () => {
    const asked: string[] = [];
    feedUp(asked);
    visitAt(ASIA_RESET + MINUTE, "asia");
    cy.get("[data-test-wastes-season-badge]", { timeout: 30000 }).should("have.text", "Season 25");
    cy.get("[data-test-wastes-stage]").should("have.length", 6);
    cy.get("[data-test-wastes-dates]").should("contain.text", "Dec 21 – Jan 18");
    cy.then(() => expect(asked).to.include("25"));
  });

  it("America (UTC−5) at that same moment: still Season 24, even with Season 25 held from an Asia visit", () => {
    const asked: string[] = [];
    feedUp(asked);
    cy.readFile(S25).then((raw) => {
      // what an Asia visit a minute after the reset would have stored
      const held = { v: 1, fetchedAt: ASIA_RESET + MINUTE, family: "wastes", data: decodeWastesSeason(raw, 25) };
      visitAt(ASIA_RESET + MINUTE, "america", (win) => win.localStorage.setItem("wtplus:gameData:v1:wastes:25", JSON.stringify(held)));
    });
    cy.get("[data-test-wastes-season-badge]", { timeout: 30000 }).should("have.text", "Season 24");
    cy.get("[data-test-wastes-countdown]").should("have.text", "12h 59m");
    cy.get("[data-test-wastes-stage]").should("have.length", 6);
    cy.get("[data-test-wastes-next]").should("not.exist"); // it follows at once: the season's own countdown says it
    cy.then(() => expect(asked).not.to.include("25"));
  });

  it("with the feed down and nothing held, says so once, still gives the reset, and Retry reads the season", () => {
    visitAt(Date.UTC(2026, 11, 7, 12), "asia");
    cy.get("[data-test-wastes-down]", { timeout: 30000 }).should("contain.text", "The game's data could not be read");
    cy.get("[data-test-wastes-down]").should("have.length", 1);
    cy.get("[data-test-wastes-about]").should("contain.text", "a new season every 28 days");
    // /today's own anchor for the mode (2026-10-26 04:00, every 28 days): 2026-12-21 04:00 Asia
    cy.get("[data-test-wastes-countdown]").should("have.text", "13d 8h");
    cy.get("[data-test-wastes-dates]").should("contain.text", "(from the reset schedule)");
    cy.get("[data-test-wastes-stage]").should("not.exist");
    cy.get("[data-test-wastes-season-badge]").should("not.exist");
    cy.get("body").should(($b) => expect($b.text()).not.to.match(/encore|datamine/i));

    const asked: string[] = [];
    feedUp(asked);
    cy.get("[data-test-wastes-retry]").should("be.visible").click();
    cy.get("[data-test-wastes-season-badge]", { timeout: 30000 }).should("have.text", "Season 24");
    cy.get("[data-test-wastes-stage]").should("have.length", 6);
    cy.get("[data-test-wastes-down]").should("not.exist");
  });

  it("an answer that is not a season counts as the feed being down", () => {
    cy.readFile(LIST).then((body) => cy.intercept("GET", `${API}/whiwa`, { body, headers: { "access-control-allow-origin": "*" } }));
    cy.intercept("GET", `${API}/whiwa/24`, { body: { season: 24, name: 7, stageGroups: "none" }, headers: { "access-control-allow-origin": "*" } });
    visitAt(Date.UTC(2026, 11, 7, 12), "asia");
    cy.get("[data-test-wastes-season-badge]", { timeout: 30000 }).should("have.text", "Season 24");
    cy.get("[data-test-wastes-down]").should("contain.text", "could not be read");
    cy.get("[data-test-wastes-stage]").should("not.exist");
  });

  it("keeps a season read on an earlier visit, as of when it was read, while the feed is down", () => {
    // an earlier visit two days ago stored the list and Season 24; the held copies are past their day, the feed is down
    const read = Date.UTC(2026, 11, 7, 12);
    cy.readFile(LIST).then((list) => {
      cy.readFile(S24).then((raw) => {
        const entry = (data: unknown, family?: string) => JSON.stringify({ v: 1, fetchedAt: read, ...(family ? { family } : {}), data });
        visitAt(read + 2 * 86_400_000, "asia", (win) => {
          win.localStorage.setItem("wtplus:gameData:v1:wastes:seasons", entry(WASTES_SEASONS.decode(list)));
          win.localStorage.setItem("wtplus:gameData:v1:wastes:24", entry(decodeWastesSeason(raw, 24), "wastes"));
        });
      });
    });
    cy.get("[data-test-wastes-asof]", { timeout: 30000 }).should("contain.text", "Shown as of").and("contain.text", "could not be read just now");
    cy.get("[data-test-wastes-stage]").should("have.length", 6);
    cy.get("[data-test-wastes-season-badge]").should("have.text", "Season 24");
    cy.get("[data-test-wastes-down]").should("not.exist");
  });

  it("past the last season the game's data lists, shows no season as current and asks for none", () => {
    const asked: string[] = [];
    feedUp(asked);
    visitAt(Date.UTC(2027, 5, 1, 12), "asia");
    cy.get("[data-test-wastes-between]", { timeout: 30000 }).should("contain.text", "No season is running on your server now").and("contain.text", "lists no season after the last one");
    cy.get("[data-test-wastes-no-reset]").should("exist");
    cy.get("[data-test-wastes-stage]").should("not.exist");
    cy.get("[data-test-wastes-season-badge]").should("not.exist");
    cy.then(() => expect(asked.filter((a) => a !== "list")).to.deep.equal([]));
  });

  it("keeps the room for the stages while a slow feed answers", () => {
    cy.readFile(LIST).then((body) => cy.intercept("GET", `${API}/whiwa`, { body, headers: { "access-control-allow-origin": "*" } }));
    cy.readFile(S24).then((body) => cy.intercept("GET", `${API}/whiwa/24`, { body, delay: 2500, headers: { "access-control-allow-origin": "*" } }));
    visitAt(Date.UTC(2026, 11, 7, 12), "asia");
    cy.get("[data-test-wastes-loading]", { timeout: 30000 }).should(($room) => expect($room[0]!.getBoundingClientRect().height).to.be.greaterThan(400));
    cy.get("[data-test-wastes-season-badge]").should("have.text", "Season 24");
    cy.get("[data-test-wastes-stage]", { timeout: 30000 }).should("have.length", 6);
    cy.get("[data-test-wastes-loading]").should("not.exist");
  });
});
