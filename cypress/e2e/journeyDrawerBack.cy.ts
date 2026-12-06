// Wuthering Tools+ batch 21 (lane journeys, J3): a character's drawer opened by a press on /account puts the character in
// the address (?focus=, a replace), so Back from one of the drawer's tools returns to the drawer the player left, not to
// a shut roster. Closing still takes it off the address. v3 UI at the S26's 412 px; public data only (upstream's
// Cartethyia golden fixture plus two made-up armed teammates, as characterTools.cy.ts).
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

describe("Back from a drawer's tool returns to the drawer", () => {
  it("a drawer opened by a press is in the address, Back from the Buff finder reopens it, and closing takes it off", () => {
    cy.viewport(412, 915);
    cy.visit("/account", seed());
    cy.get('[data-test-account-card="Cartethyia"]', { timeout: 60000 }).should("be.visible");
    cy.get('[data-test-account-card="Cartethyia"]').click();
    cy.get("[data-test-account-drawer]").should("have.attr", "open");
    cy.location("search").should("eq", "?focus=Cartethyia");
    cy.get('[data-test-account-drawer-tool="buffs"]').scrollIntoView();
    cy.get('[data-test-account-drawer-tool="buffs"]').click();
    cy.location("pathname", { timeout: 20000 }).should("eq", "/buffs");
    cy.go("back");
    cy.location("pathname").should("eq", "/account");
    cy.location("search").should("eq", "?focus=Cartethyia");
    cy.get("[data-test-account-drawer]", { timeout: 60000 }).should("have.attr", "open");
    cy.get("[data-test-account-drawer] .dr__name").should("contain.text", "Cartethyia");
    cy.get("[data-test-account-drawer-close]").click({ force: true });
    cy.get("[data-test-account-drawer]").should("not.have.attr", "open");
    cy.location("search").should("eq", "");
  });
});
