// Wuthering Tools+ (batch 23, 2026-12-07, David: "when i am on team rankings, and i am looking at the rotation. it is not
// only hard to navigate, but it is also buggy … find a better way to present the rotations on mobile so it is easier to
// follow along and see damages"). Riley's log is a grid 1,270 px wide at a phone's text size, and its pinned Member and
// Action columns covered a 412 px screen whole: no damage figure ever showed. A phone now reads the same rows as a list
// (src/sim/rankings/RankingsRotationList.vue): one line a press with its damage, the fight's rotations as sections under
// a bar that stays at the top, his grid one tap away (Table). His Riley's S6R5 list's first team, so no account is
// needed: v3 UI, 412 × 915 at 130 % text, taps and swipes a finger's (cypress/support/plusFinger.ts).
import { fingerSwipe } from "../support/plusFinger";

const S26 = { width: 412, height: 915 };

function v3Seed(extra: (win: Window) => void = () => {}) {
  return {
    onBeforeLoad(win: Window) {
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

/** Riley's S6R5 list, its first team's page, with the rotation listed */
function openTeam(extra?: (win: Window) => void): void {
  cy.visit("/rankings#tc=s6r5", v3Seed(extra));
  cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
  cy.get("[data-test-rankings-card]", { timeout: 90000 }).first().click();
  cy.get(".skittle-root.wt-detail main .rtables", { timeout: 60000 }).should("exist");
  cy.get("[data-test-rotlist]", { timeout: 60000 }).should("exist");
}

const centre = (el: Element): { x: number; y: number } => {
  const r = el.getBoundingClientRect();
  return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) };
};
/** a press on the element, brought to the middle of the screen first. A click, not a finger: what is tested is what the
 *  press does, and a Cypress finger's tap can reach the page as a held press on a loaded machine (its events arrive late:
 *  see the copy buttons' test). The swipes and the held finger below are a finger's */
function press(selector: string): void {
  cy.get(selector).first().then(($el) => $el[0]!.scrollIntoView({ block: "center" }));
  cy.get(selector).first().click({ scrollBehavior: false });
}
const num = (text: string): number => Number(text.replace(/[^\d]/g, ""));
/** his log takes no room in the List face: no size and hidden (Cypress's "not visible" also holds for a box that is
 *  only scrolled out of view) */
const logHidden = ($b: JQuery<HTMLElement>): void => {
  const r = $b[0]!.getBoundingClientRect();
  expect(r.width + r.height, "his log's size").to.eq(0);
  expect(getComputedStyle($b[0]!).visibility).to.eq("hidden");
};
/** his grid laid out at its width: on the page, wherever the page is scrolled */
const gridDrawn = ($g: JQuery<HTMLElement>): void => {
  const r = $g[0]!.getBoundingClientRect();
  expect(r.width, "his grid's width").to.be.greaterThan(600);
  expect(r.height, "his grid's height").to.be.greaterThan(300);
  expect(getComputedStyle($g[0]!.closest(".rotation-block")!).visibility).to.eq("visible");
};

describe("a team's rotation on a phone (v3, 130 % text)", () => {
  beforeEach(() => {
    cy.viewport(S26.width, S26.height);
  });

  // the second check of batch 36: the list's open loops read as an open menu, so Escape never closed a team at this width
  it("Escape closes the team with the rotation's loops open", () => {
    openTeam();
    cy.get("[data-test-rotlist] [aria-expanded='true']").should("have.length.greaterThan", 0);
    cy.press(Cypress.Keyboard.Keys.ESC);
    cy.get(".skittle-root").should("not.have.class", "wt-detail");
    cy.get("[data-test-rankings-card]", { timeout: 60000 }).should("exist");
  });

  // the second check of batch 36: the phone header hides a page's title, and with it the only line that named the team
  it("a team on a tablet is titled with its three", () => {
    cy.viewport(820, 1180);
    cy.visit("/rankings#tc=s6r5", v3Seed());
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root #app .gotodetail[data-team]", { timeout: 60000 }).first().click({ force: true }); // past the right edge at this width: Riley's table scrolls sideways
    cy.get(".wt-account-bar--team h1").should("contain.text", " · ").and("contain.text", " + ").should(($h) => {
      const box = $h[0]!.getBoundingClientRect();
      expect(box.width, "the title's width").to.be.greaterThan(150);
      expect(box.height, "the title's height").to.be.greaterThan(20);
    });
  });

  it("lists every press with its damage on the screen, under his own figures, with nothing to scroll sideways", () => {
    openTeam();
    cy.get("[data-test-rotlist]").should("have.attr", "data-face", "list");
    // his grid stays in the page (his passes read it) and takes no room
    cy.get(".skittle-root .rotation-block").should(logHidden);
    cy.get("[data-test-rotlist-row]").should("have.length.greaterThan", 20);
    cy.document().should((doc) => {
      const root = doc.querySelector<HTMLElement>(".skittle-root")!;
      expect(doc.documentElement.scrollWidth, "the page").to.be.at.most(S26.width);
      expect(root.scrollWidth - root.clientWidth, "the page's scroller").to.be.at.most(0);
      // each line's damage, wherever it is down the list, sits inside the screen
      const figures = [...doc.querySelectorAll<HTMLElement>("[data-test-rotlist-dmg]")].filter((el) => el.textContent!.trim());
      expect(figures.length).to.be.greaterThan(20);
      for (const el of figures) {
        const r = el.getBoundingClientRect();
        expect(r.left, el.textContent!).to.be.at.least(0);
        expect(r.right, el.textContent!).to.be.at.most(S26.width);
      }
    });
    // a rotation's heading is his figure for it, the one his Damage Chart tab prints (cut to whole numbers as he cuts
    // them); the last line is his Total
    cy.document().should((doc) => {
      const his = [...doc.querySelectorAll(".skittle-root .rpane[data-pane='contribution'] .rtrow.total .c.num:not(.tot)")].map((c) => num(c.textContent!));
      const listed = [...doc.querySelectorAll<HTMLElement>("[data-test-rotlist-secdmg]")].map((b) => Math.trunc(Number(b.dataset.figure)));
      expect(his.length, "his Damage Chart tab's rotations").to.be.greaterThan(1);
      expect(listed.slice(0, his.length)).to.deep.equal(his);
      const total = num(doc.querySelector(".skittle-root .rpane[data-pane='contribution'] .rtrow.total .c.num.tot")!.textContent!);
      expect(Math.trunc(Number(doc.querySelector<HTMLElement>("[data-test-rotlist-foot]")!.dataset.figure))).to.eq(total);
    });
    // Play along opens this team's cue cards
    cy.get("[data-test-rotlist-cue]").should("have.attr", "href").and("match", /^\/rotation#team=/);
  });

  it("opens a line to its hits and stats on a tap, and shuts it on the next", () => {
    openTeam();
    cy.get("[data-test-rotlist-row][data-dmg]").first().invoke("attr", "data-id").then((id) => {
      const line = `[data-test-rotlist-row][data-id="${id}"] [data-test-rotlist-line]`;
      press(line);
      cy.get(line).should("have.attr", "aria-expanded", "true");
      cy.get(`[data-test-rotlist-row][data-id="${id}"]`).then(($row) => {
        const dmg = Number($row[0]!.dataset.dmg);
        cy.wrap($row).find("[data-test-rotlist-exact]").invoke("text").then((text) => expect(num(text)).to.eq(Math.round(dmg)));
        // its hits, or a chain's presses with theirs
        const drawn = ($e: JQuery<HTMLElement>): void => expect($e[0]!.getBoundingClientRect().height).to.be.greaterThan(10);
        cy.wrap($row).find("[data-test-rotlist-hits], [data-test-rotlist-parts]").first().should(drawn);
        cy.wrap($row).find("[data-test-rotlist-stats]").should(drawn).and("contain.text", "Crit rate");
        // the opened line is as wide as the screen, no wider
        cy.wrap($row).find("[data-test-rotlist-detail]").should(($d) => expect($d[0]!.getBoundingClientRect().right).to.be.at.most(S26.width));
      });
      press(line);
      cy.get(line).should("have.attr", "aria-expanded", "false");
      cy.get(`[data-test-rotlist-row][data-id="${id}"] [data-test-rotlist-detail]`).should("not.exist");
    });
  });

  it("the bar stays at the top down the list, marks the rotation on screen, and a tap on it goes there", () => {
    openTeam();
    // down to the opener's lines: the bar is held at the top of the page's scroller
    cy.get('[data-test-rotlist-section][data-section="0"]').then(($s) => $s[0]!.scrollIntoView({ block: "start" }));
    fingerSwipe({ x: 206, y: 700 }, { y: -300 });
    cy.document().should((doc) => {
      const root = doc.querySelector<HTMLElement>(".skittle-root")!.getBoundingClientRect();
      const bar = doc.querySelector("[data-test-rotlist-bar]")!.getBoundingClientRect();
      expect(Math.abs(bar.top - root.top), "the bar at the scroller's top").to.be.at.most(1);
    });
    cy.get('[data-test-rotlist-jump="0"]').should("have.attr", "aria-current", "true");
    // a rotation folded by hand opens when the bar is asked for it
    cy.get('[data-test-rotlist-toggle="2"]').then(($t) => $t[0]!.click());
    cy.get('[data-test-rotlist-section][data-section="2"]').should("have.attr", "data-open", "0");
    cy.get('[data-test-rotlist-section][data-section="0"]').then(($s) => $s[0]!.scrollIntoView({ block: "start" }));
    cy.wait(300);
    cy.get('[data-test-rotlist-jump="2"]').click({ scrollBehavior: false });
    cy.get('[data-test-rotlist-section][data-section="2"]').should("have.attr", "data-open", "1");
    cy.get('[data-test-rotlist-jump="2"]').should("have.attr", "aria-current", "true");
    // its heading comes to rest under the bar, not behind it
    cy.document().should((doc) => {
      const bar = doc.querySelector("[data-test-rotlist-bar]")!.getBoundingClientRect();
      const head = doc.querySelector('[data-test-rotlist-section][data-section="2"] [data-test-rotlist-toggle]')!.getBoundingClientRect();
      expect(head.top, "the heading under the bar").to.be.at.least(bar.bottom - 1);
      expect(head.top - bar.bottom, "the heading next to the bar").to.be.at.most(24);
    });
    cy.get('[data-test-rotlist-section][data-section="2"] [data-test-rotlist-row]').should("have.length.greaterThan", 5);
    // a heading folds its rotation again
    press('[data-test-rotlist-toggle="2"]');
    cy.get('[data-test-rotlist-section][data-section="2"]').should("have.attr", "data-open", "0");
    cy.get('[data-test-rotlist-section][data-section="2"] [data-test-rotlist-row]').should("not.exist");
  });

  it("a biggest hit takes the reader to its line", () => {
    openTeam();
    cy.get("[data-test-rotlist-tophit]").should("have.length.at.least", 1).first().invoke("attr", "data-id").then((id) => {
      press("[data-test-rotlist-tophit]");
      cy.get(`[data-test-rotlist-row][data-id="${id}"]`).should(($row) => {
        const r = $row[0]!.getBoundingClientRect();
        expect(r.top, "on the screen").to.be.at.least(0);
        expect(r.bottom, "on the screen").to.be.at.most(S26.height);
      });
    });
  });

  it("Table is his grid: Time and the damage beside the pinned columns, his four tabs on the screen, kept on a reload", () => {
    openTeam();
    press('[data-test-rotlist-face="table"]');
    cy.get(".skittle-root").should("have.class", "wt-rottable").and("not.have.class", "wt-rotlist");
    cy.get(".skittle-root .rotation-block .gridwrap .grid").should(gridDrawn);
    cy.document().should((doc) => {
      const cell = (col: string) => doc.querySelector(`.skittle-root .gridwrap .grid .r.head > .c[data-col="${col}"]`)!.getBoundingClientRect();
      // the Action column capped at 0.38 of the screen: Time and the damage stand beside it, on the screen
      expect(cell("action").width, "Action").to.be.at.most(Math.round(S26.width * 0.38) + 1);
      expect(cell("time").right, "Time on the screen").to.be.at.most(S26.width);
      expect(cell("avg").right, "Avg dmg on the screen").to.be.at.most(S26.width);
      for (const t of doc.querySelectorAll(".skittle-root .rotation-block .logbar .rtab")) {
        expect(t.getBoundingClientRect().right, `${t.textContent} on the screen`).to.be.at.most(S26.width);
      }
    });
    cy.reload();
    cy.get("[data-test-rotlist]", { timeout: 120000 }).should("have.attr", "data-face", "table");
    cy.get(".skittle-root").should("have.class", "wt-rottable");
    press('[data-test-rotlist-face="list"]');
    cy.get("[data-test-rotlist]").should("have.attr", "data-face", "list");
    cy.get(".skittle-root .rotation-block").should(logHidden);
  });

  // (B2) his page read a finger still inside its cell half a second after it landed as a long press, and raised its copy
  // buttons under a finger that had started scrolling his log. The guard (src/sim/rankings/scrollGuard.ts) is tested
  // against his own watcher in scrollGuard.test.ts, and was measured in a headless Chromium with real-time touches: on a
  // 28 px drag down and a 50 px drag sideways the browser cancels the pointer 170 to 290 ms in, and the buttons came up
  // at 630 ms without the guard and not with it. A Cypress finger cannot stand in for those drags: its first move
  // reaches the page 0.75 to 0.85 s after it lands (measured 2026-12-07), so to the page every such drag begins as a
  // finger held still. What it can show: a finger that rests on a cell is still his long press
  it("a finger held still on his grid still raises his copy buttons", () => {
    openTeam((win) => win.localStorage.setItem("wt.rankings.rotFace", "table"));
    cy.get(".skittle-root.wt-rottable .rotation-block .gridwrap .grid").should(gridDrawn);
    cy.get("[data-test-rotlist]").then(($l) => $l[0]!.scrollIntoView({ block: "start" }));
    cy.get(".skittle-root").then(($root) => {
      $root[0]!.scrollTop += 250;
    });
    cy.wait(300);
    cy.document().then((doc) => {
      for (const c of doc.querySelectorAll(".skittle-root .gridwrap .grid .r:not(.head) > .c")) {
        const r = c.getBoundingClientRect();
        if (r.top > 300 && r.bottom < 760 && r.left > 140 && r.right < 400 && r.width > 60 && c.textContent!.trim()) return fingerSwipe(centre(c), {}, 800);
      }
      throw new Error("no cell of his grid in the middle of the screen");
    });
    cy.get(".copymenu").should("exist");
  });

  // (B8) the Summary and his gear tables sat in a box wider than the screen, and a sideways finger slid the Summary off
  it("the Summary holds still under a sideways finger, and a wide tab scrolls inside its own box", () => {
    openTeam();
    cy.get(".skittle-root .rtables").then(($t) => $t[0]!.scrollIntoView({ block: "start" }));
    cy.wait(300);
    cy.get(".skittle-root .rtable.tsum").then(($s) => {
      const r = $s[0]!.getBoundingClientRect();
      cy.wrap(Math.round(r.left)).as("left");
      fingerSwipe({ x: 300, y: Math.round(r.top + r.height / 2) }, { x: -160, y: 6 });
    });
    cy.get<number>("@left").then((left) => {
      cy.get(".skittle-root .rtable.tsum").should(($s) => expect(Math.round($s[0]!.getBoundingClientRect().left)).to.eq(left));
      cy.get(".skittle-root .rtables").should(($t) => expect($t[0]!.scrollLeft).to.eq(0));
      cy.get(".skittle-root main").should(($m) => expect($m[0]!.scrollLeft).to.eq(0));
    });
    // the list's last line sends the reader to that tab by the name his tab shows
    cy.get('.skittle-root .rtables [role="tab"][data-tab="contribution"]').invoke("text").then((name) => {
      cy.get("[data-test-rotlist-foot]").should("contain.text", `as its ${name} tab counts them`);
    });
    // his Damage Chart (Contribution until his d8369cf) is wider than the screen: it scrolls inside its own box, the Summary stays
    cy.get(".skittle-root .rtables .rtabs").find('[role="tab"][data-tab="contribution"]').click({ scrollBehavior: false });
    cy.get(".skittle-root .rpane.on").should("have.attr", "data-pane", "contribution").then(($p) => {
      expect($p[0]!.scrollWidth, "the tab is wider than its box").to.be.greaterThan($p[0]!.clientWidth + 40);
      const r = $p[0]!.getBoundingClientRect();
      fingerSwipe({ x: 320, y: Math.round(Math.min(r.bottom - 40, 700)) }, { x: -200, y: 4 });
    });
    cy.get(".skittle-root .rpane.on").should(($p) => expect($p[0]!.scrollLeft, "the tab under the finger").to.be.greaterThan(40));
    cy.get<number>("@left").then((left) => {
      cy.get(".skittle-root .rtable.tsum").should(($s) => expect(Math.round($s[0]!.getBoundingClientRect().left)).to.eq(left));
    });
  });

  it("at 360 px the lines, the four rotations and the opened line fit the screen", () => {
    cy.viewport(360, 800);
    openTeam();
    cy.get("[data-test-rotlist-row]").should("have.length.greaterThan", 20);
    cy.document().should((doc) => {
      expect(doc.documentElement.scrollWidth).to.be.at.most(360);
      for (const el of doc.querySelectorAll("[data-test-rotlist-dmg], [data-test-rotlist-jump], [data-test-rotlist-secmeta]")) {
        expect(el.getBoundingClientRect().right, el.textContent!.trim()).to.be.at.most(360);
      }
    });
    cy.get("[data-test-rotlist-row][data-dmg]").first().invoke("attr", "data-id").then((id) => {
      press(`[data-test-rotlist-row][data-id="${id}"] [data-test-rotlist-line]`);
      cy.get(`[data-test-rotlist-row][data-id="${id}"] [data-test-rotlist-detail]`).should(($d) => {
        const box = $d[0]!.getBoundingClientRect();
        expect(box.right).to.be.at.most(360);
        for (const el of $d[0]!.querySelectorAll("dt, dd, td, th")) expect(el.getBoundingClientRect().right, el.textContent!).to.be.at.most(box.right + 0.5);
      });
    });
  });
});
