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
  it("ends where the page does: the bar, the Summary and the log at one right edge", () => {
    for (const [w, h] of [[1440, 900], [1920, 1080]] as const) {
      openTeam(w, h);
      cy.get(".skittle-root.wt-detail").should(($r) => {
        const right = (q: string): number => $r.find(q)[0]!.getBoundingClientRect().right;
        const edge = right(".wt-import");
        expect(right(".rtable.tsum"), `${w}: the Summary`).to.be.closeTo(edge, 1.5);
        expect(right(".gridwrap"), `${w}: the log`).to.be.closeTo(edge, 1.5);
      });
    }
  });
  it("on a phone says what the tick does, beside Import team on Back's row", () => {
    openTeam(412, 915);
    cy.get(".wt-import__opt").should("be.visible").and("contain.text", "Save rotations too");
    cy.get("#topbar").should(($t) => {
      const mid = (q: string): number => { const r = $t.find(q)[0]!.getBoundingClientRect(); return r.top + r.height / 2; };
      expect(mid("[data-test-rankings-import-team]"), "Import team stands on Back's row").to.be.closeTo(mid("#backLink"), 4);
      expect(mid(".wt-import__opt"), "and the tick").to.be.closeTo(mid("#backLink"), 4);
    });
  });
  // more
});
