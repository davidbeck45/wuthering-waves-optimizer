// Wuthering Tools+ (2026-12-01, David: "I want to be able to see the dpr of a character from the screen like we used to …
// possibly a toggle to see the old view", then "the ui seems weird in the phone when you click on one of the teams"):
// /rankings on his phone — v3 UI, 412 × 915 at 130 % text. The cards name each member's own DPR (Riley's Personal
// column), a Cards / Table switch brings his grid back, and a team's page scrolls as one page with its Summary in view.
import { configOptimizer } from "./calculator/data/Cartethyia/data";
import { fingerSwipe } from "../support/plusFinger";

const S26 = { width: 412, height: 915 };

function v3Seed(extra: (win: Window) => void = () => {}) {
  return {
    onBeforeLoad(win: Window) {
      win.localStorage.setItem("character", configOptimizer.data.character);
      win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
      extra(win);
    },
    onLoad(win: Window) {
      const style = win.document.createElement("style");
      style.textContent = "html { font-size: 130% !important; }";
      win.document.head.appendChild(style);
    },
  };
}

const figures = (els: JQuery<HTMLElement>): number[] => [...els].map((el) => Number(el.dataset.figure)).sort((a, b) => a - b);
const num = (text: string): number => Number(text.replace(/[^\d]/g, ""));

describe("/rankings on a phone: each member's DPR, the Table face, a team's page (v3, 130 % text)", () => {
  beforeEach(() => {
    cy.viewport(S26.width, S26.height);
  });

  it("each card names its members' own DPR, the figures Riley's Personal columns read, and Table brings his grid back", () => {
    cy.visit("/rankings", v3Seed());
    cy.location("hash", { timeout: 60000 }).should("include", "tc=mine");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get("[data-test-rankings-card]", { timeout: 90000 }).first().as("card");
    cy.get("@card").find("[data-test-rankings-card-member-dmg]").should("have.length", 3).then(($dmg) => {
      const own = figures($dmg);
      expect(own[2], "the main share").to.be.greaterThan(0);
      cy.get("@card").find("[data-test-rankings-card-figure]").then(($f) => {
        // three members' own figures make the team's, but for the Tune Break (the figure is the span's first text)
        const team = num($f[0]!.childNodes[0]!.textContent ?? "");
        expect(team).to.be.greaterThan(0);
        expect(own.reduce((a, b) => a + b, 0)).to.be.at.most(team + 3);
      });
      cy.wrap(own).as("own");
    });
    cy.get("@card").find("[data-test-rankings-card-member-dmg]").first().should("contain.text", "of team");

    // the Table face: his grid, the cards' heading above it held to the screen
    cy.get('[data-test-rankings-cards-face="table"]').click();
    cy.get(".skittle-root").should("have.class", "wt-cards-table").and("not.have.class", "wt-cards");
    cy.get("[data-test-rankings-card]").should("not.exist");
    // his team column sits past the right edge (the grid scrolls sideways): its first column is on the screen
    cy.get(".skittle-root .tcwrap .trow:not(.thead):not(.tghost) > .c:first-child").first().should("be.visible");
    cy.get("[data-test-rankings-cards-head]").should("be.visible").then(($h) => {
      expect($h[0]!.getBoundingClientRect().right, "the heading's right edge").to.be.at.most(S26.width);
    });
    cy.get('[data-test-rankings-cards-face="table"]').should("have.attr", "aria-pressed", "true");
    // a Slot heading opens that member's Personal DPR: all three, one at a time (each click redraws his grid)
    for (const slot of [0, 1, 2]) {
      cy.get(`.skittle-root .c.slothead[data-slot="${slot}"]`).click();
      cy.get(`.skittle-root .c.slothead[data-slot="${slot}"]`).should("have.class", "open");
    }
    cy.get(".skittle-root .tcwrap .trow:not(.thead):not(.tghost)").first().find(".c.slotdpr").should("have.length", 3).then(($cells) => {
      const personal = [...$cells].map((el) => num(el.textContent ?? "")).sort((a, b) => a - b);
      cy.get("@own").should("deep.equal", personal);
    });

    // the face is this browser's: a reload keeps the grid, and Cards brings the list back
    cy.reload();
    cy.get(".skittle-root.wt-cards-table", { timeout: 90000 }).should("exist");
    cy.get(".skittle-root .tcwrap .trow:not(.thead):not(.tghost) > .c:first-child", { timeout: 90000 }).first().should("be.visible");
    cy.get('[data-test-rankings-cards-face="cards"]').click();
    cy.get("[data-test-rankings-card]").should("have.length.greaterThan", 0);
    cy.get(".skittle-root").should("have.class", "wt-cards").and("not.have.class", "wt-cards-table");
  });

  it("a team's page scrolls as one page, with its Summary on the screen and each member's DPR in the strip", () => {
    cy.visit("/rankings", v3Seed());
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get("[data-test-rankings-card]", { timeout: 90000 }).first().click();
    cy.get(".skittle-root.wt-detail", { timeout: 30000 }).should("exist");
    // the list's Main DPS / With / Without chips filter the list, not this team
    cy.get(".wt-chiprow").should("not.be.visible");
    cy.get("[data-test-rankings-strip-dmg]").should("have.length", 3).then(($d) => {
      expect(figures($d)[2], "the main share").to.be.greaterThan(0);
      for (const el of $d) expect(el.textContent).to.match(/^[\d,]+ DPR<?\d+% of team$/);
    });
    // his Summary (DPS, DPR, the donut) stood right of the tables, off the screen: it heads them now, inside the screen
    cy.get(".skittle-root .rtable.tsum").should("be.visible").then(($s) => {
      const r = $s[0]!.getBoundingClientRect();
      expect(r.left, "summary left").to.be.at.least(0);
      expect(r.right, "summary right").to.be.at.most(S26.width);
    });
    cy.get(".skittle-root .tsum .tdpr").invoke("text").should("match", /DPR/);
    // one scroller: the root. The topbar (Back, Import, the strip) scrolls away; <main> has no scroll of its own downwards
    cy.get(".skittle-root").then(($root) => {
      const root = $root[0]!;
      expect(root.scrollHeight, "the page is taller than the screen").to.be.greaterThan(root.clientHeight + 500);
      root.scrollTop = 700;
      expect(root.scrollTop).to.be.greaterThan(600);
      const topbar = root.querySelector<HTMLElement>("#topbar")!;
      expect(topbar.getBoundingClientRect().bottom, "the topbar scrolled away").to.be.lessThan(root.getBoundingClientRect().top);
      const main = root.querySelector<HTMLElement>("main")!;
      expect(main.scrollHeight - main.clientHeight, "main does not scroll downwards").to.be.at.most(1);
      // the log gets the screen: from the root's top to the bottom bar
      expect(root.clientHeight, "the page's window").to.be.at.least(S26.height * 0.6);
    });
    // Back: the list at its top, not shifted by where the team's page was
    cy.get(".skittle-root #backLink").click({ force: true });
    cy.get(".skittle-root").should("not.have.class", "wt-detail").and(($root) => expect($root[0]!.scrollTop).to.eq(0));
    cy.get("[data-test-rankings-card]").first().should("be.visible");
  });

  // (2026-12-04, David: "after a scroll or 2 on my phone it won't let me scroll anymore") The test above sets scrollTop,
  // which no box can refuse. His <main> contains its overscroll, and on a phone's team page it scrolls sideways only: a
  // finger that came down on it scrolled nothing, so the page moved while the topbar was under the thumb and stood still
  // once the tables had the screen. Here the swipes are a finger's (cypress/support/plusFinger.ts). A test of its own:
  // his page swallows the click that follows a held finger for 0.6 s, which would be the test above's Back.
  it("a finger that comes down on a team's tables scrolls the page, and sideways the log alone", () => {
    // (batch 23) a phone lists the rotation first (rankingsPhoneRotation.cy.ts); his log, the one that scrolls sideways,
    // is its Table face
    cy.visit("/rankings", v3Seed((win) => win.localStorage.setItem("wt.rankings.rotFace", "table")));
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get("[data-test-rankings-card]", { timeout: 90000 }).first().click();
    cy.get(".skittle-root.wt-detail main .rtables", { timeout: 30000 }).should("exist");
    // the topbar scrolled away: the whole screen is <main>, as it is after a swipe or two
    cy.get(".skittle-root").then(($root) => {
      const root = $root[0]!;
      root.scrollTop = 700;
      const main = root.querySelector<HTMLElement>("main")!;
      expect(main.contains(root.ownerDocument.elementFromPoint(200, 600)), "the finger comes down on <main>").to.eq(true);
      expect(root.scrollHeight - root.clientHeight, "the page goes on below").to.be.greaterThan(1200);
    });
    fingerSwipe({ x: 200, y: 600 }, { y: -300 });
    cy.get(".skittle-root").should(($root) => expect($root[0]!.scrollTop, "the page under a finger on <main>").to.be.greaterThan(900));
    // and back up
    fingerSwipe({ x: 200, y: 300 }, { y: 300 });
    cy.get(".skittle-root").should(($root) => expect($root[0]!.scrollTop, "the page under a finger moving down").to.be.lessThan(800));
    // sideways the swipe is the wide log's own, and the page holds still under it
    cy.get(".skittle-root").then(($root) => {
      const main = $root[0]!.querySelector<HTMLElement>("main")!;
      expect(main.scrollWidth - main.clientWidth, "the log is wider than the screen").to.be.greaterThan(200);
      cy.wrap($root[0]!.scrollTop).as("held");
    });
    fingerSwipe({ x: 330, y: 600 }, { x: -260 });
    cy.get(".skittle-root main").should(($main) => expect($main[0]!.scrollLeft, "the log under a sideways finger").to.be.greaterThan(150));
    cy.get<number>("@held").then((held) => {
      cy.get(".skittle-root").should(($root) => expect(Math.abs($root[0]!.scrollTop - held), "the page under a sideways finger").to.be.at.most(2));
    });
  });
});
