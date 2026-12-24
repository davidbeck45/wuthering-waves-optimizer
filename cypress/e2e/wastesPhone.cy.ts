// Wuthering Tools+ (batch 24): the Whimpering Wastes page on a phone — the v3 UI at 412 and 360 px wide with text at
// 130 % (David's Galaxy S26), on the game-data feed's answers of 2026-12-07 with the clock pinned (Asia server, Season
// 24). Nothing goes sideways, every button is a 44 px target, the two halves stack, and a real finger scrolls the page.
import { fingerSwipe } from "../support/plusFinger";
import { configOptimizer } from "./calculator/data/Cartethyia/data";

const API = "https://api-v2.encore.moe/api/en";
const SIZES = [
  { width: 412, height: 915 },
  { width: 360, height: 740 },
];

function visitPhone(feed: boolean) {
  cy.clock(Date.UTC(2026, 11, 7, 12), ["Date"]);
  if (feed) {
    cy.readFile("src/sim/wastes/__fixtures__/seasonList.json").then((body) => cy.intercept("GET", `${API}/whiwa`, { body, headers: { "access-control-allow-origin": "*" } }));
    cy.readFile("src/sim/wastes/__fixtures__/season24.json").then((body) => cy.intercept("GET", `${API}/whiwa/24`, { body, headers: { "access-control-allow-origin": "*" } }));
  }
  cy.visit("/wastes", {
    onBeforeLoad(win: Window) {
      win.localStorage.setItem("character", configOptimizer.data.character as string);
      win.localStorage.setItem("inventory", configOptimizer.data.inventory as string);
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
      win.localStorage.setItem("wtplus:convene:prefs", JSON.stringify({ v: 1, tab: "simulator", server: "asia" }));
    },
    onLoad(win: Window) {
      const style = win.document.createElement("style");
      style.textContent = "html { font-size: 130%; }";
      win.document.head.appendChild(style);
    },
  });
}

/** the box that scrolls the page: the nearest scrolling ancestor of the page, else the document */
function scroller(el: HTMLElement): HTMLElement {
  // <body>'s overflow is the viewport's (it propagates while <html>'s is visible): the document scrolls then
  for (let p = el.parentElement; p && p !== el.ownerDocument.body; p = p.parentElement) {
    const oy = getComputedStyle(p).overflowY;
    if ((oy === "auto" || oy === "scroll") && p.scrollHeight > p.clientHeight + 10) return p;
  }
  return el.ownerDocument.scrollingElement as HTMLElement;
}

function noSideways() {
  cy.document().should((doc) => {
    const root = doc.documentElement;
    expect(root.scrollWidth, "nothing sideways").to.be.at.most(root.clientWidth + 1);
    for (const el of Array.from(doc.querySelectorAll<HTMLElement>("[data-test-wastes] *"))) {
      const r = el.getBoundingClientRect();
      if (r.width > 0) expect(r.right, `${el.tagName} ${el.className}`.slice(0, 80)).to.be.at.most(root.clientWidth + 1);
    }
  });
}

function targets44() {
  cy.get("[data-test-wastes]").should(($page) => {
    for (const el of Array.from($page[0]!.querySelectorAll<HTMLElement>("button, select, a"))) {
      const r = el.getBoundingClientRect();
      if (!r.width) continue;
      // the shared header's "More" is a line of text whose tap area is its ::after (ui.css, --plus-tap)
      const after = el.matches("[data-test-plus-head-more]") ? parseFloat(getComputedStyle(el, "::after").height) : 0;
      expect(Math.max(r.height, after), `${el.textContent?.trim() || el.getAttribute("aria-label")}: a 44 px tap target`).to.be.at.least(43.5);
    }
  });
}

describe("Whimpering Wastes on a phone", () => {
  for (const { width, height } of SIZES) {
    it(`reads Season 24 at ${width} px and 130 % text: nothing sideways, 44 px targets, halves stacked, a finger scrolls it`, () => {
      cy.viewport(width, height);
      visitPhone(true);
      cy.get("[data-test-wastes-stage]", { timeout: 30000 }).should("have.length", 6);
      // the endless stage stands open, the other five are folded to a line: closed, then all open
      cy.get("[data-test-wastes-fold]").should("have.length", 5).each(($d) => expect($d.prop("open"), "folded at first").to.equal(false));
      // the season's first line keeps its distance to the card's edge, also where the server takes a line of its own
      cy.get(".season__name").should(($n) => {
        expect($n[0]!.getBoundingClientRect().top - $n[0]!.closest(".season")!.getBoundingClientRect().top, "above the season").to.be.at.least(8);
      });
      noSideways();
      cy.get("[data-test-wastes-fold] > summary").each(($s) => {
        expect($s[0]!.getBoundingClientRect().height, "a folded stage is a 44 px target").to.be.at.least(43.5);
        cy.wrap($s).click();
      });
      cy.get("[data-test-wastes-fold][open]").should("have.length", 5);
      noSideways();
      targets44();
      // a rank's letter and its score stay on one line ("S" at a line's end and "2,500" under it read as two things)
      cy.get("[data-test-wastes-rank]").should("have.length.at.least", 18).each(($r) => {
        const tops = [...$r[0]!.getClientRects()].map((c) => Math.round(c.top));
        expect(Math.max(...tops) - Math.min(...tops), `"${$r.text()}" on one line`).to.be.at.most(2);
      });
      // the two halves of a stage stack, one above the other
      cy.get('[data-test-wastes-stage="Tempest"] [data-test-wastes-half]').should(($h) => {
        const [a, b] = [$h[0]!.getBoundingClientRect(), $h[1]!.getBoundingClientRect()];
        expect(b.top, "the second half under the first").to.be.at.least(a.bottom - 1);
      });
      cy.get("[data-test-wastes]").then(($page) => {
        const box = scroller($page[0]!);
        expect(box.scrollHeight - box.clientHeight, "the page goes on below").to.be.greaterThan(1500);
        cy.wrap(box.scrollTop).as("before");
      });
      fingerSwipe({ x: Math.round(width / 2), y: Math.round(height * 0.7) }, { y: -350 });
      cy.get<number>("@before").then((before) => {
        cy.get("[data-test-wastes]").should(($page) => expect(scroller($page[0]!).scrollTop - before, "the page under a finger").to.be.greaterThan(200));
      });
    });

    it(`with the feed down at ${width} px: one notice, a 44 px Retry, nothing sideways`, () => {
      cy.viewport(width, height);
      visitPhone(false);
      cy.get("[data-test-wastes-down]", { timeout: 30000 }).should("be.visible");
      cy.get("[data-test-wastes-retry]").should("be.visible");
      noSideways();
      targets44();
    });
  }
});
