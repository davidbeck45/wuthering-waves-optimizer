// Wuthering Tools+ — /endgame, the ToA clear check (src/sim/endgame/), in the v3 UI: the season's floor cards, the
// account's teams timed by Riley's engine in the real worker, a crest badge, the 12-stage plan, a logged clear; the
// empty state without an account, the newest season with the floor HP its file ships, the same season before its
// floor HP is published, and the stale-season banner once the newest shipped season has ended.
import { configOptimizer } from "./calculator/data/Cartethyia/data";
import { CHECK_AGAIN } from "../../src/sim/display/terms";

const v3 = (withAccount: boolean) => ({
  onBeforeLoad(win: Window) {
    for (const k of ["wtplus:endgame:check", "wtplus:endgame:clears", "wtplus:endgame:prefs"]) win.localStorage.removeItem(k);
    if (withAccount) {
      win.localStorage.setItem("character", configOptimizer.data.character);
      win.localStorage.setItem("inventory", configOptimizer.data.inventory as string);
    }
    win.localStorage.setItem("wtplus:endgame:prefs", JSON.stringify({ v: 1, region: "asia", usePace: false }));
    const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
    settings.config = { ...settings.config, useClassicUi: false };
    win.localStorage.setItem("settings", JSON.stringify(settings));
  },
});

type SeasonFile = { towers: Array<{ floors: Array<Record<string, unknown> & { enemies: Array<Record<string, unknown>> }> }> };

/** Hands the page Season 42's file as the generator writes a season the HP sheet has no block for yet: no HP on any
 *  floor or enemy, each enemy listed once. Season 42 shipped that way from 2026-11-09 until its HP was synced on
 *  11-16, and the next season may; the shipped file has its HP now, so a test of that state takes it out again on the
 *  way to the page. Under the dev server (which CI runs too) a season file reaches the page as a module of its own. */
const seasonBeforeItsHp = (file = "s42.json"): void => {
  cy.readFile(`src/sim/endgame/data/toa/${file}`).then((season: SeasonFile) => {
    for (const floor of season.towers.flatMap((t) => t.floors)) {
      Object.assign(floor, { hp: null, hpRaw: null, hpType: null });
      for (const enemy of floor.enemies) Object.assign(enemy, { hp: null, count: 1 });
    }
    cy.intercept("GET", `**/src/sim/endgame/data/toa/${file}*`, { headers: { "content-type": "text/javascript" }, body: `export default ${JSON.stringify(season)};` }).as("seasonBeforeItsHp");
  });
};

describe("ToA clear check (/endgame)", () => {
  beforeEach(() => {
    cy.viewport(1440, 900);
  });

  it("times the account's team on every floor, plans all 12 stages and keeps a logged clear", () => {
    // the season ships dated: pin the clock inside Season 41 (Date only — the worker's timers run free)
    cy.clock(Date.UTC(2026, 9, 26, 12), ["Date"]);
    cy.visit("/endgame", v3(true));
    cy.title().should("eq", "Tower of Adversity — Wuthering Waves Calculator & Optimizer");
    cy.get("[data-test-toa-season-badge]").should("contain.text", "Season 41");
    cy.get("[data-test-toa-countdown]").should("contain.text", "d");
    // the plan is what an account opens on (batch 31); the floors are the second part
    cy.get('[data-test-toa-tab="plan"]').should("have.attr", "aria-checked", "true");
    cy.get('[data-test-toa-tab="floors"]', { timeout: 30000 }).click();
    for (const id of ["hazard-1", "hazard-2", "hazard-3", "hazard-4", "resonant-4", "echoing-4"]) cy.get(`[data-test-toa-floor="${id}"]`).should("be.visible");
    cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-hp]').should("contain.text", "5.51M");
    cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-vigor]').should("contain.text", "5 Vigor");
    cy.get('[data-test-toa-floor="hazard-2"] [data-test-toa-estimate]').should("be.visible");
    cy.get('[data-test-toa-floor="resonant-4"] [data-test-toa-effect="none"]').should("exist");
    cy.get('[data-test-toa-floor="hazard-3"] [data-test-toa-effect="exact"]').should("exist");
    // a chip opens its note under the chips (phones have no hover): what the engine does, and the game's wording
    cy.get('[data-test-toa-floor="hazard-3"] [data-test-toa-effect="approx"]').first().click();
    cy.get('[data-test-toa-floor="hazard-3"] [data-test-toa-effect-note]').should("contain.text", "Modelled (approximation)").and("contain.text", "In game:");
    cy.get('[data-test-toa-floor="hazard-3"] [data-test-toa-effect="approx"]').first().click();
    cy.get('[data-test-toa-floor="hazard-3"] [data-test-toa-effect-note]').should("not.exist");
    cy.get("[data-test-toa-credits]").should("contain.text", "Floor HP: ChemX32's DPR Calc sheet (data from Sleep)").and("not.contain.text", "encore");

    // the engine run: Aero Rover · Sanhua · Cartethyia is the one team this account fields
    cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-team]', { timeout: 120000 }).should("have.length.at.least", 1);
    cy.get("[data-test-toa-progress]").should("not.exist");
    cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-team]').first().as("row");
    // each team row links its rotation and its own row on Team rankings (matrix-endgame-09, Tower part)
    cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-team]').first().find("[data-test-toa-team-rotation]").should("have.attr", "href").and("match", /^\/rotation/);
    cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-team]').first().find("[data-test-toa-team-rankings]").should("have.attr", "href").and("contain", "/rankings#mx=true&tc=mine&sb=m&t=");
    cy.get("@row").find("[data-test-toa-kill]").invoke("text").should("match", /\d:\d\d|>5:00/);
    cy.get("@row").find("[data-test-toa-crests]").should("have.attr", "data-test-toa-crests").and("match", /^[0-3]$/);
    cy.get("@row").find("[data-test-toa-timebar]").should("be.visible");

    // the plan covers all 12 stages
    cy.get('[data-test-toa-tab="plan"]').click();
    cy.get("[data-test-toa-stage]").should("have.length", 12);
    cy.get("[data-test-toa-plan-crests]").invoke("text").then((t) => expect(Number(t)).to.be.within(1, 36));
    cy.get('[data-test-toa-plan-tower="hazard"] [data-test-toa-stage]').should("have.length", 4);
    // a planned team opens its own cue card
    cy.get("[data-test-toa-stage-cue]").should("have.length.at.least", 1).first().should("have.attr", "href").and("match", /^\/rotation/);
    cy.contains("[data-test-toa-plan] [data-test-fold] > summary", "Vigor left").click();
    cy.get("[data-test-toa-vigor-left]").should("be.visible");

    // a real clear, logged and kept
    cy.get('[data-test-toa-tab="calibrate"]').click();
    // the clock as the game counts it down: 3:20 left is 1:40 used
    cy.get('[data-test-toa-calibrate-reading="left"]').should("have.attr", "aria-checked", "true");
    cy.get("[data-test-toa-calibrate-team]").first().within(() => {
      cy.get("[data-test-toa-calibrate-time]").type("3:20");
      cy.get("[data-test-toa-calibrate-preview]").should("contain.text", "= 1:40 used");
    });
    // or as time used
    cy.get('[data-test-toa-calibrate-reading="used"]').click();
    cy.get("[data-test-toa-calibrate-team]").first().within(() => {
      cy.get("[data-test-toa-calibrate-time]").clear().type("2:30");
      cy.get("[data-test-toa-calibrate-preview]").should("contain.text", "= 2:30 used");
      cy.get("[data-test-toa-calibrate-save]").click();
      cy.get("[data-test-toa-calibrate-logged]").should("contain.text", "2:30");
    });
    cy.window().then((win) => {
      expect(Object.values(JSON.parse(win.localStorage.getItem("wtplus:endgame:clears") ?? "{}").clears ?? {})).to.have.length(1).and.to.satisfy((c: Array<{ seconds: number }>) => c[0]!.seconds === 150);
      expect(JSON.parse(win.localStorage.getItem("wtplus:endgame:prefs") ?? "{}").reading).to.eq("used");
    });
    cy.get('[data-test-toa-tab="floors"]').click();
    cy.get('[data-test-toa-floor="hazard-1"]').should("contain.text", "you:");
  });

  it("shows the floors without an account and asks for one", () => {
    cy.clock(Date.UTC(2026, 9, 26, 12), ["Date"]);
    cy.visit("/endgame", v3(false));
    cy.get("[data-test-toa-empty]").should("be.visible").and("contain.text", "Set up your resonators");
    cy.get("[data-test-toa-empty] [data-test-empty-way]").should("have.length", 3);
    cy.get('[data-test-toa-floor="hazard-4"]').should("be.visible").and("contain.text", "Crownless");
    cy.get("[data-test-toa-progress]").should("not.exist");
    // Plan and Calibrate have nothing to say without an account
    cy.get("[data-test-toa-tab]").should("not.exist");
  });

  it("times the teams of free 4★s and Rovers for an account with one 5★ and no team of its own", () => {
    // Riley's 211d7d0 lists teams with no 5★ at all (Buling · Yangyang · Havoc Rover, Baizhi · Sanhua · Havoc Rover…),
    // and his account rule owns every 4★ and Rover form at S6: an imported account always fields those. Until then
    // Aemeath alone fielded nothing and this test asserted "No fieldable team" and a Plan tab with no crest count.
    cy.clock(Date.UTC(2026, 9, 26, 12), ["Date"]);
    const alone = v3(true);
    cy.visit("/endgame", {
      onBeforeLoad(win: Window) {
        alone.onBeforeLoad(win);
        win.localStorage.setItem("character", JSON.stringify({ characters: { Aemeath: { weapon: "EverbrightPolestar" } }, activeCharacter: "Aemeath" }));
      },
    });
    cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-team]', { timeout: 120000 }).should("have.length.at.least", 1);
    cy.get("[data-test-toa-no-team]").should("not.exist");
    // free 4★s and Rovers field teams. On his 211d7d0 none of them held Aemeath; his c37c7f4 lists Aemeath · Buling +
    // Rover Electro, which this account fields (its one 5★ with two free members), so Aemeath may now be on the floor
    cy.get('[data-test-toa-floor="hazard-1"]').should("contain.text", "Rover").and("contain.text", "Buling");
    cy.get('[data-test-toa-tab="plan"]').invoke("text").should("match", /Plan\s*\d+★/);
    // nobody here wears an echo: the plan says whose times count a standard build (batch 36, newcomer-06)
    cy.get('[data-test-toa-tab="plan"]').click();
    cy.get("[data-test-toa-plan-stand-ins]").should("contain.text", "No echoes yet:").and("contain.text", "a standard build");
  });

  it("shows Season 42 from its first day with its own floor HP, times the team on every floor and plans all 12 stages", () => {
    // 2026-11-09 21:00 US Central: Season 42 began that morning. This one reads the shipped Season 42 file. The HP
    // sheet had no block for the season until a week in (synced 2026-11-16); until then this test asserted "HP not
    // published yet" on every card. That state is the next test's now, on the same file with its HP taken out.
    cy.clock(Date.UTC(2026, 10, 10, 3), ["Date"]);
    cy.visit("/endgame", v3(true));
    cy.get("[data-test-toa-season-badge]").should("contain.text", "Season 42");
    cy.get('[data-test-toa-tab="floors"]', { timeout: 30000 }).click();
    cy.get("[data-test-toa-countdown]").should("have.text", "26d 17h");
    cy.get("[data-test-toa-season]").should("contain.text", "Nov 9 – Dec 7, 4:00 AM server time");
    cy.get("[data-test-toa-stale]").should("not.exist");
    // the sheet's cycle 42 block, floor by floor (a group of identical enemies counts once where there are several)
    const HP: Record<string, string> = { "hazard-1": "5.51M", "hazard-2": "5.21M", "hazard-3": "8.89M", "hazard-4": "10.0M", "resonant-4": "3.13M", "echoing-4": "3.37M" };
    for (const [id, hp] of Object.entries(HP)) {
      cy.get(`[data-test-toa-floor="${id}"]`).should("be.visible").and("not.have.class", "opacity-60");
      cy.get(`[data-test-toa-floor="${id}"] [data-test-toa-hp]`).should("have.text", hp);
      cy.get(`[data-test-toa-floor="${id}"] [data-test-toa-effect]`).should("have.length.at.least", 2);
      cy.get(`[data-test-toa-floor="${id}"] [data-test-toa-goals]`).should("be.visible");
    }
    // nothing waits for the sheet any more
    cy.get("[data-test-toa-hp-pending-note]").should("not.exist");
    cy.get("[data-test-toa-hp-pending]").should("not.exist");
    cy.get("[data-test-toa-teams-pending]").should("not.exist");
    // each enemy with its own HP and how many there are, as the sheet lists them
    cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-enemy="Crownless"]').should("contain.text", "5.51M HP");
    cy.get('[data-test-toa-floor="hazard-3"] [data-test-toa-enemy="Zig Zag"]').should("contain.text", "×4").and("contain.text", "367k HP");
    cy.get('[data-test-toa-floor="hazard-3"] [data-test-toa-enemy="Sigillum"]').should("contain.text", "5.41M HP");
    cy.get('[data-test-toa-floor="resonant-4"] [data-test-toa-enemy="Fractsidus Milliner"]').should("contain.text", "×2").and("contain.text", "630k HP");
    cy.get('[data-test-toa-floor="echoing-4"] [data-test-toa-enemy="Dragon of Dirge"]').should("contain.text", "3.37M HP");
    // several enemies are one summed pool and say so; a lone boss is its plain HP
    cy.get('[data-test-toa-floor="hazard-3"] [data-test-toa-estimate]').should("be.visible");
    cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-estimate]').should("not.exist");
    // Hazard 4's two bosses resist alike this season: one RES line for both, as for the lone boss of Hazard 1
    cy.get('[data-test-toa-floor="hazard-4"] [data-test-toa-res] .toa-res').should("have.length", 6);
    cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-res] .toa-res').should("have.length", 6);
    cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-effect="approx"]').should("contain.text", "Crit DMG +25%").click();
    cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-effect-note]')
      .should("contain.text", "Modelled (approximation)")
      .and("contain.text", "Crit. DMG is increased by 25%. Resonators gain 30% Glacio DMG Bonus.");
    cy.get('[data-test-toa-floor="echoing-4"] [data-test-toa-effect="none"]').should("have.length", 2);
    cy.get("[data-test-toa-low-floor]").should("have.length", 6);
    cy.get('[data-test-toa-low-floor^="hazard"]').should("not.exist");

    // the engine fights Season 42's floors: the fixture's one team gets a kill time and crests on each of the six
    cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-team]', { timeout: 120000 }).should("have.length.at.least", 1);
    cy.get("[data-test-toa-progress]").should("not.exist");
    for (const id of Object.keys(HP)) {
      cy.get(`[data-test-toa-floor="${id}"] [data-test-toa-team]`).first().as("row");
      cy.get("@row").find("[data-test-toa-kill]").invoke("text").should("match", /\d:\d\d|>5:00/);
      cy.get("@row").find("[data-test-toa-crests]").should("have.attr", "data-test-toa-crests").and("match", /^[0-3]$/);
    }
    cy.get("[data-test-toa-recompute]").should("not.be.disabled");
    cy.get("[data-test-toa-recompute]").should("contain.text", CHECK_AGAIN);
    // and the plan is made: it was withheld while a floor waited for its HP
    cy.get('[data-test-toa-tab="plan"]').click();
    cy.get("[data-test-toa-plan-empty]").should("not.exist");
    cy.get("[data-test-toa-stage]").should("have.length", 12);
    cy.get("[data-test-toa-plan-crests]").invoke("text").then((t) => expect(Number(t)).to.be.within(1, 36));
    // nothing of Season 41 is left on the page. Its six HP totals are the same six (the game sets HP by slot and enemy
    // class), so the tell is an enemy: Lampylumen Myriad was its Hazard 1, Sentry Construct half of its Hazard 4
    cy.get('[data-test-toa-tab="floors"]').click();
    cy.get('[data-test-toa-floor="hazard-1"]').should("be.visible");
    cy.get("[data-test-toa]").should("not.contain.text", "Lampylumen Myriad").and("not.contain.text", "Sentry Construct");
  });

  it("says a season's floor HP is not published yet while its file has none, and puts no number of the last one there", () => {
    seasonBeforeItsHp();
    cy.clock(Date.UTC(2026, 10, 10, 3), ["Date"]);
    cy.visit("/endgame", v3(true));
    cy.wait("@seasonBeforeItsHp");
    cy.get("[data-test-toa-season-badge]").should("contain.text", "Season 42");
    cy.get("[data-test-toa-stale]").should("not.exist");
    cy.get("[data-test-toa-hp-pending-note]").should("be.visible").and("contain.text", "Season 42's floor HP is not published yet");
    for (const id of ["hazard-1", "hazard-2", "hazard-3", "hazard-4", "resonant-4", "echoing-4"]) {
      cy.get(`[data-test-toa-floor="${id}"]`).should("be.visible").and("not.have.class", "opacity-60");
      cy.get(`[data-test-toa-floor="${id}"] [data-test-toa-hp-pending]`).should("contain.text", "HP not published yet");
      cy.get(`[data-test-toa-floor="${id}"] [data-test-toa-effect]`).should("have.length.at.least", 2);
      cy.get(`[data-test-toa-floor="${id}"] [data-test-toa-goals]`).should("be.visible");
      cy.get(`[data-test-toa-floor="${id}"] [data-test-toa-teams-pending]`).should("contain.text", "once the floor's HP is published");
    }
    // no HP figure anywhere: it read "0 HP" on every card, and "estimate · waves summed" over a 0
    cy.get("[data-test-toa-hp]").should("not.exist");
    cy.get("[data-test-toa-estimate]").should("not.exist");
    // what is known is shown: the enemies, what they resist, the effects in the game's wording, the crest goals
    cy.get('[data-test-toa-floor="hazard-1"]').should("contain.text", "Crownless");
    cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-res] .toa-res').should("have.length", 6);
    cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-effect="approx"]').should("contain.text", "Crit DMG +25%").click();
    cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-effect-note]')
      .should("contain.text", "Modelled (approximation)")
      .and("contain.text", "Crit. DMG is increased by 25%. Resonators gain 30% Glacio DMG Bonus.");
    cy.get('[data-test-toa-floor="echoing-4"] [data-test-toa-effect="none"]').should("have.length", 2);
    // the fold keeps to the six low side floors: the Hazard floors, HP or not, are no "any spare team" stages
    cy.get("[data-test-toa-low-floor]").should("have.length", 6);
    cy.get('[data-test-toa-low-floor^="hazard"]').should("not.exist");
    // nothing can be timed: no run starts, the button stays off, and the Plan tab counts no crest (it planned 36★)
    cy.get("[data-test-toa-recompute]").should("be.disabled");
    cy.get("[data-test-toa-progress]").should("not.exist");
    cy.get('[data-test-toa-tab="plan"]').should("have.text", "Plan").click();
    cy.get("[data-test-toa-plan-empty]").should("contain.text", "The plan comes once Season 42's floor HP is published");
    cy.get("[data-test-toa-stage]").should("not.exist");
    // and nothing of Season 41 is left on the page (its Hazard 1 had 5.51M HP)
    cy.get("[data-test-toa]").should("not.contain.text", "5.51M");
  });

  it("shows Season 43 from its first day with the game data's floor HP and enemy RES, and credits no sheet", () => {
    // 2026-12-07 21:00 US Central: Season 43 began that morning; the HP sheet had no block for it, the game's data did
    cy.clock(Date.UTC(2026, 11, 8, 3), ["Date"]);
    cy.visit("/endgame", v3(false));
    cy.get("[data-test-toa-season-badge]").should("contain.text", "Season 43");
    cy.get("[data-test-toa-season]").should("contain.text", "Dec 7 – Jan 4, 4:00 AM server time");
    cy.get("[data-test-toa-stale]").should("not.exist");
    cy.get("[data-test-toa-hp-pending-note]").should("not.exist");
    const HP: Record<string, string> = { "hazard-1": "5.51M", "hazard-2": "5.21M", "hazard-3": "8.89M", "hazard-4": "10.0M", "resonant-4": "2.70M", "echoing-4": "3.37M" };
    for (const [id, text] of Object.entries(HP)) {
      cy.get(`[data-test-toa-floor="${id}"] [data-test-toa-hp]`).should("have.text", text);
      cy.get(`[data-test-toa-floor="${id}"] [data-test-toa-hp-source]`).should("contain.text", "from the game's data");
    }
    // each kind of enemy once: no head count is claimed, and the estimate says why
    cy.get('[data-test-toa-floor="hazard-3"]').should("not.contain.text", "×");
    cy.get('[data-test-toa-floor="hazard-3"] [data-test-toa-estimate]').should("have.attr", "title").and("contain", "each kind of enemy counted once").and("not.contain", "Every enemy counted");
    // Fleurdelys: the game's 60% Aero, plus the floor's +10%
    cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-res]').should("contain.text", "70%");
    cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-hp-other]').should("not.exist");
    cy.get("[data-test-toa-credits]")
      .should("contain.text", "Floor HP: the game's own data.")
      .and("contain.text", "Enemy RES: the game's own data for each floor.")
      .and("not.contain.text", "ChemX32")
      .and("not.contain.text", "encore");
    cy.get("[data-test-toa-credits] a").should("not.exist");
  });

  // an ended season reads the same with its floor HP (the shipped file) and without (one that ended before the sheet
  // ever had its block): the button is off because the season is over, and no note waits for an HP that is not coming
  for (const hp of ["with its floor HP", "that never had its floor HP"] as const) {
    it(`greys the last season once it has ended and says the data is due for the next (a season ${hp})`, () => {
      if (hp !== "with its floor HP") seasonBeforeItsHp("s43.json");
      // past the newest shipped season's end (Season 43 ends 2027-01-04; until batch 24 this was Season 42's end)
      cy.clock(Date.UTC(2027, 0, 10, 12), ["Date"]);
      cy.visit("/endgame", v3(true));
      if (hp !== "with its floor HP") cy.wait("@seasonBeforeItsHp");
      cy.get("[data-test-toa-season-badge]").should("contain.text", "Season 43");
      cy.get("[data-test-toa-stale]").should("be.visible").and("contain.text", "S44");
      // a season that has ended is not waiting for anything: the one banner says what is due
      cy.get("[data-test-toa-hp-pending-note]").should("not.exist");
      cy.get('[data-test-toa-floor="hazard-1"]').should("have.class", "opacity-60");
      if (hp === "with its floor HP") cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-hp]').should("have.text", "5.51M");
      else cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-hp-pending]').should("contain.text", "HP not published yet");
      // an ended season's floors are not fought again: no run starts, and the button stays off
      cy.get("[data-test-toa-recompute]").should("be.disabled");
      cy.get("[data-test-toa-progress]").should("not.exist");
      cy.get("[data-test-toa-team]").should("not.exist");
      // and the Plan tab says the same as the banner: it read "The plan comes once Season 42's floor HP is published"
      cy.get('[data-test-toa-tab="plan"]').click();
      cy.get("[data-test-toa-plan-empty]").should("contain.text", "Season 43 has ended").and("contain.text", "Season 44").and("not.contain.text", "floor HP is published").and("not.contain.text", "Check your teams");
    });
  }
});
