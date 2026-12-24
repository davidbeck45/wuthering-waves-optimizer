// Wuthering Tools+ (batch 36): Ryan's screens tuned from outside (src/sim/ui/screens/*.css). Where things stand, on a phone at
// 130 % text and on a desktop: each case measures what a player sees first, because the rules hang on Ryan's own markup and a
// change there drops them without a word.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

function seeded(fontScale = 1, more?: (win: Window) => void) {
  return {
    onBeforeLoad(win: Window) {
      win.localStorage.setItem("character", configOptimizer.data.character);
      win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      win.localStorage.setItem("teamRotations", JSON.stringify({ teams: TEAMS, favoriteTeamIds: [], favoritePresetNames: [] }));
      win.sessionStorage.removeItem("teamRotationsActiveTeamId");
      win.localStorage.setItem("settings", JSON.stringify({ config: { useClassicUi: false }, labs: {} }));
      more?.(win);
    },
    onLoad(win: Window) {
      const style = win.document.createElement("style");
      style.textContent = `html { font-size: ${fontScale * 100}%; } * { scrollbar-width: none !important; }`;
      win.document.head.appendChild(style);
    },
  };
}

const LONG_NAME = "Cartethyia · Ciaccona + Chisa · S6R5 DPS · S2R1/S0R1 team (wuwa_calc)";
const ACTIONS = JSON.parse(configOptimizer.data.character).characters.Cartethyia.rotations[0].actions as Record<string, unknown>[];
const TEAMS = ["t1", "t2"].map((id, i) => ({
  id,
  name: i ? "Second team" : LONG_NAME,
  characterIds: ["Cartethyia", "Ciaccona", "Chisa"],
  buildIds: [null, null, null],
  actions: ACTIONS.map((action, n) => ({ ...action, id: `${id}-${n}`, slot: 0, order: n + 1 })),
  duration: null,
  enemyConfig: {},
}));

const PHONES = [[412, 915], [360, 780]] as const;
const noSidewaysScroll = (what: string) =>
  cy.document().should((doc) => expect(doc.documentElement.scrollWidth, `${what}: no sideways scroll`).to.be.at.most(doc.documentElement.clientWidth));

describe("Teams", () => {
  it("keeps the list view inside a phone's screen, with the bottom bar and Tools+ on it", () => {
    for (const [width, height] of PHONES) {
      cy.viewport(width, height);
      cy.visit("/teams", seeded(1.3, (win) => win.localStorage.setItem("teamRotationsViewMode", "list")));
      cy.get("[data-test-team-rotations-view-list]").should("have.class", "btn-active");
      cy.get("[data-test-team-rotations-total-dmg]").should("have.length", 2).first().should("contain.text", "Total DMG");
      noSidewaysScroll(`list view at ${width}`);
      cy.get("[data-test-nav-bottom-bar]").should(($bar) => {
        expect($bar[0]!.getBoundingClientRect().bottom, "the bottom bar ends at the screen's edge").to.be.closeTo(height, 2);
      });
      cy.get("[data-test-team-rotations-total-dmg]").first().should(($d) => expect($d[0]!.getBoundingClientRect().right).to.be.at.most(width));
    }
  });

  it("shows an open team's full header at the top of the page on a desktop", () => {
    cy.viewport(1440, 900);
    cy.visit("/teams?team=t1", seeded());
    cy.get('[data-test-team-rotation-summary-stuck="false"] h2').should("be.visible").and("contain.text", LONG_NAME);
    // under Cypress the header never folds (its observer measures the outer window), so the mark itself is held clear of the
    // 80 px the header takes for the nav's height
    cy.get("[data-test-team-rotation-summary]").should(($h) => {
      expect($h[0]!.previousElementSibling!.getBoundingClientRect().top, "the mark that folds the header").to.be.greaterThan(80);
    });
  });

  it("keeps the folded header's buttons on the screen of a laptop, in German too", () => {
    const width = 1280;
    for (const language of ["en", "de"]) {
      cy.viewport(width, 720);
      cy.visit("/teams?team=t1", seeded(1, (win) => {
        win.localStorage.setItem("settings", JSON.stringify({ config: { useClassicUi: false, language }, labs: {} }));
        // the header folds by an observer that measures the outer window here; told to measure the page, it works as for a player.
        // It reads the first of the entries it is handed: a jump right after opening hands it two at once, so only the newest goes on
        const Real = win.IntersectionObserver;
        win.IntersectionObserver = function (cb: IntersectionObserverCallback, o?: IntersectionObserverInit) {
          return new Real((entries, observer) => cb(entries.slice(-1), observer), { ...o, root: o?.root ?? win.document });
        } as unknown as typeof IntersectionObserver;
      }));
      cy.get('[data-test-team-rotation-summary-stuck="false"]').should("exist");
      cy.get(".rotation__action").eq(6).scrollIntoView();
      cy.get('[data-test-team-rotation-summary-stuck="true"] [data-test-team-rotation-summary-view-summary]').should(($b) => {
        expect($b.text().trim(), "the language is in").to.match(language === "en" ? /View Summary/ : /^(?!View)/);
        // this account's figures are short: a real team's fill the row
        $b.parent().children("span.shrink-0.font-semibold")[0]!.textContent = "Normal: 3,020,084 / Average: 9,929,723 / Crit: 10,310,159 · 300,749 DPS (frame data, avg)";
        const summary = $b[0]!.getBoundingClientRect();
        expect(summary.right, `View Summary in ${language} at ${width}`).to.be.at.most(width);
        expect($b.prev()[0]!.getBoundingClientRect().top, "beside View Damages").to.be.closeTo(summary.top, 2);
      });
      noSidewaysScroll(`an open team in ${language} at ${width}`);
    }
  });

  it("keeps an action's name out from under Delete, and Change Build on its own line, on a tablet", () => {
    cy.viewport(768, 1024);
    cy.visit("/teams?team=t1", seeded());
    cy.get(".rotation__action__info > .name").should("have.length.greaterThan", 1).first().should(($name) => {
      const label = $name.children("span").last()[0]!;
      label.textContent = "Resonance Liberation - Blade of Howling Squall and one more long name to fill the row DMG";
      const del = $name.closest(".rotation__action").find("[data-test-rotation-action-remove]")[0]!.getBoundingClientRect();
      expect(label.getBoundingClientRect().right, "the name ends before Delete").to.be.at.most(del.left);
    });
    cy.get('[data-test="team-rotation-slot-build-select-0"]').should(($b) => {
      const box = $b[0]!.getBoundingClientRect();
      const change = $b.children().last()[0]!.getBoundingClientRect();
      expect(change.bottom, "Change Build stands inside its button").to.be.at.most(box.bottom + 1);
      expect(change.top).to.be.at.least(box.top - 1);
    });
  });

  it("shows the first team on the first screen, with the view, the filters and New Team in one row", () => {
    for (const [width, height, firstBy, scale] of [[412, 915, 500, 1.3], [360, 780, 560, 1.3], [1440, 900, 420, 1]] as const) {
      cy.viewport(width, height);
      cy.visit("/teams", seeded(scale));
      cy.get("[data-test-team-rotations-item]").first().should(($card) => expect($card[0]!.getBoundingClientRect().top, `first team at ${width}`).to.be.lessThan(firstBy));
      noSidewaysScroll(`teams at ${width}`);
      if (width < 768) {
        cy.get("[data-test-filter-panel-toggle]").should(($filters) => {
          const add = Cypress.$("[data-test-team-rotations-new]")[0]!.getBoundingClientRect();
          expect(Math.abs($filters[0]!.getBoundingClientRect().top - add.top), "one row").to.be.lessThan(4);
          expect(add.height, "New Team takes a finger").to.be.at.least(44);
        });
        // a filter that finds nothing keeps the row where it was
        cy.get("[data-test-filter-panel-toggle]").click();
        cy.get("[data-test-team-rotations-favorites-filter]").should(($fav) => {
          const row = Cypress.$("[data-test-filter-panel-toggle]")[0]!.getBoundingClientRect();
          expect($fav[0]!.getBoundingClientRect().top, "the filters open under their button").to.be.greaterThan(row.bottom);
        }).click();
        cy.get("[data-test-team-rotations-no-matches]").should("be.visible");
        cy.get("[data-test-filter-panel-clear]").should("be.visible").click();
        cy.get("[data-test-team-rotations-item]").should("have.length", 2);
      }
    }
  });
});

describe("Inventory", () => {
  it("shows the first echo on the first screen", () => {
    for (const [width, height, firstBy, scale] of [[412, 915, 400, 1.3], [360, 780, 460, 1.3], [1440, 900, 320, 1]] as const) {
      cy.viewport(width, height);
      cy.visit("/inventory", seeded(scale));
      cy.get("[data-test-inventory-quality-status][data-state='done']", { timeout: 60000 }).should("contain.text", "Press an echo's chip for why");
      cy.get(".echoes__list__items > *").first().should(($echo) => expect($echo[0]!.getBoundingClientRect().top, `first echo at ${width}`).to.be.lessThan(firstBy));
      noSidewaysScroll(`inventory at ${width}`);
    }
  });
});

describe("Convene on a phone", () => {
  it("keeps the answer on the screen while the form is filled, never over the field in use", () => {
    for (const [width, height] of PHONES) {
      cy.viewport(width, height);
      cy.visit("/convene", seeded(1.3));
      cy.get("[data-test-convene-astrite]").clear().type("12000");
      const answer = () => cy.contains(".results-content > p", "Chance to reach your goal");
      const barTop = () => Cypress.$("[data-test-nav-bottom-bar]")[0]!.getBoundingClientRect().top;
      answer().should(($p) => {
        const r = $p[0]!.getBoundingClientRect();
        expect(r.bottom, `the answer ends above the bottom bar at ${width}`).to.be.at.most(barTop() + 1);
        expect(r.height, "one line").to.be.lessThan(56);
      });
      for (const field of ["[data-test-convene-lunite]", "[data-test-convene-wishes]", "[data-test-convene-astrite]"]) {
        // the way a finger or the Tab key gets there: the browser brings the field into view by itself
        cy.get(field).then(($f) => $f[0]!.focus());
        answer().should(($p) => {
          const a = $p[0]!.getBoundingClientRect();
          const f = Cypress.$(field)[0]!.getBoundingClientRect();
          expect(f.bottom <= a.top + 1 || f.top >= a.bottom - 1, `${field} is clear of the answer at ${width}`).to.equal(true);
        });
      }
      noSidewaysScroll(`convene at ${width}`);
      cy.get(".results-content > p").eq(1).scrollIntoView().should("be.visible").and("contain.text", "Average");
    }
  });
});

describe("A tab has its own address", () => {
  it("keeps Presets and Backup & Restore over a reload, and Back returns to the tab before", () => {
    cy.viewport(1440, 900);
    cy.visit("/inventory?cost=4", seeded());
    cy.contains("a, button", /^Presets$/).click();
    cy.location("search").should("include", "tab=presets").and("include", "cost=4");
    cy.get(".presets__header").should("be.visible");
    cy.reload();
    cy.get(".presets__header").should("be.visible");
    cy.go("back");
    cy.location("search").should("eq", "?cost=4");
    cy.get(".echoes__header").should("be.visible");
    cy.visit("/settings", seeded());
    cy.contains("a, button", "Backup & Restore").click();
    cy.location("search").should("eq", "?section=backup-restore");
    cy.reload();
    cy.get("[data-test-settings-export-copy]").should("be.visible");
    cy.go("back");
    cy.get("[data-test-use-classic-ui]").should("exist");
  });
});
