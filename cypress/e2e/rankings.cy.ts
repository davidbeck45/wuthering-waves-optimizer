import { configOptimizer } from "./calculator/data/Cartethyia/data";

/** The whole table, not a pinned count: the solve over (the box hidden), his heading counting every row and no longer
 *  "so far", and more rows than the three she fields with her owned team. His list gains and loses teams with every
 *  update (Cartethyia's here were 10 before his 4745416 and are 14 since, the same 14 his own S6R5 tier lists for her). */
function wholeTable(timeout = 180000): void {
  cy.get(".skittle-root #loading", { timeout }).should("have.attr", "hidden");
  cy.get(".skittle-root #teamCount", { timeout }).should(($h) => {
    const n = Number(/^(\d+) teams/.exec($h.text())?.[1]);
    expect($h.text(), "his heading").not.to.contain("so far");
    expect(n, "teams in his heading").to.be.greaterThan(3);
    const rows = $h[0].ownerDocument.querySelectorAll(".skittle-root .tgrid .trow:not(.thead):not(.tghost)");
    expect(rows.length, "rows drawn").to.equal(n);
  });
}

/** The team page's name in the /rankings hash: his `t=` (a team code, or a row key written plain), or a plus link's older
 *  `team=` (Riley's e7a10a9 moved the detail view to its own address and renamed it; the app keeps it on /rankings). */
const TEAM_HASH = /(^#|&)(t|team)=/;
// Wuthering Tools+: Riley31415/wuwa_calc's comparison table hosted at /rankings (src/sim/rankings/).
describe("Team Rankings (wuwa_calc)", () => {
  it("boots the comparison table from the shipped solves inside the app shell", () => {
    cy.visit("/rankings");
    cy.get("[data-test-nav-rankings]").should("have.class", "btn-active");
    cy.get(".skittle-root #app", { timeout: 60000 }).should("exist");
    // shipped solves + engine runs: the overlay hides when the table is drawn
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root #app .tclayout", { timeout: 60000 }).should("exist");
    cy.get(".skittle-root #app .gotodetail", { timeout: 60000 }).should("have.length.greaterThan", 10);
  });

  it("opens a team's rotation detail through the router and comes back", () => {
    cy.visit("/rankings");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root #app .gotodetail[data-team]", { timeout: 60000 }).first().click();
    cy.location("hash").should("match", TEAM_HASH);
    cy.get(".skittle-root #topbar").should("not.have.attr", "hidden");
    cy.get(".skittle-root #app table, .skittle-root #app .log, .skittle-root #app .detail", { timeout: 60000 }).should("exist");
    cy.get("#backLink").click();
    cy.location("hash").should("not.match", TEAM_HASH);
    cy.get(".skittle-root #app .tclayout", { timeout: 60000 }).should("exist");
  });

  // Riley's updates move a team to another of a member's rotations (d8369cf: Phrolova with Qiuyuan and Lucilla), and a
  // link names that rotation: the address the live site wrote on 2026-12-20 opened the table, without a word
  it("an open team on a desktop wears its own title, and the list's filters wait until Back", () => {
    cy.viewport(1440, 900);
    cy.visit("/rankings#m=Cartethyia");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get("h1").should("have.text", "Team rankings");
    cy.get("[data-test-rankings-chips]").should("exist");
    cy.get(".skittle-root #app .gotodetail[data-team]", { timeout: 60000 }).first().click();
    cy.get(".wt-account-bar--team h1").should("have.length", 1).and("contain.text", "Cartethyia · ").and("contain.text", " + ");
    // its tables' heads in sentence case, like the list's
    for (const head of [".rtable.loadout .c.lbl", ".tsum .rthead .c", ".gridwrap .grid .head .c"]) {
      cy.get(`.skittle-root ${head}`).first().should("have.css", "text-transform", "none");
    }
    cy.get("[data-test-rankings-chips]").should("not.exist");
    cy.get("#backLink").should("be.visible").click();
    cy.get("h1").should("have.text", "Team rankings");
    cy.get("[data-test-rankings-chips]").should("exist");
  });

  // the second check of batch 36: a team's page reads gear and substats off its address, so a pick in the bar moved no figure
  it("a tier or substats picked over an open team are the team's, and Back finds the table on the same pick", () => {
    cy.viewport(1440, 900);
    cy.visit("/rankings#m=Cartethyia");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root #app .gotodetail[data-team]", { timeout: 60000 }).first().click();
    cy.get(".wt-account-bar--team h1").invoke("text").as("title");
    const gear = (): Cypress.Chainable => cy.get(".skittle-root.wt-detail .rtable.loadout", { timeout: 60000 });
    gear().should("contain.text", "ChemX32").and("not.contain.text", "High Invest");
    cy.get("[data-test-rankings-subs]").select("h");
    gear().should("contain.text", "High Invest").and("not.contain.text", "ChemX32").and("not.contain.text", "S6");
    cy.get("[data-test-rankings-tier]").select("s6r5");
    gear().should("contain.text", "Cartethyia S6").and("contain.text", "High Invest");
    cy.get("@title").then((title) => cy.get(".wt-account-bar--team h1").should("have.text", String(title)));
    cy.location("hash").should("match", TEAM_HASH).and("include", "tc=s6r5").and("include", "sb=h");
    cy.get("#backLink").click();
    cy.location("hash").should("not.match", TEAM_HASH).and("include", "tc=s6r5").and("include", "sb=h");
    cy.get(".skittle-root .tgrid .trow:not(.thead)", { timeout: 60000 }).first().should("contain.text", "Cartethyia S6R5");
  });

  it("opens a team link written before his list changed a member's rotation, as the team stands now", () => {
    cy.visit("/rankings#m=PhrolovaS6R5&r=QiuyuanS6R5&tc=s6r5&t=i5iu_C5XxHGg");
    cy.get(".skittle-root.wt-detail .rtable.loadout", { timeout: 180000 }).should(($t) => {
      for (const name of ["Phrolova", "Qiuyuan", "Lucilla"]) expect($t.text()).to.contain(name);
    });
    cy.location("hash").should("match", TEAM_HASH);
  });

  it("imports the shown team as a Team Rotation (Wuthering Tools+)", () => {
    // a resonator filter keeps the first row importable: the unfiltered table can lead with a team the
    // app has no kit for yet (Riley's a54ec44 opens with Suoming), which the import rightly refuses
    cy.visit("/rankings#m=Cartethyia");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root #app .gotodetail[data-team]", { timeout: 60000 }).first().click();
    cy.get(".skittle-root #topbar [data-test-rankings-import-team]").should("exist").click({ force: true });
    cy.get(".skittle-root #topbar .wt-import[data-test-rankings-import-done]", { timeout: 60000 }).should("exist");
    cy.window().should((win) => {
      const store = JSON.parse(win.localStorage.getItem("teamRotations") ?? "{}") as { teams?: Array<{ name: string; characterIds: string[]; actions: unknown[] }> };
      expect(store.teams ?? []).to.have.length(1);
      const team = store.teams![0];
      expect(team.name).to.match(/^Cartethyia · .+ \(wuwa_calc\)$/); // wuwaCalcTeamName: the team's one label first, the engine last
      expect(team.characterIds.filter(Boolean)).to.have.length(3);
      expect(team.actions.length).to.be.greaterThan(10);
    });
    // saved now: the button leads to it instead of saving a second copy, after a tab press and after Back too
    cy.get(".toast .alert-success", { timeout: 15000 }).should("not.exist");
    cy.get("[data-test-rankings-import-team]").should("contain.text", "Open in Teams");
    cy.get(".wt-import__opt").should("not.be.visible");
    cy.get("#backLink").click();
    cy.get(".skittle-root #app .gotodetail[data-team]", { timeout: 60000 }).first().click();
    cy.get("[data-test-rankings-import-team]", { timeout: 60000 }).should("contain.text", "Open in Teams").click();
    cy.location("pathname").should("eq", "/teams");
    cy.window().should((win) => {
      const teams = (JSON.parse(win.localStorage.getItem("teamRotations") ?? "{}") as { teams: Array<{ id: string }> }).teams;
      expect(teams).to.have.length(1);
      expect(new URLSearchParams(win.location.search).get("team")).to.eq(teams[0]!.id);
    });
  });

  it("survives leaving and returning to the page", () => {
    cy.visit("/rankings");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get("[data-test-nav-convene]").click();
    // /convene loads on the first press: a cold dev server under load needs more than the default 4 s (red once in batch 30)
    cy.location("pathname", { timeout: 30000 }).should("eq", "/convene");
    // the nav's rankings icon opens the plus-page hub (src/sim/nav/PlusNavMenu.vue)
    cy.get("[data-test-nav-rankings]").click();
    cy.get('[data-test-nav-plus-page="/rankings"]').click();
    cy.location("pathname").should("eq", "/rankings");
    cy.get(".skittle-root #app .gotodetail", { timeout: 60000 }).should("have.length.greaterThan", 10);
  });
});

describe("wuwa_calc rankings: Riley's body-level popovers keep his styles", () => {
  it("draws a team's damage breakdown as his grid, not a column of cells", () => {
    cy.visit("/rankings");
    // let the boot settle first: a redraw while the solves are still coming in clears every open popover
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root #app .gotodetail", { timeout: 60000 }).should("have.length.greaterThan", 10);
    // the breakdown opens (pinned) on click; Riley closes every popover on any scroll event, and Cypress's
    // scroll-into-view before a click lands its scroll event after the click on a slow runner — the first
    // row is already in view, so click without scrolling, and click again if something closed it
    const openBreakdown = (tries: number): void => {
      cy.get(".skittle-root .trow:not(.thead) .c.teamdpr", { timeout: 60000 }).first().click({ scrollBehavior: false });
      // eslint-disable-next-line cypress/no-unnecessary-waiting -- a beat for a late scroll/redraw to land before checking
      cy.wait(500);
      cy.document().then((doc) => {
        if (doc.querySelector("body > .pop.dpr .rtable")) return;
        const state = `pops=${doc.querySelectorAll("body > .pop").length} loadingHidden=${doc.querySelector(".skittle-root #loading")?.hasAttribute("hidden")} rows=${doc.querySelectorAll(".gotodetail").length} teamdpr=${doc.querySelectorAll(".c.teamdpr").length}`;
        expect(tries, `breakdown popover never opened (${state})`).to.be.greaterThan(1);
        openBreakdown(tries - 1);
      });
    };
    openBreakdown(8);
    // the popover is appended to document.body, outside .skittle-root — its `.rtable` must still be styled
    cy.get("body > .pop.dpr .rtable", { timeout: 60000 }).should("have.css", "display", "grid");
    cy.get("body > .pop.dpr").invoke("outerWidth").should("be.greaterThan", 300);
    cy.get("body > .pop.dpr .rtrow.rthead .c").should("have.length.greaterThan", 3);
  });
});

describe("wuwa_calc rankings: filters survive a rotation detail", () => {
  it("keeps an added resonator filter after view rotation and back", () => {
    cy.visit("/rankings");
    cy.get(".skittle-root .trow:not(.thead)", { timeout: 60000 }).should("exist");
    cy.get("#optionSearch").type("Mornye");
    cy.get(".sresult").first().click();
    cy.get(".tcchips .rchip", { timeout: 60000 }).should("contain.text", "Mornye");
    cy.location("hash").should("include", "r=Mornye");
    cy.get(".skittle-root .trow:not(.thead) .gotodetail[data-team]", { timeout: 120000 }).first().click();
    cy.location("hash", { timeout: 60000 }).should("match", TEAM_HASH).and("include", "r=Mornye");
    cy.get("#backLink").click();
    cy.location("hash", { timeout: 60000 }).should("not.match", TEAM_HASH).and("include", "r=Mornye");
    cy.get(".tcchips .rchip", { timeout: 60000 }).should("contain.text", "Mornye");
  });
});

describe("wuwa_calc rankings on a phone", () => {
  it("keeps Riley's aside in a sheet behind the bar's Search button on narrow viewports, docked under its header", () => {
    cy.viewport(390, 844);
    cy.visit("/rankings");
    cy.get("[data-test-rankings-search]", { timeout: 60000 }).should("be.visible");
    cy.get(".skittle-root .tcside").should("not.be.visible");
    // over the cards his toolbar row is gone until the sheet opens (the list heads itself)
    cy.get("[data-test-rankings-cards-head]", { timeout: 60000 }).should("be.visible");
    cy.get(".skittle-root .wt-toolbar").should("not.be.visible");
    cy.get("[data-test-rankings-search]").click();
    // his Team Cost box is the account bar's tier control now (hidden, still in the DOM); the sheet keeps his search
    cy.get(".skittle-root .tcside").should("be.visible");
    cy.get(".skittle-root .tcside #optionSearch").should("be.visible");
    cy.get(".skittle-root .tcside #cost").should("exist").and("not.be.visible");
    // header and body touch: the sheet drops from the toolbar instead of rising from the screen's bottom edge
    cy.get(".skittle-root .wt-toolbar").then(($head) => {
      const head = $head[0]!.getBoundingClientRect();
      cy.get(".skittle-root .tcside").should(($side) => {
        expect(Math.abs($side[0]!.getBoundingClientRect().top - head.bottom), "sheet top at its header").to.be.lessThan(3);
      });
    });
    cy.get("[data-test-rankings-filters-close]").click({ force: true });
    cy.get(".skittle-root .tcside").should("not.be.visible");
    // desktop keeps the aside beside the table and no toolbar
    cy.viewport(1440, 900);
    cy.get("[data-test-rankings-filters]").should("not.be.visible");
    cy.get(".skittle-root .tcside").should("be.visible");
  });
});

// Wuthering Tools+: the player's own echoes as a "My build" row of Riley's Substat Investment compare
// (src/sim/rankings/myBuilds.ts + the fork's `setMySubstat`).

describe("wuwa_calc rankings: My build substat row", () => {
  it("compares the account's equipped substats beside ChemX32 and High Invest", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings#r=Cartethyia&cb=Cartethyia");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".tcchips .rchip", { timeout: 60000 }).should("contain.text", "Cartethyia Substat Investment");
    cy.get(".skittle-root .tgrid", { timeout: 180000 })
      .should("contain.text", "My build")
      .and("contain.text", "High Invest")
      .and("contain.text", "ChemX32");
    // a My build row opens its rotation on the same spread, and Back keeps the compare
    cy.contains(".skittle-root .trow:not(.thead):not(.tghost)", "My build").find(".gotodetail[data-team]").click();
    cy.location("hash", { timeout: 60000 }).should("match", TEAM_HASH).and("match", /\.u[0-9a-z]+/);
    cy.get(".skittle-root #app", { timeout: 60000 }).should("contain.text", "My build");
    cy.get("#backLink").click();
    cy.location("hash", { timeout: 60000 }).should("not.match", TEAM_HASH).and("include", "cb=Cartethyia");
    cy.get(".skittle-root .tgrid", { timeout: 180000 }).should("contain.text", "My build");
  });

  it("reads a build changed on another page when the player comes back", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings#r=Cartethyia&cb=Cartethyia");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.contains(".skittle-root .trow:not(.thead):not(.tghost)", "My build", { timeout: 180000 }).find(".gotodetail[data-team]").invoke("attr", "data-team").then((before) => {
      cy.get("[data-test-nav-convene]").click();
      cy.location("pathname", { timeout: 30000 }).should("eq", "/convene");
      cy.window().then((win) => {
        // every echo's first substat one point up: the spread's key moves, so its rows are new ones
        const host = [...win.document.querySelectorAll("*")].find((el) => "__vue_app__" in el) as unknown as { __vue_app__: { config: { globalProperties: { $pinia: { _s: Map<string, { echoes: Array<{ echoSubStatsValue1: number }> }> } } } } };
        for (const echo of host.__vue_app__.config.globalProperties.$pinia._s.get("inventory")!.echoes) echo.echoSubStatsValue1 += 1;
      });
      cy.go("back");
      cy.location("pathname", { timeout: 30000 }).should("eq", "/rankings");
      cy.get(".skittle-root .tgrid .gotodetail[data-team]", { timeout: 180000 }).should(($links) => {
        const teams = [...$links].map((a) => a.getAttribute("data-team"));
        expect(teams, "the old spread's row").not.to.include(before);
        expect(teams.filter((t) => /\.u[0-9a-z]+/.test(t ?? "")), "a row on the new spread").not.to.have.length(0);
      });
    });
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
  });

  it("offers no My build row for a resonator the account has not built", () => {
    cy.visit("/rankings#r=Mornye&cb=Mornye");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root .tgrid", { timeout: 180000 }).should("contain.text", "High Invest").and("not.contain.text", "My build");
  });
});

describe("wuwa_calc rankings: My account tier (Wuthering Tools+)", () => {
  it("runs the account's own sequences and weapons and hides teams it cannot field", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    // the account-first bar switches the cost through the hash (her own teams only, so the in-page
    // solve stays small); his aside then lists the new tier
    cy.visit("/rankings#m=Cartethyia");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get("[data-test-rankings-account-summary]").should("not.exist");
    cy.get("[data-test-rankings-mine]").click();
    cy.location("hash", { timeout: 60000 }).should("include", "tc=mine").and("include", "m=Cartethyia");
    cy.get("[data-test-rankings-account-summary]").should("contain.text", "1 of 1 set up");
    cy.get(".skittle-root #cost", { timeout: 60000 }).should("have.value", "mine");
    // only Cartethyia is set up; 4-stars and Rover forms count as owned. Since Riley's c37c7f4 his list
    // names every team outright (no support groups) and "Teams I can field" shows each named team the
    // account fields (the fork's fieldablePrimaries): her three with two 4-stars (Buling + Aero Rover,
    // Aero Rover + Sanhua, Buling + Sanhua), each once at her S2 R1. Lifting "Teams I can field" lists
    // all ten (it was one of ten under his support groups of 2026-09-17).
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root .tgrid", { timeout: 180000 }).should("contain.text", "Cartethyia S2R1").and("contain.text", "Sanhua");
    cy.get(".skittle-root .tgrid .trow:not(.thead):not(.tghost)").should(($rows) => {
      // Riley's 87afee7 adds Aalto (a 4-star) to Cartethyia's line: with Aero Rover and with Buling, five in all
      expect($rows, "fieldable Cartethyia teams").to.have.length(5);
      for (const r of [...$rows]) expect(r.textContent ?? "").not.to.match(/Ciaccona|Chisa|Suisui/);
    });
    cy.get("[data-test-rankings-owned-only]").uncheck();
    cy.location("hash", { timeout: 60000 }).should("include", "own=0");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    wholeTable();
    cy.get(".skittle-root .tgrid").should("contain.text", "Ciaccona");
    // back to Riley's tiers: the cost falls back to his default and the owned filter is dropped
    cy.get("[data-test-rankings-riley]").click();
    cy.location("hash", { timeout: 60000 }).should("not.include", "tc=mine").and("not.include", "own=");
    cy.get(".skittle-root #cost", { timeout: 60000 }).should("have.value", "s0r1");
  });

  it("keeps the account's solves between visits: a reload solves no team again", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings#tc=mine&own=0&m=Cartethyia");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root .tgrid .trow:not(.thead):not(.tghost)", { timeout: 180000 }).should("have.length.at.least", 2);
    // his solve store (page/solvestore.ts) holds them under the account's key once the pass is done
    cy.window({ timeout: 60000 }).should((win) => {
      expect(win.localStorage.getItem("wuwa.solves.v1") ?? "", "saved My account solves").to.match(/\|mine\./);
    });
    // a solve job is a worker message without a `type` (the account and spreads go out typed). The listener is added
    // inside cy.then, once the first visit is done: a bare cy.on() registers when the test body runs, before any command,
    // and counted the first visit's 10 solves as the reload's (why this check was taken out in ddc9eb10)
    let jobs = 0;
    cy.then(() => {
      cy.on("window:before:load", (win) => {
        const post = win.Worker.prototype.postMessage;
        win.Worker.prototype.postMessage = function (this: Worker, msg: unknown, ...rest: unknown[]) {
          if (!(msg && typeof msg === "object" && "type" in msg)) jobs++;
          return (post as (...a: unknown[]) => void).call(this, msg, ...rest);
        } as typeof post;
      });
    });
    cy.reload();
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root .tgrid .trow:not(.thead):not(.tghost)", { timeout: 60000 }).should("have.length.at.least", 2);
    cy.get(".skittle-root.wt-sofar", { timeout: 60000 }).should("not.exist");
    cy.then(() => expect(jobs, "teams solved again after the reload").to.eq(0));
  });

  it("keeps the teams solved so far when the page is reloaded in the middle", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    // every team of the list at My account: long enough to be left in the middle
    cy.visit("/rankings#tc=mine&own=0");
    cy.get(".skittle-root.wt-sofar", { timeout: 180000 }).should("exist");
    const kept = (win: Window): string[] => [...new Set((win.localStorage.getItem("wuwa.solves.v1") ?? "").match(/(?<=")[^"|]+(?=\|mine\.)/g) ?? [])];
    cy.window().then((win) => expect(kept(win), "nothing is saved while the pass runs").to.have.length(0));
    let saved: string[] = [];
    const asked: string[] = [];
    cy.then(() => {
      cy.on("window:before:load", (win) => {
        saved = kept(win);
        const post = win.Worker.prototype.postMessage;
        win.Worker.prototype.postMessage = function (this: Worker, msg: { teamKey?: string }, ...rest: unknown[]) {
          if (msg?.teamKey) asked.push(msg.teamKey);
          return (post as (...a: unknown[]) => void).call(this, msg, ...rest);
        } as typeof post;
      });
    });
    cy.reload();
    cy.get(".skittle-root .tgrid .trow[data-team]", { timeout: 180000 }).should("exist");
    cy.wrap(asked, { timeout: 60000 }).should("have.length.at.least", 1);
    cy.then(() => {
      expect(saved.length, "teams kept over the reload").to.be.greaterThan(0);
      expect(asked.filter((t) => saved.includes(t)), "kept teams solved again").to.deep.eq([]);
    });
  });

  it("saves the current filters as a named view and applies it again", () => {
    cy.visit("/rankings#tc=mine&own=0&m=Cartethyia");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    // Save and Forget live in one Views menu
    cy.get("[data-test-rankings-views]").click();
    cy.get("[data-test-rankings-view]").should("not.exist");
    cy.get("[data-test-rankings-view-new]").click();
    cy.get("[data-test-rankings-view-name]").type("Cartethyia at mine");
    cy.get("[data-test-rankings-view-save]").click();
    cy.get("[data-test-rankings-views-current]").should("have.text", "Cartethyia at mine");
    // a press outside the menu closes it
    cy.get("[data-test-rankings-riley]").click();
    cy.get("[data-test-rankings-pop]").should("not.exist");
    cy.location("hash", { timeout: 60000 }).should("not.include", "tc=mine");
    cy.get("[data-test-rankings-views-current]").should("have.text", "Views");
    cy.get("[data-test-rankings-views]").click();
    cy.get('[data-test-rankings-view="Cartethyia at mine"]').click();
    cy.location("hash", { timeout: 60000 }).should("include", "tc=mine").and("include", "own=0").and("include", "m=Cartethyia");
    cy.get("[data-test-rankings-views-current]").should("have.text", "Cartethyia at mine");
    cy.get("[data-test-rankings-views]").click();
    cy.get("[data-test-rankings-view-forget]").click();
    cy.get("[data-test-rankings-view]").should("not.exist");
    cy.window().should((win) => expect(win.localStorage.getItem("wtplus:rankings:views")).to.eq("[]"));
  });
});

describe("wuwa_calc rankings: one substat spread for every row (Wuthering Tools+)", () => {
  it("runs every row at High Invest, then at the account's own builds, from the bar", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings#m=Cartethyia");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get("[data-test-rankings-subs]").should("have.value", "");
    cy.get("[data-test-rankings-subs]").select("h");
    cy.location("hash", { timeout: 60000 }).should("include", "sb=h");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    // the rows are the same builds in the High Invest spread: the detail page names it
    cy.get(".skittle-root .trow:not(.thead):not(.tghost) .gotodetail[data-team]", { timeout: 60000 }).first().click();
    cy.get(".skittle-root #app", { timeout: 60000 }).should("contain.text", "High Invest").and("not.contain.text", "ChemX32");
    cy.get("#backLink").click();
    cy.location("hash", { timeout: 60000 }).should("not.match", TEAM_HASH).and("include", "sb=h");
    // the player's own builds: Cartethyia's equipped echoes, ChemX32 for a teammate without any
    cy.get("[data-test-rankings-subs]").select("m");
    cy.location("hash", { timeout: 60000 }).should("include", "sb=m");
    cy.get("[data-test-rankings-subs-hint]").should("contain.text", "1 resonator wears echoes");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root .trow:not(.thead):not(.tghost) .gotodetail[data-team]", { timeout: 60000 }).first().click();
    cy.location("hash", { timeout: 60000 }).should("match", /\.u[0-9a-z]+/);
    cy.get(".skittle-root #app", { timeout: 60000 }).should("contain.text", "My build").and("contain.text", "ChemX32");
    cy.get("#backLink").click();
    cy.get("[data-test-rankings-subs]").select("");
    cy.location("hash", { timeout: 60000 }).should("not.include", "sb=");
  });
});

describe("wuwa_calc rankings: Sync my teams (Wuthering Tools+)", () => {
  it("re-imports a saved wuwa_calc team at the account's state in place and reports no change for a fresh import", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings#tc=mine&r=Cartethyia");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    // import Cartethyia's one fieldable team from its detail page, at her own state
    cy.get(".skittle-root .trow:not(.thead):not(.tghost) .gotodetail[data-team]", { timeout: 60000 }).first().click();
    cy.get(".skittle-root #topbar [data-test-rankings-import-team]").should("exist").click({ force: true });
    cy.get(".skittle-root #topbar .wt-import[data-test-rankings-import-done]", { timeout: 60000 }).should("exist");
    // the import's success toast lives in a top-layer dialog (ToastContainer) that covers the Back link and, on
    // CI's viewport, the account bar's Sync button too — cy.click() refuses a covered element. It dismisses
    // itself after 4 s (useToast DEFAULT_DURATION); wait it out rather than click through it
    cy.get(".toast .alert-success", { timeout: 15000 }).should("not.exist");
    cy.get("#backLink").click();
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    // the sync asks first: Cancel writes nothing
    cy.get("[data-test-rankings-sync]").click();
    cy.get(".confirm-dialog .modal-box").should("contain.text", "Bring 1 team up to date").and("contain.text", "undo");
    cy.get(".confirm-dialog .modal-action .btn").not(".btn-primary").click();
    // Ryan's dialog cancels a question asked while the last one is still closing: wait until it is shut
    cy.get(".confirm-dialog").should("not.have.attr", "open");
    cy.get(".confirm-dialog .modal-box").should("not.exist");
    cy.get("[data-test-rankings-sync-report]").should("not.exist");
    // the sync re-imports it at the same state: same actions, so "unchanged"; the team count does not grow
    cy.get("[data-test-rankings-sync]").click();
    cy.get(".confirm-dialog .modal-action .btn-primary").should("contain.text", "Sync 1 team").click();
    cy.get("[data-test-rankings-sync-report]", { timeout: 180000 }).should("exist");
    cy.get("[data-test-rankings-sync-summary]", { timeout: 180000 }).should("contain.text", "1 unchanged");
    // a one-line summary; the per-team lines are behind Show details, the name read as a title + chips
    cy.get("[data-test-rankings-sync-list]").should("not.be.visible");
    cy.get("[data-test-rankings-sync-details]").click();
    cy.get("[data-test-rankings-sync-team][data-test-rankings-sync-status='unchanged']").should("have.length", 1).and("be.visible").and("contain.text", "Cartethyia");
    // nothing moved, so there is nothing to undo
    cy.get("[data-test-rankings-sync-undo]").should("not.exist");
    cy.window().should((win) => {
      const store = JSON.parse(win.localStorage.getItem("teamRotations") ?? "{}") as { teams?: Array<{ name: string; actions: unknown[] }> };
      expect(store.teams ?? []).to.have.length(1);
      expect(store.teams![0].actions.length).to.be.greaterThan(5);
    });
    cy.get("[data-test-rankings-sync-close]").click();
    cy.get("[data-test-rankings-sync-report]").should("not.exist");
    type Loop = { description?: string; duration?: number | null };
    const loopOf = (win: Window): Loop | undefined =>
      (JSON.parse(win.localStorage.getItem("character") ?? "{}") as { characters?: Record<string, { rotations?: Loop[] }> }).characters?.Cartethyia?.rotations?.find((r) => String(r.description ?? "").startsWith("Steady-state loop from the Team Rankings page"));
    // a sync that rewrites no team but fills a member loop's rotation time keeps the Undo its confirm promised
    cy.window().then((win) => {
      const chars = JSON.parse(win.localStorage.getItem("character") ?? "{}") as { characters: Record<string, { rotations?: Loop[] }> };
      const loop = chars.characters.Cartethyia?.rotations?.find((r) => String(r.description ?? "").startsWith("Steady-state loop from the Team Rankings page"));
      expect(loop, "the import saved Cartethyia's member loop").to.not.eq(undefined);
      expect(Number(loop!.duration), "a fresh import carries the loop's time").to.be.greaterThan(0);
      loop!.duration = null;
      win.localStorage.setItem("character", JSON.stringify(chars));
    });
    cy.reload();
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get("[data-test-rankings-sync]").click();
    cy.get(".confirm-dialog .modal-action .btn-primary").click();
    cy.get("[data-test-rankings-sync-summary]", { timeout: 180000 }).should("contain.text", "1 unchanged");
    // the line about the loops waits behind Show details; the summary names what was added
    cy.get("[data-test-rankings-sync-summary]").should("contain.text", "1 rotation time added");
    cy.get("[data-test-rankings-sync-loop-times]").should("not.be.visible").and("contain.text", "Rotation time added to 1 saved member loop");
    cy.get("[data-test-rankings-sync-details]").click();
    cy.get("[data-test-rankings-sync-loop-times]").should("be.visible");
    cy.window().should((win) => expect(Number(loopOf(win)?.duration), "the sync filled the loop").to.be.greaterThan(0));
    cy.get("[data-test-rankings-sync-undo]").click();
    cy.get(".confirm-dialog .modal-box").should("contain.text", "Take the 1 rotation time").and("contain.text", "rewrote no team");
    cy.get(".confirm-dialog .modal-action .btn-primary").should("contain.text", "Take out").click();
    cy.get("[data-test-rankings-sync-summary]").should("contain.text", "Undone: 1 rotation time taken out").and("not.contain.text", "team");
    cy.window().should((win) => expect(loopOf(win)?.duration ?? null, "Undo took the filled rotation time back out").to.eq(null));
    cy.get("[data-test-rankings-sync-close]").click();
    cy.get("[data-test-rankings-sync-report]").should("not.exist");
    // a team that drifted from its loop is rewritten, and Undo puts it back as it was; Cartethyia's member loop, saved
    // as if before loops carried a rotation time, gets the synced team's seconds and loses them again on Undo
    // (rankings/rotationDurations.ts)
    cy.window().then((win) => {
      const store = JSON.parse(win.localStorage.getItem("teamRotations") ?? "{}") as { teams: Array<{ actions: unknown[] }> };
      store.teams[0]!.actions = store.teams[0]!.actions.slice(0, 3);
      win.localStorage.setItem("teamRotations", JSON.stringify(store));
    });
    cy.reload();
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get("[data-test-rankings-sync]").click();
    // its actions are not the ones it was read with: the player's edit, so it stands unticked and is rewritten only when
    // the player ticks it (batch 36)
    cy.get("[data-test-sync-question-edited]").should("have.length", 1).and("contain.text", "Edited by you");
    cy.get(".confirm-dialog .modal-action .btn-primary").should("be.disabled");
    cy.get("[data-test-sync-question-team] input").should("not.be.checked").check();
    cy.get(".confirm-dialog .modal-box").should("contain.text", "Changes you made to its actions");
    cy.get(".confirm-dialog .modal-action .btn-primary").should("contain.text", "Sync 1 team").click();
    cy.get("[data-test-rankings-sync-summary]", { timeout: 180000 }).should("contain.text", "1 updated");
    cy.get("[data-test-rankings-sync-loop-times]").should("contain.text", "Rotation time added to 1 saved member loop");
    cy.window().should((win) => {
      const store = JSON.parse(win.localStorage.getItem("teamRotations") ?? "{}") as { teams: Array<{ actions: unknown[]; duration?: number }> };
      expect(store.teams[0]!.actions.length).to.be.greaterThan(5);
      expect(win.localStorage.getItem("wtplus:rankings:sync:undo:v1"), "undo kept").to.not.eq(null);
      expect(loopOf(win)?.duration, "the member loop has the team's rotation time").to.eq(store.teams[0]!.duration);
    });
    // a second sync that changes nothing keeps that Undo: it re-imports the team with fresh action ids and fills no
    // loop, and the Undo still puts the team back and takes the first sync's time out (2026-11-08 hunt M3)
    cy.get("[data-test-rankings-sync-close]").click();
    cy.get("[data-test-rankings-sync]").click();
    cy.get(".confirm-dialog .modal-action .btn-primary").click();
    cy.get("[data-test-rankings-sync-summary]", { timeout: 180000 }).should("contain.text", "1 unchanged");
    cy.get("[data-test-rankings-sync-undo]").should("exist");
    cy.window().should((win) => {
      expect(win.localStorage.getItem("wtplus:rankings:sync:undo:v1"), "the first sync's undo kept").to.not.eq(null);
      expect(win.localStorage.getItem("wtplus:rankings:sync:durations:v1"), "with its loop time").to.not.eq(null);
    });
    // Undo asks first too (/build-team's pattern): Cancel keeps the synced team and the undo
    cy.get("[data-test-rankings-sync-undo]").click();
    cy.get(".confirm-dialog .modal-box").should("contain.text", "Undo the last sync").and("contain.text", "Put 1 team back");
    cy.get(".confirm-dialog .modal-action .btn").not(".btn-primary").click();
    cy.window().should((win) => {
      const store = JSON.parse(win.localStorage.getItem("teamRotations") ?? "{}") as { teams: Array<{ actions: unknown[] }> };
      expect(store.teams[0]!.actions.length).to.be.greaterThan(5);
      expect(win.localStorage.getItem("wtplus:rankings:sync:undo:v1"), "undo still kept").to.not.eq(null);
    });
    cy.get("[data-test-rankings-sync-undo]").click();
    cy.get(".confirm-dialog .modal-action .btn-primary").should("contain.text", "Put it back").click();
    cy.get("[data-test-rankings-sync-summary]").should("contain.text", "Undone: 1 team put back · 1 rotation time taken out");
    cy.window().should((win) => {
      const store = JSON.parse(win.localStorage.getItem("teamRotations") ?? "{}") as { teams: Array<{ actions: unknown[] }> };
      expect(store.teams).to.have.length(1);
      expect(store.teams[0]!.actions).to.have.length(3);
      expect(win.localStorage.getItem("wtplus:rankings:sync:undo:v1"), "undo used up").to.eq(null);
      expect(loopOf(win)?.duration ?? null, "Undo took the filled rotation time back out").to.eq(null);
    });
  });
});

// Wuthering Tools+ (2026-10-12): one state control (Riley's tiers in the bar), Main DPS / With / Without
// chips over his r= / x= hash, the Compare column as % of the top row, the compact bar on a phone.
describe("wuwa_calc rankings: the account bar's tier, chips and Compare column (Wuthering Tools+)", () => {
  const rows = ".skittle-root .tgrid .trow:not(.thead):not(.tghost)";

  it("sets Riley's tier from the bar, with his own Team Cost box hidden", () => {
    cy.visit("/rankings#m=Cartethyia");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(rows, { timeout: 60000 }).should("have.length.greaterThan", 0);
    // since his 87afee7 the Team Cost select is a row of his Settings box: the box stays (DPR / DPS, Matrix), its Cost row goes
    cy.get(".skittle-root .tcopt.settings").should("be.visible");
    cy.get(".skittle-root .tcopt.settings .setrow:has(#cost)").should("not.be.visible");
    cy.get(".skittle-root .tcopt.note[data-note='readme']").should("not.be.visible");
    cy.get("[data-test-rankings-tier]").should("have.value", "").select("s6r5");
    cy.location("hash", { timeout: 60000 }).should("include", "tc=s6r5").and("include", "m=Cartethyia");
    cy.get(".skittle-root #cost", { timeout: 60000 }).should("have.value", "s6r5");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root .tgrid", { timeout: 180000 }).should("contain.text", "Cartethyia S6R5");
    // My account and back: Riley's tiers returns to the tier last picked
    cy.get("[data-test-rankings-mine]").click();
    cy.location("hash", { timeout: 60000 }).should("include", "tc=mine");
    cy.get("[data-test-rankings-tier]").should("not.exist");
    cy.get("[data-test-rankings-riley]").click();
    cy.location("hash", { timeout: 60000 }).should("include", "tc=s6r5");
    // the neutral "Beta · how to read" chip replaces his README box
    cy.get("[data-test-rankings-beta]").click();
    cy.get("[data-test-rankings-howto]").should("be.visible").and("contain.text", "% of top").and("contain.text", "Riley31415");
  });

  // batch 36: the tier was remembered and the substats were not, so every visit began on somebody else's echoes
  it("opens My account on the player's own echoes, and on the substats last picked after that", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings");
    cy.location("hash", { timeout: 60000 }).should("include", "tc=mine").and("include", "sb=m");
    cy.get("[data-test-rankings-basis]").should("contain.text", "with your own substats on the best set");
    cy.get(rows, { timeout: 180000 }).should("have.length.greaterThan", 0);
    // Riley's tiers are everyone on the same substats, and My account comes back as it was
    cy.get("[data-test-rankings-riley]").click();
    cy.location("hash").should("not.include", "sb=");
    cy.get("[data-test-rankings-mine]").click();
    cy.location("hash").should("include", "tc=mine").and("include", "sb=m");
    // the standard substats, once picked, stay picked: at a reload, at the next visit and from the app's own links
    cy.get("[data-test-rankings-subs]").select("");
    cy.location("hash").should("include", "tc=mine").and("not.include", "sb=");
    cy.reload();
    cy.get("[data-test-rankings-subs]", { timeout: 60000 }).should("have.value", "");
    cy.visit("/account");
    cy.visit("/rankings");
    cy.location("hash", { timeout: 60000 }).should("include", "tc=mine").and("not.include", "sb=");
    cy.get("[data-test-rankings-subs]").should("have.value", "");
  });

  // batch 31: a plain /rankings while the page was open read as Riley's S0R1, and the player's own list was gone
  it("stays on My account when Team rankings is pressed again, its grey first screen gone once the teams are there", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings");
    cy.location("hash", { timeout: 60000 }).should("include", "tc=mine");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get("[data-test-rankings-first]").should("not.be.visible");
    cy.window().then((win) => {
      const at = win.history.state.position as number;
      cy.get("[data-test-nav-rankings]").click();
      cy.get('[data-test-nav-plus-page="/rankings"]').click();
      cy.window().should((w) => expect(w.history.state?.position).to.be.greaterThan(at));
      cy.location("hash", { timeout: 60000 }).should("include", "tc=mine");
      cy.get("[data-test-rankings-mine]").should("have.attr", "aria-checked", "true");
      // and Back is the page as it was, not Riley's tier either: every address here reads tc=mine, so the test looks at
      // where the browser stands
      cy.go("back");
      cy.window().should((w) => expect(w.history.state?.position).to.eq(at));
    });
    cy.location("hash").should("include", "tc=mine");
    cy.get("[data-test-rankings-mine]").should("have.attr", "aria-checked", "true");
    cy.get(rows, { timeout: 60000 }).should("have.length.greaterThan", 3);
    // Leave through the menu. After a Back between two entries of one address with a hash, Cypress (15.21.1,
    // `historyNavigationTriggeredHashChange`) takes no page load for one until the address changes: the run stood still
    // for good before its next test (2026-12-21)
    cy.get("[data-test-nav-rankings]").click();
    cy.get('[data-test-nav-plus-page="/today"]').click();
    cy.location("pathname", { timeout: 30000 }).should("eq", "/today");
  });

  // the fork's own Team Cost (vendor/wuwa_calc s6r5mdps_s2r1, 2026-12-04): his two halves read together, shipped solved
  it("offers S6R5 DPS · S2R1 supports, read from its shipped solves like his tiers", () => {
    cy.intercept("GET", "**/dist/solves/s6r5mdps_s2r1.json").as("shipped");
    cy.visit("/rankings");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get("[data-test-rankings-tier] option[value='s6r5ms2']").should("have.text", "S6R5 DPS · S2R1 supports");
    cy.get("[data-test-rankings-tier]").select("s6r5ms2");
    cy.location("hash", { timeout: 60000 }).should("include", "tc=s6r5ms2");
    cy.get(".skittle-root #cost", { timeout: 60000 }).should("have.value", "s6r5mdps_s2r1");
    cy.wait("@shipped", { timeout: 60000 }).its("response.statusCode").should("eq", 200);
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    // the main DPS at S6R5, a limited teammate at S2R1
    cy.get(rows, { timeout: 60000 }).first().should("contain.text", "S6R5").and("contain.text", "S2R1");
  });

  it("reads the Compare column as each team's share of the top row, or of a pinned row", () => {
    cy.visit("/rankings#m=Cartethyia");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root .trow.thead .c.huehead", { timeout: 60000 }).should("have.text", "% of top");
    cy.get(`${rows} .c.baseline`).first().should("have.text", "100.0%").and("have.class", "wt-pct");
    cy.get(`${rows} .c.baseline`).then(($cells) => {
      const shares = [...$cells].map((c) => parseFloat((c.textContent ?? "").replace(/,/g, "")));
      expect(shares.every((v) => v > 0 && v <= 100)).to.eq(true);
      // the column runs down with the table (Team Avg DPR, best first)
      expect(shares[shares.length - 1]).to.be.lessThan(shares[0]!);
    });
    // pinning the last row measures every team against it; clicking it again goes back to the top row
    // Cartethyia's 19 teams at S0R1 run past the window (14 on his f63d70a): the last one is brought into view first
    cy.get(`${rows} .c.baseline`).last().then(($c) => $c[0]!.scrollIntoView({ block: "center" })); // not under his sticky heading
    cy.get(`${rows} .c.baseline`).last().click({ scrollBehavior: false });
    cy.get(".skittle-root .trow.thead .c.huehead").should("have.text", "% of pinned");
    cy.get(`${rows} .c.baseline`).first().invoke("text").then((t) => expect(parseFloat(t.replace(/,/g, ""))).to.be.greaterThan(100));
    // since his 4745416 a second quick click on the one cell already picked shuts the pick (tableblock.ts `again`) and
    // swallows the click: on his own page too it takes one more click to unpin
    cy.get(`${rows}.isbaseline .c.baseline`).should("have.text", "100.0%").click({ scrollBehavior: false });
    cy.get(".skittle-root .trow.thead .c.huehead").should("have.text", "% of pinned");
    cy.get(`${rows}.isbaseline .c.baseline`).click({ scrollBehavior: false });
    cy.get(".skittle-root .trow.thead .c.huehead").should("have.text", "% of top");
  });

  it("filters by Main DPS / With / Without chips written to Riley's r= / x= hash, the account's resonators first", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    // an account that is set up opens on My account (tierMemory.ts); this test reads Riley's default tier
    cy.window().then((win) => win.localStorage.setItem("wtplus:rankings:tier:v1", ""));
    cy.visit("/rankings");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(rows, { timeout: 60000 }).should("have.length.greaterThan", 10);
    // Main DPS: the picker lists the account's resonators ahead of the ones it lacks (Cartethyia is set up, S2)
    cy.get("[data-test-rankings-chip-add='main']").click();
    cy.get("[data-test-rankings-pop='pick-main'] [data-test-rankings-chip-option]").then(($opts) => {
      const names = [...$opts].map((o) => o.getAttribute("data-test-rankings-chip-option"));
      expect(names.indexOf("Cartethyia")).to.be.greaterThan(-1);
      // Phrolova leads teams and is not on this account
      expect(names.indexOf("Cartethyia")).to.be.lessThan(names.indexOf("Phrolova"));
    });
    cy.get("[data-test-rankings-chip-option='Cartethyia']").should("contain.text", "S2");
    cy.get("[data-test-rankings-chip-search]").type("carte");
    cy.get("[data-test-rankings-chip-option]").should("have.length", 1);
    cy.get("[data-test-rankings-chip-option='Cartethyia']").click();
    cy.location("hash", { timeout: 60000 }).should("include", "m=Cartethyia");
    cy.get("[data-test-rankings-chip-group='main'] [data-test-rankings-chip='Cartethyia']").should("exist");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    // retried until his redraw lands: every row fields her
    cy.get(rows, { timeout: 60000 }).should(($rows) => {
      expect($rows.length).to.be.greaterThan(0);
      expect([...$rows].every((r) => (r.textContent ?? "").includes("Cartethyia")), "every row fields Cartethyia").to.eq(true);
    });
    // Without: hides every team fielding Ciaccona (xm= and xr=, Riley's 87afee7 roles; his settle drops xm= for a
    // resonator who leads no team, so a support's Without reads xr= alone); his own resonator bubbles stay hidden behind the bar's
    cy.get("body").type("{esc}");
    cy.get("[data-test-rankings-chip-add='without']").click();
    cy.get("[data-test-rankings-chip-search]").type("Ciaccona");
    cy.get("[data-test-rankings-chip-option='Ciaccona']").click();
    cy.location("hash", { timeout: 60000 }).should("include", "xr=Ciaccona").and("include", "m=Cartethyia");
    cy.get("[data-test-rankings-chip-group='without'] [data-test-rankings-chip='Ciaccona']").should("exist");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(rows, { timeout: 60000 }).should(($rows) => {
      expect($rows.length).to.be.greaterThan(0);
      expect([...$rows].some((r) => (r.textContent ?? "").includes("Ciaccona")), "no row fields Ciaccona").to.eq(false);
    });
    // his bubble names the build since c37c7f4 ("Ciaccona R1")
    cy.get(".skittle-root .tcchips .rchip[data-resonator^='Ciaccona']").should("not.be.visible");
    // a chip comes off on a click; Clear takes the rest
    cy.get("[data-test-rankings-chip='Ciaccona']").click();
    cy.location("hash", { timeout: 60000 }).should("not.include", "x=").and("include", "m=Cartethyia");
    cy.get("[data-test-rankings-chip-add='with']").click();
    cy.get("[data-test-rankings-chip-search]").type("Sanhua");
    cy.get("[data-test-rankings-chip-option='Sanhua']").click();
    cy.get("[data-test-rankings-chip-group='with'] [data-test-rankings-chip='Sanhua']").should("exist");
    // the page writes the cost's build of each name since c37c7f4 ("CartethyiaR1")
    cy.location("hash", { timeout: 60000 }).should("match", /m=Cartethyia[^,&]*(&|$)/).and("match", /(^#|&)r=Sanhua/);
    cy.get("[data-test-rankings-chips-clear]").click();
    cy.location("hash", { timeout: 60000 }).should("not.include", "r=").and("not.include", "m=");
    cy.get("[data-test-rankings-chip]").should("not.exist");
  });

  it("folds into two rows on a phone at 130 % text: summary and Teams I can field in a popover, views in one menu", () => {
    cy.viewport(412, 915);
    cy.visit("/rankings#tc=mine&r=Cartethyia&x=Ciaccona", {
      onBeforeLoad(win) {
        win.document.documentElement.style.fontSize = "130%";
      },
    });
    cy.document().then((doc) => {
      const style = doc.createElement("style");
      style.textContent = "html { font-size: 130% !important; }";
      doc.head.appendChild(style);
    });
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get("[data-test-rankings-account-bar]").should(($bar) => {
      // two rows at 130 %, every control a 40 px tap target: the state control and the menu, then Search and the chips
      expect($bar[0]!.getBoundingClientRect().height).to.be.lessThan(112);
      // layout px (offsetHeight): classic's page-enter scale never finishes in headless Electron, so boxes read 95 %
      for (const el of [...$bar[0]!.querySelectorAll<HTMLElement>("button, select")].filter((e) => e.offsetParent)) {
        expect(el.offsetHeight, `${el.textContent?.trim() || el.getAttribute("aria-label")} tap target`).to.be.at.least(40);
      }
    });
    cy.get("[data-test-rankings-account-summary]").should("not.exist");
    cy.get("[data-test-rankings-chip-summary='main']").should("have.text", "Cartethyia");
    cy.get("[data-test-rankings-chip-summary='without']").should("have.text", "Ciaccona");
    cy.get("[data-test-rankings-info]").click();
    cy.get("[data-test-rankings-account-summary]").should("be.visible").and("contain.text", "set up");
    cy.get("[data-test-rankings-owned-only]").should("be.visible").and("be.checked");
    cy.get("[data-test-rankings-menu]").click();
    cy.get("[data-test-rankings-account-summary]").should("not.exist");
    cy.get("[data-test-rankings-subs]").should("be.visible");
    cy.get("[data-test-rankings-views]").click();
    cy.get("[data-test-rankings-view-new]").should("be.visible");
    cy.document().then((doc) => {
      expect(doc.documentElement.scrollWidth, "no sideways scroll").to.be.at.most(doc.documentElement.clientWidth);
    });
  });
});

// Wuthering Tools+ (2026-10-12, Stage 2): a phone reads Riley's rows as cards (RankingsCards.vue over his model's
// visibleRows, in his table's order); the rotation detail carries a member strip (RankingsMemberStrip.vue).
describe("wuwa_calc rankings: phone cards and the detail's member strip (Wuthering Tools+)", () => {
  const cards = "[data-test-rankings-card]";
  const figureOf = (el: Element): number => parseFloat((el.querySelector("[data-test-rankings-card-figure]")?.firstChild?.textContent ?? "").replace(/,/g, ""));

  it("lists his rows as cards on a phone, 50 at a time, and a tap opens the team's rotation with the member strip", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.viewport(412, 915);
    cy.visit("/rankings", {
      onBeforeLoad(win) {
        win.document.documentElement.style.fontSize = "130%";
        // Riley's default tier (an account that is set up opens on My account, tierMemory.ts)
        win.localStorage.setItem("wtplus:rankings:tier:v1", "");
      },
    });
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(cards, { timeout: 60000 }).should("have.length", 50);
    // his grid is hidden behind the cards; the list heads itself with its count and DPR / DPS
    cy.get(".skittle-root").should("have.class", "wt-cards");
    cy.get(".skittle-root .tcwrap").should("not.be.visible");
    cy.get("[data-test-rankings-cards-count]").invoke("text").should("match", /^\d[\d,]* teams$/);
    cy.get("[data-test-rankings-card-share]").first().should("have.text", "100.0%");
    cy.get(cards).should(($cards) => {
      const figures = [...$cards].map(figureOf);
      // one row per team (no compare open): best first, as his table
      expect(figures.every((f, i) => i === 0 || f <= figures[i - 1]!), "figures run down").to.eq(true);
      // three portraits per card, whoever the team is built around first (his slots are support-first)
      for (const card of [...$cards]) {
        const members = [...card.querySelectorAll<HTMLElement>("[data-test-rankings-card-member]")];
        expect(members).to.have.length(3);
        if (members.some((m) => m.dataset.main === "1")) expect(members[0]!.dataset.main, card.getAttribute("data-team") ?? "").to.eq("1");
      }
    });
    // under one of Riley's tiers each member says where the account stands (this account owns only Cartethyia)
    cy.get("[data-test-rankings-card-own][data-kind='missing']").should("exist");
    cy.document().then((doc) => {
      expect(doc.documentElement.scrollWidth, "no sideways scroll").to.be.at.most(doc.documentElement.clientWidth);
    });
    // the next 50
    cy.get("[data-test-rankings-cards-more]").click();
    // at least the next 50 (the auto-load sentinel may bring another batch on a slower runner)
    cy.get(cards).should("have.length.at.least", 100);
    // DPS through his own switch: the figures become damage over each run's seconds
    cy.get(cards).first().then(($c) => {
      const dpr = figureOf($c[0]!);
      cy.get("[data-test-rankings-cards-mode='dps']").click();
      cy.get(".skittle-root .tgrid .c.dprhead").should("have.text", "Team DPS");
      cy.get(cards).first().should(($n) => expect(figureOf($n[0]!)).to.be.lessThan(dpr));
      cy.get("[data-test-rankings-cards-mode='dpr']").click();
      cy.get(".skittle-root .tgrid .c.dprhead").should("have.text", "Avg damage / rotation"); // plus words for his "Team Avg DPR"
    });
    // the Search & compare sheet still opens over the cards, from the bar's Search button
    cy.get("[data-test-rankings-search]").click();
    cy.get(".skittle-root .tcside #optionSearch").should("be.visible");
    cy.get("[data-test-rankings-filters-close]").click({ force: true });
    // a tap opens the team's rotation through the router, the member strip on top
    cy.get(cards).first().invoke("attr", "data-team").then((team) => {
      cy.get(cards).first().click();
      // his team page names the row by its team code (t=), so the team on screen is read off the Import box
      cy.location("hash", { timeout: 60000 }).should("match", TEAM_HASH);
      cy.get(".skittle-root #topbar .wt-import", { timeout: 60000 }).should("have.attr", "data-team", team);
    });
    cy.get(".skittle-root").should("have.class", "wt-detail");
    cy.get("[data-test-rankings-strip-member]", { timeout: 60000 }).should("have.length", 3).first().should("have.attr", "data-main", "1");
    cy.get("[data-test-rankings-strip-own]").should("have.length", 3);
    cy.get(".skittle-root #topbar [data-test-rankings-import-team]").should("be.visible");
    cy.get(".skittle-root #topbar [data-test-rankings-import-team] .wt-import__short").should("be.visible").and("have.text", "Import team");
    cy.get(".skittle-root #topbar [data-test-rankings-import-team] .wt-import__long").should("not.be.visible");
    // Build from my echoes stands on Back's line since batch 36 (its picture alone did not say what it was); Rotation,
    // "+ rotations" and Import share the next one, all four whole on the screen, and the strip under them
    cy.get("#backLink").then(($back) => {
      const back = $back[0]!.getBoundingClientRect();
      cy.get(".skittle-root #topbar .wt-import").should(($box) => {
        const box = $box[0]!;
        const controls = [...box.children].map((c) => c.getBoundingClientRect()).filter((r) => r.width > 0);
        expect(controls, "Rotation, + rotations, Import, Build from my echoes").to.have.length(4);
        const mid = (r: DOMRect) => (r.top + r.bottom) / 2;
        const build = box.querySelector("[data-test-rankings-build-team]")!.getBoundingClientRect();
        const others = controls.filter((r) => r.top !== build.top || r.left !== build.left);
        expect(others, "Rotation, + rotations, Import").to.have.length(3);
        for (const r of others) expect(Math.abs(mid(r) - mid(others[0]!)), "the import controls on one line").to.be.lessThan(16);
        expect(Math.abs(mid(build) - mid(back)), "Build from my echoes on Back's line").to.be.lessThan(16);
        expect(build.left, "clear of Back").to.be.at.least(back.right);
        for (const r of others) expect(r.top, "under Back").to.be.at.least(back.bottom - 1);
        for (const r of controls) {
          expect(r.left, "whole on the screen").to.be.at.least(0);
          expect(r.right, "whole on the screen").to.be.at.most(box.ownerDocument.documentElement.clientWidth);
        }
      });
      cy.get("[data-test-rankings-strip]").should(($s) => {
        const top = $s[0]!.getBoundingClientRect().top;
        expect(top).to.be.greaterThan(back.bottom);
        expect(top, "the strip under the import controls").to.be.at.least($s[0]!.ownerDocument.querySelector(".skittle-root #topbar [data-test-rankings-import-team]")!.getBoundingClientRect().bottom - 1);
      });
    });
    cy.document().then((doc) => {
      expect(doc.documentElement.scrollWidth, "no sideways scroll on the detail").to.be.at.most(doc.documentElement.clientWidth);
    });
    // and Back lands on the cards again
    cy.get("#backLink").click();
    cy.location("hash").should("not.match", TEAM_HASH);
    cy.get(cards, { timeout: 60000 }).should("have.length.greaterThan", 0);
    cy.get("[data-test-rankings-strip]").should("not.exist");
  });

  it("lists the rows the player pinned first on the cards, as his grid does", () => {
    cy.visit("/rankings");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    const rows = ".skittle-root .tgrid .trow[data-team]:not(.thead):not(.tghost)";
    cy.get(rows, { timeout: 60000 }).should("have.length.greaterThan", 10);
    cy.get(rows).eq(6).invoke("attr", "data-team").then((team) => {
      cy.get(rows).eq(6).find(".c.pin").click({ scrollBehavior: false });
      cy.location("hash", { timeout: 60000 }).should("include", "pin=");
      // his grid lists it first; the same link on a phone lists that card first too, marked as pinned
      // (reloaded at the phone's size: headless Electron never reports a media-query change after cy.viewport)
      cy.get(rows, { timeout: 60000 }).first().should("have.attr", "data-team", team);
      cy.viewport(412, 915);
      cy.reload();
      cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
      cy.location("hash").should("include", "pin=");
      cy.get(cards, { timeout: 60000 }).first().should("have.attr", "data-team", team).find("[data-test-rankings-card-pinned]").should("exist");
      cy.get(cards).eq(1).find("[data-test-rankings-card-pinned]").should("not.exist");
    });
  });

  it("says why the table is empty on a desktop: nothing set up at My account, or no match", () => {
    // no account imported: My account with Teams I can field lists nothing that needs a limited resonator. Since Riley
    // added Baizhi (a 4★, Nov 2026) three all-4★ / Rover teams are fieldable by everyone, so the filter asks for Phrolova
    cy.visit("/rankings#tc=mine&r=Phrolova");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get("[data-test-rankings-cards-empty]", { timeout: 60000 }).should("be.visible").and("contain.text", "No team you can field yet");
    cy.get("[data-test-rankings-cards-setup]").should("have.attr", "href", "/");
    cy.get(cards).should("not.exist");
    cy.get(".skittle-root .tcwrap").should("be.visible");
    // Riley's tiers list every team again, and the note goes
    cy.get("[data-test-rankings-riley]").click();
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root .trow:not(.thead) .gotodetail[data-team]", { timeout: 60000 }).should("have.length.greaterThan", 10);
    cy.get("[data-test-rankings-cards-empty]").should("not.exist");
  });

  it("keeps Riley's grid on a desktop, and reads the account in the detail's member strip", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings#tc=mine&m=Cartethyia");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root .tcwrap").should("be.visible");
    cy.get(cards).should("not.exist");
    cy.get(".skittle-root .trow:not(.thead) .gotodetail[data-team]", { timeout: 60000 }).first().click();
    cy.location("hash", { timeout: 60000 }).should("match", TEAM_HASH);
    // My account: Cartethyia runs the account's own S2 on Defier's Thorn, with five echoes on her build
    cy.get("[data-test-rankings-strip-member][data-name='Cartethyia']", { timeout: 60000 })
      .should("have.attr", "data-own", "same")
      .and("have.attr", "data-build", "full")
      .within(() => {
        cy.get("[data-test-rankings-strip-own]").should("have.text", "Own S2R1");
        cy.get("[data-test-rankings-strip-build]").should("contain.text", "build");
        cy.get("[data-test-rankings-strip-weapon-name]").should("contain.text", "Defier");
      });
    // Teams I can field: her teammates are 4★ / Rover forms the account never set up, counted at S6 (his rule), no build to show
    cy.get("[data-test-rankings-strip-member]:not([data-name='Cartethyia'])").should(($m) => {
      expect($m).to.have.length(2);
      for (const m of [...$m]) {
        const own = m.getAttribute("data-own");
        expect(["assumed", "same"], `${m.getAttribute("data-name")}: ${own}`).to.include(own);
        if (own !== "assumed") continue;
        expect(m.querySelector("[data-test-rankings-strip-own]")?.textContent).to.eq("4★ · S6");
        expect(m.querySelector("[data-test-rankings-strip-build]")).to.eq(null);
      }
      expect([...$m].some((m) => m.getAttribute("data-own") === "assumed"), "a free teammate counted at S6").to.eq(true);
    });
    cy.get("#backLink").click();
    // at Riley's S6R5 the same resonator is a step above the account
    cy.get("[data-test-rankings-riley]").click();
    cy.get("[data-test-rankings-tier]").select("s6r5");
    cy.location("hash", { timeout: 60000 }).should("include", "tc=s6r5");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root .tgrid", { timeout: 180000 }).should("contain.text", "Cartethyia S6R5");
    cy.get(".skittle-root .trow:not(.thead) .gotodetail[data-team]", { timeout: 60000 }).first().click();
    cy.get("[data-test-rankings-strip-member][data-name='Cartethyia']", { timeout: 60000 })
      .should("have.attr", "data-own", "below")
      .within(() => {
        cy.get("[data-test-rankings-strip-token]").should("have.text", "runs S6R5");
        cy.get("[data-test-rankings-strip-own]").should("contain.text", "Own S2R1");
      });
  });
});
