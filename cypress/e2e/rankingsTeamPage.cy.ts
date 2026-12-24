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
        // the page's own edge: a desktop's scroll bar stands inside it, not beside the bar over it
        const main = $r.find("main")[0]!, edge = main.getBoundingClientRect().left + main.clientWidth - parseFloat(getComputedStyle(main).paddingRight);
        expect(right(".wt-import") - edge, `${w}: the bar`).to.be.within(-1.5, 20);
        expect(right(".rtable.tsum"), `${w}: the Summary`).to.be.closeTo(edge, 1.5);
        expect(right(".gridwrap"), `${w}: the log`).to.be.closeTo(edge, 1.5);
        // the other tabs keep to the gear's box, they ran on under the Summary
        for (const pane of $r.find(".rpanes .rpane > .rtable")) expect(pane.getBoundingClientRect().right, `${w}: ${pane.className}`).to.be.at.most(right(".rpanes") + 1.5);
      });
    }
  });
  // the gear is 774 px and more, and the Summary stood beside it at any width: x 810 of a page 820 px wide
  it("shows the team's DPS and DPR on a tablet and beside the docked assistant too", () => {
    const inside = (w: number): void => {
      cy.get(".skittle-root.wt-detail .tsum :is(.tdps, .tdpr) .fig").should(($f) => {
        expect($f.length, "the two figures").to.equal(2);
        const main = $f.closest("main")[0]!.getBoundingClientRect();
        for (const f of $f) {
          expect(f.getBoundingClientRect().left, `${w}: on the page`).to.be.greaterThan(main.left);
          expect(f.getBoundingClientRect().right, `${w}: whole`).to.be.at.most(main.right);
        }
      });
    };
    openTeam(1440, 900);
    inside(1440);
    cy.get("[data-test-ai-open]:visible").first().click();
    cy.get("html").should("have.class", "wt-ai-docked");
    inside(1440);
    cy.get("[data-test-ai-close]").first().click();
    for (const [w, h] of [[768, 1024], [820, 1180], [1100, 800]] as const) {
      cy.viewport(w, h);
      inside(w);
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
  it("opened by a key it takes the focus, and the next stop is its own tools; a mouse leaves the focus alone", () => {
    cy.viewport(1440, 900);
    cy.visit("/rankings#tc=s6r5");
    cy.get(".skittle-root .tgrid .trow[data-team] .gotodetail", { timeout: 180000 }).first().should("have.attr", "role", "link").focus();
    cy.press("Enter");
    cy.get(".wt-strip-host", { timeout: 60000 }).should("have.focus").and("have.attr", "aria-label").and("match", /^.+, .+, .+: Team rankings$/);
    cy.get("#topbar [data-test-team-place='play']").should("be.visible");
    cy.press("Tab");
    cy.get("#topbar [data-test-team-place='play']").should("have.focus");
    // the strip lives on under the next team, opened by a mouse: it is named after that one
    cy.get(".wt-strip-host").invoke("attr", "aria-label").then((first) => {
      cy.go("back");
      cy.get(".skittle-root .tgrid .trow[data-team] .gotodetail", { timeout: 60000 }).eq(6).click();
      cy.get(".wt-strip-host").should("be.visible").invoke("attr", "aria-label").should("match", /^.+, .+, .+: Team rankings$/).and("not.equal", first);
    });
    openTeam(1440, 900);
    cy.get(".wt-strip-host").should("not.have.focus");
  });
});
