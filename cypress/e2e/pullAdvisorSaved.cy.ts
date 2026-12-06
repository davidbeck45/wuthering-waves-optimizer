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
});
