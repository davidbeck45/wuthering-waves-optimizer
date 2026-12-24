// Wuthering Tools+ batch 21 (lane f-char, item 4): Echo Lab's "‹ Inventory" returns to the inventory as the player
// left it (its search, filters and page live in the address since batch 21), read from vue-router's history.state.back.
// Seeded with the Echo Lab fixture account (src/sim/echoLab/__fixtures__, made up), in the v3 UI.
import * as fixtureModule from "../../src/sim/echoLab/__fixtures__/echoLabAccount.json";

type Account = { characters: Record<string, unknown>; echoes: Array<{ echoId: string }>; equipped: Record<string, unknown> };
const fixture = ((fixtureModule as unknown as { default?: Account }).default ?? fixtureModule) as unknown as Account;
const RUN = { timeout: 90000 };

function seed(more: object[] = []) {
  return {
    onBeforeLoad(win: Window) {
      win.sessionStorage.clear();
      win.localStorage.setItem("character", JSON.stringify({ characters: fixture.characters, activeCharacter: "Cartethyia" }));
      win.localStorage.setItem("inventory", JSON.stringify({ echoes: [...fixture.echoes, ...more], equipped: fixture.equipped, echoPresets: [], equippedPresets: {} }));
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
  };
}

describe("Echo Lab's ‹ Inventory", () => {
  it("returns to a filtered inventory with its filter; a direct visit goes to the plain list", () => {
    cy.viewport(1440, 900);
    cy.visit("/inventory?cost=4", seed());
    cy.get('[data-test-inventory-quality-status][data-state="done"]', RUN).should("exist");
    cy.get("[data-test-inventory-quality-chip][data-roll]").first().click();
    cy.location("pathname", RUN).should("eq", "/echo-lab"); // the page's code loads on this press
    cy.get("[data-test-echo-lab-back-inventory]", RUN).should("have.attr", "href", "/inventory?cost=4");
    // a reload on Echo Lab keeps the way back (the history entry keeps its state)
    cy.reload();
    cy.get("[data-test-echo-lab-back-inventory]", RUN).should("have.attr", "href", "/inventory?cost=4");
    cy.get("[data-test-echo-lab-back-inventory]").click();
    cy.location("pathname").should("eq", "/inventory");
    cy.location("search").should("eq", "?cost=4");

    cy.window().then((win) => {
      const id = win.document.querySelector("[data-test-inventory-quality-chip]")!.getAttribute("data-test-inventory-quality-chip")!;
      cy.visit(`/echo-lab?echo=${id}`, seed());
    });
    cy.get("[data-test-echo-lab-back-inventory]", RUN).should("have.attr", "href", "/inventory");
  });

  it("an empty inventory entry is left out of the counts, and its own link says that it is empty", () => {
    cy.visit("/echo-lab?echo=blank00001", seed([{ echoId: "blank00001", echo: null, echoSet: null, type: null, stat: null, rank: 5 }]));
    cy.get("[data-test-echo-lab-verdicts]", RUN).should("contain.text", "That inventory entry is empty");
    cy.get("[data-test-echo-lab-blanks]").should("contain.text", "Not counted: 1 empty entry");
    cy.get('[data-test-echo-lab-tab="verdicts"] .plus-seg__count').should("have.text", String(fixture.echoes.length));
  });
});
