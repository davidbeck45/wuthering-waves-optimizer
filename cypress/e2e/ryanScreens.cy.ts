// Wuthering Tools+ (batch 36): Ryan's screens tuned from outside (src/sim/ui/screens/*.css). Where things stand, on a phone at
// 130 % text and on a desktop: each case measures what a player sees first, because the rules hang on Ryan's own markup and a
// change there drops them without a word.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

function seeded(fontScale = 1, more?: (win: Window) => void) {
  return {
    onBeforeLoad(win: Window) {
      win.localStorage.setItem("character", configOptimizer.data.character);
      win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      win.localStorage.setItem("teamRotations", JSON.stringify({ teams: TEAMS, favoriteTeamIds: [], favoritePresetNames: [] }));
      win.sessionStorage.removeItem("teamRotationsActiveTeamId");
      win.localStorage.setItem("settings", JSON.stringify({ config: { useClassicUi: false }, labs: {} }));
      more?.(win);
    },
    onLoad(win: Window) {
      const style = win.document.createElement("style");
      style.textContent = `html { font-size: ${fontScale * 100}%; } * { scrollbar-width: none !important; }`;
      win.document.head.appendChild(style);
    },
  };
}

const LONG_NAME = "Cartethyia · Ciaccona + Chisa · S6R5 DPS · S2R1/S0R1 team (wuwa_calc)";
const ACTIONS = JSON.parse(configOptimizer.data.character).characters.Cartethyia.rotations[0].actions as Record<string, unknown>[];
const TEAMS = ["t1", "t2"].map((id, i) => ({
  id,
  name: i ? "Second team" : LONG_NAME,
  characterIds: ["Cartethyia", "Ciaccona", "Chisa"],
  buildIds: [null, null, null],
  actions: ACTIONS.map((action, n) => ({ ...action, id: `${id}-${n}`, slot: 0, order: n + 1 })),
  duration: null,
  enemyConfig: {},
}));

const PHONES = [[412, 915], [360, 780]] as const;
const noSidewaysScroll = (what: string) =>
  cy.document().should((doc) => expect(doc.documentElement.scrollWidth, `${what}: no sideways scroll`).to.be.at.most(doc.documentElement.clientWidth));

describe("Teams", () => {
  it("keeps the list view inside a phone's screen, with the bottom bar and Tools+ on it", () => {
    for (const [width, height] of PHONES) {
      cy.viewport(width, height);
      cy.visit("/teams", seeded(1.3, (win) => win.localStorage.setItem("teamRotationsViewMode", "list")));
      cy.get("[data-test-team-rotations-view-list]").should("have.class", "btn-active");
      cy.get("[data-test-team-rotations-total-dmg]").should("have.length", 2).first().should("contain.text", "Total DMG");
      noSidewaysScroll(`list view at ${width}`);
      cy.get("[data-test-nav-bottom-bar]").should(($bar) => {
        expect($bar[0]!.getBoundingClientRect().bottom, "the bottom bar ends at the screen's edge").to.be.closeTo(height, 2);
      });
      cy.get("[data-test-team-rotations-total-dmg]").first().should(($d) => expect($d[0]!.getBoundingClientRect().right).to.be.at.most(width));
    }
  });

  it("shows an open team's full header at the top of the page on a desktop", () => {
    cy.viewport(1440, 900);
    cy.visit("/teams?team=t1", seeded());
    cy.get('[data-test-team-rotation-summary-stuck="false"] h2').should("be.visible").and("contain.text", LONG_NAME);
    // under Cypress the header never folds (its observer measures the outer window), so the mark itself is held clear of the
    // 80 px the header takes for the nav's height
    cy.get("[data-test-team-rotation-summary]").should(($h) => {
      expect($h[0]!.previousElementSibling!.getBoundingClientRect().top, "the mark that folds the header").to.be.greaterThan(80);
    });
  });
});

describe("Inventory", () => {
  it("shows the first echo on the first screen", () => {
    for (const [width, height, firstBy, scale] of [[412, 915, 400, 1.3], [360, 780, 460, 1.3], [1440, 900, 320, 1]] as const) {
      cy.viewport(width, height);
      cy.visit("/inventory", seeded(scale));
      cy.get("[data-test-inventory-quality-status][data-state='done']", { timeout: 60000 }).should("contain.text", "Press an echo's chip for why");
      cy.get(".echoes__list__items > *").first().should(($echo) => expect($echo[0]!.getBoundingClientRect().top, `first echo at ${width}`).to.be.lessThan(firstBy));
      noSidewaysScroll(`inventory at ${width}`);
    }
  });
});
