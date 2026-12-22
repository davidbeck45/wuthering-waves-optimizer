// Wuthering Tools+ (batch 5, 2026-11-23, lane check-pages): the second check of Tier list and Roster value
// (src/sim/rileyPages/) living beside /rankings. Each test here was red before the fix it names.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

type RouterHost = { __vue_app__: { config: { globalProperties: { $router: { push: (to: string) => Promise<unknown> } } } } };
/** In-app navigation, as a menu link or a RouterLink does it (no page load). */
function push(to: string): void {
  cy.window().then((win) => {
    const host = [...win.document.querySelectorAll("*")].find((el) => "__vue_app__" in el) as unknown as RouterHost;
    return host.__vue_app__.config.globalProperties.$router.push(to);
  });
}
const rileyLoaded = () => cy.get(".wt-riley-pages #loading", { timeout: 180000 }).should("have.attr", "hidden");

describe("Tier list and Roster value beside /rankings (second check)", () => {
  it("Tier list opened first: /rankings at My account still says how many teams are solved so far", () => {
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/tier-list");
    rileyLoaded();
    cy.window().then((win) => { (win as unknown as { wtMarker: number }).wtMarker = 11; });
    push("/rankings#tc=mine&own=0&r=Cartethyia");
    // the same look as rankingsSoFar.cy.ts: the docked box names the solve and counts it while rows are on screen
    cy.get(".skittle-root:not(.wt-riley-pages)", { timeout: 90000 }).should(($root) => {
      expect($root.hasClass("wt-sofar"), "rows so far on screen").to.eq(true);
      expect($root.find("#loading .status-text").text()).to.eq("Solving teams at your account");
      // teams solved of the teams in play, his list's count and not a pinned one (10 before his 4745416, 14 since)
      expect($root.find("#loading .progress-count").text()).to.match(/^\d+ of \d+$/);
      expect($root.find("#loading .wt-sofar-note").text()).to.contain("so far");
    });
    cy.get(".skittle-root:not(.wt-riley-pages) #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.window().its("wtMarker").should("eq", 11);
  });
});

describe("Roster value: ticks naming a resonator his roster no longer has (second check)", () => {
  it("a name his engine dropped is not counted: ticks equal to the account read as the account's, with no button", () => {
    cy.viewport(1280, 900);
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/roster-value");
    rileyLoaded();
    cy.window().then((win) => {
      const account = JSON.parse(win.localStorage.getItem("wtplus:rosterValue.applied")!) as string[];
      expect(account).to.include("Cartethyia");
      // ticks kept by his own site or an older backup, with a name his roster has since dropped (no record of plus writing them)
      win.localStorage.setItem("wuwa.owned.v1", JSON.stringify([...account, "Nobody"]));
      win.localStorage.removeItem("wtplus:rosterValue.applied");
    });
    cy.reload();
    rileyLoaded();
    cy.get(".wt-riley-value input[data-name='Nobody']").should("not.exist");
    cy.get("[data-test-riley-owned-line]").should("contain.text", "Ticked from your account").and("not.contain.text", "different");
    cy.get("[data-test-riley-owned-use-account]").should("not.exist");
    // and plus wrote the same names on record: the next account change is followed, and no "removed Nobody" is ever said
    cy.window().then((win) => {
      win.localStorage.setItem("wuwa.owned.v1", JSON.stringify([...JSON.parse(win.localStorage.getItem("wuwa.owned.v1")!), "Nobody"]));
      win.localStorage.setItem("wtplus:rosterValue.applied", win.localStorage.getItem("wuwa.owned.v1")!);
    });
    cy.reload();
    rileyLoaded();
    cy.get("[data-test-riley-owned-line]").should("contain.text", "Ticked from your account").and("not.contain.text", "Nobody");
  });
});

describe("Tier list and Roster value controls stay on their page (second check)", () => {
  it("after /rankings, a Team Cost or Matrix change here reaches no listener of /rankings' table, and the page still follows it", () => {
    cy.viewport(1280, 900);
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings#tc=s6r5");
    cy.get(".skittle-root:not(.wt-riley-pages) #loading", { timeout: 180000 }).should("have.attr", "hidden");
    push("/tier-list");
    rileyLoaded();
    // his table.ts listens for `change` (#cost) and, since his 87afee7, `click` (the Settings box's `.seg` switches) on
    // the whole document and runs a /rankings pass under the new setting: off-screen, on the same workers, as this page
    // solves
    const seen: string[] = [];
    cy.document().then((doc) => {
      doc.addEventListener("change", (e) => seen.push((e.target as Element).id || (e.target as Element).tagName));
      doc.addEventListener("click", (e) => { if ((e.target as Element).closest?.(".wt-riley-pages .seg")) seen.push("seg click"); });
    });
    cy.get(".wt-riley-tierlist #cost").select("s6r5");
    rileyLoaded();
    cy.location("hash").should("include", "tc=s6r5");
    cy.get(".wt-riley-tierlist .seg [data-matrix=on]").click();
    rileyLoaded();
    cy.location("hash").should("include", "mx=true");
    push("/roster-value#tc=s3m");
    rileyLoaded();
    cy.get(".wt-riley-value #cost").should("have.value", "s3r1mdps");
    cy.get(".wt-riley-value #cost").select("s6r5");
    rileyLoaded();
    cy.get(".wt-riley-value input[data-name='Cartethyia']").uncheck();
    cy.get(".wt-riley-value .summary-label .hint").should("contain.text", "Neutral Matrix Score");
    cy.then(() => expect(seen, "change events that reached the document").to.deep.eq([]));
  });
});

describe("Tier list and Roster value on a 360 x 800 phone at 130 % text (second check)", () => {
  // his table (the Tier list opens on its Board since batch 6: tierBoard.cy.ts holds the board to the same rule)
  for (const page of ["/tier-list?view=table", "/roster-value"]) {
    it(`${page}: the first answer stands above the bottom bar, under the lead, the account line and the button`, () => {
      cy.viewport(360, 800);
      cy.visit("/");
      cy.importCharacterData(configOptimizer);
      cy.visit(page, {
        onBeforeLoad(win) {
          const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
          settings.config = { ...settings.config, useClassicUi: false };
          win.localStorage.setItem("settings", JSON.stringify(settings));
        },
        onLoad(win) {
          const style = win.document.createElement("style");
          style.textContent = "html { font-size: 130% !important; }";
          win.document.head.appendChild(style);
        },
      });
      rileyLoaded();
      cy.get("[data-test-riley-mine-button]").should("be.visible");
      cy.window().should((win) => {
        const bar = parseFloat(win.getComputedStyle(win.document.documentElement).getPropertyValue("--nav-bottom-h")) || 0;
        expect(bar, "bottom bar measured").to.be.greaterThan(0);
        const first = [...win.document.querySelectorAll("[data-test-roster-pick], .wt-riley-pages .trow:not(.thead) .tcard")].find((c) => c.getBoundingClientRect().height > 0)!;
        expect(first, "a row shown").to.exist;
        expect(first.getBoundingClientRect().bottom, "first row's bottom edge").to.be.at.most(win.innerHeight - bar);
      });
      // the page ends where his table ends: his own page keeps 420 px of room under the table for his pop-ups, which
      // inside the app was a blank band between the last row and the links under it (batch 6)
      cy.window().should((win) => {
        const rows = [...win.document.querySelectorAll(".wt-riley-pages .trow:not(.thead) :is(.c.name, .tcard)")].filter((c) => c.getBoundingClientRect().height > 0);
        const last = rows[rows.length - 1]!;
        const links = win.document.querySelector(".wt-riley-credit")!;
        const room = links.getBoundingClientRect().top - last.getBoundingClientRect().bottom;
        expect(room, "room between the last row and the links under the table, px").to.be.within(0, 120);
      });
      // the page still says what it is: the heading is there for a screen reader, the top bar shows the name
      cy.get(".wt-riley-head h1").should("exist");
    });
  }
});

describe("His mode headings from the keyboard (second check)", () => {
  // his tier list has no mode heading since c37c7f4 (one figure, Team Avg DPR); its cards are links, reached by Tab
  it("Roster value's 'Neutral Score Gain' switches with Enter or Space and keeps the focus; the tier list's cards are links", () => {
    cy.viewport(1280, 900);
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/tier-list?view=table");
    rileyLoaded();
    cy.get(".wt-riley-tierlist .modehead").should("not.exist");
    cy.get(".wt-riley-tierlist a.tcard[href]").first().focus();
    cy.focused().should("have.class", "tcard").and("have.attr", "href");
    cy.visit("/roster-value");
    rileyLoaded();
    cy.get(".wt-riley-value .modehead").first().should("have.attr", "role", "button").and("contain.text", "Neutral Score");
    cy.get(".wt-riley-value .modehead").first().focus().trigger("keydown", { key: "Enter" });
    cy.get(".wt-riley-value .modehead").first().should("contain.text", "Account DPR");
    cy.focused().should("have.class", "modehead");
  });
});

describe("The My account line says what a resonator not set up runs at (second check)", () => {
  it("names his free 5-stars run from S2 (Jianxin, whose team page reads 'Jianxin S2'), not only S0 with R1", () => {
    cy.viewport(1280, 900);
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    // the line is up as soon as the Team Cost is My account; the solve behind it need not finish here
    cy.visit("/tier-list#tc=mine");
    cy.get("[data-test-riley-mine-on]", { timeout: 60000 })
      .should("contain.text", "4-stars and Rover forms at S6")
      .and("contain.text", "Jianxin at S2");
  });
});

/** WCAG contrast of an element's text on what is painted behind it (its own and its ancestors' backgrounds). */
function contrastOf(win: Window, el: Element): number {
  const ctx = win.document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const rgba = (css: string): number[] => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "#000";
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0]!, d[1]!, d[2]!, d[3]! / 255];
  };
  const layers: number[][] = [];
  for (let e: Element | null = el; e; e = e.parentElement) {
    const c = rgba(win.getComputedStyle(e).backgroundColor);
    if (c[3]! > 0) layers.push(c);
    if (c[3]! >= 1) break;
  }
  let bg = [255, 255, 255];
  for (const c of layers.reverse()) bg = bg.map((v, i) => v * (1 - c[3]!) + c[i]! * c[3]!);
  const lum = (c: number[]): number => {
    const f = (v: number): number => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(c[0]!) + 0.7152 * f(c[1]!) + 0.0722 * f(c[2]!);
  };
  const [a, b] = [lum(rgba(win.getComputedStyle(el).color)), lum(bg)].sort((x, y) => y - x);
  return (a! + 0.05) / (b! + 0.05);
}

describe("Tier names readable on every theme (second check)", () => {
  for (const theme of ["light", "dark"]) {
    it(`T0 to T4 read at 4.5:1 or more on the ${theme} theme`, () => {
      cy.viewport(1280, 900);
      cy.visit("/tier-list", {
        onBeforeLoad(win) {
          const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
          settings.config = { ...settings.config, theme };
          win.localStorage.setItem("settings", JSON.stringify(settings));
        },
      });
      rileyLoaded();
      cy.get(".wt-riley-tierlist .trow .c.tier").should("have.length", 5);
      cy.window().then((win) => {
        for (const el of win.document.querySelectorAll(".wt-riley-tierlist .trow .c.tier")) {
          expect(contrastOf(win, el), `${el.textContent} on ${theme}`).to.be.at.least(4.5);
        }
      });
    });
  }
});

describe("Back returns to the Team Cost and Matrix the reader picked (second check)", () => {
  it("Tier list: pick s6r5 and Matrix, open Roster value, Back: s6r5 with Matrix, not the Team Cost the page opened on", () => {
    cy.viewport(1280, 900);
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/tier-list#tc=r1m");
    rileyLoaded();
    cy.window().then((win) => { (win as unknown as { wtMarker: number }).wtMarker = 21; });
    cy.get(".wt-riley-tierlist #cost").select("s6r5");
    rileyLoaded();
    cy.get(".wt-riley-tierlist .seg [data-matrix=on]").click();
    rileyLoaded();
    cy.location("hash").should("include", "tc=s6r5").and("include", "mx=true");
    cy.get("[data-test-riley-to-value]").click();
    cy.location("pathname").should("eq", "/roster-value");
    rileyLoaded();
    cy.get(".wt-riley-value #cost").select("s3r1mdps");
    rileyLoaded();
    cy.get("[data-test-riley-to-tierlist]").click();
    cy.location("pathname").should("eq", "/tier-list");
    rileyLoaded();
    cy.go("back");
    cy.location("pathname").should("eq", "/roster-value");
    cy.location("hash").should("eq", "#tc=s3m");
    rileyLoaded();
    cy.get(".wt-riley-value #cost").should("have.value", "s3r1mdps");
    cy.go("back");
    cy.location("pathname").should("eq", "/tier-list");
    cy.location("hash").should("include", "tc=s6r5").and("include", "mx=true");
    rileyLoaded();
    cy.get(".wt-riley-tierlist #cost").should("have.value", "s6r5");
    cy.get(".wt-riley-tierlist .seg [data-matrix=on]").should("have.attr", "aria-pressed", "true");
    cy.window().its("wtMarker").should("eq", 21);
  });
});

describe("Leaving a page mid-solve (second check, batch 9)", () => {
  // Riley's worker pool drops the teams still in line when a new pass starts (pool.ts cancelQueued): on his site only
  // the same page starts one, and it throws its old pass away. Here the other page's pass dropped them and the page
  // left behind went on with half its teams solved: Roster value then threw in value.ts (a resonator with no solved
  // team, labelIn(undefined)) and his error box covered the Tier list, whose board stayed on "Solving" for good.
  it("Tier list at My account, Roster value two steps in, Back: no error box, both pages finish their solve", () => {
    cy.viewport(1280, 900);
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/tier-list#tc=s6r5");
    rileyLoaded();
    cy.window().then((win) => { (win as unknown as { wtMarker: number }).wtMarker = 31; });
    cy.get("[data-test-riley-mine-button]").click();
    cy.get(".wt-riley-tierlist #loading .progress-count", { timeout: 30000 }).should(($c) => expect($c.text()).to.match(/^[1-9][\d,]* \/ [\d,]+$/));
    // pressed in the middle of a solve: on GitHub's machine the page changes later than the usual four seconds
    cy.get("[data-test-riley-to-value]").click();
    cy.location("pathname", { timeout: 30000 }).should("eq", "/roster-value");
    cy.get(".wt-riley-value #loading", { timeout: 30000 }).should("not.have.attr", "hidden");
    cy.go("back");
    cy.location("pathname", { timeout: 30000 }).should("eq", "/tier-list");
    cy.get("[data-test-tier-board-solving]", { timeout: 180000 }).should("not.exist");
    cy.get(".loading-error:visible").should("not.exist");
    cy.get("[data-test-tier-board-face]").should("have.length.greaterThan", 30);
    cy.get("[data-test-riley-to-value]").click();
    cy.get(".wt-riley-value .trow:not(.thead)", { timeout: 180000 }).should("have.length.greaterThan", 30);
    cy.get(".loading-error:visible").should("not.exist");
    cy.window().its("wtMarker").should("eq", 31);
  });
});

describe("One loading box on /rankings after Tier list or Roster value (2026-12-08)", () => {
  // His loading.ts drives the box it took when first imported: with Tier list opened first that is the Tier list's, swapped
  // in for the one /rankings built. /rankings went on holding its own and, on a team opened, put it back in the page
  // (parkOverlay): "Initializing…" and the gif stood over the team page and over the table after Back, until a reload
  it("Tier list opened first: a team opened from /rankings, then Back, leave one box in the page, down", () => {
    cy.visit("/tier-list");
    rileyLoaded();
    push("/rankings#r=Lily");
    // the Tier list's box comes over already down: the wait is for /rankings' lazy modules and its first table
    cy.get(".skittle-root:not(.wt-riley-pages) #app .gotodetail[data-team]", { timeout: 180000 }).should("exist");
    cy.get(".skittle-root:not(.wt-riley-pages) #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root #app .gotodetail[data-team]").first().click();
    cy.get(".skittle-root .rtables", { timeout: 60000 }).should("exist");
    cy.get("#loading").should("have.length", 1).and("have.attr", "hidden");
    cy.go("back");
    cy.get(".skittle-root #app .gotodetail[data-team]", { timeout: 60000 }).should("exist");
    cy.get("#loading").should("have.length", 1).and("have.attr", "hidden");
  });
});
