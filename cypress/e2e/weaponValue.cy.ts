// Wuthering Tools+: /weapons, "Weapon value" (src/sim/weaponValue/) in the v3 UI — the empty state and the hub, the
// signature chart on a real build (rows, KPI tiles, scope / filter / sort, an expanded row with every option), the
// `?focus=` deep link from /my-rankings, both selector kinds (a weapon pool read off the chart, a resonator pool solved
// by wuwa_calc in the shared worker), and a phone at 130 % text. Seeds the Cartethyia optimizer account plus two armed
// teammates — Ciaccona on the 4★ Cadenza (so their Woodland Aria is a signature they do not hold) and Chisa on their
// Kumokiri — so a wuwa_calc team preset (Cartethyia + Ciaccona + Chisa) is fieldable.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

function seed(options: { empty?: boolean; alone?: boolean; fontScale?: number; verina?: boolean } = {}) {
  const character = JSON.parse(configOptimizer.data.character);
  // Verina on Variation: in no team rotation the app has, so the row says "No team figure — …" in place of a bar
  if (options.verina) character.characters.Verina = { weapon: "Variation" };
  // `alone`: one resonator set up, so no team of three
  if (!options.empty && !options.alone) {
    character.characters.Ciaccona = { weapon: "Cadenza" };
    character.characters.Chisa = { weapon: "Kumokiri" };
    character.characters.Encore = { resonanceChains: {} }; // in the data, no weapon: "not set up"
  }
  return {
    onBeforeLoad(win: Window) {
      win.sessionStorage.clear(); // score on this visit, never a previous test's cached result
      win.localStorage.removeItem("wtplus:weapons:prefs");
      if (!options.empty) {
        win.localStorage.setItem("character", JSON.stringify(character));
        win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      }
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
      // what the chart looked like the first time it was on the page
      const look = () => {
        const chart = win.document.querySelector("[data-test-weapons-chart]");
        if (!chart || (win as any).__wvFirstPaint) return !!chart;
        (win as any).__wvFirstPaint = {
          skeletons: win.document.querySelectorAll("[data-test-weapons-skeleton]").length,
          heroBody: !!win.document.querySelector(".wv-kpi--hero .wv-kpi__body"),
        };
        return true;
      };
      if (!look()) {
        const mo = new win.MutationObserver(() => look() && mo.disconnect());
        mo.observe(win.document.documentElement, { childList: true, subtree: true });
      }
    },
    onLoad(win: Window) {
      if (!options.fontScale) return;
      const style = win.document.createElement("style");
      style.textContent = `html { font-size: ${options.fontScale * 100}%; }`;
      win.document.head.appendChild(style);
    },
  };
}

function expectNoHorizontalScroll(what: string): void {
  cy.document().then((doc) => {
    expect(doc.documentElement.scrollWidth, `${what} page width`).to.be.at.most(doc.documentElement.clientWidth);
  });
  cy.window().then((win) => expect(win.innerWidth, `${what} layout viewport`).to.be.at.most(win.document.documentElement.clientWidth + 15));
}

const PCT_FINE = /^[+−]\d+\.\d+%$/;
const PCT = /^[+−-]\d+(\.\d+)?%$/;

describe("weapon value", () => {
  it("asks for an account when nothing is set up, and the hub lists the page", () => {
    cy.visit("/weapons", seed({ empty: true }));
    cy.get("[data-test-weapons-empty]").should("exist");
    cy.get("[data-test-weapons-empty] [data-test-empty-way]").should("have.length", 3);
    cy.get('[data-test-weapons-empty] [data-test-empty-way="restore"]').should("have.attr", "href", "/backups#restore-file"); // the shared first steps (batch 21)
    cy.get("[data-test-weapons-chart]").should("not.exist");
    cy.get("[data-test-weapons-source]").should("not.exist"); // no "Saved" chip with nothing scored (gear-more-18)
    cy.title().should("contain", "Weapon value");
    cy.get("[data-test-nav-rankings]").click();
    cy.get('[data-test-nav-plus-page="/weapons"]').should("have.attr", "aria-current", "page").and("contain.text", "Weapon value");
  });

  it("charts every set-up character's signature and opens a row on every option", () => {
    cy.viewport(1440, 900);
    cy.visit("/weapons", seed());
    cy.get("[data-test-weapons-source]").invoke("text").should("match", /^Scor(ing|ed)/);
    cy.get('[data-test-weapons-row="Ciaccona"]', { timeout: 120000 }).should("have.attr", "data-kind", "swap");
    cy.get("[data-test-weapons-progress]", { timeout: 120000 }).should("not.exist");
    cy.get("[data-test-weapons-row]").should("have.length", 3);
    // the "R5" tick label sits over the bar on its own ground, and the filter counts are not dimmed again (AA on every
    // theme: they read at 1.8:1 and 3:1, batch 21 audit a11y-05 / gear-more-08)
    cy.get(".wv-tick__label").first().should("have.css", "background-color").and("not.match", /rgba\(0, 0, 0, 0\)|transparent/);
    cy.get(".wv-chipbtn__n").first().should("have.css", "opacity", "1");
    cy.get('[data-test-weapons-row="Cartethyia"]').should("have.attr", "data-kind", "held").and("contain.text", "Defier's Thorn");
    cy.get('[data-test-weapons-row="Chisa"]').should("have.attr", "data-kind", "held").and("contain.text", "Kumokiri");
    // Ciaccona does not hold Woodland Aria: their bar is its R1, with the further refinements behind it
    cy.get('[data-test-weapons-row="Ciaccona"]').should("contain.text", "Woodland Aria").and("contain.text", "not held");
    cy.get('[data-test-weapons-row="Ciaccona"] [data-test-weapons-value]').invoke("text").should("match", PCT);
    // every set-up character scored: the figure stands alone ("3 / 3" next to "1 without a weapon" read as a contradiction)
    cy.get("[data-test-weapons-kpi-scored]").should("have.text", "3");
    cy.get("[data-test-weapons-kpis]").should("contain.text", "1 more is only opened in the calculator");

    // own scope: the whisker (stats only) appears on the signature they do not hold
    cy.get('[data-test-weapons-scope="own"]').click();
    cy.get('[data-test-weapons-row="Ciaccona"] .wv-whisker').should("exist");
    cy.get('[data-test-weapons-scope="team"]').click();
    cy.get('[data-test-weapons-row="Ciaccona"] .wv-whisker').should("not.exist");

    // filters and the not-set-up list
    cy.get('[data-test-weapons-filter="swap"]').click();
    cy.get("[data-test-weapons-row]").should("have.length", 1);
    cy.get('[data-test-weapons-filter="all"]').click();
    cy.get("[data-test-weapons-not-set-up]").check({ force: true });
    cy.get('[data-test-weapons-not-set-up-row="Encore"]').should("contain.text", "Not set up");
    cy.get('[data-test-weapons-sort]').select("name");
    cy.get("[data-test-weapons-row]").first().should("have.attr", "data-test-weapons-row", "Cartethyia");

    // a row opened: the signature ladder R1…R5, the standard 5★ options, the best 4★, the held weapon's next refinement
    cy.get('[data-test-weapons-toggle="Ciaccona"]').click();
    cy.get('[data-test-weapons-detail="Ciaccona"]').should("be.visible");
    for (const r of [1, 2, 3, 4, 5]) cy.get(`[data-test-weapons-option="signature:WoodlandAria:R${r}"]`).should("exist");
    cy.get('[data-test-weapons-option="signature:WoodlandAria:R1"]').should("contain.text", "stats only");
    cy.get('[data-test-weapons-option="refine:Cadenza:R2"]').should("contain.text", "Cadenza R2");
    cy.get('[data-test-weapons-detail="Ciaccona"] [data-test-weapons-option^="standard:"]').should("have.length", 2);
    cy.get('[data-test-weapons-detail="Ciaccona"] [data-test-weapons-option^="four:"]').should("have.length", 1).and("contain.text", "R5");
    cy.get('[data-test-weapons-detail="Ciaccona"] a[href*="prydwen.gg"]').should("have.attr", "target", "_blank");
    cy.get('[data-test-weapons-whatif="Ciaccona"]').should("have.attr", "href").and("contain", "/my-rankings?focus=Ciaccona");
    // a reload is served from the tab's cache, the open row from the focus link
    cy.reload();
    cy.get('[data-test-weapons-row="Ciaccona"]', { timeout: 60000 }).should("exist");
    cy.get("[data-test-weapons-skeleton]").should("not.exist");
    cy.get(".wv-foot").should("contain.text", "kept for this tab");
  });

  it("one resonator set up, no team of three: the tile says there is no team figure yet, and its button shows their own gain with focus kept", () => {
    cy.viewport(1440, 900);
    cy.visit("/weapons", seed({ alone: true }));
    cy.get('[data-test-weapons-kpi-empty="refine"]', { timeout: 120000 }).should("contain.text", "No team figure yet");
    cy.get("[data-test-weapons-kpis]").should("not.contain.text", "Nothing left to add");
    cy.get("[data-test-weapons-kpi-own]").should("have.length", 1).focus();
    cy.get("[data-test-weapons-kpi-own]").click();
    cy.get("[data-test-weapons-kpi-own]").should("not.exist");
    cy.get('[data-test-weapons-scope="own"]').should("have.attr", "aria-checked", "true");
    cy.focused().should("have.class", "wv-kpi").find(".wv-kpi__value").invoke("text").should("match", PCT_FINE);
  });

  it("names both team figures when a teammate's Team Buffs panel is set by hand (hunt 2, item 8)", () => {
    // Cartethyia's exported panel names Ciaccona + Chisa. Without its stale Woodland Aria tick, Ciaccona's new weapon
    // reaches them only once that panel is changed: /weapons counts it changed, /account and Teams read it as set
    cy.viewport(412, 915);
    const visit = seed({ fontScale: 1.3 });
    cy.visit("/weapons", {
      ...visit,
      onBeforeLoad(win: Window) {
        visit.onBeforeLoad(win);
        const character = JSON.parse(win.localStorage.getItem("character")!);
        delete character.characters.Cartethyia.teamBuffs.buffs.WoodlandAriaAeroShred;
        win.localStorage.setItem("character", JSON.stringify(character));
      },
    });
    cy.get('[data-test-weapons-row="Ciaccona"]', { timeout: 120000 }).scrollIntoView();
    cy.get('[data-test-weapons-row="Ciaccona"] [data-test-weapons-row-as-set]').invoke("text").should("match", /^panel as set .*%$/);
    cy.get('[data-test-weapons-toggle="Ciaccona"]').click();
    cy.get('[data-test-weapons-as-set="signature:WoodlandAria:R1"]').scrollIntoView().invoke("text").should("match", /^panel as set .*%$/);
    cy.get('[data-test-weapons-detail="Ciaccona"] [data-test-weapons-panel-note]')
      .scrollIntoView()
      .should("be.visible")
      .and("contain.text", "Two team figures: Cartethyia has the Team Buffs panel set by hand")
      .and("contain.text", "Invest next on My account shows that figure");
    expectNoHorizontalScroll("an opened row with two team figures");
    // Cartethyia's own options follow nobody's panel: one team figure each, no note
    cy.get('[data-test-weapons-toggle="Cartethyia"]').scrollIntoView().click();
    cy.get('[data-test-weapons-detail="Cartethyia"]').should("be.visible").find("[data-test-weapons-panel-note]").should("not.exist");
  });

  it("opens the row a /my-rankings link points at", () => {
    cy.viewport(1440, 900);
    cy.visit("/weapons?focus=Chisa", seed());
    cy.get('[data-test-weapons-detail="Chisa"]', { timeout: 120000 }).should("be.visible");
    cy.get('[data-test-weapons-detail="Chisa"] [data-test-weapons-option="signature:Kumokiri:R2"]').should("exist");
    cy.get('[data-test-weapons-calculator="Chisa"]').click();
    cy.location("pathname").should("eq", "/");
  });

  it("ranks a weapon selector off the chart and a resonator selector through wuwa_calc", () => {
    cy.viewport(1440, 900);
    cy.visit("/weapons?tab=selector", seed());
    cy.title().should("contain", "Weapon value");
    cy.get('[data-test-weapons-pool="standard-weapon"]').click();
    // the version and the date are the data file's own (hand-entered per game version; the unit test ties them to the
    // newest released version), so a refresh of the file never has to touch this line
    cy.readFile("src/sim/weaponValue/data/pools.json").then((file: { checked: string; pools: Array<{ id: string; version: string }> }) => {
      const pool = file.pools.find((p) => p.id === "standard-weapon")!;
      cy.get("[data-test-weapons-pool-source]").should("contain.text", `Selector list for ${pool.version}, last checked ${file.checked}`);
    });
    cy.get("[data-test-weapons-pool-item]").should("have.length", 10);
    cy.get("[data-test-weapons-pick]", { timeout: 120000 }).should("have.length", 10);
    // Emerald of Genesis: a sword — Cartethyia is the only sword user here
    cy.get('[data-test-weapons-pick="EmeraldOfGenesis"] button').click();
    // the ten stand in the list before the scores do: an opened one fills in when the scoring ends
    cy.get('[data-test-weapons-pick="EmeraldOfGenesis"] .sc-uses li', { timeout: 120000 }).should("have.length", 1).and("contain.text", "Cartethyia");
    // leave an option out (not in your copy of the selector)
    cy.get('[data-test-weapons-pool-item="BosonAstrolabe"]').click();
    cy.get("[data-test-weapons-pick]").should("have.length", 9);

    // the standard resonator pick, solved on demand
    cy.get('[data-test-weapons-pool="standard-resonator"]').click();
    cy.get("[data-test-weapons-pool-item]").should("have.length", 5);
    cy.get("[data-test-weapons-selector-run]", { timeout: 120000 }).should("not.be.disabled").click();
    cy.get("[data-test-weapons-pick]", { timeout: 180000 }).should("have.length", 5);
    cy.get('[data-test-weapons-pick="Encore"]').should("have.attr", "data-status").and("match", /^(no-teams|new)$/);
    cy.get('[data-test-weapons-pick="Jianxin"]').should("exist");
    cy.get('[data-test-weapons-pick="Verina"] button').click();
    cy.get('[data-test-weapons-pick-rankings="Verina"]').should("have.attr", "href").and("contain", "/rankings#tc=mine");

    // the Moonlit Path pool says to check it in game; a custom pool takes released resonators only
    cy.get('[data-test-weapons-pool="moonlit-path"]').should("contain.text", "check in game").click();
    cy.get("[data-test-weapons-pool-source]").should("contain.text", "check the pick in game");
    cy.get('[data-test-weapons-pool="custom"]').click();
    cy.get("[data-test-weapons-custom-input]").type("Phoe");
    cy.get('[data-test-weapons-custom-suggestion="Phoebe"]').click();
    cy.get('[data-test-weapons-pool-item="Phoebe"]').should("exist");
    cy.get("[data-test-weapons-custom-input]").type("Shore{enter}");
    cy.get('[data-test-weapons-pool-item="Shorekeeper"]').should("exist");
    cy.get("[data-test-weapons-custom-input]").type("Lily");
    cy.get('[data-test-weapons-custom-suggestion="Lily"]').should("exist"); // released with 3.8
    cy.get("[data-test-weapons-custom-input]").clear().type("Nobody");
    cy.get("[data-test-weapons-custom-suggestion]").should("not.exist");
    cy.get(".sc-suggest__none").should("contain.text", "No released resonator");
  });

  it("writes the tiles' second lines out on a laptop, the longest one too (batch 36)", () => {
    cy.viewport(1280, 720);
    cy.visit("/weapons", seed());
    cy.get("[data-test-weapons-progress]", { timeout: 120000 }).should("not.exist");
    cy.get(".wv-kpi--scored .wv-kpi__sub").should(($s) => {
      $s[0]!.textContent = "14 more are only opened in the calculator"; // an account with 27 set up; it was cut 14 px short
      expect($s[0]!.scrollWidth, "the line's words fit its tile").to.be.at.most($s[0]!.clientWidth);
      expect($s[0]!.getBoundingClientRect().bottom, "inside the tile").to.be.at.most($s[0]!.closest(".wv-kpi")!.getBoundingClientRect().bottom);
    });
  });

  it("reads as cards on a phone at 130 % text, with the options in a sheet", () => {
    for (const [width, height, fontScale] of [
      [412, 915, 1.3],
      [360, 800, 1],
    ]) {
      cy.viewport(width, height);
      cy.visit("/weapons", seed({ fontScale, verina: true }));
      cy.get('[data-test-weapons-row="Ciaccona"]', { timeout: 120000 }).scrollIntoView();
      cy.get('[data-test-weapons-row="Ciaccona"]').should("be.visible");
      cy.get("[data-test-weapons-progress]", { timeout: 120000 }).should("not.exist");
      expectNoHorizontalScroll(`/weapons ${width} px`);
      // no jump while scoring (perf-04): the list's first paint already holds a skeleton per set-up character, and the
      // top tile already has the figure's shape (it filled a second later and pushed the page down: CLS 0.37 on a phone)
      cy.window().its("__wvFirstPaint").should("deep.equal", { skeletons: 4, heroBody: true });
      cy.get('[data-test-weapons-row="Ciaccona"]').then(($row) => expect($row[0].getBoundingClientRect().right, "card inside the viewport").to.be.at.most(width));
      // a note in place of the bar ("No team figure — …") wraps on a phone: it stays inside its card (gear-more-01)
      cy.get(".wv-track__note").should("have.length.at.least", 1);
      cy.get(".wv-track__note").each(($note) => {
        const note = $note[0];
        expect(note.scrollHeight, `"${note.textContent}" not cut`).to.be.at.most(note.clientHeight + 1);
        const btn = note.closest(".wv-row__btn")!.getBoundingClientRect();
        expect(note.getBoundingClientRect().bottom, `"${note.textContent}" inside its card`).to.be.at.most(btn.bottom);
      });
      cy.get('[data-test-weapons-toggle="Ciaccona"]').click();
      cy.get('[data-test-weapons-detail="Ciaccona"] thead').should("have.css", "display", "none");
      expectNoHorizontalScroll(`/weapons ${width} px (row open)`);
      cy.get("[data-test-weapons-options]").should("be.visible").click();
      cy.get("[data-test-weapons-sheet]").should("be.visible");
      // modal for the keyboard (gear-more-07): focus is inside the sheet and the page behind it is inert
      cy.focused().should(($el) => expect($el[0].closest("[data-test-weapons-sheet]"), "focus inside the sheet").to.exist);
      cy.get("[data-test-weapons]").should(($page) => expect($page[0].closest("[inert]"), "the page behind is inert").to.exist);
      // a finger on the dim or at the panel's end does not scroll the page behind (a swipe there scrolled it 820 px)
      cy.get("[data-test-weapons-sheet]").should("have.css", "touch-action", "none");
      cy.get(".wv-sheet__panel").should("have.css", "overscroll-behavior-y", "contain");
      cy.get('[data-test-weapons-sheet-scope="own"]').click();
      // the chosen option is said, not only coloured
      cy.get('[data-test-weapons-sheet-scope="own"]').should("have.attr", "aria-pressed", "true");
      cy.get("[data-test-weapons-sheet-close]").click();
      cy.get("[data-test-weapons-sheet]").should("not.exist");
      cy.focused().should("have.attr", "data-test-weapons-options");
      // Escape closes it from anywhere, focus back on the button
      cy.get("[data-test-weapons-options]").click();
      cy.get("[data-test-weapons-sheet]").should("be.visible");
      cy.focused().type("{esc}");
      cy.get("[data-test-weapons-sheet]").should("not.exist");
      cy.focused().should("have.attr", "data-test-weapons-options");
      // leaving the page with the sheet open (Back on a phone) leaves nothing inert behind
      cy.get("[data-test-weapons-options]").click();
      cy.get("[data-test-weapons-sheet]").should("be.visible");
      cy.window().then((win) => (win.document.querySelector("#wt-app") as unknown as { __vue_app__: { config: { globalProperties: { $router: { push(p: string): void } } } } }).__vue_app__.config.globalProperties.$router.push("/today"));
      cy.get("[data-test-today-checklist]").should("be.visible");
      cy.get("[inert]").should("not.exist");
      cy.go("back");
      cy.get("[data-test-weapons-options]").should("be.visible");
      cy.get("[data-test-weapons-sheet]").should("not.exist");
      cy.get("[inert]").should("not.exist");
      cy.get('[data-test-weapons-tab="selector"]').click();
      cy.get('[data-test-weapons-pool="standard-weapon"]').click();
      cy.get("[data-test-weapons-pick]", { timeout: 60000 }).should("have.length", 10);
      expectNoHorizontalScroll(`/weapons selector ${width} px`);
    }
  });
});
