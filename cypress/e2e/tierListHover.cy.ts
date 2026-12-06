// Wuthering Tools+ (batch 22, 2026-12-06): Riley's 87afee7 Tier list shows the team that placed a resonator when the
// pointer rests on their card (`.pop.tteam`, lifted onto <body> into the top layer by his layer.ts). It is styled by the
// scoped sheet (his `.pop` rules), and it goes when the page is left with the pointer still on the card.

describe("Tier list: the hover that shows the placing team", () => {
  it("opens on a card with the team's three portraits, and is gone after leaving the page", () => {
    cy.viewport(1440, 900);
    cy.visit("/tier-list?view=table");
    cy.get(".wt-riley-pages #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".wt-riley-tierlist .tcard[data-team]", { timeout: 60000 }).first().then(($c) => {
      const r = $c[0]!.getBoundingClientRect();
      cy.wrap($c).trigger("pointermove", { clientX: r.left + r.width / 2, clientY: r.top + r.height / 2, force: true });
    });
    cy.get("body > .pop.tteam").should(($p) => {
      expect($p.find(".tcard-art").length, "the team's portraits").to.equal(3);
      // his look through the scoped sheet: positioned where his code put it, not the browser's popover default
      expect(getComputedStyle($p[0]!).position).to.equal("fixed");
    });
    // in-app navigation (no page load), the pointer never leaving the card: his pointerout does not fire
    cy.get('a[href="/"]:visible').first().click({ force: true });
    cy.location("pathname").should("eq", "/");
    cy.get("body > .pop.tteam").should("not.exist");
  });
});
