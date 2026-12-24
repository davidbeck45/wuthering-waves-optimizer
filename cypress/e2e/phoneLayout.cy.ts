// Wuthering Tools+ on a phone: no page-wide horizontal scroll on any route, the nav's plus icon
// inside the viewport (classic: clear of the utility menu), and the plus tables reflowed into cards below 768 px.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

const PHONE = { width: 360, height: 800 }; // the narrowest common Android viewport

function expectNoHorizontalScroll(route: string): void {
  cy.document().then((doc) => {
    expect(doc.documentElement.scrollWidth, `${route} page width`).to.be.at.most(doc.documentElement.clientWidth);
  });
}

// classic: the plus icon is the bar's last link, left of the theme button; v3 (Ryan's #668): it ends his phone header,
// which has no theme button (that moved under More)
function expectNavFits(route: string): void {
  cy.get("[data-test-nav-rankings]").should("be.visible");
  cy.get("[data-test-nav-rankings]").then(($last) => {
    const last = $last[0].getBoundingClientRect();
    const width = $last[0].ownerDocument.documentElement.clientWidth; // the test's own viewport (360, or 412 for the S26)
    expect(last.right, `${route} nav: last icon inside the viewport`).to.be.at.most(width);
    const theme = Cypress.$('[aria-label="Change Theme"]:visible')[0];
    if (theme) expect(last.right, `${route} nav: last icon vs theme button`).to.be.at.most(theme.getBoundingClientRect().left + 1);
  });
}

// Wuthering Tools+ Ask button (src/sim/shell/PlusShell.vue): it must not sit on any of these elements' buttons once
// it has settled. Retried (`should`, not `then`): when a click's scroll-into-view tucks Ryan's bottom bar, Ask and a
// plus bar slide down together over 0.2 s (phone.css § 16) and Ask passes over the bar on its way off the screen. With
// Electron drawing frames (CI under Xvfb) a single read could land mid-slide.
function expectAskClearOf(selector: string, what: string): void {
  cy.get("[data-test-ai-open]").should(($ask) => {
    // on a v3 phone Ask is a button in Ryan's header (src/sim/nav/PlusHeaderAsk.vue, batch 6): the page scrolls under
    // the header, not under Ask, and there is no floating button to sit on anything
    if ($ask[0].closest(".nav-phone-header")) {
      expect(Cypress.$(".wt-ask-button"), `${what}: no floating Ask`).to.have.length(0);
      return;
    }
    const a = $ask[0].getBoundingClientRect();
    Cypress.$(selector).each((_, el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const overlap = r.left < a.right && r.right > a.left && r.top < a.bottom && r.bottom > a.top;
      expect(overlap, `${what}: Ask over "${(el.textContent ?? "").trim().slice(0, 30)}"`).to.equal(false);
    });
  });
}

// Content cut off at the right edge of the calculator's sections. `.calculations__screens` is `overflow-x: hidden`, so a
// section that grew too wide never scrolls sideways and the scrollWidth checks can't see it (2026-11-02 core audit H1 /
// M2): this looks for the innermost visible elements whose right edge passes the page, hidden by an ancestor or not,
// except inside a scroller that scrolls on purpose.
function expectNothingCutOff(what: string): void {
  // `should`, not `then`: the build card is a 1920 px canvas that a ResizeObserver scales to the screen a frame after it
  // mounts, so one reading can catch it at full size on a loaded machine (red once in batch 30); a real cut stays cut
  cy.document().should((doc) => {
    const win = doc.defaultView!;
    const width = doc.documentElement.clientWidth;
    const shown = (el: Element): boolean => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && (el as HTMLElement).checkVisibility({ checkOpacity: true, checkVisibilityCSS: true });
    };
    const past = (el: Element): boolean => el.getBoundingClientRect().right > width + 1;
    const cut: string[] = [];
    for (const el of doc.querySelectorAll(".calculations__screens *")) {
      if (!past(el) || !shown(el) || [...el.children].some((child) => past(child) && shown(child))) continue;
      // Ryan's build card backdrop (#697) is blurred art drawn 20 % wider than the card and clipped by it on purpose
      if (el.closest(".build-card-backdrop")) continue;
      let scroller = false;
      for (let a = el.parentElement; a && a !== doc.body && !scroller; a = a.parentElement) {
        scroller = /(auto|scroll)/.test(win.getComputedStyle(a).overflowX) && a.scrollWidth > a.clientWidth + 1;
      }
      if (!scroller) cut.push(`<${el.tagName.toLowerCase()}> "${(el.textContent ?? "").trim().slice(0, 40)}" ends at ${Math.round(el.getBoundingClientRect().right)}`);
    }
    expect(cut, `${what}: cut off at the right edge of a ${width} px page`).to.deep.equal([]);
  });
}

// Inside the screen is not enough once a grid item may shrink (phone.css § 30): a label's text must also end inside its
// own box (Custom Buffs' "Defense" ran under its Flat box at 412 px, and all three labels were covered at 360).
function expectTextInsideItsBox(selector: string, what: string): void {
  cy.document().then((doc) => {
    const over: string[] = [];
    for (const el of doc.querySelectorAll(selector)) {
      const range = doc.createRange();
      range.selectNodeContents(el);
      const rects = [...range.getClientRects()];
      if (!rects.length) continue;
      const end = Math.max(...rects.map((r) => r.right));
      const edge = el.getBoundingClientRect().right;
      if (end > edge + 1) over.push(`"${(el.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 30)}" ends at ${Math.round(end)}, its box at ${Math.round(edge)}`);
    }
    expect(over, `${what}: runs past its box`).to.deep.equal([]);
  });
}

// v3 with the Cartethyia fixture and the phone's text size; `character` overrides the stored characters
function v3Phone(fontScale: number, character: string = configOptimizer.data.character as string) {
  return {
    onBeforeLoad(win: Window) {
      win.localStorage.setItem("character", character);
      win.localStorage.setItem("inventory", configOptimizer.data.inventory as string);
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
    onLoad(win: Window) {
      const style = win.document.createElement("style");
      style.textContent = `html { font-size: ${fontScale * 100}%; }`;
      win.document.head.appendChild(style);
    },
  };
}

// /today reads Kuro's news feed: answer it from the unit-test fixtures (the 3.7 patch notes) so the page has events to lay out
function interceptKuroNews(): void {
  const news = "https://hw-media-cdn-mingchao.kurogame.com/akiwebsite/website2.0/json/G152/en";
  cy.readFile("src/sim/today/__fixtures__/kuroMenu.json").then((body) => cy.intercept("GET", `${news}/ArticleMenu.json`, { body }));
  cy.readFile("src/sim/today/__fixtures__/patch37.json").then((patch) =>
    cy.intercept("GET", `${news}/article/*.json`, (req) => req.reply(req.url.endsWith("/5571.json") ? { body: patch } : { statusCode: 404, body: "" })),
  );
}

// (Optimize team's phone tests, which ran a team through the teamOptimizer lab, were retired 2026-11-30 with Ryan's #749.)

describe("phone layout", () => {
  beforeEach(() => {
    cy.viewport(PHONE.width, PHONE.height);
  });

  it("keeps every page inside the viewport and the nav icons clear of the utility menu", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    interceptKuroNews();
    for (const route of ["/", "/inventory", "/convene", "/teams", "/settings", "/info", "/updates", "/my-rankings", "/account", "/energy", "/today", "/build-team", "/build-team?mode=account", "/build-history", "/backups", "/kit", "/buffs", "/whats-new"]) {
      cy.visit(route);
      cy.get(".navbar").should("be.visible");
      expectNavFits(route);
      expectNoHorizontalScroll(route);
    }
    // the classic settings tab strip wraps instead of pushing the page wide
    cy.visit("/settings");
    cy.get("[data-test-settings-labs]").should("be.visible");
    expectNoHorizontalScroll("/settings");
  });

  // Wuthering Tools+ build-my-team: the plan and the result at 360 px (v3, a saved team of the three seeded through
  // onBeforeLoad; cypress/e2e/buildTeam.cy.ts has the full flow at 412 px / 130 %)
  it("keeps /build-team's plan and result inside 360 px", () => {
    const character = JSON.parse(configOptimizer.data.character);
    character.characters.Ciaccona = { weapon: "WoodlandAria" };
    character.characters.Chisa = { weapon: "Kumokiri" };
    const team = { id: "btphone", name: "Phone team", characterIds: ["Cartethyia", "Ciaccona", "Chisa"], buildIds: [null, null, null], actions: [], duration: null, enemyConfig: {} };
    cy.visit("/build-team?team=btphone", {
      onBeforeLoad(win) {
        win.localStorage.setItem("character", JSON.stringify(character));
        win.localStorage.setItem("inventory", configOptimizer.data.inventory);
        win.localStorage.setItem("teamRotations", JSON.stringify({ teams: [team], favoriteTeamIds: [], favoritePresetNames: [] }));
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.config = { ...settings.config, useClassicUi: false };
        win.localStorage.setItem("settings", JSON.stringify(settings));
      },
    });
    cy.get('[data-test-build-team][data-phase="plan"]', { timeout: 90000 }).should("exist");
    expectNoHorizontalScroll("/build-team plan");
    cy.get("[data-test-build-team-run]").click();
    cy.get('[data-test-build-team][data-phase="result"]', { timeout: 90000 }).should("exist");
    cy.get("[data-test-build-team-result]:visible").should("have.length", 1);
    expectNoHorizontalScroll("/build-team result");
  });

  // the member card's title at 360 px and 130 % text: "Yangyang: Xuanling" read "Yangyan…" beside the avatar and the
  // order arrows (2026-11-08 hunt, L5). The card carries the short name, and no name is cut: what does not fit beside
  // the arrows or the Save switch sends them to a second row
  it("says each member's whole name on /build-team's cards at 360 px and 130 % text", () => {
    const character = JSON.parse(configOptimizer.data.character);
    character.characters.YangyangXuanling = { weapon: "AzureOath" };
    character.characters.Chisa = { weapon: "Kumokiri" };
    const team = { id: "btname", name: "Name team", characterIds: ["YangyangXuanling", "Cartethyia", "Chisa"], buildIds: [null, null, null], actions: [], duration: null, enemyConfig: {} };
    cy.visit("/build-team?team=btname", {
      onBeforeLoad(win) {
        win.localStorage.setItem("character", JSON.stringify(character));
        win.localStorage.setItem("inventory", configOptimizer.data.inventory);
        win.localStorage.setItem("teamRotations", JSON.stringify({ teams: [team], favoriteTeamIds: [], favoritePresetNames: [] }));
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.config = { ...settings.config, useClassicUi: false };
        win.localStorage.setItem("settings", JSON.stringify(settings));
      },
      onLoad(win) {
        const style = win.document.createElement("style");
        style.textContent = "html { font-size: 130%; }";
        win.document.head.appendChild(style);
      },
    });
    cy.get('[data-test-build-team][data-phase="plan"]', { timeout: 90000 }).should("exist");
    const whole = (id: string, text: string, full: string): void => {
      cy.get(`[data-test-build-team-switch="${id}"]`).click();
      cy.get(`[data-test-build-team-plan="${id}"] [data-test-build-team-card-name]`)
        .should("be.visible")
        .and("have.text", text)
        .and("have.attr", "title", full)
        .and(($name) => expect($name[0]!.scrollWidth, `${text} is not cut`).to.be.at.most($name[0]!.clientWidth + 1));
    };
    whole("YangyangXuanling", "Xuanling", "Yangyang: Xuanling");
    whole("Cartethyia", "Cartethyia", "Cartethyia");
    expectNoHorizontalScroll("/build-team plan at 130%");
  });

  it("keeps the wuwa_calc rankings page inside the viewport with its phone controls", () => {
    cy.visit("/rankings");
    // Search sits in the account bar's chip row; the credit and the My roster link moved into the ⋯ menu
    cy.get("[data-test-rankings-search]", { timeout: 60000 }).should("be.visible");
    expectNavFits("/rankings");
    expectNoHorizontalScroll("/rankings");
    cy.get("[data-test-rankings-switch-mine]").should("not.be.visible");
    cy.get("[data-test-rankings-menu]").click();
    cy.get("[data-test-rankings-menu-my-rankings]").should("be.visible");
    cy.get("[data-test-rankings-menu-credit]").should("be.visible").and("have.attr", "href", "https://github.com/Riley31415/wuwa_calc");
  });

  it("reflows the roster ranking tables into cards", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/my-rankings");
    cy.myRankingsRow("Cartethyia");
    cy.get("[data-test-my-rankings-characters] thead").should("not.be.visible");
    cy.get('[data-test-my-rankings-row="Cartethyia"]').should("have.css", "display", "grid");
    cy.get('[data-test-my-rankings-row="Cartethyia"] [data-test-my-rankings-damage]').should("be.visible");
    expectNoHorizontalScroll("/my-rankings");
    // the row opens into its tabs under its card, What if first
    cy.get('[data-test-my-rankings-expand="Cartethyia"]').click();
    cy.get('[data-test-my-rankings-whatif="Cartethyia"]').click();
    cy.get('[data-test-my-rankings-whatif-panel="Cartethyia"]').should("be.visible");
    expectNoHorizontalScroll("/my-rankings (what-if open)");
    // the substat weights panel: a grid of short labels, the bar column dropped
    cy.get('[data-test-my-rankings-substats="Cartethyia"]').click();
    cy.get("[data-test-my-rankings-substats-result]", { timeout: 120000 }).should("be.visible");
    cy.get('[data-test-my-rankings-substat="CritRate"]').should("be.visible");
    expectNoHorizontalScroll("/my-rankings (substats open)");
    // desktop keeps the table
    cy.viewport(1440, 900);
    cy.get("[data-test-my-rankings-characters] thead").should("be.visible");
    cy.get('[data-test-my-rankings-row="Cartethyia"]').should("have.css", "display", "table-row");
  });

  it("reflows the calculator's damage tables and echo cards for a phone", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/");
    // Stats & Damages: each attack row is a two-line card (name, then Normal / Average / Crit)
    cy.get(".main-menu-mobile summary").click();
    cy.get('[data-test-calculator-mobile-nav="stats"]').click({ force: true });
    cy.get("table.calculator__damages tbody tr").first().should("have.css", "display", "flex");
    cy.get("table.calculator__damages thead").first().should("have.css", "display", "none");
    expectNoHorizontalScroll("/ (stats)");
    // Echoes: the picture sits beside the name, the actions are one row, nothing is a screen tall
    cy.get(".main-menu-mobile summary").click();
    cy.get('[data-test-calculator-mobile-nav="echoes"]').click({ force: true });
    cy.get(".echo__item .echo__content").first().should("have.css", "display", "grid");
    cy.get(".echo__item .echo__item__actions").first().should("have.css", "flex-direction", "row");
    expectNoHorizontalScroll("/ (echoes)");
    // the character browser lists two cards per row
    cy.get("[data-test-nav-calculator]").click();
    // (the browser dialog reports opacity 0 to Cypress like the importer's - assert the layout)
    cy.get(".characters__list__items")
      .should("exist")
      .and(($grid) => {
        expect($grid.css("grid-template-columns").split(" ").length, "phone browser columns").to.equal(2);
      });
    expectNoHorizontalScroll("/ (character browser)");
  });

  // Wuthering Tools+ "Why this number" (src/sim/anatomy/): the sheet fills a phone, and every part of it stays on screen
  for (const [width, height] of [[412, 915], [360, 800]] as const) {
    it(`keeps the Why this number sheet inside ${width} px at 130 % text`, () => {
      cy.viewport(width, height);
      const character = JSON.parse(configOptimizer.data.character);
      character.characters.Cartethyia.rotations[0].name = "Cartethyia S6R5 Defier's Thorn R5 · Ciaccona + Shorekeeper · S6R5 DPS · S1R1/S6R1 team (wuwa_calc)";
      cy.visit("/my-rankings", {
        onBeforeLoad(win: Window) {
          win.sessionStorage.clear();
          win.localStorage.setItem("character", JSON.stringify(character));
          win.localStorage.setItem("inventory", configOptimizer.data.inventory);
          const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
          settings.config = { ...settings.config, useClassicUi: false };
          win.localStorage.setItem("settings", JSON.stringify(settings));
        },
        onLoad(win: Window) {
          const style = win.document.createElement("style");
          style.textContent = "html { font-size: 130%; }";
          win.document.head.appendChild(style);
        },
      });
      cy.get('[data-test-my-rankings-expand="Cartethyia"]', { timeout: 120000 }).click();
      cy.get('[data-test-why-number="Cartethyia"]').click();
      cy.get("[data-test-anatomy-move]", { timeout: 60000 }).should("have.length.at.least", 6);
      // retried: the sheet slides in, and a single read while it moves found its head past the right edge (seen once
      // with five Cypress runs on one machine; GitHub's two cores are slower still)
      cy.get("[data-test-anatomy-sheet]").should(($d) => {
        const dialog = $d[0] as HTMLDialogElement;
        expect(dialog.getBoundingClientRect().width, "the sheet fills the phone").to.be.at.most(width);
        expect(dialog.scrollWidth, "no sideways scroll in the sheet").to.be.at.most(dialog.clientWidth);
        const over = Array.from(dialog.querySelectorAll<HTMLElement>("*")).filter((el) => el.getBoundingClientRect().right > width + 0.5);
        expect(over.map((el) => el.className), "past the right edge").to.deep.equal([]);
      });
      cy.get("[data-test-anatomy-close]").should(($b) => expect($b[0]!.offsetHeight, "close target").to.be.at.least(40));
      cy.get("[data-test-anatomy-share]").first().should(($b) => expect($b[0]!.offsetHeight, "row target").to.be.at.least(40));
      cy.get('[data-test-anatomy-by="attack"]').should(($b) => expect($b[0]!.offsetHeight, "toggle target").to.be.at.least(40));
      cy.get("[data-test-anatomy-hit-select]").should(($s) => expect($s[0]!.offsetHeight, "picker target").to.be.at.least(40));
    });
  }

  // v3 is the default UI since Ryan #602 (ADR 0038); the support file seeds classic for every other
  // spec here, so this one seeds v3 itself, with the phone's 130 % text and a wuwa_calc-length
  // rotation name as the live result bar's headline. At David's S26 width: at 360 px and 130 % the
  // nav fits a phone by 0.2 px, and Electron's 15 px scrollbar takes more than that.
  it("keeps the v3 calculator and updates pages inside the viewport at 130 % text", () => {
    cy.viewport(412, 915);
    const character = JSON.parse(configOptimizer.data.character);
    character.characters.Cartethyia.rotations[0].name =
      "Cartethyia S6R5 Defier's Thorn R5 · Ciaccona + Shorekeeper · S6R5 DPS · S1R1/S6R1 team (wuwa_calc)";
    const seed = {
      onBeforeLoad(win: Window) {
        win.localStorage.setItem("character", JSON.stringify(character));
        win.localStorage.setItem("inventory", configOptimizer.data.inventory);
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
    cy.visit("/", seed);
    cy.get("[data-test-live-result-bar-hero]").should("contain.text", "(wuwa_calc)");
    expectNavFits("/ (v3)");
    expectNoHorizontalScroll("/ (v3)");
    // the character's name keeps its room beside a long headline (it read "C…" at 412 px / 130 %)
    cy.get("[data-test-live-result-bar-character-open] .truncate").first().then(($name) => {
      expect($name[0].getBoundingClientRect().width, "live result bar: the name's width").to.be.at.least(60);
    });
    // the Rotations panel's detail: the name input on its own line, compact action cards inside the screen
    cy.get('[data-test-calculator-mobile-nav="rotations"]').click({ force: true });
    cy.get("[data-test-rotations-item]").first().click();
    cy.get("[data-test-rotation-name-input]").should("be.visible").then(($input) => {
      expect($input[0].getBoundingClientRect().width, "rotation name input width").to.be.at.least(240);
    });
    cy.get(".rotation__action").should("have.length.at.least", 3);
    cy.get(".rotation__action").each(($card) => {
      const r = $card[0].getBoundingClientRect();
      expect(r.right, "action card inside the screen").to.be.at.most(412);
      // a card listing its own buff overrides (the fixture's first action has 16) is as tall as its list. 300 + one row:
      // Ryan's frames chip has been on every card since #688
      if (!$card.find(".rotation__action__unified-chips").length) expect(r.height, "action card height at 412 px / 130%").to.be.at.most(340);
    });
    expectNoHorizontalScroll("/ rotation detail (v3)");
    cy.visit("/updates", seed);
    cy.get(".page-updates--v3").should("be.visible");
    expectNoHorizontalScroll("/updates (v3)");
    // Wuthering Tools+ /today: one column of cards, the events list filled from the fixture feed
    interceptKuroNews();
    cy.clock(Date.UTC(2026, 9, 26, 4, 0), ["Date"]); // inside 3.7, while the fixture's events run
    cy.visit("/today", seed);
    cy.get("[data-test-today-live-list]").should("contain.text", "Back to Solaris");
    expectNavFits("/today (v3)");
    expectNoHorizontalScroll("/today (v3)");
  });

  // The 2026-10-31 shell audit (src/sim/README.md "Shell refinements"): Settings › Backup & Restore and the tuning
  // planner no longer scroll sideways, the calculator's big number says what it is, and the end of a page always
  // scrolls clear of the Ask button — v3, 130 % text, at David's S26 width and at 360 px.
  it("keeps Settings, the tuning planner and the calculator header inside a phone, with the page end clear of Ask", () => {
    // 360 px at 100 % text: at 130 % Ryan's v3 header fits 360 by 0.2 px, less than Electron's scrollbar (see above)
    const seed = (fontScale: number) => ({
      onBeforeLoad(win: Window) {
        win.localStorage.setItem("character", configOptimizer.data.character);
        win.localStorage.setItem("inventory", configOptimizer.data.inventory);
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.config = { ...settings.config, useClassicUi: false };
        win.localStorage.setItem("settings", JSON.stringify(settings));
      },
      onLoad(win: Window) {
        const style = win.document.createElement("style");
        style.textContent = `html { font-size: ${fontScale * 100}%; }`;
        win.document.head.appendChild(style);
      },
    });
    for (const [width, height, fontScale] of [
      [412, 915, 1.3],
      [360, 800, 1],
    ] as const) {
      cy.viewport(width, height);
      cy.visit("/settings?section=backup-restore", seed(fontScale));
      cy.get("[data-test-settings-export-copy]").should("be.visible");
      expectNoHorizontalScroll(`/settings backup at ${width}`);
      cy.get(".page-settings .file-input").then(($f) => {
        expect($f[0].getBoundingClientRect().right, "file input inside the viewport").to.be.at.most(width);
      });
      cy.scrollTo("bottom");
      expectAskClearOf(".content button, .content a[href], .content input, .content textarea", `/settings backup end at ${width}`);
      cy.visit("/info/tuning-odds", seed(fontScale));
      cy.get("[data-test-tuning-planner]").should("be.visible");
      expectNoHorizontalScroll(`/info/tuning-odds at ${width}`);
      cy.visit("/", seed(fontScale));
      cy.get("[data-test-live-result-bar-hero]").then(($hero) => {
        const caption = $hero[0].ownerDocument.defaultView!.getComputedStyle($hero[0], "::after").content;
        expect(caption, "caption under the big number").to.equal('"avg damage"');
      });
      expectNoHorizontalScroll(`/ (v3) at ${width}`);
    }
  });

  // The v3 Teams editor (Ryan's TeamRotationTeamEditor / SummaryHeader / CalculatorRotationAction, fixed in phone.css
  // § 9 and § 22, night audit 2026-10-31): the team name keeps a line beside View Damages / View Summary, the member
  // cards' stats are captioned and stay in their columns, the build button never draws over Configure / Import and the
  // action cards stay compact — at 360 and 412 px with 130 % text.
  it("keeps the v3 Teams editor's header, member cards and action list inside a phone at 130 % text", () => {
    const character = JSON.parse(configOptimizer.data.character);
    const actions = character.characters.Cartethyia.rotations[0].actions.map((a: Record<string, unknown>, i: number) => ({ ...a, id: `pl-${i}`, slot: 0, order: i + 1 }));
    const team = { id: "pl-team", name: "Phone team with a long name · Cartethyia · Ciaccona + Chisa", characterIds: ["Cartethyia", "Ciaccona", "Chisa"], buildIds: [null, null, null], actions, duration: 25, enemyConfig: {} };
    const seed = {
      onBeforeLoad(win: Window) {
        win.localStorage.setItem("character", JSON.stringify(character));
        win.localStorage.setItem("inventory", configOptimizer.data.inventory);
        win.localStorage.setItem("teamRotations", JSON.stringify({ teams: [team], favoriteTeamIds: [], favoritePresetNames: [] }));
        win.sessionStorage.removeItem("teamRotationsActiveTeamId"); // the Teams page reopens the last team: start from the list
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
    for (const [width, height] of [[412, 915], [360, 800]] as const) {
      cy.viewport(width, height);
      cy.visit("/teams", seed);
      cy.get(`[data-test-team-rotations-item="${team.name}"] .card-body h3`).click();
      // the editor opens at the list's scroll position (the click scrolled the card into view); with Electron drawing
      // frames (CI) the header's IntersectionObserver then shows its compact stuck strip, which has no h2: measure the
      // full header from the top of the page
      cy.scrollTo(0, 0);
      cy.get('[data-test-team-rotation-summary-stuck="false"] h2').should("be.visible").then(($h2) => {
        expect($h2[0].getBoundingClientRect().width, `team name width at ${width}`).to.be.at.least(200);
      });
      expectNoHorizontalScroll(`/teams editor at ${width}`);
      cy.get('[data-test-team-rotation-slot="0"] [data-test-team-rotation-slot-stat]').should("have.length", 6).each(($stat) => {
        const value = $stat.find("span")[0];
        const caption = value.ownerDocument.defaultView!.getComputedStyle(value, "::before").content;
        expect(caption, `${$stat.attr("data-test-team-rotation-slot-stat")} caption`).to.not.be.oneOf(["none", "normal", ""]);
        expect($stat[0].getBoundingClientRect().right, "stat inside its column").to.be.at.most($stat.parent()[0].getBoundingClientRect().right + 1);
      });
      cy.get('[data-test="team-rotation-slot-build-select-0"]').then(($build) => {
        const join = $build.closest("[data-test-team-rotation-slot]").find(".join")[0]!;
        expect($build[0].getBoundingClientRect().bottom, "build button above the Configure / Import join").to.be.at.most(join.getBoundingClientRect().top + 1);
      });
      cy.get(".rotation__action").should("have.length", actions.length).each(($card) => {
        expect($card[0].getBoundingClientRect().right, "action card inside the screen").to.be.at.most(width);
      });
      // (the stuck header's two-line strip is not measured here: its IntersectionObserver never fires under Cypress —
      // Ryan's own "sticks the summary header" test is red the same way — so the phone shots stand in for it)
      cy.get(".rotation__action").each(($card) => {
        if (!$card.find(".rotation__action__unified-chips").length) expect($card[0].getBoundingClientRect().height, `action card height at ${width}`).to.be.at.most(360);
      });
    }
  });

  // Share cards (src/sim/share/): the page, its share sheet as a bottom sheet with the scaled card preview, and
  // the import preview of a link — all inside 360 px (v3).
  it("keeps /share, its share sheet and an import preview inside 360 px", () => {
    const seed = {
      onBeforeLoad(win: Window) {
        win.localStorage.setItem("character", configOptimizer.data.character);
        win.localStorage.setItem("inventory", configOptimizer.data.inventory);
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.config = { ...settings.config, useClassicUi: false };
        win.localStorage.setItem("settings", JSON.stringify(settings));
      },
    };
    cy.visit("/share", seed);
    cy.get("[data-test-share-export-panel]").should("be.visible");
    expectNavFits("/share");
    expectNoHorizontalScroll("/share");
    cy.get("[data-test-share-open-build]").click();
    cy.get("[data-test-share-sheet] [data-test-share-post-card]", { timeout: 30000 }).should("exist");
    cy.get("[data-test-share-sheet] [data-test-share-preview]").then(($p) => {
      expect($p[0].getBoundingClientRect().right, "card preview inside the viewport").to.be.at.most(PHONE.width);
    });
    cy.get("[data-test-share-download]").then(($b) => {
      expect($b[0].getBoundingClientRect().right, "sheet buttons inside the viewport").to.be.at.most(PHONE.width);
    });
    expectNoHorizontalScroll("/share (sheet)");
    cy.get("[data-test-share-copy-link]")
      .should("not.be.disabled")
      .invoke("attr", "data-test-share-link-url")
      .then((url) => {
        const u = new URL(url as string);
        cy.visit(u.pathname + u.hash, seed);
      });
    cy.get("[data-test-share-import-preview]", { timeout: 30000 }).should("be.visible");
    cy.get("[data-test-share-import-confirm]").should("be.visible");
    expectNoHorizontalScroll("/share (import preview)");
  });

  it("reviews phone screenshots as cards inside the echo importer", () => {
    cy.visit("/inventory");
    cy.contains("button", "Import echoes").click({ force: true });
    cy.get("[data-test-phone-echo-batch-input]").selectFile(
      ["cypress/fixtures/echoScan/s26_puppet_pavilion_1.jpg", "cypress/fixtures/echoScan/s26_sabercat_prowler.jpg"],
      { force: true },
    );
    cy.get("[data-test-phone-echo-batch-scan]").click({ force: true });
    cy.get('[data-test-phone-echo-batch-row="done"]', { timeout: 180000 }).should("have.length", 2);
    // (the importer dialog reports opacity 0 to Cypress, as in echoScanBatch.cy.ts - assert the layout, not visibility)
    cy.get("[data-test-phone-echo-batch-table] thead").should("have.css", "display", "none");
    cy.get('[data-test-phone-echo-batch-row="done"]').first().should("have.css", "display", "flex");
    cy.get('[data-test-phone-echo-batch-row="done"]').first().find('[data-label="Substats"]').should("have.css", "display", "block");
    expectNoHorizontalScroll("/inventory (importer)");
  });

  // /echo-plan (src/sim/echoPlan/) in the v3 UI: the narrowest phone at 100 % text, David's S26 width at 130 %
  // (the nav itself only fits 360 px at 130 % without Electron's scrollbar - see the v3 test above).
  it("keeps the echo plan inside the viewport with its chips wrapping and the tap sheet as a bottom sheet", () => {
    const seed = (fontScale: number) => ({
      onBeforeLoad(win: Window) {
        win.localStorage.removeItem("wtplus:echoPlan:v1");
        win.localStorage.setItem("character", configOptimizer.data.character);
        win.localStorage.setItem("inventory", configOptimizer.data.inventory as string);
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.config = { ...settings.config, useClassicUi: false };
        win.localStorage.setItem("settings", JSON.stringify(settings));
      },
      onLoad(win: Window) {
        const style = win.document.createElement("style");
        style.textContent = `html { font-size: ${fontScale * 100}%; }`;
        win.document.head.appendChild(style);
      },
    });
    for (const [width, height, fontScale] of [
      [360, 800, 1],
      [412, 915, 1.3],
    ]) {
      cy.viewport(width, height);
      cy.visit("/echo-plan", seed(fontScale));
      cy.get('[data-test-echo-plan-card="WindwardPilgrimage"] [data-test-echo-plan-row="3"]', { timeout: 60000 }).should("be.visible");
      expectNoHorizontalScroll(`/echo-plan ${width} px`);
      cy.get("[data-test-echo-plan-grid] [data-test-echo-plan-card]").first().should(($c) => expect($c[0].getBoundingClientRect().top, "first card on the first screen").to.be.lessThan(height - 90));
      // the rules fold behind one button; the 3-cost row wraps
      // (the fold's own state: Chromium keeps a box for what a closed <details> hides, so Cypress calls it visible)
      cy.get("[data-test-echo-plan-settings]").should("not.have.attr", "open");
      cy.get("[data-test-echo-plan-settings] > summary").click();
      cy.get("[data-test-echo-plan-settings]").should("have.attr", "open");
      cy.get("[data-test-echo-plan-options]").should("be.visible");
      expectNoHorizontalScroll(`/echo-plan ${width} px (rules open)`);
      cy.get('[data-test-echo-plan-card="WindwardPilgrimage"] [data-test-echo-plan-row="3"]').then(($row) => {
        expect($row[0].getBoundingClientRect().height, "3-cost row wraps").to.be.greaterThan(60);
        expect($row[0].getBoundingClientRect().right, "3-cost row inside the viewport").to.be.at.most(width);
      });
      cy.get('[data-test-echo-plan-card="WindwardPilgrimage"] [data-test-echo-plan-chip]').each(($chip) => {
        const r = $chip[0].getBoundingClientRect();
        expect(Math.min(r.width, r.height), `${$chip.text().trim()} fits a finger`).to.be.at.least(43.9);
      });
      // nothing of the page's own is fixed over the cards (batch 31: a bar repeated the "To set in game" tile)
      cy.get("[data-test-echo-plan] .fixed").should("not.exist");
      cy.get('[data-test-echo-plan-card="WindwardPilgrimage"] [data-test-echo-plan-chip="4:CritRate"]').click();
      cy.get("[data-test-echo-plan-sheet]").should("have.attr", "open");
      cy.get("[data-test-echo-plan-sheet] .modal-box").then(($box) => {
        const r = $box[0].getBoundingClientRect();
        expect(r.right, "sheet inside the viewport").to.be.at.most(width + 1);
        expect(r.bottom, "sheet sits on the bottom edge").to.be.closeTo(height, 2);
      });
      cy.get("[data-test-echo-plan-sheet-close]").click({ force: true });
    }
  });

  it("says on each Echo plan card how many stats are left to lock, whole, also where many resonators share the set", () => {
    const planned = ["Shorekeeper", "Verina", "Baizhi", "Mornye", "Buling", "Youhu", "Zhezhi", "Sanhua", "Yinlin", "Taoqi", "Lumi", "Ciaccona", "Chisa", "Brant", "Lynae"];
    for (const [width, height] of [
      [412, 915],
      [360, 780],
    ]) {
      cy.viewport(width, height);
      cy.visit("/echo-plan", {
        onBeforeLoad(win: Window) {
          win.localStorage.setItem("wtplus:echoPlan:v1", JSON.stringify({ v: 1, planned }));
          const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
          settings.config = { ...settings.config, useClassicUi: false };
          win.localStorage.setItem("settings", JSON.stringify(settings));
        },
        onLoad(win: Window) {
          const style = win.document.createElement("style");
          style.textContent = "html { font-size: 130%; }";
          win.document.head.appendChild(style);
        },
      });
      cy.get("[data-test-echo-plan-grid] [data-test-echo-plan-card]", { timeout: 60000 }).should(($cards) => {
        expect(Math.max(...[...$cards].map((c) => c.querySelectorAll("header img").length)), "a set with a full row of portraits").to.be.at.least(7);
        const counts = [...$cards].flatMap((c) => [...c.querySelectorAll<HTMLElement>("span")].filter((s) => / to lock/.test(s.textContent!) && !s.querySelector("span")));
        expect(counts.length, "a count on every card").to.equal($cards.length);
        for (const c of counts) expect(c.scrollWidth, `"${c.textContent!.trim()}" whole at ${width} px`).to.be.at.most(c.clientWidth || c.scrollWidth);
        for (const c of counts) expect(c.getBoundingClientRect().right, `"${c.textContent!.trim()}" inside its card`).to.be.at.most(c.closest("article")!.getBoundingClientRect().right);
      });
      expectNoHorizontalScroll(`/echo-plan ${width} px`);
    }
  });

  // The v3 inventory on David's S26 (412 px, 130 % text; 2026-10-31 audit M6, phone.css § 25): the tile's action column
  // moved under the substats so the labels read in full, the page padding is a phone's, the top pager sticks under the
  // nav, and the Filters panel starts folded until the player opens it.
  it("lays the v3 inventory out for a phone: readable substats, actions under them, the pager in reach", () => {
    cy.viewport(412, 915);
    cy.visit("/inventory", {
      onBeforeLoad(win: Window) {
        win.localStorage.setItem("character", configOptimizer.data.character);
        win.localStorage.setItem("inventory", configOptimizer.data.inventory as string);
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.config = { ...settings.config, useClassicUi: false };
        delete settings.config.filterPanelsOpen;
        win.localStorage.setItem("settings", JSON.stringify(settings));
      },
      onLoad(win: Window) {
        const style = win.document.createElement("style");
        style.textContent = "html { font-size: 130%; }";
        win.document.head.appendChild(style);
      },
    });
    cy.get("[data-test-inventory-echo-tile]", { timeout: 30000 }).should("have.length.at.least", 1);
    expectNoHorizontalScroll("/inventory v3 412 px");
    cy.get("[data-test-filter-panel-toggle]").first().should("have.attr", "aria-expanded", "false");
    cy.get(".inventory__content").should("have.css", "padding-left").then((pad) => expect(parseFloat(String(pad))).to.be.at.most(16));
    cy.get("[data-test-inventory-echo-tile]").first().then(($tile) => {
      const tile = $tile[0];
      const list = tile.querySelector("[data-test-echo-card-substat]")!.parentElement!.getBoundingClientRect();
      const edit = tile.querySelector("[data-test-echo-action-edit]")!.getBoundingClientRect();
      expect(edit.top, "actions under the substat list").to.be.at.least(list.bottom - 0.5);
    });
    cy.get("[data-test-echo-card-substat] .truncate").then(($labels) => {
      const cut = $labels.toArray().filter((el) => el.scrollWidth > el.clientWidth + 1).length;
      expect(cut, `substat labels cut (of ${$labels.length})`).to.be.at.most(Math.ceil($labels.length * 0.15));
    });
    cy.get(".echoes__list__pagination").first().should("have.css", "position", "sticky");
  });

  // /endgame (src/sim/endgame/, the ToA clear check) in the v3 UI: the narrowest phone at 100 % text, David's S26 width
  // at 130 % — floor cards one per screen width, team rows and time bars inside it, the plan as a vertical list.
  it("keeps the ToA clear check inside the viewport with its floor cards, team rows and plan", () => {
    const seed = (fontScale: number) => ({
      onBeforeLoad(win: Window) {
        win.localStorage.removeItem("wtplus:endgame:check");
        win.localStorage.setItem("character", configOptimizer.data.character);
        win.localStorage.setItem("inventory", configOptimizer.data.inventory as string);
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.config = { ...settings.config, useClassicUi: false };
        win.localStorage.setItem("settings", JSON.stringify(settings));
      },
      onLoad(win: Window) {
        const style = win.document.createElement("style");
        style.textContent = `html { font-size: ${fontScale * 100}%; }`;
        win.document.head.appendChild(style);
      },
    });
    cy.clock(Date.UTC(2026, 9, 26, 12), ["Date"]);
    for (const [width, height, fontScale] of [
      [360, 800, 1],
      [360, 800, 1.3],
      [412, 915, 1.3],
    ]) {
      cy.viewport(width, height);
      cy.visit("/endgame", seed(fontScale));
      cy.get('[data-test-toa-tab="floors"]', { timeout: 30000 }).click();
      cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-team]', { timeout: 120000 }).should("have.length.at.least", 1);
      expectNoHorizontalScroll(`/endgame ${width} px`);
      cy.get('[data-test-toa-floor="hazard-1"]').then(($card) => {
        expect($card[0].getBoundingClientRect().right, "floor card inside the viewport").to.be.at.most(width);
      });
      cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-timebar]').first().then(($bar) => {
        expect($bar[0].getBoundingClientRect().right, "time bar inside the viewport").to.be.at.most(width);
      });
      // a team row keeps its whole name and figure: "Aemeath · Mornye +…" and "your team · 36…" at 360 px / 130 %, and the
      // row is no control that opens them. The row is handed the longest name and line of David's account
      cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-team]').first().find(".leading-tight").first().then(($col) => {
        const [name, line] = [...$col.children()] as HTMLElement[];
        name!.textContent = "Galbrena · Phrolova + Qiuyuan";
        // "your team" is a badge (batch 21, matrix-endgame-07): the line is handed the badge and the figure
        line!.innerHTML = '<span class="badge badge-primary badge-sm font-semibold">your team</span> 368k DPS';
        expect(name!.scrollHeight, "the team's whole name").to.be.at.most(name!.clientHeight + 1);
        expect(line!.scrollWidth, "the whole DPS line").to.be.at.most(line!.clientWidth + 1);
      });
      // crit luck under each team row (src/sim/critLuck/): its chances wrap inside the card
      cy.get('[data-test-toa-floor="hazard-1"] [data-test-toa-odds]').first().then(($line) => {
        expect($line[0].getBoundingClientRect().right, "crit-luck line inside the viewport").to.be.at.most(width);
      });
      cy.get('[data-test-toa-tab="plan"]').click();
      cy.get("[data-test-toa-stage]").should("have.length", 12);
      expectNoHorizontalScroll(`/endgame plan ${width} px / ${fontScale * 100}%`);
      // "Plan 3★" stays on one line inside its tab (it wrapped onto the summary line at 360 px / 130 %)
      cy.get("[data-test-toa-tab]").each(($tab) => {
        const tab = $tab[0];
        expect(tab.scrollHeight, `${tab.textContent?.trim()} tab: one line at ${width} px`).to.be.at.most(tab.clientHeight + 1);
        expect(tab.scrollWidth, `${tab.textContent?.trim()} tab: inside its pill at ${width} px`).to.be.at.most(tab.clientWidth + 1);
      });
      cy.get('[data-test-toa-tab="calibrate"]').click();
      cy.get("[data-test-toa-calibrate-team]").should("have.length.at.least", 1);
      expectNoHorizontalScroll(`/endgame calibrate ${width} px`);
    }
  });

  // Wuthering Tools+ rotation view (src/sim/rotation/): both tabs and the play mode on v3 at 130 % text, at David's
  // S26 width and at 360 px — the timeline's phone layout (time flows down) must never scroll sideways.
  it("keeps the rotation view's cue card, play mode and timeline inside a phone at 130 % text", () => {
    const seed = {
      onBeforeLoad(win: Window) {
        win.localStorage.setItem("character", configOptimizer.data.character);
        win.localStorage.setItem("inventory", configOptimizer.data.inventory);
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
    for (const [width, height] of [[412, 915], [360, 800]] as const) {
      cy.viewport(width, height);
      cy.visit("/rotation#chars=Shorekeeper,Lynae,Iuno", seed);
      cy.get('[data-test-rotation-block="loop1"]', { timeout: 90000 }).should("be.visible");
      expectNoHorizontalScroll(`/rotation cue card at ${width}`);
      // the effort note under the DPS (batch 14): its line and, opened, its explanation stay inside the screen
      cy.get("[data-test-rotation-effort] summary").click();
      cy.get("[data-test-rotation-effort-about]").should("be.visible");
      for (const part of ["[data-test-rotation-effort-line]", "[data-test-rotation-effort-about]"]) {
        cy.get(part).then(($el) => {
          const box = $el[0].getBoundingClientRect();
          expect(box.left, `${part} left at ${width}`).to.be.at.least(0);
          expect(box.right, `${part} right at ${width}`).to.be.at.most(width);
        });
      }
      expectNoHorizontalScroll(`/rotation effort note open at ${width}`);
      cy.get("[data-test-rotation-effort] summary").click();
      cy.get("[data-test-rotation-play-open]").click();
      cy.get("[data-test-rotation-next-button]").should("be.visible").click();
      cy.get("[data-test-rotation-play]").then(($el) => {
        expect($el[0].scrollWidth, `play mode width at ${width}`).to.be.at.most($el[0].clientWidth);
      });
      cy.get("[data-test-rotation-play-exit]").click();
      cy.visit("/rotation#chars=Shorekeeper,Lynae,Iuno&tab=timeline", seed);
      cy.get("[data-test-rotation-timeline-phone]", { timeout: 90000 }).should("be.visible");
      cy.get("[data-test-rotation-phone-lane]").should("have.length", 3);
      cy.get("[data-test-rotation-kill]").should("have.length.greaterThan", 0);
      // the measured span above the lanes (batch 14): a phone opens on the loop, and every figure is inside the screen
      cy.get('[data-test-rotation-span][data-span-kind="loop"]').should("be.visible");
      cy.get("[data-test-rotation-span] *").then(($all) => {
        for (const el of $all.toArray()) {
          const box = el.getBoundingClientRect();
          if (box.width) expect(box.right, `${el.tagName} "${(el.textContent ?? "").trim().slice(0, 20)}" in the span strip at ${width}`).to.be.at.most(width);
        }
      });
      cy.get('[data-test-rotation-range-option="fight"]').click();
      cy.get('[data-test-rotation-span][data-span-kind="fight"]').should("be.visible");
      expectNoHorizontalScroll(`/rotation timeline at ${width}`);
    }
  });

  // /weapons (src/sim/weaponValue/, Weapon value) in the v3 UI: the narrowest phone at 100 % text, David's S26 width at
  // 130 % — the chart rows as cards, an opened row's option table as cards, the selector's pool cards and ranked list.
  it("keeps Weapon value inside the viewport with its cards, an open row and the selector", () => {
    const seed = (fontScale: number) => ({
      onBeforeLoad(win: Window) {
        win.sessionStorage.clear();
        win.localStorage.removeItem("wtplus:weapons:prefs"); // the last loop ended on the Selector tab
        const character = JSON.parse(configOptimizer.data.character);
        character.characters.Ciaccona = { weapon: "Cadenza" };
        character.characters.Chisa = { weapon: "Kumokiri" };
        win.localStorage.setItem("character", JSON.stringify(character));
        win.localStorage.setItem("inventory", configOptimizer.data.inventory as string);
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.config = { ...settings.config, useClassicUi: false };
        win.localStorage.setItem("settings", JSON.stringify(settings));
      },
      onLoad(win: Window) {
        const style = win.document.createElement("style");
        style.textContent = `html { font-size: ${fontScale * 100}%; }`;
        win.document.head.appendChild(style);
      },
    });
    for (const [width, height, fontScale] of [
      [360, 800, 1],
      [412, 915, 1.3],
    ]) {
      cy.viewport(width, height);
      cy.visit("/weapons", seed(fontScale));
      cy.get('[data-test-weapons-row="Ciaccona"]', { timeout: 120000 }).scrollIntoView();
      cy.get('[data-test-weapons-row="Ciaccona"]').should("be.visible");
      cy.get("[data-test-weapons-progress]", { timeout: 120000 }).should("not.exist");
      expectNoHorizontalScroll(`/weapons ${width} px`);
      cy.get('[data-test-weapons-toggle="Ciaccona"]').click();
      cy.get('[data-test-weapons-detail="Ciaccona"]').then(($d) => {
        expect($d[0].getBoundingClientRect().right, "open row inside the viewport").to.be.at.most(width);
      });
      expectNoHorizontalScroll(`/weapons ${width} px (row open)`);
      cy.get('[data-test-weapons-tab="selector"]').click();
      cy.get('[data-test-weapons-pool="standard-weapon"]').click();
      cy.get("[data-test-weapons-pick]", { timeout: 60000 }).should("have.length", 10);
      expectNoHorizontalScroll(`/weapons selector ${width} px`);
    }
  });

  // Ryan #686's build vs buffs detail (phone.css § 28): a stat row in the v3 Full breakdown sheet opens it in HomeView's
  // drawer, which the sheet (fixed, z-50, later in the page) covered on a phone; the open drawer sits above the sheet,
  // the Ask button steps aside while it is open, and closing it brings the sheet back. The command sheet's chips say
  // what their two-tone bar means.
  it("opens the build vs buffs detail above the Full breakdown sheet at 412 px / 130 % text", () => {
    cy.viewport(412, 915);
    cy.visit("/", {
      onBeforeLoad(win: Window) {
        win.localStorage.setItem("character", configOptimizer.data.character as string);
        win.localStorage.setItem("inventory", configOptimizer.data.inventory as string);
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.config = { ...settings.config, useClassicUi: false };
        win.localStorage.setItem("settings", JSON.stringify(settings));
      },
      onLoad(win: Window) {
        const style = win.document.createElement("style");
        style.textContent = "html { font-size: 130%; }";
        win.document.head.appendChild(style);
      },
    });
    cy.get(".command-bar__sheet-open").should("be.visible").click();
    cy.get("[data-test-command-sheet-stat-split]").should("have.length.at.least", 1);
    cy.get("[data-test-command-sheet-stats]").should(($grid) => {
      const legend = getComputedStyle($grid[0], "::after").content;
      expect(legend, "the chips' bar legend").to.contain("grey is your build");
    });
    cy.get("[data-test-command-sheet-breakdown]").click();
    cy.get('[data-test-live-result-detail] [data-test-live-result-stat-row-key="totalAtk"]').should("be.visible").click();
    cy.get("[data-test-stat-split-formula]").should("be.visible");
    cy.get("[data-test-stat-split-formula]").should(($formula) => {
      const r = $formula[0].getBoundingClientRect();
      const top = $formula[0].ownerDocument.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      expect(top?.closest("[data-test-stat-split]"), "the formula is on top, not under the Full breakdown sheet").to.not.equal(null);
    });
    // on a v3 phone Ask is a button in the header (src/sim/nav/PlusHeaderAsk.vue): no floating button over the drawer
    cy.get(".wt-ask-button").should("not.exist");
    cy.get(".calculator-breakdown > button").first().click();
    cy.get("[data-test-live-result-detail]").should("be.visible");
    cy.get("[data-test-ai-open-header]").should("be.visible");
  });

  // 2026-11-02 audit M2: while /my-rankings scored, its team placeholder rows (an 11 rem grey bar beside three avatars,
  // 229 px at 130 % text) pushed a 412 px page to 418 px for the first seconds. The page samples its own width from
  // before the app mounts until the placeholders are gone, so the check can't miss the short scoring window.
  it("keeps /my-rankings inside a 412 px phone at 130 % text while its teams are still scoring", () => {
    cy.viewport(412, 915);
    type Sample = { skeletons: number; scrollWidth: number; clientWidth: number };
    // two armed teammates and one saved team (as wiring.cy.ts seeds), so the page has team rows to score
    const character = JSON.parse(configOptimizer.data.character as string);
    character.characters.Ciaccona = { weapon: "WoodlandAria" };
    character.characters.Chisa = { weapon: "Kumokiri" };
    const rotation = character.characters.Cartethyia.rotations[0];
    const actions = rotation.actions.map((a: { order: number; key: string; type: string; id: string }) => ({ slot: 0, order: a.order, key: a.key, type: a.type, count: 1, buffs: [], isDisabled: false, id: `pl-${a.id}` }));
    const team = { id: "pl-t1", name: "Cartethyia team", characterIds: ["Cartethyia", "Ciaccona", "Chisa"], buildIds: [null, null, null], actions, duration: 20 };
    cy.visit("/my-rankings?tab=teams", {
      onBeforeLoad(win: Window) {
        win.sessionStorage.clear();
        win.localStorage.setItem("character", JSON.stringify(character));
        win.localStorage.setItem("inventory", configOptimizer.data.inventory as string);
        win.localStorage.setItem("teamRotations", JSON.stringify({ teams: [team], favoriteTeamIds: [], favoritePresetNames: [] }));
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.config = { ...settings.config, useClassicUi: false };
        win.localStorage.setItem("settings", JSON.stringify(settings));
        win.document.documentElement.style.fontSize = "130%"; // from the first paint, not only from the load event
        const samples: Sample[] = [];
        (win as unknown as { __widths: Sample[] }).__widths = samples;
        const timer = win.setInterval(() => {
          const doc = win.document.documentElement;
          if (!doc) return;
          const skeletons = win.document.querySelectorAll("[data-test-my-rankings-team-skeleton]").length;
          samples.push({ skeletons, scrollWidth: doc.scrollWidth, clientWidth: doc.clientWidth });
          if (samples.length > 4000 || (!skeletons && samples.some((x) => x.skeletons))) {
            win.clearInterval(timer);
            (win as unknown as { __widthsDone: boolean }).__widthsDone = true;
          }
        }, 15);
      },
      onLoad(win: Window) {
        const style = win.document.createElement("style");
        style.textContent = "html { font-size: 130%; }";
        win.document.head.appendChild(style);
      },
    });
    // the sampler stops once it has seen the placeholders come and go
    cy.window({ timeout: 120000 }).its("__widthsDone", { timeout: 120000 }).should("eq", true);
    cy.get("[data-test-my-rankings-team]").should("have.length.at.least", 1);
    cy.window().then((win) => {
      const samples = (win as unknown as { __widths: Sample[] }).__widths.filter((x) => x.skeletons > 0);
      expect(samples.length, "samples taken while the teams were scoring").to.be.greaterThan(0);
      for (const x of samples) expect(x.scrollWidth, `page width with ${x.skeletons} placeholder rows`).to.be.at.most(x.clientWidth);
    });
    expectNoHorizontalScroll("/my-rankings teams, scored");
  });

  // 2026-11-02 core audit H1 / M2 (phone.css § 30). A wuwa_calc rotation's long name and description, printed with
  // `truncate` in the optimizer's target card, made Ryan's column-less setup grid 1,988 px wide: most echo sets, the
  // main-echo cards and the target were cut off. The Weapon, Enemy and Custom Buffs sections lost their right edge the
  // same way at 130 % text. Every section, at David's S26 width and at 360 px (a 375 px window less Electron's 15 px
  // scrollbar), with the optimizer's Rotation tab listing the long one.
  it("keeps every calculator section inside the screen at 130 % text, with a wuwa_calc-length rotation", () => {
    const character = JSON.parse(configOptimizer.data.character as string);
    const rotation = character.characters.Cartethyia.rotations[0];
    rotation.name = "Cartethyia S6R5 Defier's Thorn R5 · Ciaccona + Shorekeeper · S6R5 DPS · S1R1/S6R1 team (wuwa_calc)";
    rotation.description =
      "Steady-state loop from the Team Rankings page (Riley31415/wuwa_calc): Cartethyia S6R5 Defier's Thorn R5 with Ciaccona S1R1 and Shorekeeper S6R1, 25 s, the frame-accurate engine, team buffs from the members";
    const sections: Array<[string, string]> = [
      ["character", ".screen--character"],
      ["weapon", ".screen--weapon"],
      ["echoes", ".screen--echoes"],
      ["team", ".screen-party"],
      ["enemy", ".screen--enemy"],
      ["optimizer", ".screen--optimizer"],
      ["rotations", ".screen--rotations"],
      ["customBuffs", ".screen--custom-buffs"],
      ["stats", ".screen--results"],
      ["buildCard", ".screen--build-card"],
    ];
    for (const [width, height] of [
      [412, 915],
      [375, 812],
    ] as const) {
      cy.viewport(width, height);
      cy.visit("/", v3Phone(1.3, JSON.stringify(character)));
      cy.get("[data-test-live-result-bar]").should("be.visible");
      for (const [section, screen] of sections) {
        cy.get(`[data-test-calculator-mobile-nav="${section}"]`).click({ force: true });
        cy.get(screen).should("be.visible");
        if (section === "optimizer") {
          // force: changeScreen scrolls the page to the top, and a loaded CI box can still be scrolling ("animating")
          cy.get("[data-test-optimizer-workspace-target-tabs] .tab").contains("Rotation").click({ force: true });
          cy.get(`[data-test-optimizer-workspace-target-rotation="${rotation.id}"]`).should("contain.text", "(wuwa_calc)");
          // the Stat · Attack · Rotation tabs stay inside their card (they ran 15 px out at 360)
          cy.get("[data-test-optimizer-workspace-target-tabs]").should(($tabs) => {
            expect($tabs[0].getBoundingClientRect().right, `optimizer tabs at ${width}: right edge`).to.be.at.most($tabs[0].parentElement!.getBoundingClientRect().right + 1);
          });
        }
        if (section === "customBuffs") expectTextInsideItsBox(".custom-buffs-workspace .grid > .flex > .flex-1", `custom buffs labels at ${width}`);
        expectNothingCutOff(`${section} at ${width}`);
      }
    }
  });

  // Ryan's roll table (#693, phone.css § 39). His table folds Top roll under Typical roll in a narrow panel, which left
  // three columns in a 327 px box (275 px at 360): at 130 % text "top +403K · 3 in 100" broke into four lines under
  // every figure, and at 360 px the table was 331 px wide in that 275 px box, its last column cut. On a phone each row
  // is a card: the substat on a line of its own, then the three figures side by side, each under its caption.
  it("lays Ryan's roll table out as cards at 412 and 360 px / 130 % text, every figure under its caption, and keeps Try a change in its card", () => {
    for (const [width, height] of [
      [412, 915],
      [360, 780],
    ] as const) {
      cy.viewport(width, height);
      cy.visit("/", v3Phone(1.3));
      cy.get("[data-test-live-result-bar]").should("be.visible");
      cy.get('[data-test-calculator-mobile-nav="echoes"]').click({ force: true });
      cy.get(".screen--echoes").should("be.visible");
      // his pinned bar remounts while the build loads (it is keyed by the build) and comes back closed: tap until it
      // stays open with its figures in
      cy.get(".echoes-mobile-score [data-test-echo-insights-toggle]", { timeout: 60000 }).should(($toggle) => {
        if ($toggle.attr("aria-expanded") !== "true") $toggle[0]!.click();
        expect($toggle.attr("aria-expanded"), "the Echo Insights bar is open").to.equal("true");
        expect($toggle.closest("[data-test-echo-insights-panel]").find("[data-test-echo-insights-typical]").length, "figures in his roll table").to.be.greaterThan(1);
      });
      // the phone's instance by its class: Cypress counts a panel the scroll area clips as hidden
      cy.get(".echoes-mobile-score[data-test-echo-insights-panel]").as("panel");
      cy.get("@panel")
        .find("[data-test-echo-insights-substat-table]")
        .then(($box) => {
          const box = $box[0]!;
          const win = box.ownerDocument.defaultView!;
          const edge = box.getBoundingClientRect().right;
          expect(box.querySelector("table")!.getBoundingClientRect().right, `the table at ${width}: inside its box`).to.be.at.most(edge + 1);
          expect(win.getComputedStyle(box.querySelector("thead")!).display, `the header row at ${width}: each cell says its own caption`).to.equal("none");
          const lines = (el: Element): number => {
            const range = box.ownerDocument.createRange();
            range.selectNodeContents(el);
            return new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size;
          };
          const rows = [...box.querySelectorAll<HTMLElement>("tr.echo-substat-table__row")].filter((row) => row.querySelector("[data-test-echo-insights-typical]"));
          expect(rows.length, `rows with figures at ${width}`).to.be.greaterThan(1);
          for (const row of rows) {
            const name = (row.querySelector("td")!.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 24);
            const card = row.getBoundingClientRect();
            const [substat, perStep, typical, top] = [...row.children].map((cell) => cell.getBoundingClientRect());
            expect(card.right, `${name} at ${width}: the card is inside the table's box`).to.be.at.most(edge + 1);
            // the substat has the card's first line to itself, the three figures share the next
            expect(substat!.width, `${name} at ${width}: the substat's line is the card's width`).to.be.greaterThan(card.width * 0.85);
            for (const [what, cell] of [["Per 1%", perStep], ["Typical roll", typical], ["Top roll", top]] as const) {
              expect(cell!.width, `${name} at ${width}: ${what} shows`).to.be.greaterThan(0);
              expect(cell!.top, `${name} at ${width}: ${what} is under the substat's line`).to.be.at.least(substat!.bottom - 1);
              expect(Math.abs(cell!.top - perStep!.top), `${name} at ${width}: ${what} is on the figures' line`).to.be.lessThan(2);
              expect(cell!.right, `${name} at ${width}: ${what} ends inside the card`).to.be.at.most(card.right + 1);
            }
            expect(perStep!.right, `${name} at ${width}: Per 1% ends before Typical roll`).to.be.at.most(typical!.left + 1);
            expect(typical!.right, `${name} at ${width}: Typical roll ends before Top roll`).to.be.at.most(top!.left + 1);
            // every figure is under a caption: his header's words, or a flat stat's own "per 10"
            const caption = (cell: Element): string => win.getComputedStyle(cell, "::before").content.replace(/^"|"$/g, "");
            expect(caption(row.children[2]!), `${name} at ${width}: caption`).to.equal("Typical roll");
            expect(caption(row.children[3]!), `${name} at ${width}: caption`).to.equal("Top roll");
            const perStepCell = row.children[1] as HTMLElement;
            if (perStepCell.children.length > 1) {
              expect(perStepCell.children[1]!.textContent, `${name} at ${width}: a flat stat's caption`).to.match(/per \d+/);
              expect(perStepCell.children[1]!.getBoundingClientRect().bottom, `${name} at ${width}: "per 10" is above its figure`).to.be.at.most(perStepCell.children[0]!.getBoundingClientRect().top + 1);
            } else expect(caption(perStepCell), `${name} at ${width}: caption`).to.equal("Per 1%");
            // his folded line is not shown twice, and the top roll's size and chance take two lines at most (they took four)
            expect(win.getComputedStyle(row.querySelector(".echo-substat-table__top-inline")!).display, `${name} at ${width}: the folded top roll`).to.equal("none");
            expect(lines(row.children[3]!.lastElementChild!), `${name} at ${width}: lines of the top roll's size and chance`).to.be.at.most(2);
            expect(lines(row.children[2]!.children[0]!), `${name} at ${width}: the typical figure is one line`).to.equal(1);
          }
        });
      expectTextInsideItsBox("[data-test-echo-insights-substat-table] tr.echo-substat-table__row td", `roll table cells at ${width}`);
      // Try a change: the select took the width of its longest option and ran past the card at 360 px
      cy.get("@panel")
        .find("[data-test-echo-insights-try-change]")
        .then(($form) => {
          const form = $form[0]!.getBoundingClientRect();
          for (const control of $form[0]!.querySelectorAll("input, select, output")) {
            expect(control.getBoundingClientRect().right, `Try a change at ${width}: <${control.tagName.toLowerCase()}> ends inside the card`).to.be.at.most(form.right - 4);
          }
        });
      // plus's Engine view is a bar above his table, a few lines tall
      cy.get("@panel")
        .find("[data-test-echo-lab-engine]")
        .then(($engine) => {
          const bar = $engine[0]!.getBoundingClientRect();
          const table = Cypress.$(".echoes-mobile-score [data-test-echo-insights-substat-table]")[0]!.getBoundingClientRect();
          expect(bar.bottom, `the Engine view bar at ${width}: above his table`).to.be.at.most(table.top);
          expect(bar.height, `the Engine view bar at ${width}: a few lines`).to.be.lessThan(220);
          expect(bar.right, `the Engine view bar at ${width}: inside the screen`).to.be.at.most(width);
        });
      expectNothingCutOff(`echo insights at ${width}`);
      expectNoHorizontalScroll(`echo insights at ${width}`);
    }
  });

  // Ryan's chooser dialogs (phone.css § 39 c, d and § 40 a). The filter panel is open until someone closes it, and it
  // sits in a toolbar that does not scroll: at 130 % text the echo browser's panel was taller than the screen and the
  // list under it a strip 21 px tall. Behind it, plus's own echo card grid (§ 3) had caught his v3 card: the main
  // stats sat off the right edge and every substat value was cut. The weapon browser lost "1✦" off the screen at
  // 360 px and stacked a row's badges on its stars.
  it("keeps Ryan's echo and weapon browsers usable at 412 and 360 px / 130 % text with their filters open", () => {
    const inside = (root: HTMLElement, what: string): void => {
      const edge = root.getBoundingClientRect().right;
      const over = [...root.querySelectorAll<HTMLElement>("*")]
        .filter((el) => el.getClientRects().length && !el.children.length && (el.textContent ?? "").trim())
        .map((el) => {
          const range = el.ownerDocument.createRange();
          range.selectNodeContents(el);
          return { text: (el.textContent ?? "").trim().slice(0, 24), right: Math.max(...[...range.getClientRects()].map((r) => r.right)) };
        })
        .filter((leaf) => leaf.right > edge + 1)
        .map((leaf) => `"${leaf.text}" ends at ${Math.round(leaf.right)}, the card at ${Math.round(edge)}`);
      expect(over, `${what}: text past the card's edge`).to.deep.equal([]);
    };
    for (const [width, height] of [
      [412, 915],
      [360, 780],
    ] as const) {
      cy.viewport(width, height);
      // the filters open is the case under test: since batch 21 a phone's pickers start with them closed
      // (src/sim/calculator/firstRunDefaults.ts), so open them as a player who toggled them would have
      const opened = v3Phone(1.3);
      cy.visit("/", {
        ...opened,
        onBeforeLoad(win: Window) {
          opened.onBeforeLoad(win);
          const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
          settings.config = { ...settings.config, filterPanelsOpen: { "workspace-echoes": true, "workspace-weapons": true } };
          win.localStorage.setItem("settings", JSON.stringify(settings));
        },
      });
      cy.get("[data-test-live-result-bar]").should("be.visible");
      cy.get('[data-test-calculator-mobile-nav="echoes"]').click({ force: true });
      cy.get(".screen--echoes").should("be.visible");
      // the Echoes screen is keyed by the build and remounts while it loads: a tap on a tile that is then replaced
      // opens nothing. Wait for the Build Score, then tap Browse until the browser's list is there
      cy.get(".echoes-mobile-score [data-test-echo-insights-build-score]", { timeout: 30000 }).should("contain.text", "%");
      cy.get("[data-test-echo-item-browse]", { timeout: 30000 }).should(($browse) => {
        const open = (): boolean => Cypress.$("[data-test-workspace-echoes-browser-list]").length > 0;
        if (!open()) $browse[0]!.click();
        expect(open(), "the echo browser is open with its list").to.equal(true);
      });
      // nobody has closed the filter panel: it is open, and the list still has room
      cy.get("dialog.app-modal[open] [data-test-filter-panel-toggle]").should("have.attr", "aria-expanded", "true");
      cy.get("dialog.app-modal[open] .app-modal__body").should(($body) => {
        expect($body[0]!.clientHeight, `the echo list's height at ${width}`).to.be.greaterThan(200);
      });
      cy.get("dialog.app-modal[open] .app-modal__body").then(($body) => {
        const body = $body[0]!;
        const edge = body.getBoundingClientRect().right;
        const cards = [...body.querySelectorAll<HTMLElement>("[data-test-workspace-echoes-browser-list] > .echo__item")];
        expect(cards.length, `echo cards at ${width}`).to.be.greaterThan(0);
        for (const card of cards.slice(0, 6)) {
          expect(card.getBoundingClientRect().right, `an echo card at ${width}: inside the dialog`).to.be.at.most(edge + 1);
          inside(card, `an echo card at ${width}`);
        }
        // the impact badge may take two lines: its text stays inside the pill
        for (const badge of body.querySelectorAll<HTMLElement>("[data-test-workspace-echoes-browser-impact]")) {
          expect(badge.scrollHeight, `impact badge "${(badge.textContent ?? "").trim()}" at ${width}: text inside the pill`).to.be.at.most(badge.clientHeight + 2);
        }
      });
      // the same remount can replace the dialog's Close under a tap: tap it until no chooser is open
      cy.get("body").should(() => {
        const close = Cypress.$("dialog.app-modal[open] [data-test-workspace-echoes-browser-close]");
        if (close.length) close[0]!.click();
        expect(Cypress.$("dialog.app-modal[open]").length, "the echo browser is closed").to.equal(0);
      });

      cy.get('[data-test-calculator-mobile-nav="weapon"]').click({ force: true });
      cy.get(".screen--weapon").should("be.visible");
      cy.get("[data-test-workspace-weapon-open-browser]", { timeout: 30000 }).should(($open) => {
        const rows = (): number => Cypress.$("[data-test-workspace-weapon-browser-row]").length;
        const button = [...$open].find((el) => el.getClientRects().length) ?? $open[0]!;
        if (!rows()) button.click();
        expect(rows(), "the weapon browser is open with its rows").to.be.greaterThan(2);
      });
      cy.get("dialog.app-modal[open] .app-modal__box").then(($box) => {
        const box = $box[0]!;
        const edge = box.getBoundingClientRect().right;
        for (const rarity of box.querySelectorAll("[data-test-workspace-weapon-browser-filter-rarity]")) {
          expect(rarity.getBoundingClientRect().right, `rarity button ${(rarity.textContent ?? "").trim()} at ${width}: on the screen`).to.be.at.most(edge - 8);
        }
        const rows = [...box.querySelectorAll<HTMLElement>("[data-test-workspace-weapon-browser-row]")].slice(0, 6);
        for (const row of rows) {
          const [name, group] = [...row.querySelector(".card-body")!.children].map((part) => part.getBoundingClientRect());
          inside(row, `weapon row "${(row.textContent ?? "").trim().slice(0, 16)}" at ${width}`);
          // the badges and Equip do not sit on the name, the stars or the stat
          const overlap = name!.left < group!.right - 1 && name!.right > group!.left + 1 && name!.top < group!.bottom - 1 && name!.bottom > group!.top + 1;
          if (overlap) {
            const text = [...row.querySelector(".card-body")!.firstElementChild!.querySelectorAll("*")].filter((el) => !el.children.length && (el.textContent ?? "").trim());
            for (const el of text) {
              const r = el.getBoundingClientRect();
              const hit = r.left < group!.right - 1 && r.right > group!.left + 1 && r.top < group!.bottom - 1 && r.bottom > group!.top + 1;
              expect(hit, `weapon row at ${width}: the badges sit on "${(el.textContent ?? "").trim().slice(0, 16)}"`).to.equal(false);
            }
          }
        }
      });
      expectNoHorizontalScroll(`weapon browser at ${width}`);
    }
  });

  // phone.css § 39 e and f. An echo tile's edit footer ran its "Changes save automatically" note 27 px off a 360 px
  // screen. The optimizer's Top 5 rows are rank, five pictures, the target's name, the damage and the change on one
  // line, 401 px of it in a 277 px row: the name shrank to nothing, the damage was cut and the change was off screen.
  it("keeps an echo tile's edit footer and the optimizer's Top 5 rows inside a 360 px phone at 130 % text", () => {
    cy.viewport(360, 780);
    cy.visit("/", v3Phone(1.3));
    cy.get("[data-test-live-result-bar]").should("be.visible");
    cy.get('[data-test-calculator-mobile-nav="echoes"]').click({ force: true });
    cy.get(".screen--echoes").should("be.visible");
    // wait for the build to be in before the tap: the screen remounts while it loads (see the browsers test above)
    cy.get(".echoes-mobile-score [data-test-echo-insights-build-score]", { timeout: 30000 }).should("contain.text", "%");
    // and a tap on an Edit that is then replaced opens nothing: tap until the tile's edit footer is there
    cy.get("[data-test-echo-item-edit]", { timeout: 30000 }).should(() => {
      const editing = (): boolean => [...Cypress.$(".screen--echoes span")].some((s) => (s.textContent ?? "").includes("Changes save automatically"));
      if (!editing()) Cypress.$("[data-test-echo-item-edit]")[0]?.click();
      expect(editing(), "an echo tile is being edited").to.equal(true);
    });
    cy.contains(".screen--echoes span", "Changes save automatically", { timeout: 20000 }).should(($note) => {
      expect($note[0]!.getBoundingClientRect().right, "the note under an echo being edited: on the screen").to.be.at.most(360);
    });

    cy.get('[data-test-calculator-mobile-nav="optimizer"]').click({ force: true });
    cy.get(".screen--optimizer").should("be.visible");
    cy.get("[data-test-optimizer-workspace-optimize-btn]").filter(":visible").first().click({ force: true });
    cy.get("[data-test-optimizer-workspace-leaderboard-row]", { timeout: 120000 })
      .should("have.length.greaterThan", 1)
      .then(($rows) => {
        for (const row of $rows) {
          const edge = row.getBoundingClientRect().right;
          const [rank, pictures, name, damage, change] = [...row.children].map((part) => part.getBoundingClientRect());
          for (const [what, part] of [["rank", rank], ["pictures", pictures], ["name", name], ["damage", damage], ["change", change]] as const) {
            if (part) expect(part.right, `Top 5 row: ${what} ends inside the row`).to.be.at.most(edge + 1);
          }
          expect(name!.width, "Top 5 row: the target's name has room").to.be.greaterThan(40);
          expect(damage!.right, "Top 5 row: the damage is on the screen").to.be.at.most(360);
          if (change) expect(change.right, "Top 5 row: the change is on the screen").to.be.at.most(360);
        }
      });
    expectNothingCutOff("optimizer results at 360");
  });

  // 2026-11-02 core audit M1 (phone.css § 30): at the end of a calculator section Ryan's result bar compacted, the page
  // got shorter, scroll anchoring moved the page by more than his 8 px threshold, the bar expanded again, and so on
  // about five times a second, with the bottom bar and Ask sliding in and out. Scrolled to the end, the bottom bar must
  // settle within one change and stay put for the next 2 s.
  it("holds the calculator's bars still at the end of a section at 412 px / 130 % text", () => {
    cy.viewport(412, 915);
    cy.visit("/", v3Phone(1.3));
    cy.get('[data-test-calculator-mobile-nav="enemy"]').click({ force: true });
    cy.get(".screen--enemy").should("be.visible");
    cy.get("[data-test-nav-bottom-bar]").should("be.visible");
    cy.window().then((win) => {
      expect(win.document.documentElement.scrollHeight - win.innerHeight, "the section scrolls past the bar's 80 px top zone").to.be.greaterThan(120);
      win.scrollTo(0, win.document.documentElement.scrollHeight);
    });
    cy.window()
      .then(
        { timeout: 10_000 }, // 25 samples 100 ms apart; timers run slow while the page loops
        (win) =>
          new Cypress.Promise<number[]>((resolve) => {
            const tucked: number[] = [];
            const timer = win.setInterval(() => {
              tucked.push(win.document.querySelector(".nav-bottom-bar--tucked") ? 1 : 0);
              if (tucked.length === 25) {
                win.clearInterval(timer);
                resolve(tucked);
              }
            }, 100);
          }),
      )
      .then((tucked) => {
        const changes = tucked.filter((value, i) => i > 0 && value !== tucked[i - 1]).length;
        expect(changes, `bottom bar tucked (1) or shown (0) every 100 ms: ${tucked.join("")}`).to.be.at.most(1);
      });
  });

  // 2026-11-02 core audit L1 / L2 (phone.css § 31): the Ask button (z-55) sat on the last rows of Ryan's v3 phone menus
  // (z-50), so taps on their right half opened Ask; it steps aside while one is open (both are DaisyUI focus dropdowns).
  // The inventory's Import echoes sheet opens on the phone screenshot import, the way in on a phone, not ~520 px down
  // under the Discord-bot importer.
  it("keeps Ask off Ryan's phone menus and opens the echo importer on the phone screenshots at 412 px / 130 % text", () => {
    cy.viewport(412, 915);
    cy.visit("/inventory", v3Phone(1.3));
    // Ask is in the header now (src/sim/nav/PlusHeaderAsk.vue, batch 6): no floating button, and the header's never
    // overlaps either menu's rows
    cy.get("[data-test-ai-open-header]").should("be.visible");
    cy.get(".wt-ask-button").should("not.exist");
    const askClearOf = (menu: string) =>
      cy.get(menu).should(($menu) => {
        const a = Cypress.$("[data-test-ai-open-header]")[0]!.getBoundingClientRect();
        const m = $menu[0].getBoundingClientRect();
        const overlap = m.left < a.right && m.right > a.left && m.top < a.bottom && m.bottom > a.top;
        expect(overlap, `Ask over ${menu}`).to.equal(false);
      });
    cy.get("[data-test-nav-bottom-more]").focus();
    cy.get("[data-test-options-menu-v3]").should("be.visible");
    askClearOf("[data-test-options-menu-v3]");
    cy.get("[data-test-nav-bottom-more]").blur();
    cy.get("[data-test-nav-section-switcher]").focus();
    askClearOf("[data-test-nav-section-switcher] + ul");

    cy.contains("button", "Import echoes").click({ force: true });
    // both importers load on demand and in either order: read again until Ryan's is in and folded
    cy.get("[data-test-phone-echo-batch-picker]").should("be.visible").should(($picker) => {
      expect($picker[0].getBoundingClientRect().bottom, "Pick screenshots on the first screen").to.be.at.most(915);
      const batch = $picker[0].closest("[data-test-phone-echo-batch]")!;
      const discordBot = batch.parentElement!.firstElementChild!;
      expect(discordBot, "Ryan's importer is in the same column").to.not.equal(batch);
      // batch 21 (inventory-15): Ryan's Discord-bot importer is folded under its heading on a phone until asked
      expect(getComputedStyle(discordBot).display, "Ryan's importer folded").to.equal("none");
    });
    cy.get("[data-test-phone-echo-discord-fold] button").click();
    cy.get("[data-test-phone-echo-batch]").should(($batch) => {
      const discordBot = $batch[0].parentElement!.firstElementChild!;
      expect(getComputedStyle(discordBot).display, "Ryan's importer opened").to.not.equal("none");
      expect($batch[0].getBoundingClientRect().top, "the phone import comes first").to.be.lessThan(discordBot.getBoundingClientRect().top);
    });
    cy.get("[data-test-phone-echo-batch-how]").should("not.have.attr", "open");
    cy.get("[data-test-phone-echo-batch-how] summary").should("contain.text", "How to take them").click();
    cy.get("[data-test-phone-echo-batch-set-tip]").should("be.visible").and("contain.text", "No Sonata filter needed");
  });

  // Ryan's #730 on a phone (phone.css § 41 a): the Attacks tab's number columns were 104 px each at 130 % text, so an
  // attack's name had 105 px and took five lines beside his new pin; the pin is an 18 px circle and the Pins switch
  // and Expand all / Collapse all are 31 and 17 px tall.
  it("gives the Attacks tab's names room and its pins and switches a finger's target at 360 px / 130 % text", () => {
    cy.viewport(360, 800);
    cy.visit("/", v3Phone(1.3));
    cy.get(".command-bar__sheet-open").should("be.visible").click();
    cy.get("[data-test-command-sheet-breakdown]").click();
    cy.get("[data-test-live-result-detail-tab-attacks]").filter(":visible").click();
    cy.get("[data-test-live-result-attacks-expand-all]").filter(":visible").click();
    for (let i = 0; i < 3; i++) {
      cy.get('[data-test-live-result-attack-group]:not([data-test-live-result-attack-group-key="pinnedAttacks"]) [data-test-live-result-attack-pin][aria-pressed="false"]')
        .filter(":visible")
        .first()
        .click();
    }
    cy.get('[data-test-live-result-attack-group-key="pinnedAttacks"] [data-test-live-result-attack-row]').should("have.length", 3);
    cy.get('[data-test-live-result-attack-group-key="pinnedAttacks"] table').should(($table) => {
      const table = $table[0];
      expect(table.getBoundingClientRect().right, "the table ends on the screen").to.be.at.most(360);
      const [name, ...figures] = [...table.querySelectorAll("thead th")].map((th) => th.getBoundingClientRect().width);
      for (const width of figures.slice(0, 3)) expect(width, "Normal, Average and Crit: as wide as their figures").to.be.at.most(85);
      expect(name, "the attack's name has the rest").to.be.greaterThan(110);
    });
    cy.get('[data-test-live-result-attack-group-key="pinnedAttacks"] [data-test-live-result-attack-pin]').each(($pin) => {
      const pin = $pin[0];
      pin.scrollIntoView({ block: "center" });
      const r = pin.getBoundingClientRect();
      for (const [dx, dy] of [[0, -18], [0, 18], [-18, 0], [18, 0]]) {
        const hit = pin.ownerDocument.elementFromPoint(r.left + r.width / 2 + dx, r.top + r.height / 2 + dy);
        expect(hit?.closest("[data-test-live-result-attack-pin]"), `a tap ${dx},${dy} px from the pin's centre pins`).to.equal(pin);
      }
    });
    cy.get("[data-test-live-result-attacks-expand-all]").scrollIntoView();
    cy.get(".live-result-attacks .toolbar button").filter(":visible").should("have.length", 4).each(($button) => {
      expect($button[0].offsetHeight, `"${$button.text().trim()}" is 44 px tall (its box: DaisyUI pops a new button in from 95%)`).to.be.at.least(44);
    });
    cy.get(".live-result-attacks .toolbar").should(($bar) => {
      expect($bar[0].getBoundingClientRect().height, "Pins, Expand all and Collapse all share one line").to.be.below(60);
    });
  });

  // Ryan's #663 on a phone (phone.css § 41 b): Recommended teams sat in the Team Buffs summary column, which a phone folds
  // behind "Team Contribution & Active Buffs · Show", so the lab showed nothing; a team's card cut the names ("De…"),
  // its tag pills ran out of their outlines, and a teammate's sequence and Sig ran past the card at 360 px.
  it("shows Recommended teams on a 360 px phone at 130 % text with every card inside its box", () => {
    cy.viewport(360, 800);
    const phone = v3Phone(1.3);
    cy.visit("/", {
      ...phone,
      onBeforeLoad(win: Window) {
        phone.onBeforeLoad(win);
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.labs = { ...settings.labs, recommendedTeams: { isEnabled: true } };
        win.localStorage.setItem("settings", JSON.stringify(settings));
      },
    });
    cy.selectWorkspaceCharacter("Camellya");
    cy.get('[data-test-calculator-mobile-nav="team"]').click({ force: true });
    cy.get("[data-test-workspace-split-toggle]").filter(":visible").should("have.attr", "aria-expanded", "false");
    cy.get("[data-test-recommended-teams]").should("be.visible").and("contain.text", "Recommended teams for Camellya");
    cy.get("[data-test-team-buffs-summary]").should("not.be.visible");
    cy.get("[data-test-recommended-teams-with-buffs]").check({ force: true });
    cy.get("[data-test-recommended-teams-row]").should("have.length.at.least", 2).each(($row) => {
      const row = $row[0];
      const box = row.getBoundingClientRect();
      expect(box.right, "the card ends on the screen").to.be.at.most(360);
      for (const el of row.querySelectorAll("span, button, select, label")) {
        const r = el.getBoundingClientRect();
        if (!r.width) continue;
        expect(r.right, `"${(el.textContent ?? "").trim().slice(0, 30)}" inside its card`).to.be.at.most(box.right + 1);
        if (el.matches(".truncate, .badge")) {
          expect(el.scrollWidth, `"${(el.textContent ?? "").trim().slice(0, 30)}" is not cut`).to.be.at.most(el.clientWidth + 1);
        }
      }
      for (const badge of row.querySelectorAll(".badge")) {
        const range = row.ownerDocument.createRange();
        range.selectNodeContents(badge);
        const lines = new Set([...range.getClientRects()].map((rect) => Math.round(rect.top)));
        expect(lines.size, `the "${badge.textContent!.trim()}" pill is one line`).to.equal(1);
        expect(range.getBoundingClientRect().bottom, `"${badge.textContent!.trim()}" inside its pill`).to.be.at.most(badge.getBoundingClientRect().bottom + 1);
      }
      const use = row.querySelector("[data-test-recommended-teams-use]");
      if (use) expect((use as HTMLElement).offsetHeight, "Use team is 44 px tall (its box: DaisyUI pops a new button in from 95%)").to.be.at.least(44);
    });
    cy.get("[data-test-recommended-teams-filter]").each(($filter) => {
      expect($filter[0].offsetHeight, `the "${$filter.text().trim()}" filter is 44 px tall`).to.be.at.least(44);
    });
  });

  // Ryan's #747 in the classic optimizer (phone.css § 41 e): the optimized-for stat's change ran as one line of inline
  // text in a right-aligned cell, breaking inside its parts ("·" at a line's end, "ATK%" on the next) and widening the
  // cell enough to put "Crit Rate" on two lines at 360 px / 130 % text.
  it("puts each part of the classic optimizer's stat change on a line of its own at 360 px / 130 % text", () => {
    cy.viewport(360, 800);
    const stored = JSON.parse(configOptimizer.data.character as string);
    stored.characters[stored.activeCharacter].optimizer = { ...stored.characters[stored.activeCharacter].optimizer, optimizationTarget: "Stat:totalAtk" };
    cy.visit("/", {
      onBeforeLoad(win: Window) {
        win.localStorage.setItem("character", JSON.stringify(stored));
        win.localStorage.setItem("inventory", configOptimizer.data.inventory as string);
        win.localStorage.setItem("settings", JSON.stringify({ config: { useClassicUi: true }, labs: {} }));
      },
      onLoad(win: Window) {
        const style = win.document.createElement("style");
        style.textContent = "html { font-size: 130%; }";
        win.document.head.appendChild(style);
      },
    });
    cy.get('[data-test-calculator-nav="optimizer"]').click({ force: true });
    cy.get("[data-test-optimizer-optimize-btn]").filter(":visible").first().click({ force: true });
    cy.get("[data-test-optimizer-result-target-delta]", { timeout: 120000 }).should("have.length.at.least", 1);
    cy.get("[data-test-optimizer-result-target-delta]").first().should(($delta) => {
      const doc = $delta[0].ownerDocument;
      const linesOf = (el: Element) => {
        const range = doc.createRange();
        range.selectNodeContents(el);
        return new Set([...range.getClientRects()].filter((r) => r.width > 0).map((r) => Math.round(r.top))).size;
      };
      for (const part of $delta[0].children) expect(linesOf(part), `"${part.textContent!.trim()}" is one line`).to.equal(1);
      const table = $delta[0].closest("table")!;
      for (const cell of table.querySelectorAll("td:nth-child(2)")) {
        if (/^Crit (Rate|DMG)$/.test(cell.textContent!.trim())) expect(linesOf(cell), `"${cell.textContent!.trim()}" is one line`).to.equal(1);
      }
    });
  });
  it("gives a resonator brief's text the screen on a phone on its side: the section list scrolls away with the brief", () => {
    cy.viewport(915, 412);
    cy.visit("/kit/cartethyia", v3Phone(1.3));
    cy.get("[data-test-kit-jump]", { timeout: 20000 }).should("have.length.at.least", 2);
    cy.get('[data-test-kit-jump="kit-teams"]').click();
    cy.window().should((win) => expect(win.scrollY, "the page scrolled").to.be.greaterThan(800));
    cy.get("#kit-teams").should(($s) => {
      const doc = $s[0]!.ownerDocument;
      const navH = parseFloat(doc.defaultView!.getComputedStyle(doc.documentElement).getPropertyValue("--nav-h")) || 0;
      const toc = doc.querySelector(".kit-toc")!.getBoundingClientRect();
      // the phone header (73 px) and a sticky list (63 px) took a third of a 412 px screen
      expect(toc.bottom, "the section list is not pinned under the header").to.be.at.most(navH + 1);
      const top = $s[0]!.getBoundingClientRect().top;
      const win = doc.defaultView!;
      const atEnd = win.scrollY >= doc.documentElement.scrollHeight - win.innerHeight - 2;
      // right under the phone header (it landed 88 px lower, under the list's room), unless the page ends first
      if (atEnd) expect(top, "the section is not under the phone header").to.be.at.least(navH - 1);
      else expect(top, "the section lands right under the phone header").to.be.within(navH - 1, navH + 24);
    });
    expectNoHorizontalScroll("the brief on its side");
  });
  it("shows /share's paste box placeholder whole at 360 px and 130 % text", () => {
    // 375 px: Electron's 15 px scrollbar leaves the page the 360 px of the phone
    cy.viewport(375, 780);
    cy.visit("/share", v3Phone(1.3));
    cy.get("[data-test-share-link-input]").should(($i) => {
      const input = $i[0] as HTMLInputElement;
      const cs = input.ownerDocument.defaultView!.getComputedStyle(input);
      const ctx = input.ownerDocument.createElement("canvas").getContext("2d")!;
      ctx.font = cs.font;
      const room = input.getBoundingClientRect().width - parseFloat(cs.borderLeftWidth) - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      expect(input.ownerDocument.documentElement.clientWidth, "a 360 px page").to.be.at.most(360);
      expect(room, `room for "${input.placeholder}"`).to.be.at.least(ctx.measureText(input.placeholder).width);
    });
    expectNoHorizontalScroll("/share");
  });
  it("gives Roster value's score links a finger-sized target at 360 px and 130 % text, rows the height they had", () => {
    cy.viewport(PHONE.width, PHONE.height);
    cy.visit("/roster-value", v3Phone(1.3));
    cy.get(".skittle-root.wt-riley-value .trow:not(.thead) .c.num.total > a", { timeout: 30000 }).should(($a) => {
      const a = $a[0]!.getBoundingClientRect();
      const cell = $a[0]!.parentElement!.getBoundingClientRect();
      expect(a.height, "the score link's height").to.be.at.least(40);
      expect(a.width, "the score link's width").to.be.at.least(40);
      expect(cell.height, "the row keeps its 44 px").to.be.at.most(46);
      expect(a.right, "inside its cell").to.be.at.most(cell.right + 1);
    });
    expectNoHorizontalScroll("/roster-value");
  });
  it("gives a saved team's heart and Delete team on /teams a finger-sized target at 412 px and 130 % text", () => {
    const team = { id: "pl-heart", name: "Phone team · Cartethyia", characterIds: ["Cartethyia", "Ciaccona", "Chisa"], buildIds: [null, null, null], actions: [], duration: 25, enemyConfig: {} };
    const seed = v3Phone(1.3);
    cy.viewport(412, 915);
    cy.visit("/teams", {
      ...seed,
      onBeforeLoad(win: Window) {
        seed.onBeforeLoad(win);
        win.localStorage.setItem("teamRotations", JSON.stringify({ teams: [team], favoriteTeamIds: [], favoritePresetNames: [] }));
        win.sessionStorage.removeItem("teamRotationsActiveTeamId");
      },
    });
    cy.get(`[data-test-team-rotations-delete="${team.name}"]`).filter(":visible").should(($del) => {
      const del = $del[0]!.getBoundingClientRect();
      const heart = $del[0]!.parentElement!.querySelector(".favorite-heart-button")!.getBoundingClientRect();
      expect(del.height, "Delete team's height").to.be.at.least(40);
      expect(del.width, "Delete team's width").to.be.at.least(40);
      expect(heart.width, "the heart's width").to.be.at.least(40);
      expect(heart.height, "the heart's height").to.be.at.least(40);
    });
    expectNoHorizontalScroll("/teams");
  });
  it("keeps what a /my-rankings team was made for inside 360 px at 160 % text", () => {
    // 375 px: Electron's 15 px scrollbar leaves the page the 360 px of the phone
    cy.viewport(375, 780);
    const character = JSON.parse(configOptimizer.data.character as string);
    character.characters.Ciaccona = { weapon: "WoodlandAria" };
    character.characters.Chisa = { weapon: "Kumokiri" };
    const actions = character.characters.Cartethyia.rotations[0].actions.map((a: { order: number; key: string; type: string; id: string }) => ({ slot: 0, order: a.order, key: a.key, type: a.type, count: 1, buffs: [], isDisabled: false, id: `pc-${a.id}` }));
    const team = { id: "pc-t1", name: "Cartethyia team", characterIds: ["Cartethyia", "Ciaccona", "Chisa"], buildIds: [null, null, null], actions, duration: 20 };
    const seed = v3Phone(1.6, JSON.stringify(character));
    cy.visit("/my-rankings?tab=teams", {
      ...seed,
      onBeforeLoad(win: Window) {
        seed.onBeforeLoad(win);
        win.sessionStorage.clear();
        win.localStorage.setItem("teamRotations", JSON.stringify({ teams: [team], favoriteTeamIds: [], favoritePresetNames: [] }));
      },
    });
    cy.get("[data-test-my-rankings-status]", { timeout: 120000 }).should("have.attr", "data-status", "live");
    cy.get("[data-test-my-rankings-team-expand]").first().click();
    // David's account shows "supports S1 R1 / S6 R1" in the opened team (59 px past the screen as a chip, before the
    // fix); this account's words are short, so one line takes that length
    cy.get(".mr-teams .mr-rot__sub").should("have.length.at.least", 1).last().then(($c) => $c.text("From wuwa_calc, made for main DPS S6 R5, supports S1 R1 / S6 R1"));
    cy.get(".mr-teams .mr-rot__sub, [data-test-my-rankings-team-details] .en-chip").should(($chips) => {
      const width = $chips[0]!.ownerDocument.documentElement.clientWidth;
      for (const chip of $chips) expect(chip.getBoundingClientRect().right, `"${chip.textContent!.trim()}" inside the screen`).to.be.at.most(width + 1);
    });
    expectNoHorizontalScroll("/my-rankings at 160%");
  });
  it("keeps the Pull advisor's \"Check <name> on my account\" buttons inside 360 px at 130 % text", () => {
    // inside 3.4 Phase II, as the test below: between two banners the advisor has nobody to check. Date only
    cy.clock(Date.UTC(2026, 5, 25, 12, 0, 0), ["Date"]);
    cy.intercept("GET", "https://hw-media-cdn-mingchao.kurogame.com/akiwebsite/website2.0/json/G152/en/ArticleMenu.json", { body: [] });
    // 375 px: Electron's 15 px scrollbar leaves the page the 360 px of the phone
    cy.viewport(375, 780);
    cy.visit("/convene?tab=advisor", {
      onBeforeLoad(win: Window) {
        win.localStorage.setItem("settings", JSON.stringify({ config: { useClassicUi: false }, labs: {} }));
      },
      onLoad(win: Window) {
        const style = win.document.createElement("style");
        style.textContent = "html { font-size: 130%; }";
        win.document.head.appendChild(style);
      },
    });
    cy.get("[data-test-convene-new-resonator-run]", { timeout: 60000 }).should("have.length.at.least", 1);
    // the longest name the advisor has shown here ("Yangyang: Xuanling"), whatever the banner of the day
    cy.get("[data-test-convene-new-resonator-run]").first().then(($b) => $b.text("Check Yangyang: Xuanling on my account"));
    cy.get("[data-test-convene-new-resonator-run]").should(($buttons) => {
      const width = $buttons[0]!.ownerDocument.documentElement.clientWidth;
      for (const b of $buttons) expect(b.getBoundingClientRect().right, `"${b.textContent!.trim()}" inside the screen`).to.be.at.most(width + 1);
    });
    expectNoHorizontalScroll("/convene's Pull advisor");
  });

  it("keeps the Pull advisor's \"Odds for <name> in the simulator\" buttons inside 360 and 412 px at 130 % text", () => {
    // inside 3.4 Phase II, the fixture's Cartethyia on the banner (pullAdvisorSaved.cy.ts' clock); Date only
    cy.clock(Date.UTC(2026, 5, 25, 12, 0, 0), ["Date"]);
    for (const width of [375, 427]) {
      // +15 px: Electron's scrollbar leaves the page the phone's 360 / 412 px
      cy.viewport(width, 780);
      cy.intercept("GET", "https://hw-media-cdn-mingchao.kurogame.com/akiwebsite/website2.0/json/G152/en/ArticleMenu.json", { body: [] });
      cy.visit("/convene?tab=advisor", {
        onBeforeLoad(win: Window) {
          win.localStorage.setItem("settings", JSON.stringify({ config: { useClassicUi: false }, labs: {} }));
          win.localStorage.setItem("character", configOptimizer.data.character);
          win.localStorage.setItem("inventory", configOptimizer.data.inventory);
        },
        onLoad(win: Window) {
          const style = win.document.createElement("style");
          style.textContent = "html { font-size: 130%; }";
          win.document.head.appendChild(style);
        },
      });
      cy.get("[data-test-convene-advisor-simulate]", { timeout: 90000 }).should("have.length.at.least", 1);
      // the fixture's label may be short: give the first button the longest one seen on David's account
      cy.get("[data-test-convene-advisor-simulate]").first().then(($b) => $b.text("Odds for Firstlight's Herald R1 in the simulator"));
      cy.get("[data-test-convene-advisor-simulate]").should(($buttons) => {
        const page = $buttons[0]!.ownerDocument.documentElement.clientWidth;
        for (const b of $buttons) expect(b.getBoundingClientRect().right, `"${b.textContent!.trim()}" inside the screen`).to.be.at.most(page + 1);
      });
      expectNoHorizontalScroll(`/convene's Pull advisor at ${width - 15} px`);
    }
  });

  it("gives /account's character drawer a finger-sized Close and Kit brief at 360 px and 130 % text, inside the screen", () => {
    // 375 px: Electron's 15 px scrollbar leaves the page the 360 px of the phone
    cy.viewport(375, 780);
    cy.visit("/account", {
      onBeforeLoad(win: Window) {
        win.localStorage.setItem("settings", JSON.stringify({ config: { useClassicUi: false }, labs: {} }));
        win.localStorage.setItem("character", configOptimizer.data.character);
        win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      },
      onLoad(win: Window) {
        const style = win.document.createElement("style");
        style.textContent = "html { font-size: 130%; } * { animation: none !important; transition: none !important; }";
        win.document.head.appendChild(style);
      },
    });
    cy.get('[data-test-account-card="Cartethyia"]', { timeout: 120000 }).should("exist");
    cy.get('[data-test-account-card="Cartethyia"]').click();
    // (Electron reports an animating top-layer dialog at opacity 0: assert it is open and measure its content)
    cy.get("[data-test-account-drawer]").should("have.attr", "open");
    cy.get("[data-test-account-drawer-close]").should(($b) => {
      const r = $b[0]!.getBoundingClientRect();
      expect(r.width, "Close's width").to.be.at.least(44);
      expect(r.height, "Close's height").to.be.at.least(44);
    });
    cy.get("[data-test-account-open-kit]").should(($a) => expect($a[0]!.getBoundingClientRect().height, "Kit brief's height").to.be.at.least(44));
    cy.get("[data-test-account-drawer] .dr__inner").should(($d) => {
      const page = $d[0]!.ownerDocument.documentElement.clientWidth;
      expect($d[0]!.scrollWidth, "the drawer's content inside it").to.be.at.most($d[0]!.clientWidth);
      expect($d[0]!.getBoundingClientRect().right, "the drawer inside the screen").to.be.at.most(page + 1);
    });
    expectNoHorizontalScroll("/account with the drawer open");
  });
});
