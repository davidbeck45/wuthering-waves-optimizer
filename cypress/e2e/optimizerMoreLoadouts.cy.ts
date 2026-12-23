// Wuthering Tools+ — the optimizer's longer list, a Phantom main echo that finds the base echo, and the reason an empty
// run gives (batch 34). Upstream's golden Zani account: main echo Capitaneus, which has a Phantom skin.
import { configOptimizer as zani } from "./calculator/data/Zani/data";

/* eslint-disable @typescript-eslint/no-explicit-any */

const RUN = "[data-test-optimizer-workspace-optimize-btn]";
const ROW = "[data-test-optimizer-workspace-leaderboard-row]";
const MORE = "[data-test-optimizer-more-loadouts]";
const LIST = "[data-test-optimizer-loadout-list]";
const WHY = "[data-test-optimizer-workspace-empty-reason]";

function visit(edit: (character: any, inventory: any) => void = () => {}, ui: "v3" | "classic" = "v3"): void {
  const character = JSON.parse(zani.data.character);
  const inventory = JSON.parse(zani.data.inventory);
  edit(character, inventory);
  cy.visit("/?screen=optimizer", {
    onBeforeLoad(win) {
      win.localStorage.setItem("character", JSON.stringify(character));
      win.localStorage.setItem("inventory", JSON.stringify(inventory));
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: ui === "classic" };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
  });
  cy.get(ui === "v3" ? RUN : "[data-test-optimizer-optimize-btn]", { timeout: 30000 }).should("exist");
  cy.wait(1500); // the character and its weapon are in (a press before that is held, optimizerExact.cy.ts)
}

const phantom = (character: any): void => {
  const { optimizer } = character.characters.Zani;
  optimizer.mainEchoes = ["PhantomCapitaneus"];
  optimizer.mainEchoBuffs = { ...optimizer.mainEchoBuffs, PhantomCapitaneus: { buffs: { PhantomCapitaneus: { isEnabled: true } } } };
};

describe("the optimizer's results past the fifth", { defaultCommandTimeout: 30000 }, () => {
  for (const [name, width, height] of [["desktop", 1280, 900], ["phone", 412, 915]] as const) {
    it(`opens to every loadout the run kept, in a list of its own height, and folds again (${name})`, () => {
      cy.viewport(width, height);
      visit();
      cy.get(RUN).filter(":visible").first().click({ force: true });
      cy.get(ROW, { timeout: 60000 }).should("have.length", 5);
      cy.get(MORE).should("contain.text", "Show all").click();
      cy.get(ROW).should("have.length.greaterThan", 5).and("have.length.at.most", 50);
      cy.get(LIST).should(($list) => {
        expect($list[0]!.clientHeight, "the list keeps the details below it in reach").to.be.at.most(height / 2 + 1);
        expect($list[0]!.scrollHeight, "and scrolls").to.be.greaterThan($list[0]!.clientHeight);
        expect($list[0]!.scrollWidth, "nothing sideways").to.be.at.most($list[0]!.clientWidth + 1);
      });
      cy.get(`[data-test-optimizer-workspace-leaderboard-row="8"]`).click();
      cy.get("[data-test-optimizer-workspace-spotlight]").should("contain.text", "Loadout #9");
      cy.get(MORE).should("contain.text", "Show fewer").click();
      cy.get(ROW).should("have.length", 5);
      cy.get("[data-test-optimizer-workspace-spotlight]").should("contain.text", "Loadout #1");
    });
  }

  it("the classic screen opens to more cards", () => {
    visit(undefined, "classic");
    cy.get("[data-test-optimizer-optimize-btn]").click();
    cy.get("[data-test-optimizer-result-id]", { timeout: 60000 }).should("have.length", 5);
    cy.get(MORE).click();
    cy.get("[data-test-optimizer-result-id]").should("have.length.greaterThan", 5);
  });
});

describe("the main echo", { defaultCommandTimeout: 30000 }, () => {
  it("a Phantom skin finds the base echo in the inventory, and scores as it does", () => {
    visit();
    cy.get(RUN).click({ force: true });
    cy.get(`${ROW}`, { timeout: 60000 }).first().invoke("text").then((base) => {
      visit((character) => phantom(character));
      cy.get(RUN).click({ force: true });
      cy.get(`${ROW}`, { timeout: 60000 }).first().invoke("text").should("eq", base);
    });
  });

  it("takes the calculator's buff setting of the worn echo when the optimizer has none, for the skin too", () => {
    const unset = (character: any, mainEcho: string): void => {
      character.characters.Zani.optimizer.mainEchoes = [mainEcho];
      character.characters.Zani.optimizer.mainEchoBuffs = {};
    };
    visit(); // the optimizer's own setting: on
    cy.get(RUN).click({ force: true });
    cy.get(`${ROW}`, { timeout: 60000 }).first().invoke("text").then((on) => {
      for (const mainEcho of ["Capitaneus", "PhantomCapitaneus"]) {
        visit((character) => unset(character, mainEcho));
        cy.get(RUN).click({ force: true });
        cy.get(`${ROW}`, { timeout: 60000 }).first().invoke("text").should("eq", on);
      }
    });
  });

  it("says when another resonator wears it, and when it is not owned in the sets", () => {
    visit((character, inventory) => {
      phantom(character);
      character.characters.Zani.optimizer.ignoreOtherResonantorEchoes = true;
      for (const echo of inventory.echoes) if (echo.echo === "Capitaneus") inventory.equipped[echo.echoId] = { Encore: 0 };
    });
    cy.get(RUN).click({ force: true });
    cy.get(WHY).should("contain.text", "Another resonator wears the main echo you chose");
    visit((character, inventory) => {
      phantom(character);
      inventory.echoes = inventory.echoes.filter((echo: any) => echo.echo !== "Capitaneus");
    });
    cy.get(RUN).click({ force: true });
    cy.get(WHY).should("contain.text", "You own none of the main echoes you chose");
    visit((character, inventory) => {
      phantom(character);
      for (const echo of inventory.echoes) if (echo.echo === "Capitaneus") echo.ignoreFromOptimizer = true;
    });
    cy.get(RUN).click({ force: true });
    cy.get(WHY).should("contain.text", "is excluded from the optimizer in your inventory");
  });
});
