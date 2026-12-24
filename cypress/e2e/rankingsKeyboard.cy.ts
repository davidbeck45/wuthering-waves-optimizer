// Wuthering Tools+ (batch 21, 2026-12-06, lane rankings, rankings-01): Riley's team table works from the keyboard.
// His slot headings, "view rotation", the share and the pin were divs a keyboard never reached and a screen reader
// could not name; src/sim/rankings/controller.ts `keyboardPass` makes them buttons and links, Enter and Space click.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

const seed = {
  onBeforeLoad(win: Window) {
    win.localStorage.setItem("character", configOptimizer.data.character);
    win.localStorage.setItem("inventory", configOptimizer.data.inventory);
  },
};
const rows = ".skittle-root #app .tgrid .trow:not(.thead):not(.tghost)";

describe("Riley's team table from the keyboard (rankings-01)", () => {
  beforeEach(() => cy.viewport(1440, 900));

  it("every control in a row is focusable with a name, and the search box is named", () => {
    cy.visit("/rankings#tc=r1m", seed);
    cy.get(`${rows} .gotodetail[data-team]`, { timeout: 180000 }).should("have.length.greaterThan", 5);
    cy.get(`${rows} .gotodetail`).first().should("have.attr", "role", "link").and("have.attr", "tabindex", "0");
    // each control names its team, the main DPS first: 59 links read "View rotation"
    cy.get(rows).then(($rows) => {
      for (const row of [...$rows].slice(0, 5)) {
        const team = [...row.querySelectorAll(".c.name")].map((c) => c.textContent!.trim()).reverse().join(", ");
        expect(row.querySelector(".gotodetail")!.getAttribute("aria-label")).to.equal(`Rotation: ${team}`);
        expect(row.querySelector(".c.pin")!.getAttribute("aria-label")).to.equal(`Pin ${team}`);
        expect(row.querySelector(".c.baseline")!.getAttribute("aria-label")).to.include(`against ${team} (`);
      }
    });
    cy.get(`${rows} .c.pin`).first().should("have.attr", "role", "button");
    cy.get(`${rows} .c.baseline[data-team]`).first().should("have.attr", "role", "button").and("have.attr", "aria-label").and("match", /of the top/);
    cy.get(".skittle-root .tgrid .thead .slothead").first().should("have.attr", "role", "button").and("have.attr", "tabindex", "0");
    cy.get(".skittle-root #optionSearch").should("have.attr", "aria-label", "Add resonator or comparison");
  });

  it("Enter on a row's view rotation opens that team's page", () => {
    cy.visit("/rankings#tc=r1m", seed);
    cy.get(`${rows} .gotodetail[data-team]`, { timeout: 180000 }).should("have.length.greaterThan", 5);
    cy.get(`${rows} .gotodetail[data-team]`).first().focus();
    cy.focused().should("have.class", "gotodetail");
    cy.focused().trigger("keydown", { key: "Enter", bubbles: true });
    cy.get(".skittle-root .rtable", { timeout: 120000 }).should("exist");
  });

  it("Space on a slot heading shows that slot's Personal DPR, as a click does", () => {
    cy.visit("/rankings#tc=r1m", seed);
    cy.get(`${rows} .gotodetail[data-team]`, { timeout: 180000 }).should("have.length.greaterThan", 5);
    cy.get(".skittle-root .tgrid .thead .c").then(($before) => {
      const n = $before.length;
      cy.get(".skittle-root .tgrid .thead .slothead").first().focus();
      cy.focused().trigger("keydown", { key: " ", bubbles: true });
      cy.get(".skittle-root .tgrid .thead .c").should("have.length.greaterThan", n);
    });
  });

  // batch 21 second check: his click re-draws the table and his render puts the caret in the search box, so the
  // keyboard lost its place (the next Tab started over from his aside); and a pinned row's pin was still named "Pin"
  it("Space on a pin keeps focus on that row's pin, now named Unpin; Enter on a slot heading keeps focus on it", () => {
    cy.visit("/rankings#tc=r1m", seed);
    cy.get(`${rows} .gotodetail[data-team]`, { timeout: 180000 }).should("have.length.greaterThan", 5);
    cy.get(`${rows}[data-team]`).eq(1).invoke("attr", "data-team").then((team) => {
      cy.get(`.skittle-root .tgrid .trow[data-team="${team}"] .c.pin`).focus();
      // a real key press goes to the focused element; cy.trigger would aim at the pin's icon under its centre
      cy.focused().then(($el) => {
        $el[0]!.dispatchEvent(new ($el[0]!.ownerDocument.defaultView as Window & typeof globalThis).KeyboardEvent("keydown", { key: " ", bubbles: true }));
      });
      cy.get(`.skittle-root .tgrid .trow[data-team="${team}"] .c.pin.on`).should("exist");
      cy.focused().should("have.class", "pin").and("have.attr", "aria-label").and("match", /^Unpin .+, .+, .+$/);
      cy.focused().closest(".trow").should("have.attr", "data-team", team);
    });
    cy.get(".skittle-root .tgrid .thead .slothead[data-slot=1]").then(($h) => {
      const wasOpen = $h.hasClass("open");
      cy.get(".skittle-root .tgrid .thead .slothead[data-slot=1]").focus();
      cy.focused().trigger("keydown", { key: "Enter", bubbles: true });
      cy.get(".skittle-root .tgrid .thead .slothead[data-slot=1]").should(wasOpen ? "not.have.class" : "have.class", "open");
      cy.focused().should("have.class", "slothead").and("have.attr", "data-slot", "1");
    });
  });

  // batch 21, the coordinator: the load draws the table two or three times as it solves, and since the headings are
  // buttons the first Tab from the search box lands on one. A draw re-creates it (focus fell to the page), and his
  // "opening caret" rule then put the caret back in the search box, because plus hid that first Tab from the listener
  // that ends the rule. a11yThemes' "lets Tab leave Riley's search box" was red three runs in five for it. Here the
  // load is left to finish first and one more draw is asked for, so the order of events is the same on every run.
  /** the load is over: every draw it makes has been made */
  const loaded = () => {
    cy.get(`${rows} .gotodetail[data-team]`, { timeout: 180000 }).should("have.length.greaterThan", 5);
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
  };
  /** another Team Cost in the address: his router draws the whole table again */
  const drawAgain = (cost = "s0r1") => {
    cy.window().then((win) => {
      win.location.hash = `#tc=${cost}&r=Cartethyia`;
    });
    cy.get(".skittle-root select#cost", { timeout: 180000 }).should("have.value", cost);
    loaded();
    cy.wait(500); // a last draw of that load, if one is still due
    loaded();
  };
  /** What plus sees of a draw, at once: the control is gone and one like it is in its place (focus falls to the page,
   *  and the passes run on the change). His own draw comes when the load allows, which is no clock for a rule that
   *  counts the seconds since a key. */
  const recreate = (sel: string) => {
    cy.get(sel).then(($el) => {
      $el[0]!.replaceWith($el[0]!.cloneNode(true));
    });
    cy.wait(100); // the passes have run
  };
  const headingOf = (slot: string | undefined) => `.skittle-root .tgrid .thead .slothead[data-slot="${slot}"]`;
  /** which of his table's controls this is, in words that hold across a draw at another Team Cost */
  const placeOf = (el: Element | null | undefined): string => {
    if (!el) return "nothing";
    const kind = ["slothead", "dprhead", "huehead", "gotodetail", "baseline", "pin"].find((c) => el.classList.contains(c)) ?? el.tagName;
    return `${el.closest(".thead") ? "heading" : "row"} ${kind} ${el.getAttribute("data-slot") ?? ""}`.trim();
  };
  /** longer than the controller's KEY_RESTORE_MS: the last key the page heard is no longer fresh */
  const KEY_IS_STALE = 2300;

  // The second read of that fix (batch 21, review-join #2): a screen reader in browse mode reads on from the heading
  // with keys the page never hears, and a draw that focused the heading again pulled its cursor back to the table,
  // once per draw of the solve. So a draw gives the focus back only while the reader's key is fresh. Later it leaves
  // the focus where the draw dropped it, and the next Tab starts from the control the keyboard was on (without plus,
  // his ring lands a Tab pressed with nothing focused on his search bar).
  it("a draw long after the last key moves no focus, and the next Tab goes on from the heading the keyboard was on", () => {
    cy.visit("/rankings#tc=s6r5&r=Cartethyia", seed);
    loaded();
    cy.get(".skittle-root .tcside #optionSearch").should("be.visible").focus();
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.focused().should("have.class", "slothead");
    let first = "";
    cy.focused().then(($first) => {
      first = placeOf($first[0]);
    });
    // where a second Tab goes from that heading, with nothing drawn in between
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.focused().should(($next) => {
      expect(placeOf($next[0]), "the second Tab moved on").to.not.equal(first);
    });
    cy.focused().then(($next) => {
      const next = placeOf($next[0]);
      expect(next, "the second Tab is on one of his table's controls").to.match(/^(heading|row) [a-z]/);
      // the same walk again, stopped on the heading this time
      cy.get(".skittle-root .tcside #optionSearch").focus();
      cy.press(Cypress.Keyboard.Keys.TAB);
      cy.focused().should(($el) => {
        expect(placeOf($el[0]), "back on the first heading").to.equal(first);
      });
      cy.wait(KEY_IS_STALE);
      drawAgain();
      cy.document().should((doc) => {
        expect(placeOf(doc.activeElement), "the draw took the heading and nothing took the focus").to.equal("row BODY");
      });
      cy.press(Cypress.Keyboard.Keys.TAB);
      cy.focused().should(($el) => {
        expect(placeOf($el[0]), "Tab went on from the heading, not from his search bar").to.equal(next);
      });
    });
  });

  it("a draw while the keyboard is in use gives the focus back to the heading", () => {
    cy.visit("/rankings#tc=s6r5&r=Cartethyia", seed);
    loaded();
    // the first Tab from the search box lands on the first slot heading (the case above); it is named before the key,
    // so nothing but the draw stands between the key and the check
    cy.get(".skittle-root .tgrid .thead .slothead").first().invoke("attr", "data-slot").then((slot) => {
      cy.get(".skittle-root .tcside #optionSearch").should("be.visible").focus();
      cy.press(Cypress.Keyboard.Keys.TAB);
      recreate(headingOf(slot));
      cy.get(".skittle-root #optionSearch").should("not.have.focus");
      cy.focused().should("have.class", "slothead").and("have.attr", "data-slot", slot);
    });
  });

  // The second read of the rule above (batch 21, review-fix F1). After a draw that kept the place, Enter on the bare
  // page is his own key, "caret to the search bar". The place outlived that key and the key was fresh, so a draw
  // within two seconds took the caret out of the search box and put the focus back on the heading.
  it("Enter on the bare page is his search key: the place is dropped, and the next draw leaves the caret in the search box", () => {
    cy.visit("/rankings#tc=s6r5&r=Cartethyia", seed);
    loaded();
    cy.get(".skittle-root .tcside #optionSearch").should("be.visible").focus();
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.focused().should("have.class", "slothead");
    cy.focused().invoke("attr", "data-slot").then((slot) => {
      cy.wait(KEY_IS_STALE);
      recreate(headingOf(slot));
      cy.document().should((doc) => {
        expect(placeOf(doc.activeElement), "a draw long after the key: the focus is on the page").to.equal("row BODY");
      });
      cy.press(Cypress.Keyboard.Keys.ENTER);
      cy.get(".skittle-root #optionSearch").should("have.focus");
      recreate(headingOf(slot));
      cy.get(".skittle-root #optionSearch").should("have.focus");
    });
  });

  // Found with it: a modifier pressed alone counted as a fresh key and kept the place. A screen reader's Control
  // (stop reading) is heard by the page, so the next draw pulled the reader's cursor back to the heading after all.
  it("a modifier pressed alone is no use of the table: the draw after it moves no focus, and Tab still goes on from the place", () => {
    cy.visit("/rankings#tc=s6r5&r=Cartethyia", seed);
    loaded();
    cy.get(".skittle-root .tcside #optionSearch").should("be.visible").focus();
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.focused().should("have.class", "slothead");
    cy.focused().invoke("attr", "data-slot").then((slot) => {
      cy.wait(KEY_IS_STALE);
      cy.focused().then(($heading) => {
        const win = $heading[0]!.ownerDocument.defaultView as Window & typeof globalThis;
        $heading[0]!.dispatchEvent(new win.KeyboardEvent("keydown", { key: "Control", ctrlKey: true, bubbles: true }));
      });
      recreate(headingOf(slot));
      cy.document().should((doc) => {
        expect(placeOf(doc.activeElement), "the draw took the heading and nothing took the focus").to.equal("row BODY");
      });
      cy.press(Cypress.Keyboard.Keys.TAB);
      cy.focused().should(($el) => {
        expect(placeOf($el[0]), "Tab went on from the heading, not from his search bar").to.match(/^(heading|row) [a-z]/);
      });
    });
  });

  // The read of that fix (review-fix2 #1): a press has a moment of its own (1.5 s) in which a draw gives the focus
  // back, and the same Enter outlived it. If the pressed control is gone when Enter is pressed and comes back in the
  // next draw, the caret left the search box again. (On a machine too slow to do all of this inside the 1.5 s the
  // case passes either way: it can show the fault, never a false one.)
  it("Enter on the bare page also ends a press's own moment: the control coming back does not take the caret", () => {
    cy.visit("/rankings#tc=s6r5&r=Cartethyia", seed);
    loaded();
    const heading = ".skittle-root .tgrid .thead .slothead[data-slot=1]";
    cy.get(heading).then(($h) => {
      const wasOpen = $h.hasClass("open");
      cy.get(heading).focus();
      cy.focused().trigger("keydown", { key: "Enter", bubbles: true });
      cy.get(heading).should(wasOpen ? "not.have.class" : "have.class", "open");
      cy.focused().should("have.class", "slothead");
      // a slot opened moves the table's columns, and Riley's fitSide() draws once more a moment later (`weaponPass`): on the
      // heading taken out below, that draw would put it back
      cy.wait(300);
      // a draw in two steps: the heading is gone, then back
      let put = (): void => undefined;
      cy.get(heading).then(($now) => {
        const el = $now[0]!;
        const parent = el.parentNode!;
        const next = el.nextSibling;
        put = () => parent.insertBefore(el, next);
        el.remove();
      });
      cy.press(Cypress.Keyboard.Keys.ENTER);
      cy.then(() => put());
      cy.wait(100); // the passes have run
      cy.get(".skittle-root #optionSearch").should("have.focus");
    });
  });

  it("after a Tab out of the search box, a draw does not put the caret back in it wherever focus went next", () => {
    cy.visit("/rankings#tc=s6r5&r=Cartethyia", seed);
    loaded();
    cy.get(".skittle-root .tcside #optionSearch").should("be.visible").focus();
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.focused().should("have.class", "slothead");
    // focus moved on without another key (a screen reader's own cursor does this): the page switch, outside his table
    cy.get("[data-test-page-group] a").first().focus();
    drawAgain();
    cy.get(".skittle-root #optionSearch").should("not.have.focus");
    cy.focused().closest("[data-test-page-group]").should("exist");
  });

  // batch 36: Escape closed every panel of the page and never the team itself
  it("Escape closes an open team, one thing a press, and the keyboard is back on its row", () => {
    cy.visit("/rankings#tc=r1m", seed);
    cy.get(`${rows} .gotodetail[data-team]`, { timeout: 180000 }).should("have.length.greaterThan", 5);
    cy.get(`${rows}[data-team]`).eq(1).invoke("attr", "data-team").then((team) => {
      cy.get(`.skittle-root .tgrid .trow[data-team="${team}"] .gotodetail`).click();
      cy.get(".skittle-root.wt-detail .rtable", { timeout: 120000 }).should("exist");
      // a panel of the bar is open over the team: the first press is its own
      cy.get("[data-test-rankings-beta]").click();
      cy.get("[data-test-rankings-pop]").should("be.visible");
      cy.press(Cypress.Keyboard.Keys.ESC);
      cy.get("[data-test-rankings-pop]").should("not.exist");
      cy.get(".skittle-root").should("have.class", "wt-detail");
      cy.get("[data-test-rankings-beta]").blur();
      cy.press(Cypress.Keyboard.Keys.ESC);
      cy.get(".skittle-root").should("not.have.class", "wt-detail");
      cy.focused().should("have.class", "gotodetail").closest(".trow").should("have.attr", "data-team", team);
    });
  });
});
