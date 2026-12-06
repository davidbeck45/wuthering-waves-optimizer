// Wuthering Tools+ (batch 21, inventory-07): Add echo, then close the edit panel with nothing chosen, leaves no empty
// echo behind (src/sim/inventoryQuality/dropBlankNewEcho.ts). Seeded with the Echo Lab unit-test fixture (public data).
import * as fixtureModule from "../../src/sim/echoLab/__fixtures__/echoLabAccount.json";

type Account = { characters: Record<string, unknown>; echoes: Array<{ echoId: string }>; equipped: Record<string, unknown> };
const fixture = ((fixtureModule as unknown as { default?: Account }).default ?? fixtureModule) as unknown as Account;

const seed = {
  onBeforeLoad(win: Window) {
    win.sessionStorage.clear();
    win.localStorage.setItem("character", JSON.stringify({ characters: fixture.characters, activeCharacter: "Cartethyia" }));
    win.localStorage.setItem("inventory", JSON.stringify({ echoes: fixture.echoes, equipped: fixture.equipped, echoPresets: [], equippedPresets: {} }));
    const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
    settings.config = { ...settings.config, useClassicUi: false };
    win.localStorage.setItem("settings", JSON.stringify(settings));
  },
};

const incomplete = (): Cypress.Chainable<string> => cy.get("[data-test-find-incomplete]").invoke("text").then((t) => t.replace(/\s+/g, " ").trim());

describe("Add echo, then close with nothing chosen", () => {
  it("leaves no empty echo in the inventory", () => {
    cy.viewport(1440, 900);
    cy.visit("/inventory", seed);
    cy.get("[data-test-inventory-echo-tile]", { timeout: 30000 }).should("have.length.at.least", 1);
    incomplete().then((before) => {
      cy.contains("button", "Add echo").click();
      cy.get("[data-test-echo-edit-panel]").should("be.visible").and("contain.text", "No echo selected");
      // while it is open the new echo is there
      cy.window().its("localStorage").invoke("getItem", "inventory").should((raw) => {
        expect(JSON.parse(raw as string).echoes).to.have.length(fixture.echoes.length + 1);
      });
      cy.get("[data-test-echo-edit-panel-scrim]").click({ force: true });
      cy.get("[data-test-echo-edit-panel]").should("not.exist");
      cy.window().its("localStorage").invoke("getItem", "inventory").should((raw) => {
        expect(JSON.parse(raw as string).echoes).to.have.length(fixture.echoes.length);
      });
      incomplete().should("eq", before);
    });
  });
});
