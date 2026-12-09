// Wuthering Tools+ (batch 26, check-ryan): Build history's Restore beside Ryan's saved teams (#757, ADR 0063), in the
// browser. A version kept the panel and the saved team it used; the player then changed that team. Restoring brings
// the old panel back as an unsaved team (78dcc312) and the named team stays as the player left it; the comparison
// names the switch in words ("the saved team in use"), never by its field name.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

const KEY = "wtplus:buildHistory:v1:Cartethyia";
const OLD = { RejuvenatingGlow: { enabled: true } };
const NEW = { RejuvenatingGlow: { enabled: true }, MoonlitClouds: { enabled: true } };

function seed() {
  return {
    onBeforeLoad(win: Window) {
      win.sessionStorage.clear();
      win.localStorage.removeItem(KEY);
      const store = JSON.parse(configOptimizer.data.character);
      const cart = store.characters.Cartethyia;
      const team = { selectedCharacter1: "Shorekeeper", selectedCharacter2: null, buffs: OLD };
      cart.teamBuffs = { ...(cart.teamBuffs ?? {}), ...JSON.parse(JSON.stringify(team)) };
      cart.savedTeams = [{ id: "teamA", name: "Team A", createdAt: 1, updatedAt: 1, team }];
      cart.activeTeamId = "teamA";
      win.localStorage.setItem("character", JSON.stringify(store));
      win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
  };
}

const readCart = (win: Window) => JSON.parse(win.localStorage.getItem("character")!).characters.Cartethyia;

describe("build history beside saved teams", () => {
  it("restores an older panel as an unsaved team, leaves the changed Team A alone, and names the switch in words", () => {
    cy.viewport(412, 915);
    cy.visit("/build-history?char=Cartethyia", seed());
    cy.get("[data-test-build-history-now-gear]", { timeout: 30000 }).should("contain.text", "5 of 5 echoes");
    cy.get("[data-test-build-history-save]").click();
    cy.get("[data-test-build-history-save-status]").should("have.text", "Saved.");

    // the player changes Team A afterwards (one more buff), as his auto-save stores it: live panel and saved team
    cy.window().then((win) => {
      const store = JSON.parse(win.localStorage.getItem("character")!);
      const cart = store.characters.Cartethyia;
      cart.teamBuffs.buffs = NEW;
      cart.savedTeams[0].team.buffs = NEW;
      cart.weapons = { ...(cart.weapons ?? {}), [cart.weapon]: { refinement: "5" } };
      win.localStorage.setItem("character", JSON.stringify(store));
    });
    cy.reload();
    cy.get("[data-test-build-history-now-gear]", { timeout: 30000 }).should("contain.text", "R5");

    cy.get("[data-test-build-history-restore]").first().click();
    cy.get(".confirm-dialog .modal-action .btn-warning").click();
    cy.get("[data-test-build-history-now-gear]").should("contain.text", "R1");
    cy.window().then((win) => {
      const cart = readCart(win);
      expect(cart.activeTeamId ?? null, "the restored panel is an unsaved team").to.eq(null);
      expect(Object.keys(cart.teamBuffs.buffs).sort(), "the version's panel came back").to.deep.eq(Object.keys(OLD));
      expect(Object.keys(cart.savedTeams[0].team.buffs).sort(), "Team A as the player left it").to.deep.eq(Object.keys(NEW).sort());
    });

    // the comparison of the "before a restore" version with now names the team switch in words
    cy.get("[data-test-build-history-from] option").contains("Before a restore").then(($o) => {
      cy.get("[data-test-build-history-from]").select($o.val() as string);
    });
    cy.get("[data-test-build-history-to]").select("now");
    cy.get("[data-test-build-history-diff-settings]").should("contain.text", "the saved team in use").and("not.contain.text", "activeTeamId");

    // Team Buffs shows the restored panel, unsaved, and Team A still holds both buffs
    cy.visit("/");
    cy.selectWorkspaceCharacter("Cartethyia");
    cy.get('[data-test-calculator-mobile-nav="team"]', { timeout: 30000 }).click({ force: true });
    cy.get("[data-test-current-team-unsaved]").should("be.visible");
    cy.window().then((win) => expect(Object.keys(readCart(win).savedTeams[0].team.buffs).sort()).to.deep.eq(Object.keys(NEW).sort()));
  });
});
