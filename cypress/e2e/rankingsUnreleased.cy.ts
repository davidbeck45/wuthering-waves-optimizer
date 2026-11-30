// Wuthering Tools+: released content only on Riley's /rankings. His team list (wuwa_calc c37c7f4) fields Anna and
// Lucielle, whom the game has not released and the app has no character for: no row, no search hit, no banner, at
// Riley's tiers and at My account (src/sim/rankings/unreleased.ts).
const UNRELEASED = /\b(Anna|Lucielle)\b/;

describe("Team Rankings: unreleased resonators stay off the page", () => {
  it("lists no team, banner or search hit with Anna or Lucielle at S6R5", () => {
    cy.visit("/rankings#tc=s6r5");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root #app .gotodetail[data-team]", { timeout: 60000 }).should("have.length.greaterThan", 10);
    cy.get(".skittle-root #app").invoke("text").should("not.match", UNRELEASED);
    cy.get(".skittle-root #app").should("not.contain.text", "Calcs");
    for (const name of ["Anna", "Lucielle"]) {
      cy.get(".skittle-root #optionSearch").clear({ force: true }).type(name, { force: true });
      cy.get(".skittle-root").invoke("text").should("not.match", UNRELEASED);
    }
  });

  it("lists no team with Anna or Lucielle at S0R1", () => {
    cy.visit("/rankings#tc=s0r1");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root #app .gotodetail[data-team]", { timeout: 60000 }).should("have.length.greaterThan", 10);
    cy.get(".skittle-root #app").invoke("text").should("not.match", UNRELEASED);
  });
});
