// Wuthering Tools+ (batch 21, 2026-12-06, lane rankings, responsive-01): a phone on its side. /rankings was a fixed-height
// column that left Riley's table 96 px under the bar and his filter rows: not one team on screen. Now the page scrolls
// and the table keeps one full screen of its own (src/pages/RankingsView.vue, @media (max-height: 520px)).
import { configOptimizer } from "./calculator/data/Cartethyia/data";

describe("/rankings on a phone on its side (responsive-01)", () => {
  it("at 915 × 412 the table gets the screen's height and its rows come into view", () => {
    cy.viewport(915, 412);
    cy.visit("/rankings#tc=r1m", {
      onBeforeLoad(win: Window) {
        win.localStorage.setItem("character", configOptimizer.data.character);
        win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      },
    });
    cy.get(".skittle-root #app .tgrid .trow:not(.thead):not(.tghost)", { timeout: 180000 }).should("have.length.greaterThan", 3);
    cy.get(".skittle-host").should(($h) => expect($h[0]!.getBoundingClientRect().height).to.be.greaterThan(200));
    cy.get(".skittle-host").scrollIntoView();
    cy.get(".skittle-root #app .tgrid .trow:not(.thead):not(.tghost)").first().should(($r) => {
      const r = $r[0]!.getBoundingClientRect();
      expect(r.top, "first row's top").to.be.at.least(0);
      expect(r.bottom, "first row's bottom").to.be.at.most(412);
    });
  });

  // batch 21 second check: at 915 px the bar is the desktop one, and the Account · My roster · Team rankings switch took
  // a row of the 412 px above the teams
  it("at 915 × 412 the page switch gives its row to the teams; at 1440 × 900 it shows", () => {
    cy.viewport(915, 412);
    cy.visit("/rankings#tc=r1m", {
      onBeforeLoad(win: Window) {
        win.localStorage.setItem("character", configOptimizer.data.character);
        win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      },
    });
    cy.get("[data-test-rankings-account-bar]", { timeout: 60000 }).should("be.visible");
    cy.get("[data-test-rankings-account-bar] [data-test-page-group]").should("not.be.visible");
    cy.viewport(1440, 900);
    cy.get("[data-test-rankings-account-bar] [data-test-page-group]").should("be.visible");
  });
});
