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
    cy.get(`${rows} .gotodetail`).first().should("have.attr", "role", "link").and("have.attr", "tabindex", "0").and("have.attr", "aria-label", "View rotation");
    cy.get(`${rows} .c.pin`).first().should("have.attr", "role", "button").and("have.attr", "aria-label", "Pin this team");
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
      cy.focused().should("have.class", "pin").and("have.attr", "aria-label", "Unpin this team");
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
    cy.get(".skittle-root .tcside #optionSearch").should("be.visible").focus();
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.focused().should("have.class", "slothead");
    cy.focused().invoke("attr", "data-slot").then((slot) => {
      // a key that keeps the place (Shift, as held for a Shift+Tab), heard every quarter second: whenever the draws
      // of the next load come, the page's last key is fresh
      cy.window().then((win) => {
        const held = win.setInterval(() => {
          (win.document.activeElement ?? win.document.body).dispatchEvent(new win.KeyboardEvent("keydown", { key: "Shift", bubbles: true }));
        }, 250);
        drawAgain();
        cy.then(() => win.clearInterval(held));
      });
      cy.get(".skittle-root #optionSearch").should("not.have.focus");
      cy.focused().should("have.class", "slothead").and("have.attr", "data-slot", slot);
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
});
