// Wuthering Tools+ Echo Lab (/echo-lab) in the v3 UI: the four tabs render engine results for a seeded account,
// the verdict filters and feed list work, the page stays inside a phone at 412 px with 130 % text, the empty state
// offers import / scan, and the v3 calculator's Echo Insights shows the "Echo Lab on this build" panel that
// links to the re-roll tab. Seeded through onBeforeLoad (the support file seeds classic otherwise). The account is
// the Echo Lab unit-test fixture: public data only (Cartethyia, Galbrena, Zani, a weaponless Augusta, synthesised
// "lab" echoes — dead lines, partial lines, one nobody can slot).
import * as fixtureModule from "../../src/sim/echoLab/__fixtures__/echoLabAccount.json";

// Cypress's webpack hands JSON over as the module itself (no default export)
type Account = { characters: Record<string, unknown>; echoes: Array<{ echoId: string }>; equipped: Record<string, unknown> };
const fixture = ((fixtureModule as unknown as { default?: Account }).default ?? fixtureModule) as unknown as Account;

const TITLE = "Echo Lab — Wuthering Waves Calculator & Optimizer";
const RUN = { timeout: 60000 };

interface SeedOptions {
  empty?: boolean;
  /** Cartethyia also has an "Account plan" build saved beside the one she wears, holding this echo in slot 3 */
  planHolds?: string;
  /** weapons kept, every character's echoes taken off: nobody to judge the inventory against */
  unequipped?: boolean;
  fontScale?: number;
}

function seed({ empty = false, unequipped = false, fontScale, planHolds }: SeedOptions = {}) {
  return {
    onBeforeLoad(win: Window) {
      // a fresh tab: no cached pass from the previous test
      win.sessionStorage.clear();
      if (!empty) {
        const characters = unequipped
          ? Object.fromEntries(Object.entries(fixture.characters).map(([id, c]) => [id, { ...(c as Record<string, unknown>), echoes: {} }]))
          : planHolds
            ? withPlanBuild(planHolds)
            : fixture.characters;
        win.localStorage.setItem("character", JSON.stringify({ characters, activeCharacter: "Cartethyia" }));
        win.localStorage.setItem(
          "inventory",
          JSON.stringify({ echoes: fixture.echoes, equipped: unequipped ? {} : fixture.equipped, echoPresets: [], equippedPresets: {} }),
        );
      }
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
    onLoad(win: Window) {
      if (!fontScale) return;
      const style = win.document.createElement("style");
      style.textContent = `html { font-size: ${fontScale * 100}%; }`;
      win.document.head.appendChild(style);
    },
  };
}

/** The account after a Whole account save without "Also make active": Cartethyia keeps the build she wears and gets an
 *  "Account plan" build beside it, the same echoes with `echoId` in slot 3. */
function withPlanBuild(echoId: string): Record<string, unknown> {
  const car = fixture.characters.Cartethyia as Record<string, unknown> & { echoes: Record<string, unknown> };
  const builds = [
    { id: "car-live", name: "Default build", createdAt: 1, updatedAt: 1, echoes: car.echoes },
    { id: "car-plan", name: "Account plan", createdAt: 2, updatedAt: 2, echoes: { ...car.echoes, 2: { echoId } } },
  ];
  return { ...fixture.characters, Cartethyia: { ...car, activeBuildId: "car-live", builds } };
}

function expectNoHorizontalScroll(label: string): void {
  cy.document().then((doc) => {
    expect(doc.documentElement.scrollWidth, `${label} page width`).to.be.at.most(doc.documentElement.clientWidth);
  });
}

/** a scroll's own event comes a frame after it, and an open explanation closes on it */
const settled = () => cy.window().then((win) => new Cypress.Promise<void>((done) => void win.requestAnimationFrame(() => win.requestAnimationFrame(() => done()))));

describe("Echo Lab", () => {
  it("judges every inventory echo with keep / spare / feed, filters them and lists the feed groups", () => {
    cy.viewport(1440, 900);
    cy.visit("/echo-lab", seed());
    cy.title().should("eq", TITLE);
    cy.get("[data-test-echo-lab-row]", RUN).should("have.length", fixture.echoes.length);
    cy.get("[data-test-echo-lab-meta]").should("contain.text", "Judged just now");
    cy.get('[data-test-echo-lab-verdict="keep"]').should("exist");
    cy.get('[data-test-echo-lab-verdict="feed"]').should("exist");
    // the synthesised echo no built character can slot is fed, with its reason
    cy.get('[data-test-echo-lab-row^="labnoslot"]').first().should("have.attr", "data-verdict", "feed").and("contain.text", "No one can slot it");

    // KPI → verdict filter
    cy.get('[data-test-echo-lab-kpi="feed"]').click();
    cy.get('[data-test-echo-lab-kpi="feed"]').should("have.attr", "data-on");
    cy.get("[data-test-echo-lab-filter-verdict]").should("have.value", "feed");
    cy.get("[data-test-echo-lab-row]").each(($row) => expect($row.attr("data-verdict")).to.eq("feed"));
    cy.get("[data-test-echo-lab-feed-list]").should("be.visible");
    cy.get("[data-test-echo-lab-feed-toggle]").click();
    cy.get("[data-test-echo-lab-feed-group]").should("have.length.at.least", 1);

    // search, no match, clear
    cy.get("[data-test-echo-lab-search]").type("no such echo anywhere");
    cy.get("[data-test-echo-lab-no-match]").should("be.visible");
    cy.get("[data-test-echo-lab-verdicts] [data-test-filter-clear]").click();
    cy.get("[data-test-echo-lab-row]").should("have.length", fixture.echoes.length);

    // a row opens the exact per-owner scores
    cy.get('[data-test-echo-lab-row][data-verdict="keep"]').first().click();
    cy.get("[data-test-echo-lab-detail]").should("be.visible").and("contain.text", "Scored on");

    // a resonator's name finds their echoes, and an opened echo leads to the resonator it is for
    cy.get("[data-test-echo-lab-search]").type("galbrena");
    cy.get("[data-test-echo-lab-row]").should("have.length.at.least", 1).and("have.length.lessThan", fixture.echoes.length);
    cy.get("[data-test-echo-lab-row]").each(($row) => expect($row.text() + [...$row.find("img")].map((i) => i.alt).join()).to.contain("Galbrena"));
    cy.get("[data-test-echo-lab-verdicts] [data-test-filter-clear]").click();
    cy.get("[data-test-echo-lab-detail] [data-test-echo-lab-open]").first().then(($b) => {
      const id = $b.attr("data-test-echo-lab-open");
      cy.wrap($b).click();
      cy.location("pathname").should("eq", "/");
      cy.window().should((win) => expect(JSON.parse(win.localStorage.getItem("character")!).activeCharacter).to.eq(id));
      // at the echoes, where it can be put on (batch 36, day-04)
      cy.get('[data-test-echo-item="0"]', { timeout: 30000 }).should("be.visible");
    });
    // Back finds the card open that was left (batch 36)
    cy.go("back");
    cy.location("pathname").should("eq", "/echo-lab");
    cy.get("[data-test-echo-lab-detail]", RUN).should("be.visible").and("contain.text", "Scored on");

    // in the same list: a filter or an order lost on the way put the card thousands of pixels away from the place Back scrolls to
    cy.get("[data-test-echo-lab-search]").type("galbrena");
    const idsOf = ($r: JQuery): Array<string | null> => [...$r].map((r) => r.getAttribute("data-test-echo-lab-row"));
    cy.get("[data-test-echo-lab-row]")
      .should("have.length.lessThan", fixture.echoes.length)
      .then(($byGain) => {
        const byGain = idsOf($byGain);
        cy.get("[data-test-echo-lab-sort]").select("name");
        cy.get("[data-test-echo-lab-row]").should(($r) => expect(idsOf($r), "in the order of their names").not.to.deep.equal(byGain));
      });
    cy.get("[data-test-echo-lab-row]").then(($rows) => {
      // a press on the card that is open already would close it
      if (!$rows.parent().find("[data-test-echo-lab-detail]").length) cy.wrap($rows.last()).click();
    });
    cy.get("[data-test-echo-lab-detail] [data-test-echo-lab-open]").should("exist");
    cy.get("[data-test-echo-lab-row]").then(($rows) => {
      const ids = idsOf($rows);
      cy.get("[data-test-echo-lab-detail] [data-test-echo-lab-open]").first().click();
      cy.location("pathname").should("eq", "/");
      cy.go("back");
      cy.get("[data-test-echo-lab-detail]", RUN).should("be.visible");
      cy.get("[data-test-echo-lab-search]").should("have.value", "galbrena");
      cy.get("[data-test-echo-lab-sort]").should("have.value", "name");
      cy.get("[data-test-echo-lab-row]").should(($r) => expect(idsOf($r)).to.deep.equal(ids));
    });
    cy.reload();
    cy.get("[data-test-echo-lab-search]", RUN).should("have.value", "galbrena");
  });

  it("renders Tune or Feed, the re-roll advisor and the build benchmark", () => {
    cy.viewport(1440, 900);
    cy.visit("/echo-lab", seed());
    cy.get("[data-test-echo-lab-row]", RUN).should("have.length.at.least", 1);

    // the empty entries of an inventory are no echo: every echo of this one is counted
    cy.get('[data-test-echo-lab-tab="verdicts"] .plus-seg__count').should("have.text", String(fixture.echoes.length));
    cy.get("[data-test-echo-lab-blanks]").should("not.exist");
    // the list to level, with the odds of each echo folded under it; an older link to the odds finds them open
    cy.get('[data-test-echo-lab-tab="level"]').click();
    cy.location("search").should("eq", "?tab=plan");
    cy.get("[data-test-echo-lab-odds]").should("not.have.attr", "open");
    cy.window().then((win) => void (win.document.querySelector("#wt-app") as unknown as { __vue_app__: { config: { globalProperties: { $router: { push(to: string): void } } } } }).__vue_app__.config.globalProperties.$router.push("/echo-lab?tab=tune"));
    cy.get("[data-test-echo-lab-odds]").should("have.attr", "open");
    cy.get('[data-test-echo-lab-tab="level"]').should("have.attr", "aria-current", "true");
    cy.get("[data-test-echo-lab-tune-row]").should("have.length.at.least", 1);
    cy.get("[data-test-echo-lab-tune-pbeat]").first().invoke("text").should("match", /^(\d+(\.\d+)?|under 0\.01|over 99)%$/);
    cy.get("[data-test-echo-lab-tune-verdict]").should("exist");
    // the heading counts what the tab counts
    cy.get("[data-test-echo-lab-tune-count]").invoke("text").then((n) => cy.get('[data-test-echo-lab-tab="level"] .plus-seg__count').should("have.text", n.trim()));

    cy.get('[data-test-echo-lab-tab="reroll"]').click();
    cy.location("search").should("eq", "?tab=transducers"); // the whole account first
    cy.get('[data-test-echo-lab-reroll-scope="one"]').click();
    cy.get("[data-test-echo-lab-reroll-character]").should("have.length", 3); // Augusta has no weapon
    cy.get('[data-test-echo-lab-reroll-character="Galbrena"]').click();
    cy.location("search").should("contain", "character=Galbrena");
    cy.get("[data-test-echo-lab-reroll-echo]").should("have.length", 5);
    cy.get('[data-test-echo-lab-reroll-line="lock"], [data-test-echo-lab-reroll-line="keep"]', RUN).should("exist"); // the plan's chips (planChips)
    cy.get("[data-test-echo-lab-reroll-loading]", RUN).should("not.exist");
    cy.get('[data-test-echo-lab-reroll-line="pending"]').should("not.exist");
    cy.get("[data-test-echo-lab-reroll-first]").should("have.length.at.most", 1);
    // (a scroll closes the panel, so the click must not start one)
    cy.scrollTo("top", { ensureScrollable: false });
    settled();
    cy.get("[data-test-echo-lab-info=reroll]").click({ scrollBehavior: false });
    cy.get("[data-test-echo-lab-info-panel=reroll]").should("be.visible").and("contain.text", "the game's rule since version 3.1").and("not.contain.text", "verify in game");

    cy.get('[data-test-echo-lab-tab="benchmark"]').click();
    cy.get("[data-test-echo-lab-benchmark-row]", RUN).should("have.length", 3);
    cy.get("[data-test-echo-lab-benchmark-against]").first().invoke("text").should("match", /^\s*[+−±]\d+%\s*$/);
    // (a scroll closes the panel, so the click must not start one)
    cy.scrollTo("top", { ensureScrollable: false });
    settled();
    // a row opens from the keyboard too, and says whether it is open
    cy.get("[data-test-echo-lab-benchmark-toggle]").first().should("have.attr", "aria-expanded", "false").focus().should("be.focused");
    cy.press(Cypress.Keyboard.Keys.SPACE);
    cy.get("[data-test-echo-lab-benchmark-toggle]").first().should("have.attr", "aria-expanded", "true");
    cy.get("[data-test-echo-lab-benchmark-spread]").should("have.length", 1);
    // a mark opens its five echoes, and the 0–200 % score stands in the fold
    cy.get('[data-test-echo-lab-benchmark-mark="useful"]').click();
    cy.get("[data-test-echo-lab-benchmark-mark-note]").should("contain.text", "at their middle value");
    cy.get("[data-test-echo-lab-benchmark-echoes] li").should("have.length", 5);
    cy.get("[data-test-echo-lab-benchmark-fold] > summary").click();
    cy.get("[data-test-echo-lab-benchmark-score]").invoke("text").should("match", /^\d+%$/);
    cy.get("[data-test-echo-lab-benchmark-toggle]").first().click();
    cy.get("[data-test-echo-lab-benchmark-spread]").should("not.exist");
    cy.scrollTo("top", { ensureScrollable: false });
    settled();
    cy.get("[data-test-echo-lab-info=benchmark]").click({ scrollBehavior: false });
    cy.get("[data-test-echo-lab-info-panel=benchmark]").should("contain.text", "ChemX32");
  });

  // David's S26 is 412 px wide at 130 % text; 360 px is the narrowest phone we budget for (2026-10-31 audit H3: the
  // re-roll line table and the benchmark row detail ran a 360 px page sideways)
  for (const [width, height] of [
    [412, 915],
    [360, 800],
  ] as const) {
    it(`stays inside a ${width} px phone with 130 % text on every tab, tables and details open`, () => {
      cy.viewport(width, height);
      cy.visit("/echo-lab", seed({ fontScale: 1.3 }));
      cy.get("[data-test-echo-lab-row]", RUN).should("have.length.at.least", 1);
      expectNoHorizontalScroll("verdicts");
      // what the substat colours mean, behind an (i) among the filters
      cy.get("[data-test-echo-lab-verdicts] [data-test-filter-toggle]").click();
      expectNoHorizontalScroll("verdicts with the filters open");
      cy.get('[data-test-info-pop="echo-lab-colours"]').click();
      cy.get("[data-test-echo-lab-line-legend]").should("be.visible").and("contain.text", "colour is what the line is worth");
      cy.get('[data-test-info-pop-panel="echo-lab-colours"] [data-test-info-pop-close]').click();
      cy.get("[data-test-echo-lab-filter-verdict]").select("feed");
      cy.get("[data-test-echo-lab-feed-toggle]").click();
      expectNoHorizontalScroll("verdicts with the feed groups open");
      // each group says its game filter: Sonata, then Cost and main stat
      cy.get("[data-test-echo-lab-feed-group-filter]").first().invoke("text").should("match", /^Cost \d · \S/);
      // a phone has one select for the views, not a row that shows two of them
      cy.get("[data-test-echo-lab-tab]").first().should("not.be.visible");
      cy.get("[data-test-echo-lab-view]").should("be.visible").select("level");
      cy.get("[data-test-echo-lab-odds] > summary").click();
      cy.get("[data-test-echo-lab-tune-row]").should("exist");
      cy.get("[data-test-echo-lab-tune-legend]").should("be.visible");
      expectNoHorizontalScroll("tune");
      cy.get("[data-test-echo-lab-view]").select("reroll");
      cy.get('[data-test-echo-lab-reroll-scope="one"]').click();
      cy.get('[data-test-echo-lab-reroll-line="lock"], [data-test-echo-lab-reroll-line="keep"]', RUN).should("exist"); // the plan's chips (planChips)
      cy.get("[data-test-echo-lab-reroll-loading]", RUN).should("not.exist");
      expectNoHorizontalScroll("re-roll");
      // the line table never runs past its card
      cy.get("[data-test-echo-lab-reroll-echo]").each(($card) => {
        const card = $card[0].getBoundingClientRect();
        const table = $card[0].querySelector("table")?.getBoundingClientRect();
        if (table) expect(table.right, "re-roll table inside its card").to.be.at.most(card.right + 0.5);
      });
      cy.get(".reroll__plans summary").first().click();
      expectNoHorizontalScroll("re-roll, all lock plans open");
      // every header word fits its column (the long headers broke "Transducers" mid-word on a phone)
      cy.get(".reroll__plans").first().find("th").each(($th) => {
        expect($th[0].scrollWidth, `"${$th.text().trim()}" fits its column`).to.be.at.most($th[0].clientWidth + 1);
      });
      cy.get("[data-test-echo-lab-reroll-plans-legend]").first().should("be.visible").and("contain.text", "Transducers");
      cy.get("[data-test-echo-lab-view]").select("benchmark");
      cy.get("[data-test-echo-lab-benchmark-row]", RUN).should("exist");
      expectNoHorizontalScroll("benchmark");
      cy.get("[data-test-echo-lab-benchmark-row]").first().click();
      cy.get("[data-test-echo-lab-benchmark-fold] > summary").click();
      cy.get("[data-test-echo-lab-benchmark-spread]").should("be.visible");
      cy.get("[data-test-echo-lab-benchmark-dmg]").should("be.visible").and("contain.text", "per rotation");
      expectNoHorizontalScroll("benchmark row detail");
      cy.get("[data-test-echo-lab-benchmark-spread]").then(($t) => {
        const box = $t[0].getBoundingClientRect();
        for (const cell of $t[0].querySelectorAll("td")) expect(cell.getBoundingClientRect().right, "spread cell inside the table").to.be.at.most(box.right + 0.5);
      });
      // the Tuner plan tab (echoLabTuner.cy.ts covers it at 412 only): a typed budget and the weekly income open
      cy.get("[data-test-echo-lab-view]").select("level");
      cy.get("[data-test-echo-lab-plan-step]", RUN).should("have.length.at.least", 1);
      cy.get("[data-test-echo-lab-plan-tuners]").type("15").blur();
      cy.get("[data-test-echo-lab-plan-weekly-toggle]").click();
      cy.get("[data-test-echo-lab-plan-weekly-tuners]").type("20").blur();
      cy.get("[data-test-echo-lab-plan-fresh-row]", RUN).should("exist");
      expectNoHorizontalScroll("tuner plan");
    });
  }

  it("a tile pressed on a phone brings the filtered list up and marks the tile", () => {
    cy.viewport(412, 915);
    cy.visit("/echo-lab", seed({ fontScale: 1.3 }));
    cy.get("[data-test-echo-lab-row]", RUN).should("have.length.at.least", 1);
    cy.window().its("scrollY").should("eq", 0);
    // every tile is a link to the echoes it counts
    for (const id of ["upgrades", "tune", "spare", "feed"]) cy.get(`[data-test-echo-lab-kpi="${id}"] a`).should("have.attr", "href").and("contain", "/echo-lab?");
    // the first echo is on the first screen
    cy.get("[data-test-echo-lab-row]").first().should(($r) => expect($r[0].getBoundingClientRect().top, "first echo").to.be.lessThan(815));
    cy.get('[data-test-echo-lab-kpi="feed"]').click();
    cy.location("search").should("eq", "?show=feed");
    cy.get('[data-test-echo-lab-kpi="feed"]').should("have.attr", "data-on");
    cy.get('[data-test-echo-lab-kpi="spare"]').should("not.have.attr", "data-on");
    cy.get("[data-test-echo-lab-found]").invoke("text").should("match", /^\d+ echo(es)? to feed$/);
    // the list's top lands near the top of the screen
    cy.get("[data-test-echo-lab-verdicts]").should(($list) => {
      const top = $list[0].getBoundingClientRect().top;
      expect(top, "verdict list top after the tap").to.be.lessThan(915 * 0.45);
    });
    // a reload keeps the list, and the tile pressed again gives every echo
    cy.reload();
    cy.get("[data-test-echo-lab-row]", RUN).each(($row) => expect($row.attr("data-verdict")).to.eq("feed"));
    // the tile's list is the whole list: a search left on goes when the tile is pressed again
    cy.get("[data-test-echo-lab-kpi=feed] .plus-stat__value").invoke("text").then((fed) => {
      cy.get("[data-test-echo-lab-search]").type("no such echo");
      cy.get("[data-test-echo-lab-no-match]").should("exist");
      cy.get('[data-test-echo-lab-kpi="feed"]').click();
      cy.get("[data-test-echo-lab-count]").should("contain.text", `of ${fed.trim()}`);
    });
    cy.get('[data-test-echo-lab-kpi="feed"]').click();
    cy.location("search").should("eq", "");
    cy.get('[data-test-echo-lab-kpi="feed"]').should("not.have.attr", "data-on");
    // a phone starts with 24 rows, the rest one press away
    cy.get("[data-test-echo-lab-count]", RUN).should("have.text", `Showing 24 of ${fixture.echoes.length}`);
    cy.get("[data-test-echo-lab-more]").click();
    cy.get("[data-test-echo-lab-row]").should("have.length", fixture.echoes.length);
  });

  it("keeps an echo a saved build holds: off the Feed list, with the build's name and whose it is on the row", () => {
    // "labdeadwp01" gains nobody anything: fed while no build holds it (2026-11-08 hunt, numbers 3: on a real account
    // four echoes of the "Account plan" builds read Feed and counted in the list Copy list hands to the game)
    cy.viewport(412, 915);
    cy.visit("/echo-lab?echo=labdeadwp01", seed({ fontScale: 1.3 }));
    cy.get('[data-test-echo-lab-row="labdeadwp01"]', RUN).should("have.attr", "data-verdict", "feed");
    cy.get("[data-test-echo-lab-held]").should("not.exist");
    cy.get('[data-test-echo-lab-kpi="feed"] .plus-stat__value')
      .invoke("text")
      .then((before) => {
        const fedBefore = Number(before.replace(/\D/g, ""));
        cy.visit("/echo-lab?echo=labdeadwp01", seed({ fontScale: 1.3, planHolds: "labdeadwp01" }));
        cy.get('[data-test-echo-lab-row="labdeadwp01"]', RUN).should("have.attr", "data-verdict", "keep").and("contain.text", "In a saved build");
        cy.get('[data-test-echo-lab-held="labdeadwp01"]')
          .should("be.visible")
          .and("have.text", "Cartethyia's saved build “Account plan” holds this echo: feeding it would break that build.");
        expectNoHorizontalScroll("an echo a saved build holds");
        cy.get('[data-test-echo-lab-kpi="feed"] .plus-stat__value').should(($b) => expect(Number($b.text().replace(/\D/g, ""))).to.eq(fedBefore - 1));
        // the Feed list (what Copy list copies) counts one echo fewer and no row left to feed is held
        cy.get("[data-test-echo-lab-show-all]").click();
        cy.get('[data-test-echo-lab-kpi="feed"]').click();
        cy.get("[data-test-echo-lab-feed-list]").should("contain.text", `${fedBefore - 1} echo`);
        cy.get("[data-test-echo-lab-row]").should("have.length", fedBefore - 1);
        cy.get('[data-test-echo-lab-row="labdeadwp01"]').should("not.exist");
      });
  });

  it("offers import and scan when there is nothing to judge", () => {
    cy.viewport(1440, 900);
    cy.visit("/echo-lab", seed({ empty: true }));
    cy.get("[data-test-echo-lab-empty]").should("be.visible").and("contain.text", "Bring your echoes in");
    cy.get('[data-test-echo-lab-empty] [data-test-empty-way="restore"]').should("have.attr", "href", "/backups#restore-file"); // the shared first steps (batch 21)
    cy.get('[data-test-echo-lab-empty] [data-test-empty-way="echoes"]').should("have.attr", "href", "/inventory");
  });

  it("never feeds the inventory when no built character wears five echoes", () => {
    cy.viewport(1440, 900);
    cy.visit("/echo-lab", seed({ unequipped: true }));
    cy.get("[data-test-echo-lab-empty]", RUN).should("be.visible").and("contain.text", "No resonator with a weapon wears five echoes");
    cy.get('[data-test-echo-lab-empty] [data-test-empty-way="build"]').should("have.attr", "href", "/?section=echoes");
    cy.get("[data-test-echo-lab-kpis]").should("not.exist");
    cy.get("[data-test-echo-lab-feed-list]").should("not.exist");
  });

  it("shows the engine view for the build in the v3 calculator's Echo Insights, linked to the re-roll tab", () => {
    // 900 px tall: the bar and Ryan's roll table under it are both on the first screen, with no scroll
    cy.viewport(1440, 900);
    cy.visit("/", seed());
    cy.get('[data-test-calculator-nav="echoes"]').filter(":visible").click();
    cy.get("[data-test-echo-lab-engine]").filter(":visible").as("engine");
    // closed, it is a bar that says its two findings: the benchmark with its scale, and the echo to re-roll first
    cy.get("@engine").should("not.have.attr", "open");
    cy.get("@engine")
      .find('[data-test-echo-lab-engine-summary-part="benchmark"]', RUN)
      .should("be.visible")
      .invoke("text")
      .should("match", /Benchmark \d+% \(100% = a realistic spread\)/);
    cy.get("@engine").find('[data-test-echo-lab-engine-summary-part="reroll"]', RUN).should("not.contain.text", "simulating").and("contain.text", "Re-roll first:");
    // what one more roll adds is Ryan's table on this panel (#693): the view no longer lists it, and sits above his
    cy.get("@engine").find("[data-test-echo-lab-engine-substats], [data-test-echo-lab-engine-substat]").should("not.exist");
    cy.get("@engine").should("not.contain.text", "One more roll");
    cy.get("[data-test-echo-insights-panel]")
      .filter(":visible")
      .find("[data-test-echo-insights-substat-table]")
      .should("be.visible")
      .then(($table) => {
        cy.get("@engine").then(($engine) => {
          const bar = $engine[0]!.getBoundingClientRect();
          const table = $table[0]!.getBoundingClientRect();
          expect(bar.bottom, "the bar is above his table").to.be.lessThan(table.top);
          expect(bar.bottom, "the bar is on the first screen").to.be.lessThan(900);
          expect(table.top, "his table starts on the first screen").to.be.lessThan(900);
          expect(bar.height, "closed, the bar is a few lines").to.be.lessThan(120);
        });
      });
    // it opens to the rest: the benchmark card, re-roll first, Why this number
    cy.get("@engine").find("[data-test-echo-lab-engine-benchmark]").should("not.be.visible");
    cy.get("@engine").find("[data-test-echo-lab-engine-toggle]").click();
    cy.get("@engine").should("have.attr", "open");
    cy.get("@engine").find("[data-test-echo-lab-engine-benchmark]", RUN).should("be.visible").invoke("text").should("match", /\d+%/);
    cy.get("@engine").find("[data-test-echo-lab-engine-why]").should("be.visible");
    cy.get("@engine").find("[data-test-echo-lab-engine-reroll-loading]", RUN).should("not.exist");
    cy.get("@engine")
      .find("[data-test-echo-lab-engine-link]")
      .should("have.attr", "href")
      .and("include", "/echo-lab?tab=reroll&character=Cartethyia");
    // the panel's "re-roll first" is the echo the re-roll tab marks (one rule, pickRerollFirst)
    cy.get("@engine")
      .find("[data-test-echo-lab-engine-reroll] .echo-lab-echo")
      .then(($echo) => ($echo.length ? $echo.first().text().trim() : null))
      .as("panelPick");
    cy.get("@engine").find("[data-test-echo-lab-engine-link]").click();
    cy.location("pathname").should("eq", "/echo-lab");
    cy.get('[data-test-echo-lab-reroll-character="Cartethyia"]', RUN).should("have.attr", "aria-pressed", "true");
    cy.get("[data-test-echo-lab-reroll-loading]", RUN).should("not.exist");
    cy.get('[data-test-echo-lab-reroll-line="pending"]').should("not.exist");
    cy.get<string | null>("@panelPick").then((pick) => {
      if (pick === null) cy.get("[data-test-echo-lab-reroll-first]").should("not.exist");
      else cy.get("[data-test-echo-lab-reroll-first]").closest("[data-test-echo-lab-reroll-echo]").find(".echo-lab-echo").first().should("contain.text", pick);
    });
  });
});
