// Wuthering Tools+ (batch 10, 2026-12-01): what Riley's /rankings page floats. Since his 97e3b9d his page/layer.ts
// lifts hover panels, menus, the copy menu and the error box onto <body> as manual popovers in the browser's top layer,
// and his stylesheet undoes the browser's popover look with one [popover] rule (re-written by scripts/skittle-sync.mjs
// for exactly what he lifts). These checks hold the look and the place, so a change of his layer.ts or of the sync
// script cannot bring the browser's popover look back unseen: a lifted box sits at his inline left/top (the popover
// default's inset 0 + margin auto would pull it off them), with his 1 px border (the default is 3 px), and it is gone
// when the player leaves the page.

/** The box `sel` on <body> is open in the top layer, where his code put it, with his look, not the browser's. */
function liftedAtHisPlace(sel: string) {
  return cy.get(`body > ${sel}`).should(($el) => {
    const el = $el[0];
    expect(el.matches(":popover-open"), `${sel} open in the top layer`).to.equal(true);
    const r = el.getBoundingClientRect();
    expect(Math.abs(r.left - parseFloat(el.style.left)), "left is his inline left").to.be.lessThan(2);
    expect(Math.abs(r.top - parseFloat(el.style.top)), "top is his inline top").to.be.lessThan(2);
    const cs = getComputedStyle(el);
    expect(cs.position).to.equal("fixed");
    expect(cs.marginLeft).to.equal("0px");
    expect(cs.borderTopWidth, "not the popover default's 3 px border").to.not.equal("3px");
    const win = el.ownerDocument.defaultView!;
    expect(r.right, "inside the viewport").to.be.at.most(win.innerWidth + 1);
  });
}

function bootTable(hash = "#tc=s6r5") {
  cy.visit(`/rankings${hash}`);
  cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
  cy.get(".skittle-root #app .c.teamdpr", { timeout: 60000 }).should("have.length.greaterThan", 3);
}

function openTeamPage() {
  cy.get(".skittle-root #app .gotodetail[data-team]", { timeout: 60000 }).eq(3).click();
  cy.get(".skittle-root .grid .c", { timeout: 60000 }).should("have.length.greaterThan", 20);
}

describe("Riley's floating panels and menus on /rankings (top layer)", () => {
  it("opens the Total DPR panel under its cell and the right-click menu at the pointer, in his look", () => {
    cy.viewport(1440, 900);
    bootTable();
    cy.get(".skittle-root .c.teamdpr").eq(2).trigger("mouseover").trigger("click");
    liftedAtHisPlace(".pop.dpr");
    cy.get(".skittle-root .c.teamdpr").eq(2).then(($cell) => {
      const cell = $cell[0].getBoundingClientRect();
      const pop = Cypress.$("body > .pop.dpr")[0].getBoundingClientRect();
      // below the cell with his 4 px gap, or above it when it does not fit
      expect(Math.min(Math.abs(pop.top - (cell.bottom + 4)), Math.abs(pop.bottom - (cell.top - 4)))).to.be.lessThan(3);
    });
    cy.get(".skittle-root .c.name.res").eq(4).then(($cell) => {
      const r = $cell[0].getBoundingClientRect();
      cy.wrap($cell).trigger("contextmenu", { clientX: r.left + 20, clientY: r.top + 10, button: 2 });
      liftedAtHisPlace(".ctxmenu");
      cy.get("body > .ctxmenu").should(($m) => {
        const m = $m[0].getBoundingClientRect();
        expect(Math.abs(m.left - (r.left + 20))).to.be.lessThan(2);
        expect(Math.abs(m.top - (r.top + 10))).to.be.lessThan(2);
      });
    });
    // leaving the page takes it down: nothing of his stays open over the next page
    cy.get('a[href="/"]:visible').first().click({ force: true });
    cy.location("pathname").should("eq", "/");
    cy.get("body > :is(.pop, .ctxmenu, .pickbox, .copymenu, #loading)").should("not.exist");
  });

  it("draws a resonator's panel on the team page as a table, not a sheet-wide stack of cards (DaisyUI .stat)", () => {
    cy.viewport(1440, 900);
    bootTable();
    openTeamPage();
    cy.get(".skittle-root .c.has[data-pop]:visible").first().trigger("mouseover");
    liftedAtHisPlace(".pop.gear");
    cy.get("body > .pop.gear tr.stat").first().should("have.css", "display", "table-row");
    cy.get("body > .pop.gear").should(($p) => expect($p[0].getBoundingClientRect().width).to.be.lessThan(900));
    cy.get('a[href="/"]:visible').first().click({ force: true });
    cy.location("pathname").should("eq", "/");
    cy.get("body > .pop").should("not.exist");
  });

  it("takes an error box off the other pages of the app, and puts it back on return", () => {
    cy.viewport(1440, 900);
    bootTable();
    cy.window().then((win) => (win as any).eval('import("/vendor/wuwa_calc/src/page/loading.ts")')
      .then((m: { showError: (e: unknown) => void }) => m.showError(new Error("probe: a solve that failed"))));
    cy.get("body > #loading").should(($o) => {
      expect($o[0].matches(":popover-open")).to.equal(true);
      expect($o.find(".loading-error").text()).to.contain("probe: a solve that failed");
    });
    // a card at the foot of the window, not a veil over the list (batch 31): the list still takes a press
    cy.get("body > #loading").should(($o) => {
      const r = $o[0].getBoundingClientRect();
      expect(r.width, "a card's width").to.be.lessThan(600);
      expect(r.height, "a card's height").to.be.lessThan(300);
      expect(900 - r.bottom, "at the foot").to.be.within(8, 40);
      const row = $o[0].ownerDocument.querySelector(".skittle-root .c.teamdpr")!.getBoundingClientRect();
      expect($o[0].ownerDocument.elementFromPoint(row.left + 5, row.top + 5)!.closest("#loading"), "the first team under the finger").to.equal(null);
    });
    // what plus adds around his box is true there: no "solved so far" line, and the way out
    // (display, not Cypress's visibility: Electron reads a top-layer box as opacity 0 while it fades in)
    cy.get("body > #loading .wt-sofar-note").should("have.css", "display", "none");
    cy.get("body > #loading .wt-error-hint").should("have.css", "display", "block").and("contain", "Reload the page");
    cy.get('a[href="/"]:visible').first().click({ force: true });
    cy.location("pathname").should("eq", "/");
    cy.get("#loading").should("not.exist");
    cy.go("back");
    cy.get("body > #loading", { timeout: 60000 }).should(($o) => expect($o[0].matches(":popover-open")).to.equal(true));
    // the Tier list takes the shared box: the error was /rankings', and the board behind it drew fine
    cy.get('a[href="/tier-list"]').first().click({ force: true });
    cy.location("pathname").should("eq", "/tier-list");
    cy.get(".wt-riley-pages #loading", { timeout: 60000 }).should("have.css", "display", "none");
  });

  it("closes an error card for good, the list as it was", () => {
    cy.viewport(1440, 900);
    bootTable();
    cy.window().then((win) => (win as any).eval('import("/vendor/wuwa_calc/src/page/loading.ts")')
      .then((m: { showError: (e: unknown) => void }) => m.showError(new Error("probe: a solve that failed"))));
    cy.get('body > #loading [data-wt-error="close"]').click({ force: true });
    cy.get("body > #loading").should("not.exist");
    cy.get(".skittle-root #loading").should("have.css", "display", "none");
    cy.get(".skittle-root .c.teamdpr").should("have.length.greaterThan", 3);
  });
});

describe("Riley's floating panels on a phone (v3, 412 px, 130 % text)", () => {
  it("holds a wide hover panel to the screen and lets it scroll", () => {
    cy.viewport(412, 915);
    cy.visit("/rankings#tc=s6r5", {
      onBeforeLoad(win: Window) {
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.config = { ...settings.config, useClassicUi: false };
        win.localStorage.setItem("settings", JSON.stringify(settings));
      },
      onLoad(win: Window) {
        const style = win.document.createElement("style");
        style.textContent = "html { font-size: 130% !important; }";
        win.document.head.appendChild(style);
      },
    });
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root #app .gotodetail[data-team]", { timeout: 60000 }).eq(3).click({ force: true });
    cy.get(".skittle-root .grid .c", { timeout: 60000 }).should("have.length.greaterThan", 20);
    cy.get(".skittle-root .c.has[data-pop]:visible").first().trigger("mouseover");
    liftedAtHisPlace(".pop.gear");
    cy.get("body > .pop.gear").should(($p) => {
      const p = $p[0];
      expect(p.getBoundingClientRect().left).to.be.at.least(0);
      expect(getComputedStyle(p).overflowX).to.equal("auto");
      // every figure in view without a sideways scroll: the scopes stack and the names wrap (phone.css § 45)
      const box = p.getBoundingClientRect();
      expect(box.right, "panel inside the screen").to.be.at.most(p.ownerDocument.documentElement.clientWidth);
      expect(p.scrollWidth, "no sideways scroll inside the panel").to.be.at.most(p.clientWidth + 1);
      const figures = [...p.querySelectorAll("td.v")];
      expect(figures.length).to.be.greaterThan(5);
      for (const v of figures) expect(v.getBoundingClientRect().right, v.textContent ?? "").to.be.at.most(box.right);
    });
  });
});
