// Wuthering Tools+: an optimizer run that every loadout failed names the minimum that is out of reach and repairs
// itself (src/sim/optimizer/EmptyRepair.vue). Ryan's golden Zani account; the reach is read from the page, not written here.
import { configOptimizer as zani } from "./calculator/data/Zani/data";

/* eslint-disable @typescript-eslint/no-explicit-any */

const RUN = "[data-test-optimizer-workspace-optimize-btn]";
const CLASSIC_RUN = "[data-test-optimizer-optimize-btn]";
const ROW = "[data-test-optimizer-workspace-leaderboard-row]";
const LINE = "[data-test-empty-repair-line]";
const offer = (kind: string): string => `[data-test-empty-repair-offer="${kind}"]`;
const slow = { timeout: 60000 };

const floorsNow = (win: Cypress.AUTWindow): any[] => JSON.parse(win.localStorage.getItem("character")!).characters.Zani.optimizer.minStats.map((r: any) => [r.stat, r.minValue]);

function run(minStats: Array<[string, string]>, classic = false): void {
  const data = JSON.parse(zani.data.character);
  data.characters.Zani.optimizer = { ...data.characters.Zani.optimizer, minStats: minStats.map(([stat, minValue], i) => ({ id: `m${i}`, stat, minValue })) };
  cy.visit("/?screen=optimizer", {
    onBeforeLoad(win) {
      win.localStorage.setItem("character", JSON.stringify(data));
      win.localStorage.setItem("inventory", zani.data.inventory);
      win.localStorage.setItem("settings", JSON.stringify({ config: { useClassicUi: classic } }));
    },
  });
  cy.get(classic ? CLASSIC_RUN : RUN, slow).should("be.enabled").click({ force: true });
}

describe("an empty result repairs itself", { defaultCommandTimeout: 30000 }, () => {
  it("one minimum too high: says what the echoes reach, sets it and runs again", () => {
    run([["energyRegen", "900"]]);
    cy.get(LINE, slow).should("contain.text", "Energy Regen: you ask for 900%. The echoes in this search reach ").invoke("text").then((text) => {
      const reach = /reach ([\d.]+)%/.exec(text)![1]!;
      cy.get(offer("drop")).should("have.text", "Run without it");
      cy.get(offer("set")).should("have.text", `Set it to ${reach}% and run again`).click();
      cy.get(ROW, slow).should("have.length.at.least", 1);
      cy.window().should((win) => expect(floorsNow(win)).to.deep.equal([["energyRegen", reach]]));
    });
  });

  it("goes when the minimum is edited by hand, and Run without it clears the row", () => {
    run([["energyRegen", "900"]]);
    cy.get(offer("set"), slow).should("be.visible");
    cy.get('[data-test-empty-repair]').then(() => cy.get('input[value="900"], .min-stat input, input').filter((_, el) => (el as HTMLInputElement).value === "900").first().clear().type("901").blur());
    cy.get("[data-test-empty-repair]").should("not.exist");
    cy.get(RUN).click({ force: true });
    cy.get(offer("drop"), slow).click();
    cy.get(ROW, slow).should("have.length", 5);
    cy.window().should((win) => expect(floorsNow(win)).to.deep.equal([]));
  });

  it("two that clash: blames neither and offers to drop each", () => {
    run([["energyRegen", "900"], ["totalCritRate", "900"]]);
    cy.get(LINE, slow).should("have.length", 2);
    cy.get(offer("set")).should("not.exist");
    cy.get(LINE).then(($lines) => {
      const [er, crit] = [...$lines].map((l) => /reach ([\d.]+)%/.exec(l.textContent!)![1]!);
      run([["energyRegen", er!], ["totalCritRate", crit!]]);
      cy.get(LINE, slow).should("have.text", `The echoes in this search reach each of your minimums, but not together: Energy Regen ${er}% and Crit Rate ${crit}%.`);
      cy.get(offer("drop")).should("have.length", 2);
      cy.contains(offer("drop"), "Run without Crit Rate").click();
      cy.get(ROW, slow).should("have.length.at.least", 1);
    });
  });

  it("a run started while the check works replaces it", () => {
    run([["energyRegen", "900"]]);
    // the check is pressed over the moment it appears, whatever it has found by then
    cy.get("[data-test-empty-repair]", slow).should("exist");
    cy.get(RUN).click({ force: true });
    cy.get("[data-test-empty-repair]", slow).should("have.length", 1).and("have.attr", "data-state", "found");
  });

  it("the classic screen has it too, and shows the minimum that ran", () => {
    run([["energyRegen", "900"]], true);
    cy.get(offer("set"), slow).invoke("text").then((text) => {
      const reach = /to ([\d.]+)%/.exec(text)![1]!;
      cy.get(offer("set")).click();
      cy.get("[data-test-optimizer-progress-done=true]", slow);
      cy.get("[data-test-empty-repair]").should("not.exist");
      cy.get("input").should(($inputs) => expect([...$inputs].map((el) => (el as HTMLInputElement).value)).to.include(reach));
    });
  });
});
