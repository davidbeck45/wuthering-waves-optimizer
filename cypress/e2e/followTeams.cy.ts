// Wuthering Tools+ (batch 36, src/sim/followTeams), beta "Saved teams keep up by themselves": with the switch on, a team
// from Team rankings that is behind the account is brought up to date on /teams without a press, says so once, and can be
// put back; with it off nothing happens. Teams from before the stamps are asked about, once.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

type SavedTeam = { id: string; name: string; characterIds: string[]; actions: unknown[]; duration: number | null; accountStamp?: string; generatedAs?: string; wuwaCalcCommit?: string; followedAt?: number };
const teamsOf = (win: Window): SavedTeam[] => (JSON.parse(win.localStorage.getItem("teamRotations") ?? "{}") as { teams?: SavedTeam[] }).teams ?? [];
const KEY = "wtplus:teams:history:v1";
const edit = (change: (t: SavedTeam) => void): void => {
  cy.window().then((win) => {
    const store = JSON.parse(win.localStorage.getItem("teamRotations") ?? "{}") as { teams: SavedTeam[] };
    store.teams.forEach(change);
    win.localStorage.setItem("teamRotations", JSON.stringify(store));
  });
};
const setSwitch = (isEnabled: boolean): void => {
  cy.window().then((win) => {
    const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}") as { labs?: Record<string, unknown> };
    settings.labs = { ...settings.labs, "plus:followTeams": { isEnabled } };
    win.localStorage.setItem("settings", JSON.stringify(settings));
  });
};
const listShown = (): void => void cy.get("[data-test-team-list-engine]", { timeout: 60000 }).should("exist");

describe("saved teams keep up by themselves (Wuthering Tools+ beta)", () => {
  beforeEach(() => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.window().then((win) => {
      const store = JSON.parse(win.localStorage.getItem("teamRotations") ?? "{}") as { teams?: unknown[] };
      store.teams = [{ id: "old", name: "Cartethyia · Chisa + Ciaccona · S6R5 (wuwa_calc)", characterIds: ["Cartethyia", "Chisa", "Ciaccona"], buildIds: [null, null, null], actions: [{ id: "a", slot: 0, key: "BasicAttack1", type: "basic", count: 1 }], duration: null, enemyConfig: { enemyLevel: 90, enemyResist: 0.1, enemyType: "Calamity" }, wuwaCalcCommit: "e95d4e6" }];
      win.localStorage.setItem("teamRotations", JSON.stringify(store));
    });
  });

  it("off, it is the notice and nothing else", () => {
    cy.visit("/teams");
    cy.get("[data-test-sync-notice-go]", { timeout: 60000 }).should("exist");
    cy.get("[data-test-follow-teams]").should("not.exist");
    cy.get("[data-test-team-kept]").should("not.exist");
    cy.wait(6000); // longer than a pass takes to start
    cy.window().then((win) => {
      expect(teamsOf(win)[0]!.actions).to.have.length(1);
      expect(win.localStorage.getItem(KEY)).to.eq(null);
    });
  });

  it("asks once about an older team, follows the account from then on, says so once and puts it back", () => {
    setSwitch(true);
    cy.visit("/teams");
    cy.get("[data-test-follow-line='ask']", { timeout: 60000 }).should("contain.text", "1 team from Team rankings: let it follow your account?");
    cy.get("[data-test-sync-notice]").should("not.exist");
    cy.get("[data-test-follow-yes]").click();
    // which teams, before the first is rewritten
    cy.get("[data-test-sync-question] li").should("have.length", 1).and("contain.text", "Cartethyia · Chisa + Ciaccona");
    cy.get("[data-test-sync-question] .btn-primary").should("contain.text", "Let 1 team follow").click();
    // the name is written again, in the order the engine plays the members
    cy.get("[data-test-follow-line='done']", { timeout: 120000 }).should("contain.text", "Cartethyia · Ciaccona + Chisa brought up to date: Team rankings' update of");
    cy.get("[data-test-team-kept='updated']").should("contain.text", "Updated");
    cy.window().should((win) => {
      expect(teamsOf(win)[0]!.actions.length).to.be.greaterThan(5);
      expect(teamsOf(win)[0]!.followedAt).to.be.greaterThan(0);
    });
    cy.get("[data-test-follow-close]").click();
    cy.get("[data-test-follow-teams]").should("not.exist");

    // read at another sequence than the account has: it follows without a press
    edit((t) => {
      t.accountStamp = t.accountStamp!.replace(/Cartethyia:\d/, "Cartethyia:1");
    });
    cy.reload();
    listShown();
    cy.window({ timeout: 60000 }).should((win) => expect(teamsOf(win)[0]!.accountStamp).not.to.contain("Cartethyia:1"));
    cy.get("[data-test-follow-line='ask']").should("not.exist");

    // the card shows what the changes were, and puts the team back; it then stays so
    cy.get("button[data-test-team-kept='updated']").click();
    cy.get(".confirm-dialog .modal-box").should("contain.text", "Team rankings' update of");
    cy.get(".confirm-dialog .modal-action .btn-primary").should("contain.text", "Undo").click();
    cy.window().should((win) => expect(teamsOf(win)[0]!.actions).to.have.length(1));
    cy.reload();
    listShown();
    cy.wait(6000);
    cy.window().then((win) => expect(teamsOf(win)[0]!.actions, "held").to.have.length(1));
    cy.get("[data-test-follow-teams]").should("not.exist");
    cy.get("[data-test-sync-notice]").should("not.exist");
  });

  it("never touches a team the player edited, and No is a no", () => {
    setSwitch(true);
    cy.visit("/teams");
    cy.get("[data-test-follow-no]", { timeout: 60000 }).click();
    cy.get("[data-test-follow-teams]").should("not.exist");
    cy.get("[data-test-sync-notice-go]").should("exist"); // by hand it is still offered
    edit((t) => Object.assign(t, { generatedAs: "as it was read" }));
    cy.reload();
    cy.get("[data-test-team-kept='edited']", { timeout: 60000 }).should("contain.text", "Edited by you");
    cy.wait(6000);
    cy.window().then((win) => expect(teamsOf(win)[0]!.actions).to.have.length(1));
  });
});
