// Wuthering Tools+ (batch 31): Team rankings at 1440 px. The three Weapon columns are empty unless a weapon is compared,
// and took 418 px: "% of top" and the way into a team stood off the right edge. They fold while they are empty
// (rankings/controller.ts weaponPass, ui/screens/riley.css), and only they do.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

describe("Team rankings fits a 1440 px window", () => {
  it("shows every column up to the pin, each under its heading", () => {
    cy.viewport(1440, 900);
    cy.visit("/rankings#tc=s6r5");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root .tgrid .trow:not(.thead)", { timeout: 60000 }).should("have.length.greaterThan", 3);
    cy.get(".skittle-root").should("have.class", "wt-noweapons");
    cy.get(".skittle-root .tgrid .trow.thead .slothead").should(($h) => {
      expect($h.length, "slot headings").to.equal(3);
      for (const h of $h) {
        expect(h.getBoundingClientRect().width, `${h.textContent}: width`).to.be.greaterThan(80);
        expect(parseFloat(getComputedStyle(h).fontSize), `${h.textContent}: text`).to.be.greaterThan(9);
      }
    });
    cy.get(".skittle-root .tgrid .pinhead").should(($p) => {
      expect($p[0]!.getBoundingClientRect().right, "the last column's right edge").to.be.at.most(1440);
    });
  });

  // each resonator's own damage open beside them: the Weapon headings are cells of their own there
  it("still fits with the three Personal columns open", () => {
    cy.viewport(1440, 900);
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings#tc=s6r5");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    for (const slot of [0, 1, 2]) {
      cy.get(`.skittle-root .tgrid .slothead[data-slot="${slot}"]`, { timeout: 60000 }).then(($h) => {
        if (!$h.hasClass("open")) cy.wrap($h).click();
      });
      cy.get(`.skittle-root .tgrid .slothead[data-slot="${slot}"]`).should("have.class", "open");
    }
    cy.get(".skittle-root").should("have.class", "wt-noweapons");
    cy.get(".skittle-root .tgrid .pinhead").should(($p) => {
      expect($p[0]!.getBoundingClientRect().right, "the last column's right edge").to.be.at.most(1440);
    });
  });

  // batch 36: one resonator's weapon compare opened the column in all three slots, two of them empty in every row, and
  // the team's damage stood at the window's edge with the way into the team outside it
  it("a weapon compare opens its own column alone, and the damage and the way into a team stay on screen", () => {
    cy.viewport(1440, 900);
    cy.visit("/rankings#tc=s6r5&cw=Aemeath");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root .tgrid .trow[data-team] .c.option:not(:empty)", { timeout: 60000 }).should("have.length.greaterThan", 3);
    cy.get(".skittle-root .tgrid .trow.thead > .c").should(($c) => {
      const open = [...$c].filter((c) => c.textContent === "Weapon" && c.getBoundingClientRect().width > 0);
      expect(open.length, "Weapon columns with a width").to.equal(1);
    });
    cy.get(".skittle-root .tgrid .trow[data-team] .gotodetail").first().should(($g) => {
      expect($g[0]!.getBoundingClientRect().right, "the way into a team").to.be.at.most(1440);
    });
  });

  // batch 36: at My account the table stood 1,156 px wide on a page of 1,328 (his tiers' narrower one at 1,200 px here). His fitSide() has to find its Settings box a place beside
  // the table again when the window grows, and above it when it shrinks
  it("fills the page's width under its Settings box, and stands beside it when the window is made wider", () => {
    const edges = (stacked: boolean): void => {
      cy.get(".skittle-root .tclayout").should(($l) => {
        expect($l.hasClass("stack"), "the Settings box above the table").to.eq(stacked);
        const at = (q: string): DOMRect => $l.find(q)[0]!.getBoundingClientRect();
        if (stacked) expect(at(".pinhead").right, "the table ends where the page does").to.be.closeTo($l[0]!.getBoundingClientRect().right, 1.5);
        else expect(at(".pinhead").right, "the table ends before the box").to.be.lessThan(at(".tcside").left);
      });
    };
    cy.viewport(1200, 900);
    cy.visit("/rankings#tc=s6r5");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root .tgrid .trow[data-team]", { timeout: 60000 }).should("have.length.greaterThan", 3);
    edges(true);
    cy.viewport(1920, 1080);
    edges(false);
    cy.viewport(1200, 900);
    edges(true);
  });
});
