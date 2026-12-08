// Wuthering Tools+ — /today's Endgame rows read the game's own season lists (the game-data feed, src/sim/gameData):
// the Tower of Adversity and Whimpering Wastes dates, numbers and the source line, a list that disagrees with the
// 28-day anchor, and the feed late, down or malformed. The feed's answers are the shared fixtures
// (src/sim/gameData/__fixtures__), every other request of the feed stays the support file's 503. Kuro's news is down
// (the cycles do not need it). Every test pins the clock (Date only) and names its server.
const FEED = "https://api-v2.encore.moe/api/en";
const H = 3_600_000;
/** 2026-12-07 05:00 on the Asia server (UTC+8) = 2026-12-06 16:00 on the America server (UTC−5): Tower Season 43
 *  began an hour ago in Asia, and America still has 12 hours of Season 42 */
const SEASON_43_ASIA = Date.UTC(2026, 11, 6, 21, 0);

function seed(server: "asia" | "america" | "europe") {
  return {
    onBeforeLoad(win: Window) {
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
      win.localStorage.setItem("wtplus:convene:prefs", JSON.stringify({ v: 1, tab: "simulator", server, budgetAstrite: null, manualPity: {} }));
      win.localStorage.setItem("wtplus:today:v1", JSON.stringify({ v: 1, timeMode: "server" }));
    },
  };
}

function newsDown() {
  const NEWS = "https://hw-media-cdn-mingchao.kurogame.com/akiwebsite/website2.0/json/G152/en";
  cy.intercept("GET", `${NEWS}/**`, { statusCode: 503, body: "" });
}

/** answer the two season lists from the fixtures, `delayMs` late; `toa` may be replaced */
function feedAnswers(opts: { delayMs?: number; toa?: unknown } = {}) {
  const delay = opts.delayMs ?? 0;
  if (opts.toa) cy.intercept("GET", `${FEED}/toa`, { body: opts.toa, delay }).as("toa");
  else cy.readFile("src/sim/gameData/__fixtures__/toaSeasons.json").then((body) => cy.intercept("GET", `${FEED}/toa`, { body, delay }).as("toa"));
  cy.readFile("src/sim/gameData/__fixtures__/wastesSeasons.json").then((body) => cy.intercept("GET", `${FEED}/whiwa`, { body, delay }).as("whiwa"));
}

const row = (id: string) => cy.get(`[data-test-today-cycle="${id}"]`);

describe("Today: the endgame seasons from the game data", () => {
  it("Asia server: Season 43 from the game data lands a second late without moving the row", () => {
    cy.clock(SEASON_43_ASIA, ["Date"]);
    newsDown();
    feedAnswers({ delayMs: 1500 });
    cy.visit("/today", seed("asia"));
    // first paint: the anchors, as the page always did (Season 43 by the 28-day count, the chip)
    row("toa").find("[data-test-today-cycle-source]").should("have.attr", "data-test-today-cycle-source", "anchor");
    row("toa").should("contain.text", "Season 43").and("contain.text", "check in game");
    // no number on the anchor's Wastes row (its room is kept, unseen)
    row("ww").find(".td-eg__detail").should(($d) => expect(($d[0] as HTMLElement).innerText).not.to.contain("Season"));
    row("toa").then(($r) => cy.wrap($r[0]!.getBoundingClientRect().height).as("before"));
    row("ww").then(($r) => cy.wrap($r[0]!.getBoundingClientRect().height).as("wwBefore"));
    cy.wait(["@toa", "@whiwa"]);
    row("toa").find("[data-test-today-cycle-source]", { timeout: 10_000 }).should("have.attr", "data-test-today-cycle-source", "feed");
    row("toa").should("contain.text", "Season 43").and("contain.text", "From game data").and("not.contain.text", "check in game");
    // the same season, the same dates: the row keeps its height
    cy.get<number>("@before").then((before) => row("toa").should(($r) => expect($r[0]!.getBoundingClientRect().height).to.be.closeTo(before, 0.5)));
    row("toa").should("contain.text", "Jan 4").and("not.contain.text", "differ");
    // the list holds no Season 44 yet: no next season is named
    row("toa").find("[data-test-today-cycle-next]").should("not.exist");
    // the Wastes row gains its number from the game data
    row("ww").should("contain.text", "Season 24").and("contain.text", "From game data");
    row("ww").find("[data-test-today-cycle-source]").should("have.attr", "data-test-today-cycle-source", "feed");
    // the list dates the next Wastes season from this one's reset: its number, beside the reset, and the row keeps its height
    row("ww").find("[data-test-today-cycle-next]").should("have.text", "then Season 25");
    cy.get<number>("@wwBefore").then((before) => row("ww").should(($r) => expect($r[0]!.getBoundingClientRect().height).to.be.closeTo(before, 0.5)));
    // the feed is never named on the page
    cy.get("body").invoke("text").should("not.match", /encore/i);
  });

  for (const [width, server] of [[412, "asia"], [360, "asia"], [360, "america"]] as const) {
    it(`${width} px phone, ${server} server: neither row moves when the game data lands`, () => {
      cy.viewport(width, 915);
      cy.clock(SEASON_43_ASIA, ["Date"]);
      newsDown();
      feedAnswers({ delayMs: 1500 });
      cy.visit("/today", seed(server));
      row("ww").find("[data-test-today-cycle-source]").should("have.attr", "data-test-today-cycle-source", "anchor");
      row("toa").then(($r) => cy.wrap($r[0]!.getBoundingClientRect().height).as("toa"));
      row("ww").then(($r) => cy.wrap($r[0]!.getBoundingClientRect().height).as("ww"));
      cy.wait(["@toa", "@whiwa"]);
      row("ww").find("[data-test-today-cycle-source]", { timeout: 10_000 }).should("have.attr", "data-test-today-cycle-source", "feed");
      row("ww").should("contain.text", "Season 24");
      cy.get<number>("@toa").then((h) => row("toa").should(($r) => expect($r[0]!.getBoundingClientRect().height, "Tower row").to.be.closeTo(h, 0.5)));
      cy.get<number>("@ww").then((h) => row("ww").should(($r) => expect($r[0]!.getBoundingClientRect().height, "Wastes row").to.be.closeTo(h, 0.5)));
      cy.document().then((doc) => expect(doc.documentElement.scrollWidth, "page width").to.be.at.most(doc.documentElement.clientWidth));
      // at David's 130 % text a season number or a phase name never breaks across two lines ("Season / 24")
      cy.document().then((doc) => (doc.documentElement.style.fontSize = "130%"));
      cy.get("[data-test-today-nowrap]").should("have.length.at.least", 2).each(($s) => expect(($s[0] as HTMLElement).getClientRects().length, $s.text()).to.eq(1));
    });
  }

  it("America server, the same moment: still Season 42 there, resetting at 04:00 UTC−5", () => {
    cy.clock(SEASON_43_ASIA, ["Date"]);
    newsDown();
    feedAnswers();
    cy.visit("/today", seed("america"));
    cy.wait("@toa");
    row("toa").find("[data-test-today-cycle-source]").should("have.attr", "data-test-today-cycle-source", "feed");
    row("toa").should("contain.text", "Season 42").and("contain.text", "12h 0m");
    // the next season's number beside the reset, from the list's dates (nothing of its content)
    row("toa").find("[data-test-today-cycle-next]").should("have.text", "then Season 43");
    // a reset within three days: Ending soon lists it, on the same moment
    cy.get('[data-test-today-ending-cycle="toa"]').should("contain.text", "12h 0m");
  });

  it("a season the game data stretches by a week: its dates, the anchor's day said out loud, Ending soon follows", () => {
    // 2027-01-03 12:00 on the Asia server: the 28-day count says the Tower resets tomorrow, the game data in eight days
    cy.clock(Date.UTC(2027, 0, 3, 4, 0), ["Date"]);
    newsDown();
    const toa = {
      seasons: [
        { id: 43, name: "Season 43", areas: 3, start: "2026-12-07", finish: "2027-01-11", current: true },
        { id: 44, name: "Season 44", areas: 3, start: "2027-01-11", finish: "2027-02-08", current: false },
      ],
    };
    feedAnswers({ toa });
    cy.visit("/today", seed("asia"));
    cy.wait("@toa");
    row("toa").find("[data-test-today-cycle-differs]").should("contain.text", "the usual 28 days would end").and("contain.text", "Jan 4");
    row("toa").should("contain.text", "7d 16h").and("contain.text", "Jan 11").and("not.contain.text", "check in game");
    // one date per reset: Ending soon does not list a Tower that runs another week
    cy.get('[data-test-today-ending-cycle="toa"]').should("not.exist");
  });

  it("the feed down or malformed: the anchors and the chip, and no error line for it", () => {
    cy.clock(SEASON_43_ASIA, ["Date"]);
    newsDown();
    // the Tower list answers with something that is not a season list; the Wastes list stays the support file's 503
    cy.intercept("GET", `${FEED}/toa`, { body: { seasons: [{ id: "x" }] } }).as("toa");
    cy.visit("/today", seed("asia"));
    cy.wait("@toa");
    row("toa").find("[data-test-today-cycle-source]").should("have.attr", "data-test-today-cycle-source", "anchor");
    row("toa").should("contain.text", "Season 43").and("contain.text", "check in game");
    row("ww").should("contain.text", "check in game");
    row("ww").find(".td-eg__detail").should(($d) => expect(($d[0] as HTMLElement).innerText).not.to.contain("Season"));
    cy.get("[data-test-today-endgame]").invoke("text").should("not.match", /could not|game data/i);
  });

  it("the Matrix row names the phase from the game data, and keeps every date it had (Asia server, 3.7 live)", () => {
    // Monday 2026-10-26 12:00 UTC+8: version 3.7 is live, phase 3 of the Adversity Vanguard cycle (3.5 to 3.8)
    cy.clock(Date.UTC(2026, 9, 26, 4, 0), ["Date"]);
    const NEWS = "https://hw-media-cdn-mingchao.kurogame.com/akiwebsite/website2.0/json/G152/en";
    cy.readFile("src/sim/today/__fixtures__/kuroMenu.json").then((body) => cy.intercept("GET", `${NEWS}/ArticleMenu.json`, { body }).as("menu"));
    cy.readFile("src/sim/today/__fixtures__/patch37.json").then((patch) => {
      cy.intercept("GET", `${NEWS}/article/*.json`, (req) => {
        if (req.url.endsWith("/article/5571.json")) req.reply({ body: patch });
        else req.reply({ statusCode: 404, body: "" });
      });
    });
    cy.readFile("src/sim/gameData/__fixtures__/matrixPhases.json").then((body) => cy.intercept("GET", `${FEED}/dpmatrix`, { body, delay: 1000 }).as("dpmatrix"));
    cy.visit("/today", seed("asia"));
    cy.get('[data-test-today-cycle="matrix"]').should("contain.text", "Phase 3 of 4").and("contain.text", "3.8 update");
    cy.get('[data-test-today-cycle="matrix"]').then(($r) => cy.wrap($r[0]!.getBoundingClientRect().height).as("m"));
    cy.wait("@dpmatrix");
    // the phase reads once: the game's name with the count, not "Phase 3 of 4 · S2 Phase 3"
    cy.get("[data-test-today-matrix-phase]").should("have.text", "S2 Phase 3 of 4");
    cy.get('[data-test-today-cycle="matrix"] .td-eg__detail').should(($d) => expect((($d[0] as HTMLElement).innerText.match(/Phase/g) ?? []).length).to.eq(1));
    cy.get('[data-test-today-cycle="matrix"]').should("contain.text", "Phase 3 of 4").and("contain.text", "3.8 update");
    cy.get<number>("@m").then((h) => cy.get('[data-test-today-cycle="matrix"]').should(($r) => expect($r[0]!.getBoundingClientRect().height).to.be.closeTo(h, 0.5)));
  });

  // second check: the Wastes season turns at 04:00 server time while the page stays open; the Tower's does not
  for (const [server, off] of [["asia", 8], ["europe", 1]] as const) {
    it(`${server} server, the page open across 2026-12-21 04:00: the Wastes row moves to Season 25 without a reload, the Tower row stays`, () => {
      cy.clock(Date.UTC(2026, 11, 21, 3, 59) - off * 3_600_000, ["Date", "setInterval", "clearInterval"]);
      newsDown();
      feedAnswers();
      cy.visit("/today", seed(server));
      cy.wait(["@toa", "@whiwa"]);
      row("ww").find("[data-test-today-cycle-source]").should("have.attr", "data-test-today-cycle-source", "feed");
      row("ww").should("contain.text", "Season 24").and("contain.text", "Nov 23");
      row("toa").should("contain.text", "Season 43");
      row("toa").find(".td-num").invoke("text").as("toaDates");
      cy.tick(2 * 60_000);
      row("ww").should("contain.text", "Season 25").and("not.contain.text", "Season 24").and("contain.text", "Dec 21 →");
      row("ww").find("[data-test-today-cycle-source]").should("have.attr", "data-test-today-cycle-source", "feed");
      row("toa").should("contain.text", "Season 43");
      cy.get<string>("@toaDates").then((d) => row("toa").find(".td-num").should("have.text", d));
    });
  }

  // second check: a list that contradicts itself is not believed; the row is the anchor's, chip and all
  const s42 = { id: 42, name: "Season 42", areas: 3, start: "2026-11-09", finish: "2026-12-07", current: true };
  const s43 = { id: 43, name: "Season 43", areas: 3, start: "2026-12-07", finish: "2027-01-04", current: false };
  for (const [name, seasons] of [
    ["a running season 3 days long", [s42, { ...s43, finish: "2026-12-10" }]],
    ["a running season that finishes before it starts", [s42, { ...s43, finish: "2026-12-01" }]],
    ["two seasons that overlap by a week", [{ ...s42, finish: "2026-12-14" }, s43]],
  ] as const) {
    it(`the Tower list holds ${name}: the row falls back to the anchor`, () => {
      cy.clock(SEASON_43_ASIA, ["Date"]);
      newsDown();
      feedAnswers({ toa: { seasons } });
      cy.visit("/today", seed("asia"));
      cy.wait("@toa");
      row("ww").find("[data-test-today-cycle-source]").should("have.attr", "data-test-today-cycle-source", "feed");
      row("toa").find("[data-test-today-cycle-source]").should("have.attr", "data-test-today-cycle-source", "anchor");
      row("toa").should("contain.text", "Season 43").and("contain.text", "Dec 7").and("contain.text", "Jan 4").and("contain.text", "check in game");
      row("toa").find("[data-test-today-cycle-differs]").should("not.exist");
    });
  }

  it("412 px phone: the Whimpering Wastes name is a finger-sized link, and pressing it opens /wastes", () => {
    cy.viewport(412, 915);
    cy.clock(SEASON_43_ASIA, ["Date"]);
    newsDown();
    feedAnswers();
    cy.visit("/today", seed("asia"));
    cy.wait(["@toa", "@whiwa"]);
    row("ww").find("[data-test-today-cycle-source]").should("have.attr", "data-test-today-cycle-source", "feed");
    row("ww").find("a.td-eg__name--link").scrollIntoView({ offset: { top: -200, left: 0 } });
    row("ww")
      .find("a.td-eg__name--link")
      .should("be.visible")
      .and(($a) => expect($a[0]!.getBoundingClientRect().height).to.be.at.least(36))
      .click({ scrollBehavior: false });
    cy.location("pathname").should("eq", "/wastes");
  });
});
