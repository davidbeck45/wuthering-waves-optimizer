// Wuthering Tools+ (batch 21, teamtools-06 / ideas-01): one team-tools strip carries a team between its pages —
// /rotation's cue card links to Energy, Build my team, its buffs and ToA for the same three (the saved team's id when
// one saved team is these three), with the page's own tabs left out. Phone, v3 UI, 130 % text: the strip's links are
// finger-sized and the strip fits. Seeded like fightPages.cy.ts: the Cartethyia optimizer fixture and one saved team
// that is one of wuwa_calc's compositions (Cartethyia + Ciaccona + Chisa).
import { configOptimizer } from "./calculator/data/Cartethyia/data";

const team = (id: string, name: string, characterIds: string[]) => ({ id, name, characterIds, buildIds: [null, null, null], actions: [], duration: null, enemyConfig: {} });

function seed() {
  const character = JSON.parse(configOptimizer.data.character);
  return {
    onBeforeLoad(win: Window) {
      win.localStorage.setItem("character", JSON.stringify(character));
      win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      win.localStorage.setItem("teamRotations", JSON.stringify({ teams: [team("tt-t1", "Cartethyia · Ciaccona · Chisa", ["Cartethyia", "Ciaccona", "Chisa"])], favoriteTeamIds: [], favoritePresetNames: [] }));
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
    onLoad(win: Window) {
      const style = win.document.createElement("style");
      style.textContent = "html { font-size: 130%; }";
      win.document.head.appendChild(style);
    },
  };
}

const ENGINE = { timeout: 90000 };

describe("team tools strip", () => {
  it("takes /rotation's team to Build my team and Energy as the same saved team, on a 412 px phone at 130 % text", () => {
    cy.viewport(412, 915);
    cy.visit("/rotation#chars=Cartethyia,Ciaccona,Chisa", seed());
    cy.get('[data-test-rotation-block="loop1"]', ENGINE).should("exist");
    cy.get("[data-test-team-tools]").should("be.visible");
    // the page's own two tabs are not repeated
    cy.get('[data-test-team-tools] [data-test-team-plus-link="cue"]').should("not.exist");
    cy.get('[data-test-team-tools] [data-test-team-plus-link="timeline"]').should("not.exist");
    cy.get('[data-test-team-tools] [data-test-team-plus-link="energy"]').should("have.attr", "href", "/energy?team=tt-t1");
    cy.get('[data-test-team-tools] [data-test-team-plus-link="buffs"]').should("have.attr", "href").and("match", /^\/buffs\?for=/);
    // finger-sized, and the strip does not run past the screen
    cy.get("[data-test-team-tools] a").each(($a) => {
      expect($a[0]!.getBoundingClientRect().height, $a.text()).to.be.at.least(44);
    });
    cy.get("[data-test-team-tools]").then(($nav) => {
      expect($nav[0]!.getBoundingClientRect().right).to.be.at.most(412);
    });
    cy.get('[data-test-team-tools] [data-test-team-plus-link="build"]').click();
    cy.location("pathname").should("eq", "/build-team");
    cy.location("search").should("eq", "?team=tt-t1");
    cy.get("[data-test-build-team-team]", { timeout: 30000 }).should("contain.text", "Cartethyia");
  });

  it("opens the Buff finder on the team's main DPS, not on the member wuwa_calc lists first (check-teamtools)", () => {
    // Riley's run lists Mornye first in Aemeath · Mornye + Lynae; the buffs a support receives are not the question
    cy.viewport(412, 915);
    cy.visit("/rotation#chars=Aemeath,Mornye,Lynae", seed());
    cy.get('[data-test-rotation-block="loop1"]', ENGINE).should("exist");
    cy.get('[data-test-team-tools] [data-test-team-plus-link="buffs"]').should("have.attr", "href", "/buffs?for=Aemeath");
  });

  it("gives each play-along section dot a target a thumb can press, the dots not overlapping (teamtools-05)", () => {
    cy.viewport(412, 915);
    cy.visit("/rotation#chars=Cartethyia,Ciaccona,Chisa", seed());
    cy.get("[data-test-rotation-play-open]", ENGINE).click();
    cy.get("[data-test-rotation-play]").should("be.visible");
    cy.get("[data-test-rotation-dot]").should("have.length.at.least", 3).then(($dots) => {
      const boxes = [...$dots].map((d) => d.getBoundingClientRect());
      boxes.forEach((b, i) => {
        expect(b.width, `dot ${i} width`).to.be.at.least(24);
        expect(b.height, `dot ${i} height`).to.be.at.least(24);
        expect(b.right, `dot ${i} inside the screen`).to.be.at.most(412);
      });
      for (let i = 1; i < boxes.length; i++) {
        const a = boxes[i - 1]!, b = boxes[i]!;
        const overlap = a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
        expect(overlap, `dots ${i - 1} and ${i} overlap`).to.equal(false);
      }
    });
    cy.get('[data-test-rotation-dot="2"]').click();
    cy.get('[data-test-rotation-dot="2"]').should("have.attr", "aria-current", "step");
  });

  it("says the timeline's damage strip measures the shown range in wuwa_calc, not the whole fight (teamtools-03)", () => {
    cy.viewport(1280, 900);
    cy.visit("/rotation#chars=Cartethyia,Ciaccona,Chisa&tab=timeline", seed());
    cy.get("[data-test-rotation-cumulative-range]", ENGINE).should("contain.text", "in the shown range").and("contain.text", "DPS in wuwa_calc");
  });

  it("tells an empty account it has no saved team on /rotation, and to import its echoes first on /build-team in both modes (teamtools-08)", () => {
    const empty = {
      onBeforeLoad(win: Window) {
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.config = { ...settings.config, useClassicUi: false };
        win.localStorage.setItem("settings", JSON.stringify(settings));
      },
    };
    cy.viewport(412, 915);
    cy.visit("/rotation", empty);
    cy.get('[data-test-rotation-picker-no-teams="none"]', ENGINE).should("contain.text", "No saved teams yet");
    cy.visit("/build-team", empty);
    cy.get("[data-test-build-team-no-echoes]", { timeout: 30000 }).should("contain.text", "Import your echoes first");
    cy.get('[data-test-build-team-no-echoes] [data-test-empty-way="echoes"]').should("have.attr", "href", "/inventory");
    cy.visit("/build-team?mode=account", empty);
    cy.get("[data-test-build-team-no-echoes]", { timeout: 30000 }).should("be.visible");
  });
});
