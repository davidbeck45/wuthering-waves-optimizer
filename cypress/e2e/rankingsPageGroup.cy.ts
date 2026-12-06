// Wuthering Tools+ (batch 21, 2026-12-06, lane rankings, consistency-01): Account and My roster carry the switch between
// the three pages that read the account; /rankings, the third, had none.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

describe("/rankings carries the Account · My roster · Team rankings switch (consistency-01)", () => {
  it("on a desktop: the switch names this page as current and links the other two", () => {
    cy.viewport(1440, 900);
    cy.visit("/rankings#tc=r1m", {
      onBeforeLoad(win: Window) {
        win.localStorage.setItem("character", configOptimizer.data.character);
        win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      },
    });
    cy.get("[data-test-rankings-account-bar] [data-test-page-group]", { timeout: 60000 }).within(() => {
      cy.get('[data-test-page-group-item="rankings"]').should("have.attr", "aria-current", "page");
      cy.get('[data-test-page-group-item="account"]').should("have.attr", "href", "/account");
    });
    // his page settles its hash once the rows are drawn (a replaceState the router catches up with): click after that
    cy.get(".skittle-root #app .gotodetail[data-team]", { timeout: 180000 }).should("have.length.greaterThan", 3);
    cy.get('[data-test-page-group-item="my-rankings"]').click();
    cy.location("pathname", { timeout: 30000 }).should("eq", "/my-rankings");
  });
});
