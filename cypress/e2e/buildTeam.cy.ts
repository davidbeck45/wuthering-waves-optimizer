// Wuthering Tools+ "Build my team" (/build-team, src/sim/buildTeam/) in the v3 UI: open a saved team from /my-rankings,
// read wuwa_calc's plan, build from the inventory, save as team builds, see the Teams editor's slot show the new build,
// undo it. Seeded through onBeforeLoad (the support file seeds classic otherwise) with public data only: upstream's
// Cartethyia golden fixture (her build + 17 echoes), two armed teammates with no echoes (Ciaccona, Chisa), and a saved
// team built from the shipped wuwa_calc team preset for the three.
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

function seed(options: { fontScale?: number; noTeam?: boolean; bare?: boolean; few?: boolean } = {}) {
  const character = JSON.parse(configOptimizer.data.character);
  // the same five echoes owned and worn by nobody
  if (options.bare) Object.assign(character.characters.Cartethyia, { echoes: {}, builds: undefined, activeBuildId: undefined });
  character.characters.Ciaccona = { weapon: "WoodlandAria" };
  character.characters.Chisa = { weapon: "Kumokiri", weapons: { Kumokiri: { refinement: "5" } } };
  if (options.few) for (const id of Object.keys(character.characters)) if (id !== "Cartethyia") delete character.characters[id];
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
      win.localStorage.setItem("teamRotations", JSON.stringify({ teams: options.noTeam ? [] : [team], favoriteTeamIds: [], favoritePresetNames: [] }));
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

const readTeam = (win: Window): { buildIds: Array<string | null> } => JSON.parse(win.localStorage.getItem("teamRotations")!).teams.find((t: { id: string }) => t.id === TEAM_ID);
const readCart = (win: Window): { activeBuildId?: string; echoes?: unknown; builds?: Array<{ id: string; name: string }> } => JSON.parse(win.localStorage.getItem("character")!).characters.Cartethyia;

function expectNoHorizontalScroll(what: string, width: number): void {
  cy.window().then((win) => {
    expect(win.document.documentElement.scrollWidth, `${what} page width`).to.be.at.most(win.document.documentElement.clientWidth);
    // nothing widened the layout viewport (a crushed flex item does that on a phone while scrollWidth looks fine)
    expect(win.innerWidth, `${what} layout viewport`).to.eq(width);
  });
}

describe("build my team", () => {
  it("lists the saved teams when opened without one, and the plus hub links the page", () => {
    cy.viewport(1440, 900);
    cy.visit("/build-team", seed());
    cy.title({ timeout: 30000 }).should("contain", "Build my team"); // the page's code loads first
    cy.get(`[data-test-build-team-pick="${TEAM_NAME}"]`).should("exist");
    cy.get("[data-test-nav-rankings]").click();
    cy.get('[data-test-nav-plus-page="/build-team"]').should("exist");
  });

  it("plans any three resonators without a saved team, and opens the saved team when the three are one", () => {
    cy.viewport(1440, 900);
    const choose = (ids: string[]): void => {
      cy.get("[data-test-build-team-choose-go]").should("be.disabled");
      ids.forEach((id, i) => cy.get(`[data-test-build-team-choose="${i}"]`).select(id));
      // one resonator is not offered twice
      cy.get(`[data-test-build-team-choose="1"] option[value="${ids[0]}"]`).should("be.disabled");
      cy.get("[data-test-build-team-choose-go]").should("be.enabled").click();
    };
    cy.visit("/build-team", seed({ noTeam: true }));
    choose(["Chisa", "Cartethyia", "Ciaccona"]);
    cy.location("search").should("contain", "members=");
    cy.get("[data-test-build-team-plan]", RUN).should("have.length", 3);

    cy.visit("/build-team?pick=1", seed());
    choose(["Chisa", "Cartethyia", "Ciaccona"]);
    cy.location("search").should("eq", `?team=${TEAM_ID}`);
  });

  it("says so when there is no saved team", () => {
    cy.visit("/build-team", seed({ noTeam: true }));
    cy.get("[data-test-build-team-no-teams]").should("exist");
  });

  it("from /my-rankings: plan, build, save as team builds, the Teams editor shows them, undo puts everything back", () => {
    cy.viewport(1440, 1000);
    cy.visit("/my-rankings", seed());
    cy.get(`[data-test-my-rankings-team-expand="${TEAM_NAME}"]`, RUN).click();
    cy.get(`[data-test-my-rankings-team-build="${TEAM_NAME}"]`, RUN).click();
    cy.location("search").should("contain", `team=${TEAM_ID}`);

    // step 1: wuwa_calc's plan for each member at the account
    cy.get('[data-test-build-team][data-phase="plan"]', RUN).should("exist");
    cy.get("[data-test-build-team-riley]").should("contain.text", "DPS").and("have.attr", "title").and("include", "wuwa_calc");
    cy.get('[data-test-build-team-plan="Cartethyia"]').should("contain.text", "wuwa_calc pick").and("contain.text", "Windward Pilgrimage");
    cy.get("[data-test-build-team-plan]").should("have.length", 3);
    // the priority order follows Riley's DPS share: Cartethyia first
    cy.get("[data-test-build-team-plan]").first().should("have.attr", "data-test-build-team-plan", "Cartethyia");
    cy.get('[data-test-build-team-opt="takeFromOthers"]').should("not.be.checked");

    // step 2 → 3: build
    cy.get("[data-test-build-team-run]").click();
    cy.get('[data-test-build-team][data-phase="result"]', RUN).should("exist");
    cy.get('[data-test-build-team-result="Cartethyia"]').should("have.attr", "data-status", "ok");
    cy.get('[data-test-build-team-result="Cartethyia"] [data-test-build-team-echo]').should("have.length", 5);
    cy.get('[data-test-build-team-result="Cartethyia"] [data-test-build-team-er-line]').should("exist");
    // Chisa has no echo of her sets: said in words, nothing to save
    cy.get('[data-test-build-team-result="Chisa"]').should("not.have.attr", "data-status", "ok");
    cy.get('[data-test-build-team-result="Chisa"] [data-test-build-team-fail]').should("exist");
    // no echo is used twice across the team
    cy.get("[data-test-build-team-echo]").then(($tiles) => {
      const ids = [...$tiles].map((t) => t.getAttribute("data-echo-id"));
      expect(new Set(ids).size, "distinct echoes").to.eq(ids.length);
    });
    cy.get("[data-test-build-team-summary]").should("contain.text", "Scored on the team's own rotation");

    // the team total is what the Save gets, and follows its ticks: nothing ticked is today's total, said in words
    cy.get("[data-test-build-team-team-total] .bt-kpi__v").invoke("text").then((opened) => {
      cy.get("[data-test-build-team-save-slot]:checked").then(($ticked) => {
        cy.wrap($ticked).uncheck({ force: true });
        cy.get("[data-test-build-team-tick-note]").should("contain.text", "Nothing ticked for Save");
        cy.get("[data-test-build-team-team-total] .bt-kpi__v").should(($v) => {
          const [before, after] = $v.text().split("→").map((s) => s.trim());
          expect(after, "total with nothing ticked").to.eq(before);
        });
        cy.get("[data-test-build-team-team-delta]").should("contain.text", "±0%");
        cy.wrap($ticked).check({ force: true });
        cy.get("[data-test-build-team-team-total] .bt-kpi__v").should("have.text", opened);
      });
    });

    // save: confirm first, then the build exists and is pinned; the active build is untouched
    cy.get('[data-test-build-team-save-slot="Cartethyia"]').check({ force: true });
    cy.window().then((win) => cy.wrap(JSON.stringify(readCart(win).echoes ?? {})).as("liveEchoes"));
    cy.get("[data-test-build-team-save]").click();
    cy.get(".confirm-dialog .modal-box").should("contain.text", "Built for").and("contain.text", "pinned in slot");
    cy.get(".confirm-dialog .modal-action .btn-primary").click();
    cy.get("[data-test-build-team-saved]").should("contain.text", "pinned in");
    cy.window().then((win) => {
      const team = readTeam(win);
      const cart = readCart(win);
      const slot = team.buildIds.findIndex(Boolean);
      expect(slot, "a slot pinned").to.be.at.least(0);
      const built = cart.builds!.find((b) => b.id === team.buildIds[slot]);
      expect(built?.name).to.match(/^Built for /);
      // a new build, not the active one: the live echoes are the ones she wore
      expect(cart.activeBuildId).not.to.eq(team.buildIds[slot]);
      cy.get("@liveEchoes").then((live) => expect(JSON.stringify(cart.echoes ?? {})).to.eq(live));
      // build history: her build as it was, kept just before the save (src/sim/buildHistory/)
      const history = JSON.parse(win.localStorage.getItem("wtplus:buildHistory:v1:Cartethyia") ?? '{"versions":[]}');
      expect(history.versions.map((v: { label: string }) => v.label)).to.deep.eq(["before-build-team"]);
    });

    // the Teams editor's slot reads the pinned build
    cy.visit("/teams", { onBeforeLoad: () => undefined });
    cy.get(`[data-test-team-rotations-item="${TEAM_NAME}"]`).first().click();
    cy.get('[data-test="team-rotation-slot-build-select-0"]').should("contain.text", "Built for");

    // undo from the page: the build is gone and the pin is back to "active build"
    cy.visit(`/build-team?team=${TEAM_ID}`, { onBeforeLoad: () => undefined });
    cy.get("[data-test-build-team-undo]", RUN).click();
    cy.get(".confirm-dialog .modal-action .btn-warning").click();
    cy.get("[data-test-build-team-undo]").should("not.exist");
    cy.window().then((win) => {
      expect(readTeam(win).buildIds).to.deep.eq([null, null, null]);
      expect((readCart(win).builds ?? []).some((b) => /^Built for /.test(b.name))).to.eq(false);
    });
  });

  it("a resonator who wears no echoes opens on the new build with the save, no DPS is compared with standard echoes, and Undo gives the open build back after a reload", () => {
    cy.viewport(1440, 1000);
    cy.visit(`/build-team?team=${TEAM_ID}`, seed({ bare: true }));
    cy.get('[data-test-build-team][data-phase="plan"]', RUN).should("exist");
    cy.window().then((win) => {
      const w = win as unknown as { __said: string[] };
      w.__said = [];
      const page = win.document.querySelector("[data-test-build-team]")!;
      new win.MutationObserver(() => {
        const now = [...page.querySelectorAll("[aria-live], [data-test-work-status]")].map((n) => n.textContent!.trim()).filter(Boolean).join(" | ");
        if (now && now !== w.__said[w.__said.length - 1]) w.__said.push(now);
      }).observe(page, { subtree: true, childList: true, characterData: true });
    });
    cy.get("[data-test-build-team-run]").click();
    cy.get('[data-test-build-team][data-phase="result"]', RUN).should("exist");
    // the end is said once, and the keyboard's place is at the result
    cy.focused().should("have.text", "Your team's new builds");
    cy.get("[data-test-work-status]").should("have.text", "Your team's builds are ready");
    cy.window().then((win) => expect((win as unknown as { __said: string[] }).__said.length, "times a screen reader is told something").to.be.at.most(2));
    cy.get("[data-test-build-team-riley-stand-in]", RUN).should("contain.text", "Today's DPS is left out. In it, ").and("contain.text", "Cartethyia wears no echoes: counted with");
    cy.get("[data-test-build-team-riley-dps]").should("not.contain.text", "→").find(".bt-delta").should("not.exist");
    cy.get("[data-test-build-team-make-active-bare]").should("be.checked");
    cy.contains("label", "Make active: Cartethyia").should("be.visible");
    cy.get("[data-test-build-team-save]").click();
    cy.get(".confirm-dialog .modal-box").invoke("text").should("match", /new builds? of Cartethyia.* also opens? in the calculator and on Team rankings/);
    cy.get(".confirm-dialog .modal-action .btn-primary").click();
    cy.get("[data-test-build-team-saved]").should("contain.text", "active for Cartethyia");
    cy.get("[data-test-build-team-make-active], [data-test-build-team-make-active-bare]").should("not.exist");
    cy.window().then((win) => {
      const cart = readCart(win);
      expect(cart.builds!.find((b) => b.id === cart.activeBuildId)?.name).to.match(/^Built for /);
      expect(cart.builds, "the build that was open is still saved").to.have.length(2);
    });
    cy.visit(`/build-team?team=${TEAM_ID}`, { onBeforeLoad: () => undefined });
    cy.get("[data-test-build-team-undo]", RUN).click();
    cy.get(".confirm-dialog .modal-box").should("contain.text", "that were open and the team's pins back");
    cy.get(".confirm-dialog .modal-action .btn-warning").click();
    cy.get("[data-test-build-team-undo]").should("not.exist");
    cy.window().then((win) => {
      expect(Object.values((readCart(win).echoes ?? {}) as Record<string, { echoId?: string }>).some((s) => s?.echoId), "wears echoes").to.eq(false);
      expect((readCart(win).builds ?? []).some((b) => /^Built for /.test(b.name))).to.eq(false);
    });
  });

  it("echoes and fewer than three resonators set up: one card with the way on, in both modes", () => {
    for (const [width, height] of [[412, 915], [1440, 900]] as const) {
      cy.viewport(width, height);
      for (const mode of ["", "?mode=account"]) {
        cy.visit(`/build-team${mode}`, seed({ few: true, noTeam: true }));
        cy.get("[data-test-build-team-few]", RUN).should("contain.text", "1 of 3 resonators set up").find('[data-test-empty-way="build"]').should("be.visible");
        cy.get('[data-test-build-team-few] [data-test-empty-way="echoes"]').should("not.exist");
        cy.get("[data-test-build-team-no-teams], [data-test-build-team-choose], [data-test-build-account]").should("not.exist");
        expectNoHorizontalScroll(`few set up ${width}${mode}`, width);
      }
    }
  });

  it("cancel during the run returns to the plan with nothing written", () => {
    cy.viewport(1440, 900);
    cy.visit(`/build-team?team=${TEAM_ID}`, seed());
    cy.get('[data-test-build-team][data-phase="plan"]', RUN).should("exist");
    cy.get('[data-test-build-team-er="Cartethyia"]').clear().type("400").blur();
    cy.get("[data-test-build-team-run]").click();
    cy.focused().should("have.attr", "data-test-build-team-cancel");
    cy.get("[data-test-build-team-cancel]").click();
    cy.get('[data-test-build-team][data-phase="plan"]').should("exist");
    cy.focused().should("have.attr", "data-test-build-team-run");
    cy.window().then((win) => expect(readTeam(win).buildIds).to.deep.eq([null, null, null]));
  });

  it("a tab older than the site says to reload, with a button that does, instead of a Try again that cannot work", () => {
    cy.viewport(360, 800); // the narrowest phone at David's 130 % text: the card's two buttons still fit
    cy.intercept(/processor\.worker[^/]*$/, { forceNetworkError: true });
    cy.visit(`/build-team?team=${TEAM_ID}`, seed({ fontScale: 1.3 }));
    cy.get('[data-test-build-team][data-phase="plan"]', RUN).should("exist");
    cy.get("[data-test-build-team-run]").click();
    cy.get("[data-test-build-team-fatal]", RUN).should("contain.text", "older than the site").and("contain.text", "Reload the page");
    cy.get("[data-test-build-team-retry]").should("not.exist");
    cy.get("[data-test-build-team-reload]").should("be.visible");
    expectNoHorizontalScroll("the stale tab's card", 360);
    cy.window().then((win) => {
      (win as unknown as { __sameTab: boolean }).__sameTab = true;
    });
    cy.intercept(/processor\.worker[^/]*$/, (req) => req.continue());
    cy.get("[data-test-build-team-reload]").click();
    cy.window(RUN).should((win) => expect((win as unknown as { __sameTab?: boolean }).__sameTab, "the page was reloaded").to.eq(undefined));
    cy.get('[data-test-build-team][data-phase="plan"]', RUN).should("exist");
  });

  it("fits a phone at 412 px with 130 % text: one member at a time, a sticky save bar", () => {
    cy.viewport(412, 915);
    cy.visit(`/build-team?team=${TEAM_ID}`, seed({ fontScale: 1.3 }));
    cy.get('[data-test-build-team][data-phase="plan"]', RUN).should("exist");
    cy.get("[data-test-build-team-switch]").should("have.length", 3);
    cy.get("[data-test-build-team-plan]:visible").should("have.length", 1);
    expectNoHorizontalScroll("plan", 412);
    cy.get('[data-test-build-team-switch="Ciaccona"]').click();
    cy.get('[data-test-build-team-plan="Ciaccona"]').should("be.visible");
    cy.get("[data-test-build-team-run]").should("be.visible").click();
    cy.get('[data-test-build-team][data-phase="result"]', RUN).should("exist");
    cy.get("[data-test-build-team-result]:visible").should("have.length", 1);
    cy.get("[data-test-build-team-savebar]").should("be.visible").and("have.css", "position", "fixed");
    expectNoHorizontalScroll("result", 412);
  });
});
