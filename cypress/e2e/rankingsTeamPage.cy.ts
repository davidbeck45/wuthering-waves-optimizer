// Wuthering Tools+ (batch 36): a team open on Team rankings, its bar and its edges
const openTeam = (w: number, h: number): void => {
  cy.viewport(w, h);
  cy.visit("/rankings#tc=s6r5");
  if (w < 768) cy.get("[data-test-rankings-card]", { timeout: 180000 }).first().click();
  else cy.get(".skittle-root .tgrid .trow[data-team] .gotodetail", { timeout: 180000 }).first().click();
  cy.get("#topbar [data-test-team-place='damage']", { timeout: 60000 }).should("be.visible");
};

describe("a team open on Team rankings", () => {
  it("has one filled button, what the page does with the team; the place in the bar is a tint", () => {
    openTeam(1440, 900);
    cy.get("[data-test-rankings-import-team]").then(($b) => {
      const filled = getComputedStyle($b[0]!).backgroundColor;
      cy.get("#topbar [data-test-team-place='damage']").should(($p) => {
        const { backgroundColor, color } = getComputedStyle($p[0]!);
        expect(backgroundColor, "the place's ground").to.not.equal(filled);
        expect(color, "its text is the page's own").to.equal(getComputedStyle($p.closest(".skittle-root").parent()[0]!).color);
      });
    });
  });
  // more
});
