// Wuthering Tools+ (batch 21, inventory-02): the echo inventory's search, filters and page live in the address bar
// (src/sim/inventoryQuality/useInventoryQueryState.ts), so Back from an echo's Echo Lab page and a reload come back to
// the same list, and a link naming a filter the inventory does not have opens the plain inventory. Seeded with the
// Echo Lab unit-test fixture (public data only), its echoes copied four times so a search has two pages.
import * as fixtureModule from "../../src/sim/echoLab/__fixtures__/echoLabAccount.json";

type Account = { characters: Record<string, unknown>; echoes: Array<{ echoId: string }>; equipped: Record<string, unknown> };
const fixture = ((fixtureModule as unknown as { default?: Account }).default ?? fixtureModule) as unknown as Account;

function echoes(): Array<{ echoId: string }> {
  const out = [...fixture.echoes];
  for (let i = 0; out.length < fixture.echoes.length * 4; i++) {
    out.push({ ...fixture.echoes[i % fixture.echoes.length]!, echoId: `copy${String(i).padStart(4, "0")}` });
  }
  return out;
}

const seed = {
  onBeforeLoad(win: Window) {
    win.sessionStorage.clear();
    win.localStorage.removeItem("wtplus:inventory:sort");
    win.localStorage.setItem("character", JSON.stringify({ characters: fixture.characters, activeCharacter: "Cartethyia" }));
    win.localStorage.setItem("inventory", JSON.stringify({ echoes: echoes(), equipped: fixture.equipped, echoPresets: [], equippedPresets: {} }));
    const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
    settings.config = { ...settings.config, useClassicUi: false };
    win.localStorage.setItem("settings", JSON.stringify(settings));
  },
};

const currentPage = (): Cypress.Chainable<string> => cy.get('.echoes__list__pagination button[aria-current="page"]').first().invoke("text").then((t) => t.trim());

describe("the inventory's search, filters and page in the address bar", () => {
  beforeEach(() => cy.viewport(1440, 900));

  it("comes back to the same search and page after an echo's Echo Lab page and after a reload", () => {
    cy.visit("/inventory", seed);
    cy.get("[data-test-inventory-echoes-search]", { timeout: 30000 }).type("drake");
    cy.location("search").should("contain", "q=drake");
    cy.get(".echoes__list__pagination").first().contains("button", /^\s*2\s*$/).click();
    cy.location("search").should("contain", "page=2");
    currentPage().should("eq", "2");
    // an echo's chip opens Echo Lab; Back returns
    cy.get('[data-test-inventory-quality-status][data-state="done"]', { timeout: 90000 }).should("exist");
    cy.get("[data-test-inventory-quality-chip][data-roll]").first().click();
    cy.location("pathname").should("eq", "/echo-lab");
    cy.go("back");
    cy.location("pathname").should("eq", "/inventory");
    cy.get("[data-test-inventory-echoes-search]").should("have.value", "drake");
    currentPage().should("eq", "2");
    cy.location("search").should("contain", "page=2");
    cy.reload();
    cy.get("[data-test-inventory-echoes-search]", { timeout: 30000 }).should("have.value", "drake");
    currentPage().should("eq", "2");
    // clearing the search puts the plain address back
    cy.get("[data-test-inventory-echoes-search]").clear();
    cy.location("search").should("eq", "");
  });

  it("follows the address when the nav's Inventory link or Back changes it on the open page", () => {
    cy.visit("/inventory?q=drake", seed);
    cy.get("[data-test-inventory-echoes-search]", { timeout: 30000 }).should("have.value", "drake");
    // the same page, a plain address: the list must not stay filtered under it
    cy.get('a[href="/inventory"]').filter(":visible").first().click();
    cy.location("search").should("eq", "");
    cy.get("[data-test-inventory-echoes-search]").should("have.value", "");
    cy.get("[data-test-inventory-echo-tile]").should("have.length", 20);
    cy.go("back");
    cy.location("search").should("eq", "?q=drake");
    cy.get("[data-test-inventory-echoes-search]").should("have.value", "drake");
    // typing still writes the address and is not undone by its own arrival
    cy.get("[data-test-inventory-echoes-search]").type("x");
    cy.location("search").should("eq", "?q=drakex");
    cy.get("[data-test-inventory-echoes-search]").should("have.value", "drakex");
  });

  it("opens the plain inventory from a link whose filters it does not have", () => {
    cy.visit("/inventory?set=NoSuchSet", seed);
    cy.get("[data-test-inventory-echo-tile]", { timeout: 30000 }).should("have.length", 20);
    currentPage().should("eq", "1");
    cy.location("search").should("eq", "");
    // a page past the end opens the last page (144 echoes, 20 a page: 8 pages)
    cy.visit("/inventory?page=99", seed);
    currentPage().should("eq", "8");
    cy.visit("/inventory?q=zzzzzz", seed);
    cy.get("[data-test-inventory-echo-tile]", { timeout: 30000 }).should("have.length", 20);
    cy.get("[data-test-inventory-echoes-search]").should("have.value", "");
    cy.location("search").should("eq", "");
  });
});
