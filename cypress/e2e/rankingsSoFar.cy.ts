import { configOptimizer } from "./calculator/data/Cartethyia/data";

/** The team page's name in the /rankings hash: his `t=` (a team code, or a row key written plain), or a plus link's older
 *  `team=` (Riley's e7a10a9 moved the detail view to its own address and renamed it; the app keeps it on /rankings). */
const TEAM_HASH = /(^#|&)(t|team)=/;
// Wuthering Tools+ speed pass (2026-11-02): at My account /rankings solves the roster in its own workers (nothing is
// shipped for an account). The rows solved so far are drawn while the rest are solved (src/sim/rankings/controller.ts
// `paintSoFar`, timing in soFar.ts), instead of the table waiting for the last team under the full-screen overlay.
// The teams Cartethyia leads (`m=`: Riley's 87afee7 reads `r=` as "in a role other than main DPS", and Cartethyia has no
// such build, so `r=Cartethyia` filtered nothing and the account solved all its teams), with "Teams I can field" lifted: more teams than one round of solver workers on any machine
// (one worker on CI's 2-core runner, eight here), so a partial paint always happens before the whole table.
/** A chain turned off on another page: Cartethyia goes from S2 to S1, which moves the account key. */
function dropHerSequence2(win: Cypress.AUTWindow): void {
  const host = [...win.document.querySelectorAll("*")].find((el) => "__vue_app__" in el) as unknown as { __vue_app__: { config: { globalProperties: { $pinia: { _s: Map<string, { characters: Record<string, { resonanceChains: Record<string, { isEnabled: boolean }> }> }> } } } } };
  const store = host.__vue_app__.config.globalProperties.$pinia._s.get("character")!;
  store.characters.Cartethyia!.resonanceChains.SequenceNode2BladeBrokenbyTempest!.isEnabled = false;
}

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

describe("wuwa_calc rankings: rows so far at My account (Wuthering Tools+)", () => {
  it("a solver worker that will not load: the tab reloads once, then the table is solved here instead of sitting at 0 for good", () => {
    cy.intercept("**/src/sim/rankings/solver.worker.ts*", { forceNetworkError: true });
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings#tc=mine&own=0&m=Cartethyia");
    cy.window().then((win) => {
      (win as unknown as { __sameTab: boolean }).__sameTab = true;
    });
    cy.window({ timeout: 60000 }).should((win) => expect((win as unknown as { __sameTab?: boolean }).__sameTab, "the page was reloaded").to.eq(undefined));
    cy.get(".skittle-root #loading", { timeout: 240000 }).should("have.attr", "hidden");
    wholeTable();
    cy.get(".skittle-root .tgrid .trow[data-total]").first().invoke("attr", "data-total").then(Number).should("be.greaterThan", 0);
  });

  it("draws the first rows while the rest still solve, says so, then draws the whole table", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings#tc=mine&own=0&m=Cartethyia");
    // first rows inside a budget CI's runner meets, before the solve is over: checked in one look at the page, since the
    // whole table can replace them a second later
    cy.get(".skittle-root", { timeout: 90000 }).should(($root) => {
      expect($root.hasClass("wt-sofar"), "rows so far on screen").to.eq(true);
      const rows = $root.find(".tgrid .trow[data-total]").length;
      expect(rows, "rows drawn so far").to.be.within(1, 9);
      expect($root.find("#teamCount").text(), "his heading").to.match(/\d+ teams so far/);
      // the overlay is up, docked: it names the solve and what the list is
      expect($root.find("#loading").attr("hidden"), "docked box shown").to.eq(undefined);
      expect($root.find("#loading .status-text").text()).to.eq("Solving teams at your account");
      expect($root.find("#loading .progress-count").text()).to.match(/^\d+ of \d+$/);
      expect($root.find("#loading .wt-sofar-note").text()).to.contain("so far");
    });
    // the table under it stays usable: a row's figure is a real number
    cy.get(".skittle-root .tgrid .trow[data-total]").first().invoke("attr", "data-total").then(Number).should("be.greaterThan", 0);
    // then the whole table: every team counted, the box gone, the heading plain again
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root").should("not.have.class", "wt-sofar");
    wholeTable();
    cy.get(".skittle-root #teamCount").should("not.contain.text", "so far");
  });

  it("a list the reader has touched keeps its rows and their order while the rest solve, the count goes on, and the end draws them all", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings#tc=mine&own=0&m=Cartethyia", {
      onBeforeLoad(win) {
        // the solve holds on: on a fast machine the teams would be done before the second look
        const Real = win.Worker;
        win.Worker = function (this: Worker, ...args: ConstructorParameters<typeof Worker>) {
          const worker = new Real(...args);
          const post = worker.postMessage.bind(worker) as (...a: unknown[]) => void;
          worker.postMessage = (...a: unknown[]) => void setTimeout(() => post(...a), 1500);
          return worker;
        } as unknown as typeof Worker;
      },
    });
    const rows = (root: Element): string[] => [...root.querySelectorAll(".tgrid .trow[data-total]")].map((row) => row.getAttribute("data-total")!);
    const done = (root: Element): number => Number(/^(\d+) of/.exec(root.querySelector("#loading .progress-count")?.textContent ?? "")?.[1]);
    cy.get(".skittle-root.wt-sofar", { timeout: 90000 }).then(($root) => {
      const root = $root[0]!;
      root.dispatchEvent(new (root.ownerDocument.defaultView as unknown as typeof globalThis).Event("pointerdown", { bubbles: true }));
      const before = rows(root), count = done(root);
      expect(before.length, "rows drawn so far").to.be.greaterThan(0);
      cy.wrap(root, { timeout: 60000 }).should(() => {
        expect(done(root), "teams solved since").to.be.greaterThan(count + 1);
        expect(root.classList.contains("wt-sofar"), "still solving").to.eq(true);
        expect(rows(root), "the rows, in their order").to.deep.eq(before);
      });
    });
    wholeTable();
  });

  it("opens a team from the rows so far and Back returns to My account while the rest still solve", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings#tc=mine&own=0&m=Cartethyia");
    // his "view rotation" and Back link were wired only after the first pass: mid-solve the first did nothing and the
    // second followed its "#" and landed on his S0R1 tier (verify1)
    cy.get(".skittle-root.wt-sofar .gotodetail[data-team]", { timeout: 90000 }).first().click();
    cy.get(".skittle-root.wt-detail", { timeout: 30000 }).should("exist");
    cy.location("hash").should("match", TEAM_HASH).and("include", "tc=mine");
    // the docked box is about the list: it does not sit over his detail page
    cy.get(".skittle-root #loading").should("not.be.visible");
    cy.get(".skittle-root #backLink").click();
    cy.location("hash").should("include", "tc=mine").and("not.match", TEAM_HASH);
    cy.get(".skittle-root").should("not.have.class", "wt-detail");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    wholeTable();
  });

  it("a team opened from the rows so far keeps its place when the solve ends, and Back shows the whole table", () => {
    cy.viewport(412, 915);
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings#tc=mine&own=0&m=Cartethyia", {
      onBeforeLoad(win) {
        // the solve holds on while the page is scrolled: on a fast machine ten teams would be done before the first scroll
        const Real = win.Worker;
        const Slow = function (this: Worker, ...args: ConstructorParameters<typeof Worker>) {
          const worker = new Real(...args);
          const post = worker.postMessage.bind(worker) as (...a: unknown[]) => void;
          worker.postMessage = (...a: unknown[]) => void setTimeout(() => post(...a), 700);
          return worker;
        } as unknown as typeof Worker;
        win.Worker = Slow;
      },
    });
    cy.get(".skittle-root.wt-sofar [data-test-rankings-card]", { timeout: 90000 }).first().click();
    cy.get(".skittle-root.wt-detail", { timeout: 30000 }).should("exist");
    // a phone's team page scrolls its root since 2026-12-01 (skittle-theme.css); his <main> elsewhere
    const scroller = (win: Cypress.AUTWindow): Element => [win.document.querySelector(".skittle-root.wt-detail"), win.document.querySelector(".skittle-root main"), win.document.scrollingElement].find((el) => el && el.scrollHeight > el.clientHeight + 200)!;
    cy.window().then((win) => {
      scroller(win).scrollTop = 300;
      expect(scroller(win).scrollTop, "scrolled down the team").to.be.greaterThan(100);
      cy.get(".skittle-root").should("have.class", "wt-sofar"); // still solving when it scrolled
      cy.wrap(scroller(win).scrollTop).as("top");
    });
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root").should("not.have.class", "wt-sofar");
    cy.get("@top").then((top) => {
      cy.window().then((win) => expect(scroller(win).scrollTop, "the page stayed where it was").to.eq(top));
    });
    cy.get(".skittle-root #backLink").click();
    cy.get(".skittle-root").should("not.have.class", "wt-detail");
    wholeTable();
  });

  it("an account changed on another page mid-solve comes back solved at the new account, not as an empty list", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings#tc=mine&own=0&m=Cartethyia");
    cy.get(".skittle-root.wt-sofar", { timeout: 90000 }).should("exist");
    cy.get("[data-test-nav-convene]").click();
    cy.location("pathname", { timeout: 30000 }).should("eq", "/convene");
    cy.window().then(dropHerSequence2);
    // back through history: the hash is the same, so nothing but the account says the rows are old. Every answer the old
    // pass still had out is refused by `file()`, and this used to end on "0 teams" and the empty state
    cy.go("back");
    cy.location("pathname", { timeout: 30000 }).should("eq", "/rankings");
    wholeTable();
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root .tgrid").should("contain.text", "Cartethyia S1R1").and("not.contain.text", "Cartethyia S2R1");
  });

  it("an account changed on another page after the table finished redraws it at the new account", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings#tc=mine&own=0&m=Cartethyia");
    wholeTable();
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root .tgrid").should("contain.text", "Cartethyia S2R1");
    cy.get("[data-test-nav-convene]").click();
    cy.location("pathname", { timeout: 30000 }).should("eq", "/convene");
    cy.window().then(dropHerSequence2);
    cy.go("back");
    cy.location("pathname", { timeout: 30000 }).should("eq", "/rankings");
    cy.get(".skittle-root .tgrid", { timeout: 180000 }).should("contain.text", "Cartethyia S1R1").and("not.contain.text", "Cartethyia S2R1");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
  });

  it("a team left open when the account changed is solved again at the new account, and Back shows the table at it", () => {
    let left = "";
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings#tc=mine&own=0&m=Cartethyia");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root .gotodetail[data-team]", { timeout: 180000 }).first().click();
    cy.get(".skittle-root.wt-detail", { timeout: 30000 }).should("exist");
    cy.location("hash").should("match", TEAM_HASH).then((h) => { left = h; });
    cy.get("[data-test-nav-convene]").click();
    cy.location("pathname", { timeout: 30000 }).should("eq", "/convene");
    cy.window().then(dropHerSequence2);
    cy.go("back");
    cy.location("pathname", { timeout: 30000 }).should("eq", "/rankings");
    // Until batch 31 the page showed the team as it was left for a quarter of a second, found no row that runs her at S2
    // and gave way to the table. Now it is the same team at the account as it is (controller.ts reopenAtAccount)
    cy.get("[data-test-rankings-account-moved]", { timeout: 120000 }).should("contain.text", "Your account changed");
    cy.get(".skittle-root.wt-detail").should("exist");
    cy.get(".skittle-root #loading", { timeout: 60000 }).should("have.attr", "hidden");
    cy.get(".skittle-root #app").should("contain.text", "Cartethyia S1").and("not.contain.text", "Cartethyia S2");
    cy.location("hash").should("include", "tc=mine").and("match", TEAM_HASH);
    cy.location("hash").should((h) => expect(h, "the address names the new build").to.not.eq(left));
    // it stays: the page closed itself about a second after Back before
    cy.wait(1500);
    cy.get(".skittle-root.wt-detail").should("exist");
    // a reload reads the new address as the same team
    cy.reload();
    cy.get(".skittle-root.wt-detail", { timeout: 180000 }).should("exist");
    cy.get(".skittle-root #app", { timeout: 60000 }).should("contain.text", "Cartethyia S1");
    cy.get(".skittle-root #backLink").click();
    cy.location("hash", { timeout: 60000 }).should("not.match", TEAM_HASH);
    cy.get(".skittle-root", { timeout: 30000 }).should("not.have.class", "wt-detail");
    cy.get(".skittle-root .tgrid", { timeout: 180000 }).should("contain.text", "Cartethyia S1R1").and("not.contain.text", "Cartethyia S2R1");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.location("hash").should("include", "tc=mine").and("match", /(^#|&)m=Cartethyia(&|$)/).and("not.match", TEAM_HASH);
  });

  it("a team left open before the first solve was over, the account changed: Back solves it again and the page does not hang", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings#tc=mine&own=0&m=Cartethyia", {
      onBeforeLoad(win) {
        // the first pass is still out when the reader leaves, and the team's own solve when they are back
        const Real = win.Worker;
        win.Worker = function (this: Worker, ...args: ConstructorParameters<typeof Worker>) {
          const worker = new Real(...args);
          const post = worker.postMessage.bind(worker) as (...a: unknown[]) => void;
          worker.postMessage = (...a: unknown[]) => void setTimeout(() => post(...a), 1500);
          return worker;
        } as unknown as typeof Worker;
      },
    });
    cy.get(".skittle-root.wt-sofar .gotodetail[data-team]", { timeout: 90000 }).first().click();
    cy.get(".skittle-root.wt-detail.wt-sofar", { timeout: 30000 }).should("exist");
    cy.get("[data-test-nav-convene]").click();
    cy.location("pathname", { timeout: 30000 }).should("eq", "/convene");
    cy.window().then(dropHerSequence2);
    cy.go("back");
    // the first visit's boot ended on the returned page and took the team off the address: "Running Calculations 0 / 1" for good
    cy.get("[data-test-rankings-account-moved]", { timeout: 120000 }).should("contain.text", "Your account changed");
    cy.get(".skittle-root #loading").should("have.attr", "hidden");
    cy.get(".skittle-root #app").should("contain.text", "Cartethyia S1").and("not.contain.text", "Cartethyia S2");
    cy.location("hash").should("include", "tc=mine").and("match", TEAM_HASH);
    cy.get(".skittle-root #backLink").click();
    cy.get(".skittle-root").should("not.have.class", "wt-detail");
    wholeTable();
  });

  it("a team opened from the table, the account changed, Back twice: the table at the new account, no old build", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings#tc=mine&own=0&m=Cartethyia");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root .gotodetail[data-team]", { timeout: 180000 }).first().click();
    cy.get(".skittle-root.wt-detail", { timeout: 30000 }).should("exist");
    cy.get("[data-test-nav-convene]").click();
    cy.location("pathname", { timeout: 30000 }).should("eq", "/convene");
    cy.window().then(dropHerSequence2);
    cy.go("back");
    cy.get("[data-test-rankings-account-moved]", { timeout: 120000 }).should("exist");
    cy.get(".skittle-root #loading", { timeout: 60000 }).should("have.attr", "hidden");
    // the list behind the team is still the old account's: its count was said to be up to date
    cy.get(".wt-rank-head").should("contain.text", "Cartethyia · ").invoke("text").should("not.match", /\d teams/); // a team's own title since batch 36
    cy.go("back");
    cy.get(".wt-rank-head", { timeout: 60000 }).invoke("text").should("match", /\d teams, up to date/);
    cy.get(".skittle-root", { timeout: 30000 }).should("not.have.class", "wt-detail");
    cy.get(".skittle-root .tgrid", { timeout: 180000 }).should("contain.text", "Cartethyia S1R1").and("not.contain.text", "Cartethyia S2R1");
    cy.get("[data-test-rankings-account-moved]").should("not.exist");
  });

  it("a tier picked while My account is still solving shows that tier, not the account's answers", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings#tc=mine&own=0&m=Cartethyia");
    cy.get(".skittle-root.wt-sofar", { timeout: 90000 }).should("exist");
    // Riley's tiers from the account bar, mid-solve: the shipped S0R1 solves draw, and the My account answers still
    // coming back are filed under My account (they used to land under whatever tier was on screen)
    cy.get("[data-test-rankings-riley]").click();
    cy.location("hash", { timeout: 60000 }).should("not.include", "tc=mine");
    cy.get(".skittle-root #cost", { timeout: 60000 }).should("have.value", "s0r1");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root").should("not.have.class", "wt-sofar");
    // at S0R1 every member runs S0R1 — her S2 from the account never shows here
    cy.get(".skittle-root .tgrid", { timeout: 60000 }).should("contain.text", "Cartethyia").and("not.contain.text", "Cartethyia S2R1");
  });
});
