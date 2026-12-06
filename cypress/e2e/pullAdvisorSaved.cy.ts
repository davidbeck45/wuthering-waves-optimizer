// Wuthering Tools+ — the Pull advisor's answer is kept (src/sim/convene/advisorSaved.ts, batch 21 ideas-03): a second
// visit paints the saved answer, says when it was scored, and a pity change re-prices it without scoring again. The
// Cartethyia fixture account, Kuro's news answered from fixtures, the clock pinned (Date only) inside 3.4 Phase II.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

const NEWS = "https://hw-media-cdn-mingchao.kurogame.com/akiwebsite/website2.0/json/G152/en";
/** 3.4 Phase II (Cartethyia, Defier's Thorn, Lucilla, Freeze Frame) is running */
const CARTETHYIA_RUN = Date.UTC(2026, 5, 25, 12, 0, 0);

const seed = {
  onBeforeLoad(win: Window) {
    const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
    settings.config = { ...settings.config, useClassicUi: false };
    win.localStorage.setItem("settings", JSON.stringify(settings));
    win.localStorage.setItem("character", configOptimizer.data.character);
    win.localStorage.setItem("inventory", configOptimizer.data.inventory);
    // The America server, said out loud. A banner ends on its server's clock, and with no saved choice the server is
    // guessed from the browser's time zone (convene/prefs.ts, guessServerRegion). This machine's zone reads as America;
    // GitHub's runner is on UTC, which reads as Europe, six hours ahead: there the chip below says "13 d left", and
    // "14 d left" was red on the first run after batch 21's push (2026-12-06). What the page itself saved is kept.
    const prefs = JSON.parse(win.localStorage.getItem("wtplus:convene:prefs") ?? '{"v":1}');
    win.localStorage.setItem("wtplus:convene:prefs", JSON.stringify({ ...prefs, server: "america" }));
  },
};

describe("the Pull advisor keeps its answer", () => {
  it("a second visit shows the saved answer with when it was scored, and a pity change does not score again", () => {
    cy.clock(CARTETHYIA_RUN, ["Date"]);
    cy.intercept("GET", `${NEWS}/ArticleMenu.json`, { body: [] });
    cy.visit("/convene?tab=advisor", seed);
    cy.get('[data-test-convene-advisor-row="Cartethyia"]', { timeout: 90000 }).should("have.attr", "data-status", "ok");
    cy.get("[data-test-convene-advisor-scored]").should("have.text", "Scored just now");
    cy.get("[data-test-convene-advisor-rescore]").should("contain.text", "Score again");
    cy.get('[data-test-convene-advisor-row="Cartethyia"] [data-test-convene-advisor-gain]').invoke("text").as("gain");

    // twelve minutes on, a new page load: the answer comes back from this browser, not from a new scoring
    cy.clock().then((clock) => clock.restore());
    cy.clock(CARTETHYIA_RUN + 12 * 60_000, ["Date"]);
    cy.visit("/convene?tab=advisor", seed);
    cy.get('[data-test-convene-advisor-row="Cartethyia"]', { timeout: 30000 }).should("have.attr", "data-status", "ok");
    cy.get("[data-test-convene-advisor-scored]").should("have.text", "Scored 12 min ago");
    cy.get("@gain").then((gain) => cy.get('[data-test-convene-advisor-row="Cartethyia"] [data-test-convene-advisor-gain]').should("have.text", String(gain)));

    // a pity typed in: priced again on the spot, the damage (and its time) kept
    cy.get('[data-test-convene-advisor-row="Cartethyia"] [data-test-convene-advisor-per1k]').invoke("text").as("per1k");
    cy.get("[data-test-convene-advisor-pity-input]").first().clear().type("70").blur();
    cy.get("@per1k").then((per1k) => cy.get('[data-test-convene-advisor-row="Cartethyia"] [data-test-convene-advisor-per1k]').should("not.have.text", String(per1k)));
    cy.get("[data-test-convene-advisor-progress]").should("not.exist");
    cy.get("[data-test-convene-advisor-scored]").should("have.text", "Scored 12 min ago");

    // Score again scores fresh
    cy.get("[data-test-convene-advisor-rescore]").click();
    cy.get("[data-test-convene-advisor-scored]", { timeout: 90000 }).should("have.text", "Scored just now");
  });

  it("Today's Banners card says what each pull adds, from the saved answer, and each row opens the advisor at it", () => {
    cy.clock(CARTETHYIA_RUN, ["Date"]);
    cy.intercept("GET", `${NEWS}/ArticleMenu.json`, { body: [] });
    // no answer yet: one line that points at the advisor
    cy.visit("/today", seed);
    cy.get("[data-test-today-banners-advisor]", { timeout: 30000 }).should("contain.text", "Worth pulling?");
    cy.get("[data-test-today-banners-advisor] a").should("have.attr", "href", "/convene?tab=advisor");
    cy.get("[data-test-today-banner-pull]").should("not.exist");

    cy.visit("/convene?tab=advisor", seed);
    cy.get('[data-test-convene-advisor-row="Cartethyia"]', { timeout: 90000 }).should("have.attr", "data-status", "ok");
    cy.visit("/today", seed);
    cy.get('[data-test-today-banner="Cartethyia"] [data-test-today-banner-pull]', { timeout: 30000 })
      .invoke("text")
      .should("match", /^\+\d+\.\d% to Cartethyia's damage · \d+\.\d\d% per 1,000 Astrite$/);
    cy.get('[data-test-today-banner="Lucilla"] [data-test-today-banner-pull]').should("have.text", "Lucilla isn't on your account");
    cy.get("[data-test-today-banners-scored]").should("contain.text", "From the Pull advisor, scored just now");
    cy.get("[data-test-today-banners-advisor]").should("not.exist");
    // a row is a link of a finger's height, and opens the advisor at that row
    cy.get('[data-test-today-banner="Lucilla"] [data-test-today-banner-link]').then(($a) => {
      expect($a[0].getBoundingClientRect().height, "row height").to.be.at.least(44);
    });
    cy.get('[data-test-today-banner="Lucilla"] [data-test-today-banner-link]').click();
    cy.location("search").should("contain", "tab=advisor").and("contain", "focus=");
    cy.get('[data-test-convene-advisor-row="Lucilla"]', { timeout: 30000 }).should("have.attr", "aria-current", "true");
    cy.get('[data-test-convene-advisor-row="Lucilla"]').should(($r) => {
      const r = $r[0].getBoundingClientRect();
      expect(r.top, "focused row on screen").to.be.within(0, Cypress.config("viewportHeight") - 40);
    });
    cy.get("[data-test-convene-advisor-progress]").should("not.exist");

    // new pulls since (a pity typed in elsewhere, or an import), and /today opened straight away: the gain is still the
    // gain, but the per-1,000 figure was priced at the old pity and is not shown with its number
    cy.visit("/today", {
      onBeforeLoad(win: Window) {
        seed.onBeforeLoad(win);
        win.localStorage.setItem("wtplus:convene:prefs", JSON.stringify({ v: 1, tab: "advisor", server: "america", budgetAstrite: null, manualPity: { "1": { pity: 61, guaranteed: true } } }));
      },
    });
    cy.get('[data-test-today-banner="Cartethyia"] [data-test-today-banner-pull]', { timeout: 30000 })
      .invoke("text")
      .should("match", /^\+\d+\.\d% to Cartethyia's damage$/);
  });

  it("the advisor and Weapon value point at each other: a signature on a running banner gets a chip that opens the advisor at it", () => {
    cy.clock(CARTETHYIA_RUN, ["Date"]);
    cy.intercept("GET", `${NEWS}/ArticleMenu.json`, { body: [] });
    cy.viewport(412, 915);
    cy.visit("/weapons", seed);
    cy.get("[data-test-weapons-banner-chip]", { timeout: 90000 }).should("have.length", 1).and("have.text", "On banner · 14 d left");
    cy.get("[data-test-weapons-banner-chip]").then(($a) => {
      expect($a[0].getBoundingClientRect().height, "chip height").to.be.at.least(44);
      expect($a[0].getAttribute("href")).to.contain("tab=advisor").and.contain("focus=");
    });
    cy.document().then((doc) => expect(doc.documentElement.scrollWidth, "page width").to.be.at.most(doc.documentElement.clientWidth));
    cy.get("[data-test-weapons-banner-chip]").click();
    cy.get(`[data-test-convene-advisor-row="Defier's Thorn"]`, { timeout: 90000 }).should("have.attr", "aria-current", "true");
    cy.get(`[data-test-convene-advisor-weapons="Defier's Thorn"]`).should("contain.text", "Cartethyia in Weapon value");
    cy.get(`[data-test-convene-advisor-weapons="Defier's Thorn"]`).click();
    cy.location("pathname").should("eq", "/weapons");
    cy.location("search").should("contain", "focus=");
    cy.get(".wv-row--open", { timeout: 90000 }).should("have.length", 1).find("[data-test-weapons-banner-chip]").should("exist");
  });
});

