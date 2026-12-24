// Wuthering Tools+ (beta, "newEchoes"): after an account import the inventory and Echo Lab filter to the echoes it
// brought (src/sim/inventoryQuality/useNewSince.ts). A real import through Settings and a real IndexedDB; backups stand
// aside under Cypress unless the switch below is set. The Echo Lab unit tests' account, public data only.
import * as fixtureModule from "../../src/sim/echoLab/__fixtures__/echoLabAccount.json";

/* eslint-disable @typescript-eslint/no-explicit-any */

const fixture: any = (fixtureModule as any).default ?? fixtureModule;
const CHIP = "[data-test-new-since-chip]";
const TILE = ".echo__tile";
const inventory = (echoes: any[]): object => ({ echoes, equipped: fixture.equipped, echoPresets: [], equippedPresets: {} });
const character = { characters: fixture.characters, activeCharacter: "Cartethyia" };
const slow = { timeout: 60000 };

/** The account had all but `brought` echoes, and one of them with fewer substats; then the whole of it is imported. */
function importAccount(brought: number, isOn = true): void {
  const then = fixture.echoes.slice(0, -brought).map((e: any, i: number) => (i === 0 ? { ...e, echoId: "was", echoSubStatsType5: null, echoSubStatsValue5: null } : e));
  cy.visit("/settings?section=backup-restore", {
    onBeforeLoad(win) {
      // the page loads itself again after an import: only the first load is seeded
      if (win.sessionStorage.getItem("seeded")) return;
      win.indexedDB.deleteDatabase("wtplus-backups");
      win.sessionStorage.setItem("seeded", "1");
      win.localStorage.setItem("wtplus:backup:e2e", "1");
      win.localStorage.setItem("character", JSON.stringify(character));
      win.localStorage.setItem("inventory", JSON.stringify(inventory(then)));
      win.localStorage.setItem("settings", JSON.stringify({ config: { useClassicUi: false }, labs: { "plus:newEchoes": { isEnabled: isOn } } }));
    },
  });
  cy.window().then((win) => {
    const file = { meta: { version: win.localStorage.getItem("dataVersion") ?? "11", source: "wuthering-tools" }, data: { character: JSON.stringify(character), inventory: JSON.stringify(inventory(fixture.echoes)), teamRotations: null } };
    cy.get("[data-test-import-raw-text]", slow).invoke("val", JSON.stringify(file)).trigger("input");
    cy.get("[data-test-import-raw-button]").click();
    // the stores are replaced at once, the page loads itself again a second and a half later
    cy.window().its("performance.timeOrigin", slow).should("be.gt", win.performance.timeOrigin);
  });
}
const go = (path: string): void => void cy.visit(path);

describe("New since the last import", { defaultCommandTimeout: 30000 }, () => {
  it("lists what the import brought in the inventory, through a reload, and in Echo Lab", () => {
    importAccount(4);
    go("/inventory");
    cy.get(CHIP, slow).should("contain.text", "New").find("[data-test-new-since-count]").should("have.text", "4");
    cy.get(CHIP).click().should("have.attr", "aria-pressed", "true");
    cy.get(TILE).should("have.length", 4);
    cy.get("[data-test-new-since-line]").should("contain.text", "not counting 1 you had and levelled");
    cy.location("search").should("eq", "?new=1");
    cy.reload();
    cy.get(CHIP, slow).should("have.attr", "aria-pressed", "true");
    cy.get(TILE).should("have.length", 4);
    cy.get(CHIP).click();
    cy.get(TILE).should("have.length.above", 4);
    cy.location("search").should("eq", "");

    go("/echo-lab");
    cy.get("[data-test-echo-lab-row]", { timeout: 90000 }).should("have.length.above", 4);
    cy.get(CHIP, slow).click();
    cy.get("[data-test-echo-lab-row]").should("have.length", 4);
    cy.location("search").should("eq", "?new=1");
    cy.reload();
    cy.get(CHIP, slow).should("have.attr", "aria-pressed", "true");
    cy.get("[data-test-echo-lab-row]", { timeout: 90000 }).should("have.length", 4);
    cy.get("[data-test-filter-clear]").click();
    cy.get("[data-test-echo-lab-row]").should("have.length.above", 4);
    cy.location("search").should("eq", "");
    cy.get(CHIP).should("have.attr", "aria-pressed", "false");
  });

  it("is not there while it is off, and a link to it opens the plain inventory", () => {
    importAccount(4, false);
    go("/inventory?new=1");
    cy.get(TILE, slow).should("have.length.above", 4);
    cy.get("[data-test-inventory-quality-status]").should("exist");
    cy.get(CHIP).should("not.exist");
  });

  it("offers no list when most of the inventory is new", () => {
    importAccount(fixture.echoes.length - 2);
    go("/inventory");
    cy.get("[data-test-inventory-quality-status]", slow).should("exist");
    cy.get(TILE).should("have.length.above", 4);
    cy.get(CHIP).should("not.exist");
  });
});
