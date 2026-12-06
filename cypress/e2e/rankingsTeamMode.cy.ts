// Wuthering Tools+ (batch 22, 2026-12-06): the phone cards' DPR / DPS switch drives Riley's own. Since his 87afee7 the
// switch is a two-part control in his Settings box (options.ts `teamMode`, his document listener in table.ts), no longer
// the grid's DPR heading, and `teamMode` left tableview.ts: the cards' DPS button clicked a heading that no longer
// switched anything, and the cards read the mode as DPR whatever his table showed. A card's figure is the table's
// figure for the same team under the same label, in both modes, and the link keeps the mode (`dps=true`).

function firstFigures() {
  return cy.get(".skittle-root .tgrid .trow:not(.thead):not(.tghost) .c.teamdpr").first().then(($c) => {
    // his cell: the figure, then (DPR) a <sub> with the loop time
    const own = [...$c[0]!.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join("").trim();
    return own;
  });
}

describe("Team rankings: DPR or DPS from the phone cards", () => {
  it("switches his table and the cards together, and keeps DPS in the link", () => {
    cy.viewport(412, 915);
    cy.visit("/rankings");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get("[data-test-rankings-card-figure]", { timeout: 60000 }).should("have.length.greaterThan", 3);
    cy.get("[data-test-rankings-cards-unit]").should("contain", "per rotation");
    firstFigures().then((dpr) => {
      cy.get("[data-test-rankings-card-figure]").first().should(($f) => expect($f.text()).to.contain(dpr));
    });
    cy.get('[data-test-rankings-cards-mode="dps"]').click();
    cy.get('[data-test-rankings-cards-mode="dps"]').should("have.attr", "aria-pressed", "true");
    cy.location("hash").should("contain", "dps=true");
    cy.get(".skittle-root .dprhead").should("contain", "DPS");
    cy.get("[data-test-rankings-cards-unit]").should("contain", "per second");
    firstFigures().then((dps) => {
      cy.get("[data-test-rankings-card-figure]").first().should(($f) => expect($f.text().trim()).to.equal(dps));
    });
    cy.get('[data-test-rankings-cards-mode="dpr"]').click();
    cy.location("hash").should("not.contain", "dps=true");
    cy.get("[data-test-rankings-cards-unit]").should("contain", "per rotation");
  });
});
