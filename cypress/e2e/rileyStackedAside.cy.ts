// Wuthering Tools+ (2026-12-08): Riley's filter column stacked above the table, on a window too narrow to fit it
// beside the table (David's desktop at 150 % is about 1,257 px). Three things went wrong there:
// - /rankings: his column is a sticky layer at 41 (skittle-theme.css) and the account bar a layer at 30, so his Settings
//   box and search drew over the bar's Main DPS / With / Without pickers, Views and "how to read" (RankingsAccountBar.vue
//   `.wt-account-bar--open`).
// - /rankings: one column made his Settings box as wide as the table, two switches in an 892 px box, with the search
//   under it (skittle-theme.css, his grid from 768 px up).
// - the Tier list's Board: the table is hidden, his sidefit.ts measured it at 0 px and set the column to that, and the
//   Settings and Tierlist boxes came out 22 px wide, a word a line; the Table after the Board kept that width
//   (RileyPageHost.vue).

/** Every sampled point of the open panel hits the panel itself, not something drawn over it. */
function panelOnTop(): void {
  cy.get("[data-test-rankings-pop]").should(($pop) => {
    const pop = $pop[0];
    const doc = pop.ownerDocument;
    const r = pop.getBoundingClientRect();
    const bottom = Math.min(r.bottom, doc.defaultView!.innerHeight) - 2;
    const over: string[] = [];
    let points = 0;
    for (let y = r.top + 6; y < bottom; y += 16) {
      for (let x = r.left + 6; x < r.right - 2; x += 24) {
        points++;
        const hit = doc.elementFromPoint(x, y);
        if (hit && !pop.contains(hit)) over.push(hit.className && typeof hit.className === "string" ? hit.className.split(" ")[0]! : hit.tagName);
      }
    }
    expect(points, "points sampled").to.be.greaterThan(20);
    expect(over, "drawn over the open panel").to.deep.equal([]);
  });
}

/** At least two of the boxes `sel` show, each readable and inside an 820 px window (and at its left where `left`). */
function readable(sel: string, left: boolean): void {
  cy.get(sel).should(($boxes) => {
    const shown = [...$boxes].filter((b) => (b as HTMLElement).offsetParent !== null);
    expect(shown.length, "boxes shown").to.be.at.least(2);
    for (const b of shown) {
      const r = b.getBoundingClientRect();
      expect(r.width, "a box's width").to.be.greaterThan(240);
      if (left) expect(r.left, "a box's left edge").to.be.lessThan(40);
      expect(r.right, "inside the window").to.be.at.most(820);
    }
  });
}

function bootStacked(): void {
  cy.viewport(1100, 900);
  cy.visit("/rankings#tc=s6r5");
  cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
  cy.get(".skittle-root .tgrid .trow:not(.thead)", { timeout: 60000 }).should("have.length.greaterThan", 3);
  // the case under test: his column above the table, not beside it
  cy.get(".skittle-root .tclayout").should("have.class", "stack");
}

describe("Riley's filter column stacked above the table (Wuthering Tools+)", () => {
  it("/rankings: the account bar's panels open over his Settings box and search", () => {
    bootStacked();
    for (const sel of ['[data-test-rankings-chip-add="main"]', '[data-test-rankings-chip-add="with"]', '[data-test-rankings-chip-add="without"]', "[data-test-rankings-views]", "[data-test-rankings-beta]"]) {
      cy.get(sel).click();
      panelOnTop();
      // the same trigger closes it, and the bar goes back under his layers
      cy.get(sel).click();
      cy.get("[data-test-rankings-pop]").should("not.exist");
      cy.get("[data-test-rankings-account-bar]").should("have.css", "z-index", "30");
    }
  });

  it("/rankings: his Settings box keeps its column, the search beside it in the same row", () => {
    bootStacked();
    cy.get(".skittle-root .tcopt.settings").then(($box) => {
      const box = $box[0].getBoundingClientRect();
      expect(box.width, "the Settings box's width").to.be.lessThan(420);
      cy.get(".skittle-root .tcsearch").should(($search) => {
        const s = $search[0].getBoundingClientRect();
        expect(s.left, "the search right of the box").to.be.greaterThan(box.right);
        expect(Math.abs(s.top - box.top), "the search level with the box").to.be.lessThan(2);
      });
      // no empty grid rows under the box: the column ends with it
      cy.get(".skittle-root .tcfilter-row.note").should(($row) => {
        expect($row[0].getBoundingClientRect().bottom - box.bottom, "space under the box").to.be.lessThan(2);
      });
    });
  });

  it("the Tier list: the Settings and Tierlist boxes stay readable on the Board, and on the Table after it", () => {
    cy.viewport(820, 900);
    cy.visit("/tier-list");
    cy.get(".wt-riley-pages #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".wt-riley-page--board .tclayout").should("have.class", "stack");
    readable(".wt-riley-page--board .tcside .tcopt", true);
    // Table after Board: the column had measured the hidden table at 0 px; the switch measures it again
    cy.get('[data-test-riley-switch-to="table"]').click();
    cy.get(".wt-riley-page").should("not.have.class", "wt-riley-page--board");
    readable(".wt-riley-pages .tcside .tcopt", false);
  });
});
