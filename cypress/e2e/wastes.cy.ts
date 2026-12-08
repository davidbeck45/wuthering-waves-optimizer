// Wuthering Tools+ (batch 24): the Whimpering Wastes page (/wastes, src/sim/wastes/) on the game-data feed's real
// answers of 2026-12-07 (src/sim/wastes/__fixtures__), with the clock pinned: a season page is all dates. The support
// file answers the feed with a 503 unless a test registers its own answers here (a later intercept wins).
//
// Server clocks: Asia is UTC+8, America UTC−5. Season 24 runs 2026-11-23 to 2026-12-21, 04:00 server time; Season 25
// is in the feed already and must not be asked for or shown before it begins on the player's server.
import { decodeWastesSeason } from "../../src/sim/wastes/wastesData";
import { WASTES_SEASONS } from "../../src/sim/gameData/seasons";

const API = "https://api-v2.encore.moe/api/en";
const LIST = "src/sim/wastes/__fixtures__/seasonList.json";
const S24 = "src/sim/wastes/__fixtures__/season24.json";
const S25 = "src/sim/wastes/__fixtures__/season25.json";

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
  it("shows Season 24's stages, ranks, rules, enemies by attribute and tokens, and never asks for Season 25", () => {
    const asked: string[] = [];
    feedUp(asked);
    visitAt(Date.UTC(2026, 11, 7, 12), "asia");
    cy.get("[data-test-wastes-season-badge]", { timeout: 30000 }).should("have.text", "Season 24");
    cy.get("[data-test-wastes-countdown]").should("have.text", "13 d 8 h");
    cy.get("[data-test-wastes-dates]").should("contain.text", "23 Nov – 21 Dec, 04:00 server time");
    cy.get("[data-test-wastes-group]").should("have.length", 2).first().should("contain.text", "Respawning Waters: Chasm");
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
    cy.get("[data-test-wastes-next]").should("contain.text", "Season 25 begins in");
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
    cy.get("[data-test-wastes-countdown]").should("have.text", "1 m");
    cy.then(() => expect(asked).not.to.include("25"));
  });

  it("Asia, a minute after: asks for and shows Season 25", () => {
    const asked: string[] = [];
    feedUp(asked);
    visitAt(ASIA_RESET + MINUTE, "asia");
    cy.get("[data-test-wastes-season-badge]", { timeout: 30000 }).should("have.text", "Season 25");
    cy.get("[data-test-wastes-stage]").should("have.length", 6);
    cy.get("[data-test-wastes-dates]").should("contain.text", "21 Dec – 18 Jan");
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
    cy.get("[data-test-wastes-countdown]").should("have.text", "12 h 59 m");
    cy.get("[data-test-wastes-stage]").should("have.length", 6);
    cy.get("[data-test-wastes-next]").should("contain.text", "Season 25 begins in 12 h 59 m");
    cy.then(() => expect(asked).not.to.include("25"));
  });

  it("with the feed down and nothing held, says so once, still gives the reset, and Retry reads the season", () => {
    visitAt(Date.UTC(2026, 11, 7, 12), "asia");
    cy.get("[data-test-wastes-down]", { timeout: 30000 }).should("contain.text", "The game's data could not be read");
    cy.get("[data-test-wastes-down]").should("have.length", 1);
    cy.get("[data-test-wastes-about]").should("contain.text", "a new season every 28 days");
    // /today's own anchor for the mode (2026-10-26 04:00, every 28 days): 2026-12-21 04:00 Asia
    cy.get("[data-test-wastes-countdown]").should("have.text", "13 d 8 h");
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
