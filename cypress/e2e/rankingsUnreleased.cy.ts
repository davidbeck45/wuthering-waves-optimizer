// Wuthering Tools+: released content only on Riley's /rankings. Riley's team list fields Lucielle, whom the game has not
// released and the app has no character for: no row, no search hit, no banner, at Riley's tiers and at My account
// (src/sim/rankings/unreleased.ts). Anna was the other one until version 4.0 (2026-12-22) and is on the page now.
const UNRELEASED = /\bLucielle\b/;

describe("Team Rankings: unreleased resonators stay off the page", () => {
  it("lists no team, banner or search hit with Lucielle at S6R5", () => {
    cy.visit("/rankings#tc=s6r5");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root #app .gotodetail[data-team]", { timeout: 60000 }).should("have.length.greaterThan", 10);
    cy.get(".skittle-root #app").invoke("text").should("not.match", UNRELEASED);
    cy.get(".skittle-root #app").should("not.contain.text", "Calcs");
    cy.get(".skittle-root #optionSearch").clear({ force: true }).type("Lucielle", { force: true });
    cy.get(".skittle-root").invoke("text").should("not.match", UNRELEASED);
  });

  it("lists teams with Anna since version 4.0, with a picture, and none with Lucielle at S0R1", () => {
    cy.visit("/rankings#tc=s0r1");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root #app .gotodetail[data-team]", { timeout: 60000 }).should("have.length.greaterThan", 10);
    cy.get(".skittle-root #app").invoke("text").should("match", /\bAnna\b/).and("not.match", UNRELEASED);
    cy.get('.skittle-root #app img[src*="/images/resonators/1213"]').should("have.length.greaterThan", 0);
  });

  // A typed-in link to a team with an unreleased member (t0 fields one since c37c7f4) opens the table, and says so in
  // words that name nobody: a link that silently lands somewhere else reads as a broken link.
  const refused = () => {
    cy.get("[data-test-rankings-refused-link]", { timeout: 60000 })
      .should("contain.text", "This team has a resonator the game has not released yet");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root #app .gotodetail[data-team]", { timeout: 60000 }).should("have.length.greaterThan", 10);
    cy.get("body").invoke("text").should("not.match", UNRELEASED);
  };

  it("says in words why a typed-in link to such a team opens the table, and the note closes", () => {
    cy.visit("/rankings#tc=s6r5&t=t0");
    refused();
    cy.get("[data-test-rankings-refused-link-close]").click();
    cy.get("[data-test-rankings-refused-link]").should("not.exist");
  });

  it("says it too when /tier-list ran first in the same tab (it hides the same teams on his shared list)", () => {
    cy.visit("/tier-list");
    cy.get(".wt-riley-tierlist .tcard", { timeout: 180000 }).should("have.length.greaterThan", 30);
    cy.window().then((w) => {
      w.history.pushState(w.history.state, "", "/rankings#tc=s6r5&t=t0");
      w.dispatchEvent(new PopStateEvent("popstate", { state: w.history.state }));
    });
    cy.location("pathname").should("eq", "/rankings");
    refused();
  });
});
