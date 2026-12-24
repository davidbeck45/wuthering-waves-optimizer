// Wuthering Tools+: a phone with its text at 200 % (batch 36, reach-07). The view switch lay over "New Team" on Teams, and
// the names of Convene's four tabs ran into each other. 130 %, the size the pages are drawn for, is phoneLayout.cy.ts.
function open(path: string): void {
  cy.viewport(412, 915);
  cy.visit(path, {
    onBeforeLoad(win) {
      win.localStorage.setItem("settings", JSON.stringify({ config: { useClassicUi: false } }));
      win.addEventListener("DOMContentLoaded", () => (win.document.documentElement.style.fontSize = "32px"));
    },
  });
}

describe("a phone at 200 % text", () => {
  it("Teams: the view switch, Filters, New Team and More lie beside or under each other", () => {
    open("/teams");
    cy.get("[data-test-team-rotations-new]", { timeout: 30000 }).should("be.visible");
    cy.document().should((doc) => {
      const parts = ["[data-test-team-rotations-view-toggle]", "[data-test-filter-panel-toggle]", "[data-test-team-rotations-new]", ".teams__header .app-overflow-menu__trigger"].map((sel) => ({ sel, r: doc.querySelector(sel)!.getBoundingClientRect() }));
      parts.forEach((a, i) =>
        parts.slice(i + 1).forEach((b) => {
          const over = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 0.5 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > 0.5;
          expect(over, `${a.sel} over ${b.sel}`).to.eq(false);
        }),
      );
      for (const { sel, r } of parts) expect(r.right, `${sel} on the screen`).to.be.at.most(412);
    });
  });

  it("Convene: each tab is as wide as its name, and the strip scrolls", () => {
    open("/convene");
    cy.get("[data-test-convene-tabs] .plus-seg__item", { timeout: 30000 })
      .should("have.length", 4)
      .should(($tabs) => {
        for (const tab of $tabs.toArray()) expect(tab.querySelector("span")!.getBoundingClientRect().width, tab.textContent!).to.be.at.most(tab.getBoundingClientRect().width);
      });
    cy.document().should((doc) => expect(doc.documentElement.scrollWidth, "the page is as wide as the phone").to.be.at.most(412));
  });
});
