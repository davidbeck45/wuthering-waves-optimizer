// Wuthering Tools+ batch 21 (lane journeys, J10): a row opened on /my-rankings goes in the address (?focus=&tab=, a
// replace), so Back from one of its links (Weapon value here) returns to the ranking with that row open, not shut;
// closing the row takes it off. Public data only: upstream's Cartethyia golden fixture plus two made-up armed teammates.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

function seed() {
  return {
    onBeforeLoad(win: Window) {
      win.sessionStorage.clear();
      const character = JSON.parse(configOptimizer.data.character);
      character.characters.Ciaccona = { weapon: "Cadenza" };
      character.characters.Chisa = { weapon: "Kumokiri" };
      win.localStorage.setItem("character", JSON.stringify(character));
      win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
  };
}

describe("Back from a ranked row's link returns to the open row", () => {
  it("opens the row in the address, comes back to it open, and closing takes it off", () => {
    cy.viewport(1440, 900);
    cy.visit("/my-rankings", seed());
    cy.get('[data-test-my-rankings-row="Cartethyia"]', { timeout: 90000 }).should("be.visible");
    cy.get('[data-test-my-rankings-row="Cartethyia"] td').first().click();
    cy.get('[data-test-my-rankings-details="Cartethyia"]').should("exist");
    cy.location("search").should("match", /^\?focus=Cartethyia&tab=(whatif|rotations)$/);
    cy.get('[data-test-my-rankings-details="Cartethyia"] a[href^="/weapons"]').first().click();
    cy.location("pathname", { timeout: 20000 }).should("eq", "/weapons");
    cy.go("back");
    cy.location("pathname").should("eq", "/my-rankings");
    cy.get('[data-test-my-rankings-details="Cartethyia"]', { timeout: 90000 }).should("exist");
    cy.get('[data-test-my-rankings-row="Cartethyia"] td').first().click();
    cy.get('[data-test-my-rankings-details="Cartethyia"]').should("not.exist");
    cy.location("search").should("eq", "");
  });
});
