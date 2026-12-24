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
    // the page you are on is marked, the four places and More fit one row of a phone, the rest is under More
    cy.get('[data-test-team-tools] [data-test-team-place="play"]').should("have.attr", "aria-current", "page");
    cy.get('[data-test-team-tools] [data-test-team-plus-link="energy"]').should("have.attr", "href", "/energy?team=tt-t1");
    // finger-sized, and the strip does not run past the screen
    cy.get("[data-test-team-tools] > *").each(($a) => {
      expect($a[0]!.getBoundingClientRect().height, $a.text()).to.be.at.least(44);
    });
    cy.get("[data-test-team-tools]").then(($nav) => {
      expect($nav[0]!.getBoundingClientRect().right).to.be.at.most(412);
    });
    cy.get("[data-test-team-more]").click();
    cy.get('[data-test-team-menu] [data-test-team-plus-link="buffs"]').should("have.attr", "href").and("match", /^\/buffs\?for=/);
    cy.get('[data-test-team-menu] [data-test-team-plus-link="timeline"]').should("have.attr", "href").and("include", "tab=timeline");
    // who instead of Chisa: Team rankings with the other two and without Chisa (never for the main DPS)
    cy.get('[data-test-team-menu] [data-test-team-instead="Chisa"]').should("have.attr", "href", "/rankings#tc=mine&m=Cartethyia&r=Ciaccona&xm=Chisa&xr=Chisa");
    cy.get("[data-test-info-pop-close]").click();
    cy.get('[data-test-team-tools] [data-test-team-plus-link="build"]').click();
    cy.location("pathname").should("eq", "/build-team");
    cy.location("search").should("eq", "?team=tt-t1");
    cy.get("[data-test-build-team-team]", { timeout: 30000 }).should("contain.text", "Cartethyia");
    // on to Energy, which shows this team alone and open; Back walks the way the player came
    cy.get('[data-test-team-tools] [data-test-team-plus-link="energy"]').click();
    cy.location("search").should("eq", "?team=tt-t1");
    cy.get("[data-test-energy-team-id]", ENGINE).should("have.length", 1).and("have.attr", "data-test-energy-team-id", "tt-t1");
    cy.get("[data-test-energy-member]", ENGINE).should("have.length", 3);
    cy.go("back");
    cy.location("pathname").should("eq", "/build-team");
    cy.go("back");
    cy.location("pathname").should("eq", "/rotation");
    cy.get('[data-test-team-tools] [data-test-team-place="play"]').should("have.attr", "aria-current", "page");
    // a tool opened without a team starts on this one and says so; "Another team" is the list, this team first in it
    cy.visit("/build-team");
    cy.location("search", ENGINE).should("eq", "?team=tt-t1");
    cy.get("[data-test-team-started-last]").contains("a", "Another team").click();
    cy.get("[data-test-build-team-picker]").should("be.visible");
    cy.get("[data-test-build-team-last]").should("have.length", 1);
  });

  it("a tool opened without a team does not start on one it can do nothing for: the list of teams answers", () => {
    cy.viewport(1440, 900);
    // three wuwa_calc has no rotation for: Build my team takes them, a bare /rotation was a page that said no
    cy.visit("/build-team?members=Aalto,Danjin,Yuanwu", seed());
    cy.get('[data-test-team-place="play"]', ENGINE).should("have.attr", "aria-disabled", "true");
    cy.visit("/rotation");
    cy.get("[data-test-rotation-picker-team]", ENGINE).should("be.visible");
    cy.get("[data-test-rotation-problem]").should("not.exist");
    // asked for by name, the page says why there is none, and marks where you are
    cy.visit("/rotation#chars=Aalto,Danjin,Yuanwu");
    cy.get("[data-test-rotation-problem]", ENGINE).should("be.visible");
    cy.get('[data-test-team-place="play"]').should("have.attr", "aria-current", "page");
    // nobody of the three is set up: nothing to build
    cy.visit("/build-team");
    cy.get("[data-test-build-team-picker]", ENGINE).should("be.visible");
    cy.location("search").should("eq", "");
  });

  it("opens the Buff finder on the team's main DPS, not on the member wuwa_calc lists first (check-teamtools)", () => {
    // Riley's run lists Mornye first in Aemeath · Mornye + Lynae; the buffs a support receives are not the question
    cy.viewport(412, 915);
    cy.visit("/rotation#chars=Aemeath,Mornye,Lynae", seed());
    cy.get('[data-test-rotation-block="loop1"]', ENGINE).should("exist");
    cy.get("[data-test-team-more]").click();
    cy.get('[data-test-team-menu] [data-test-team-plus-link="buffs"]').should("have.attr", "href", "/buffs?for=Aemeath");
    // three nobody saved: Energy opens on them by name
    cy.get('[data-test-team-tools] [data-test-team-plus-link="energy"]').should("have.attr", "href", "/energy?members=Aemeath,Mornye,Lynae");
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
