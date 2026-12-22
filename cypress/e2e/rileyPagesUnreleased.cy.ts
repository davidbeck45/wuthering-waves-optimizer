// Wuthering Tools+ (batch 9, 2026-11-30, lane riley-pages): Riley's roster holds a resonator the game has
// not released (Lucielle) and the app has no character for. Anna was the other one until version 4.0 (2026-12-22). The Tier list and Roster value each apply the
// rule of src/sim/rankings/unreleased.ts themselves (src/sim/rileyPages/controller.ts loadShared), so it holds when either
// page is the first one opened, before /rankings ever loaded. Synthetic account: the Cartethyia fixture.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

function seed() {
  return {
    onBeforeLoad(win: Window) {
      win.localStorage.setItem("character", configOptimizer.data.character);
      win.localStorage.setItem("inventory", configOptimizer.data.inventory);
    },
  };
}

const loaded = () => cy.get(".wt-riley-pages #loading", { timeout: 180000 }).should("have.attr", "hidden");
/** Neither the name nor the portrait id (1513) anywhere in the page: a card, a tick, a label, a picture's address. */
const noUnreleased = (what: string) =>
  cy.document().should((doc) => {
    const html = doc.querySelector(".wt-riley-pages")!.outerHTML + (doc.querySelector("[data-test-tier-board]")?.outerHTML ?? "");
    expect(html, `${what}: Lucielle`).not.to.match(/Lucielle/);
    expect(html, `${what}: the portrait`).not.to.match(/resonators\/(?:80\/|160\/)?1513\./);
  });

describe("Lucielle stays off Riley's Tier list and Roster value (unreleased), and Anna is on both since 4.0", () => {
  it("Tier list opened first: no card, at S0R1, S6R5, an mdps cost, with Matrix Buffs and at My account; nor on the board", () => {
    cy.viewport(1280, 900);
    cy.visit("/tier-list?view=table", seed());
    loaded();
    cy.get(".wt-riley-tierlist .tcard").should("have.length.greaterThan", 30);
    noUnreleased("tier list S0R1");
    cy.get(".wt-riley-tierlist .tcard").filter(":contains(Anna)").should("have.length.greaterThan", 0);
    for (const cost of ["s6r5", "s6r5mdps"]) {
      cy.get(".wt-riley-tierlist #cost").select(cost);
      loaded();
      cy.get(".wt-riley-tierlist .tcard").should("have.length.greaterThan", 30);
      noUnreleased(`tier list ${cost}`);
    }
    cy.get(".wt-riley-tierlist .seg [data-matrix=on]").click();
    loaded();
    noUnreleased("tier list s6r5mdps Matrix");
    cy.get("[data-test-riley-mine-button]").click();
    loaded();
    cy.location("hash").should("contain", "tc=mine");
    // the solve draws the cards it has so far: the whole list can take longer than 4 s on a busy machine
    cy.get(".wt-riley-tierlist .tcard", { timeout: 120000 }).should("have.length.greaterThan", 30);
    noUnreleased("tier list My account with Matrix");
    cy.get('[data-test-riley-switch-to="board"]').click();
    cy.get("[data-test-tier-board-face]").should("have.length.greaterThan", 30);
    noUnreleased("board");
  });

  it("Roster value opened first: no tick, unowned or owned, at S0R1, S6R5 and My account", () => {
    cy.viewport(1280, 900);
    cy.visit("/roster-value", seed());
    loaded();
    cy.get(".wt-riley-value input[data-name]").should("have.length.greaterThan", 40);
    // the roster's released newcomers are there: Calcharo, Taoqi, Anna
    cy.get('.wt-riley-value input[data-name="Calcharo"]').should("exist");
    cy.get('.wt-riley-value input[data-name="Taoqi"]').should("exist");
    cy.get('.wt-riley-value input[data-name="Anna"]').should("exist");
    noUnreleased("roster value S0R1");
    cy.get(".wt-riley-value #cost").select("s6r5");
    loaded();
    noUnreleased("roster value S6R5");
    cy.get("[data-test-riley-mine-button]").click();
    loaded();
    cy.location("hash").should("contain", "tc=mine");
    cy.get(".wt-riley-value input[data-name]").should("have.length.greaterThan", 40);
    noUnreleased("roster value My account");
  });
});
