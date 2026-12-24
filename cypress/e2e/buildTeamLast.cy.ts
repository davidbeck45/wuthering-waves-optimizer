// Wuthering Tools+ batch 21 (ideas-12, first part): Build my team marks the saved team this tab last opened a plan
// for "Last opened", first in the pick list. Same public seed as buildTeam.cy.ts, with a second copy of its team.
import { configOptimizer } from "./calculator/data/Cartethyia/data";
// the stock teams this spec saves, from a fixture that holds still (src/sim/buildTeam/__fixtures__/stockTeams.json: three
// teams as shipped on Riley's 211d7d0). The live list is regenerated with every Riley update and may drop a team: on his
// c37c7f4 Cartethyia · Shorekeeper + Ciaccona left it, and a spec that looked it up by members died before its first test.
import * as teamPresetsModule from "../../src/sim/buildTeam/__fixtures__/stockTeams.json";

type Preset = { name: string; data: { characterIds: string[]; actions: Array<Record<string, unknown>>; duration: number | null; enemyConfig?: Record<string, unknown>; handoffs?: Record<string, string[]> } };
const teamPresets = ((teamPresetsModule as unknown as { default?: Preset[] }).default ?? teamPresetsModule) as unknown as Preset[];
const preset = teamPresets.find((p) => ["Cartethyia", "Ciaccona", "Chisa"].every((k) => p.data.characterIds.includes(k)))!;

const TEAM_ID = "btcy1";
const TEAM_NAME = "Cartethyia + Ciaccona + Chisa (build test)";
const RUN = { timeout: 90000 };

function seed(options: { fontScale?: number; noTeam?: boolean } = {}) {
  const character = JSON.parse(configOptimizer.data.character);
  character.characters.Ciaccona = { weapon: "WoodlandAria" };
  character.characters.Chisa = { weapon: "Kumokiri", weapons: { Kumokiri: { refinement: "5" } } };
  const team = {
    id: TEAM_ID,
    name: TEAM_NAME,
    characterIds: preset.data.characterIds,
    buildIds: [null, null, null],
    actions: preset.data.actions.map((a, i) => ({ ...a, id: `a${i}` })),
    duration: preset.data.duration,
    enemyConfig: preset.data.enemyConfig ?? {},
    handoffs: preset.data.handoffs ?? null,
  };
  return {
    onBeforeLoad(win: Window) {
      win.sessionStorage.clear();
      win.localStorage.removeItem("wtplus:buildTeam:undo:v1");
      win.localStorage.setItem("character", JSON.stringify(character));
      win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      win.localStorage.setItem("teamRotations", JSON.stringify({ teams: options.noTeam ? [] : [team, { ...team, id: "btcy2", name: "Zeta + Ciaccona + Chisa (build test)" }], favoriteTeamIds: [], favoritePresetNames: [] }));
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
    onLoad(win: Window) {
      if (!options.fontScale) return;
      const style = win.document.createElement("style");
      style.textContent = `html { font-size: ${options.fontScale * 100}%; }`;
      win.document.head.appendChild(style);
    },
  };
}

describe("build my team remembers the team this tab was on", () => {
  it("a bare /build-team lists the last opened team first, marked", () => {
    cy.viewport(412, 915);
    cy.visit("/build-team", seed({ fontScale: 1.3 }));
    cy.get("[data-test-build-team-pick]", RUN).first().should("have.attr", "data-test-build-team-pick", TEAM_NAME);
    cy.get("[data-test-build-team-last]").should("not.exist");
    cy.get('[data-test-build-team-pick="Zeta + Ciaccona + Chisa (build test)"]').click();
    cy.location("search").should("eq", "?team=btcy2");
    cy.get("[data-test-build-team-picker]", RUN).should("not.exist");
    cy.go("back");
    cy.location("search").should("eq", "");
    cy.get("[data-test-build-team-pick]", RUN).first().should("have.attr", "data-test-build-team-pick", "Zeta + Ciaccona + Chisa (build test)");
    cy.get("[data-test-build-team-pick]").first().find("[data-test-build-team-last]").should("have.text", "Last opened");
    cy.get("[data-test-build-team-last]").should("have.length", 1);
  });

  it("keeps Save in sight on a desktop, and makes the review again after a reload (batch 36)", () => {
    cy.viewport(1440, 900);
    cy.visit(`/build-team?team=${TEAM_ID}`, seed());
    cy.get("[data-test-build-team-run]", RUN).should("be.enabled").click();
    cy.get("[data-test-build-team-summary]", RUN).should("be.visible");
    cy.scrollTo("top");
    cy.get("[data-test-build-team-save]").then(($b) => expect($b[0]!.getBoundingClientRect().bottom, "Save's foot at the top of the review").to.be.at.most(900));
    cy.get("[data-test-build-team-team-delta]").invoke("text").then((before) => {
      cy.reload();
      cy.get("[data-test-build-team-summary]", RUN).should("be.visible");
      cy.get("[data-test-build-team-team-delta]").should("have.text", before);
    });
  });
});
