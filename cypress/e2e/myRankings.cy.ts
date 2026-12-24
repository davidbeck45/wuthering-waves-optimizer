// Wuthering Tools+: "My roster rankings" (src/sim/myRankings/) — the app's own
// engine ranks the characters and teams you have set up.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

describe("my roster rankings", () => {
  it("shows the empty state without characters and links both ways with the wuwa_calc page", () => {
    cy.visit("/my-rankings");
    cy.get("[data-test-my-rankings-empty]").should("exist");
    // three ways in instead of a zeroed account strip
    cy.get("[data-test-my-rankings-empty] [data-test-empty-way]").should("have.length", 3);
    cy.get("[data-test-my-rankings-account]").should("not.exist");
    // the page switch is the shared one, in the header, on the 88rem column /account uses (batch 21, consistency-01)
    cy.viewport(1920, 1080);
    cy.get("[data-test-plus-head] [data-test-page-group]").should("be.visible");
    cy.get("[data-test-my-rankings]").should(($page) => {
      const w = $page[0].getBoundingClientRect().width;
      expect(w, "the page column").to.be.closeTo(88 * 16, 1);
    });
    cy.get('[data-test-page-group-item="rankings"]').click();
    cy.location("pathname").should("eq", "/rankings");
    cy.get("[data-test-rankings-switch-mine]").click({ force: true });
    cy.location("pathname").should("eq", "/my-rankings");
    // the nav's rankings hub lists the plus pages and marks this one
    cy.get("[data-test-nav-rankings]").should("have.class", "btn-active").click();
    cy.get('[data-test-nav-plus-page="/my-rankings"]').should("have.attr", "aria-current", "page");
    cy.get('[data-test-nav-plus-page="/rankings"]').click();
    cy.location("pathname").should("eq", "/rankings");
  });

  it("ranks an imported account's character on her real build", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/my-rankings");
    cy.myRankingsRow("Cartethyia");
    cy.get('[data-test-my-rankings-row="Cartethyia"] [data-test-my-rankings-damage]')
      .invoke("text")
      .then((text) => {
        expect(Number(text.replace(/[^0-9]/g, ""))).to.be.greaterThan(100000);
      });
    cy.get('[data-test-my-rankings-row="Cartethyia"]').should("contain.text", "S2");
    // display names, not registry keys
    cy.get('[data-test-my-rankings-row="Cartethyia"] [data-label="Weapon"]').should("contain.text", "Defier's Thorn");
    cy.get("[data-test-my-rankings-no-teams]").should("exist");
    cy.get("[data-test-my-rankings-status]").should("have.attr", "data-status", "live");
    // a desktop sorts by its column headers: the phone's sort field stays hidden
    for (const w of [1024, 1280, 1440]) {
      cy.viewport(w, 900);
      cy.get("[data-test-my-rankings-sortby]").should("not.be.visible");
      cy.get('[data-test-my-rankings-sort="damage"]').should("be.visible").closest("th").should("have.attr", "aria-sort", "descending");
    }
    cy.viewport(1280, 720);

    // what if: the same rotation at S6 with the weapon at R5 (a row opens into tabs, What if first)
    cy.get('[data-test-my-rankings-expand="Cartethyia"]').click();
    cy.get('[data-test-my-rankings-whatif="Cartethyia"]').should("have.attr", "aria-checked", "true").click();
    cy.get('[data-test-my-rankings-whatif-panel="Cartethyia"]').should("exist");
    cy.get("[data-test-my-rankings-whatif-sequence]").select("6");
    cy.get("[data-test-my-rankings-whatif-refinement]").select("5");
    cy.get("[data-test-my-rankings-whatif-run]").click({ force: true });
    cy.get("[data-test-my-rankings-whatif-result]", { timeout: 120000 })
      .should("contain.text", "S6")
      .and("contain.text", "R5")
      .and("contain.text", "Defier's Thorn")
      .and("contain.text", "%")
      .invoke("text")
      .then((text) => {
        expect(text).to.match(/\+\d+\.\d%/); // S6 + R5 beats S2 + R1 on her build
      });

    // substat weights: one more roll of each substat on her build — crit moves an HP scaler, ATK does not
    cy.get('[data-test-my-rankings-substats="Cartethyia"]').click({ force: true });
    cy.get('[data-test-my-rankings-substats-panel="Cartethyia"]').should("exist");
    cy.get("[data-test-my-rankings-substats-result]", { timeout: 120000 }).should("exist");
    cy.get('[data-test-my-rankings-substat="CritRate"]')
      .invoke("text")
      .then((text) => {
        expect(text).to.match(/\+\d+\.\d%/);
      });
    cy.get('[data-test-my-rankings-substat="ATK"]').should("not.exist");
    cy.get('[data-test-my-rankings-substats-none] [data-test-my-rankings-substat-none="ATK"]').should("exist");
    // the median tier and one tier step ride along: a real tier and a two-decimal gain on a stat that moves her
    cy.get('[data-test-my-rankings-substat-median="CritRate"]').should("contain.text", "+7.5%");
    cy.get('[data-test-my-rankings-substat-step="CritRate"]')
      .invoke("text")
      .then((text) => {
        expect(text).to.match(/\+0\.6% → \+\d+\.\d\d%/);
      });
    cy.get("[data-test-my-rankings-substats-help] summary").should("contain.text", "How to read");
    cy.get("[data-test-my-rankings-substats-echoes] [data-test-my-rankings-echo]").should("have.length", 5);
    // the calculator's Echo Insights table (Ryan's #693) answers the same question with other figures: one line says
    // what this list measures instead, and links to that panel
    cy.get("[data-test-my-rankings-substats-vs-insights]")
      .should("contain.text", "Echo Insights")
      .and("contain.text", "Live Result Bar")
      .and("contain.text", "on an echo you wear")
      .and("contain.text", "the best rotation on the ranking enemy (level 100, 20% RES)");
    cy.get("[data-test-my-rankings-substats-insights-link]").should("have.attr", "href", "/?screen=echoes");

    // every rotation tried, best first; the what-if result is still there when its tab comes back
    cy.get('[data-test-my-rankings-rotations="Cartethyia"]').click();
    cy.get('[data-test-my-rankings-rotations-panel="Cartethyia"] li').should("have.length.greaterThan", 3);
    cy.get('[data-test-my-rankings-whatif="Cartethyia"]').click();
    cy.get("[data-test-my-rankings-whatif-result]").should("contain.text", "S6");

    // the row closes again
    cy.get('[data-test-my-rankings-expand="Cartethyia"]').click();
    cy.get('[data-test-my-rankings-substats-panel="Cartethyia"]').should("not.exist");
    cy.get('[data-test-my-rankings-whatif-panel="Cartethyia"]').should("not.exist");
  });

  // at 1280 px "Cartethyia · with Ciaccona + Chisa" had 128 px: the partners were cut in 21 of 27 rows
  it("gives the best rotation room for its team before the weapon has a column", () => {
    cy.viewport(1280, 800);
    cy.visit("/my-rankings", {
      onBeforeLoad(win: Window) {
        win.localStorage.setItem("character", configOptimizer.data.character);
        win.localStorage.setItem("inventory", configOptimizer.data.inventory as string);
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.config = { ...settings.config, useClassicUi: false };
        win.localStorage.setItem("settings", JSON.stringify(settings));
      },
    });
    cy.myRankingsRow("Cartethyia");
    const head = (n: number) => `.mr-chars thead th:nth-child(${n})`;
    for (const [width, weapon] of [
      [1280, false],
      [1366, false],
      [1440, true],
      [1920, true],
    ] as const) {
      cy.viewport(width, 800);
      cy.get(head(3)).should(weapon ? "be.visible" : "not.be.visible");
      cy.get(head(4)).should("be.visible").and(($th) => expect($th[0]!.getBoundingClientRect().width, `Best rotation at ${width} px`).to.be.at.least(240));
      cy.document().should((doc) => expect(doc.documentElement.scrollWidth, `page width at ${width}`).to.be.at.most(doc.documentElement.clientWidth));
    }
    // an opened row is one cell over every column: with one taken out of the table it made another at the right end, and
    // the columns before it jumped to the left (184 px at 1280)
    const expand = '[data-test-my-rankings-expand="Cartethyia"]';
    for (const width of [1024, 1280, 1366, 1440]) {
      cy.viewport(width, 800);
      cy.get(expand).click();
      cy.get(".mr-chars td.cell--panel").should("be.visible");
      cy.get(".mr-chars").should(($table) => {
        const last = $table.find("thead th:last-child")[0]!.getBoundingClientRect().right;
        expect($table[0]!.getBoundingClientRect().right - last, `room behind the last column at ${width} px`).to.be.lessThan(2);
      });
      cy.get(expand).click();
      cy.get(".mr-chars td.cell--panel").should("not.exist");
    }
  });

  it("serves a reload from this tab's cache, and re-scores after an echo substat edit", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/my-rankings");
    cy.get("[data-test-my-rankings-status]", { timeout: 120000 }).should("have.attr", "data-status", "live");
    cy.window().then((win) => {
      const entry = JSON.parse(win.sessionStorage.getItem("wtplus:myRankings:last") ?? "{}") as { key?: string };
      expect(entry.key, "cached key").to.be.a("string");
      cy.wrap(entry.key).as("before");
    });
    // a reload: the rows are back without a scoring pass
    cy.reload();
    cy.get('[data-test-my-rankings-row="Cartethyia"]', { timeout: 10000 }).should("exist");
    cy.get("[data-test-my-rankings-status]").should("have.attr", "data-status", "live");
    cy.get("[data-test-my-rankings-skeleton]").should("not.exist");

    // one substat value changed in place (same JSON length — the old length fingerprint missed exactly this)
    cy.window().then((win) => {
      const inventory = JSON.parse(win.localStorage.getItem("inventory") ?? "{}") as { echoes: Array<Record<string, unknown>> };
      const echo = inventory.echoes.find((e) => typeof e.echoSubStatsValue1 === "number" && String(e.echoSubStatsValue1).length === 3);
      expect(echo, "an echo with a x.y first substat").to.exist;
      const old = String(echo!.echoSubStatsValue1);
      echo!.echoSubStatsValue1 = Number(old.replace(/^\d/, (d) => String((Number(d) % 9) + 1))); // 8.1 → 9.1
      win.localStorage.setItem("inventory", JSON.stringify(inventory));
    });
    cy.reload();
    cy.get("[data-test-my-rankings-status]", { timeout: 120000 }).should("have.attr", "data-status", "live");
    cy.get("@before").then((before) => {
      cy.window().should((win) => {
        const entry = JSON.parse(win.sessionStorage.getItem("wtplus:myRankings:last") ?? "{}") as { key?: string };
        expect(entry.key, "a new key for the edited echo").to.be.a("string").and.not.equal(before);
      });
    });
  });
});
