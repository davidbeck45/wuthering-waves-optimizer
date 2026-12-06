// Wuthering Tools+ — a resonator's brief says when they are on a banner running now (src/sim/kits/KitBannerLine.vue,
// batch 21 ideas-13): owned → the Pull advisor at their row; not owned → Roster value; nothing once the banner has ended.
// The Cartethyia fixture account, Kuro's news answered with an empty menu (the shipped seed holds 3.4 Phase II).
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
    // GitHub's runner is on UTC, which reads as Europe, six hours ahead: there this banner has 13 days and 23 hours
    // left, "13 d left", and the "14 d left" below was red on the first run after batch 21's push (2026-12-06).
    const prefs = JSON.parse(win.localStorage.getItem("wtplus:convene:prefs") ?? '{"v":1}');
    win.localStorage.setItem("wtplus:convene:prefs", JSON.stringify({ ...prefs, server: "america" }));
  },
};

describe("a brief says when its resonator is on a banner", () => {
  beforeEach(() => {
    cy.intercept("GET", `${NEWS}/ArticleMenu.json`, { body: [] });
    cy.viewport(412, 915);
  });

  it("owned: On banner · time left · Pull advisor, which opens the advisor at that row", () => {
    cy.clock(CARTETHYIA_RUN, ["Date"]);
    cy.visit("/kit/cartethyia", seed);
    cy.get("[data-test-kit-banner]", { timeout: 30000 }).should("contain.text", "On banner · 14 d left");
    cy.get("[data-test-kit-banner-link]").should("have.text", "Pull advisor").and("have.attr", "href").and("contain", "tab=advisor").and("contain", "focus=");
    cy.get("[data-test-kit-banner-link]").then(($a) => expect($a[0].getBoundingClientRect().height, "link height").to.be.at.least(44));
    cy.document().then((doc) => expect(doc.documentElement.scrollWidth, "page width").to.be.at.most(doc.documentElement.clientWidth));
    cy.get("[data-test-kit-banner-link]").click();
    cy.get('[data-test-convene-advisor-row="Cartethyia"]', { timeout: 90000 }).should("have.attr", "aria-current", "true");
  });

  it("not owned: Roster value; and nothing once the banner has ended", () => {
    cy.clock(CARTETHYIA_RUN, ["Date"]);
    cy.visit("/kit/lucilla", seed);
    cy.get("[data-test-kit-banner-link]", { timeout: 30000 }).should("have.text", "Roster value").and("have.attr", "href", "/roster-value");
    cy.clock().then((clock) => clock.restore());
    cy.clock(Date.UTC(2026, 7, 1, 12, 0, 0), ["Date"]);
    cy.visit("/kit/lucilla", seed);
    cy.get("[data-test-kit-title]", { timeout: 30000 }).should("contain.text", "Lucilla");
    cy.get("[data-test-kit-banner]").should("not.exist");
  });
});
