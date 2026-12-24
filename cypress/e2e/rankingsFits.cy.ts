// Wuthering Tools+ (batch 31): Team rankings at 1440 px. The three Weapon columns are empty unless a weapon is compared,
// and took 418 px: "% of top" and the way into a team stood off the right edge. They fold while they are empty
// (rankings/controller.ts weaponPass, ui/screens/riley.css), and only they do.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

describe("Team rankings fits a 1440 px window", () => {
  it("shows every column up to the pin, each under its heading", () => {
    cy.viewport(1440, 900);
    cy.visit("/rankings#tc=s6r5");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root .tgrid .trow:not(.thead)", { timeout: 60000 }).should("have.length.greaterThan", 3);
    cy.get(".skittle-root").should("have.class", "wt-noweapons");
    cy.get(".skittle-root .tgrid .trow.thead .slothead").should(($h) => {
      expect($h.length, "slot headings").to.equal(3);
      for (const h of $h) {
        expect(h.getBoundingClientRect().width, `${h.textContent}: width`).to.be.greaterThan(80);
        expect(parseFloat(getComputedStyle(h).fontSize), `${h.textContent}: text`).to.be.greaterThan(9);
      }
    });
    cy.get(".skittle-root .tgrid .pinhead").should(($p) => {
      expect($p[0]!.getBoundingClientRect().right, "the last column's right edge").to.be.at.most(1440);
    });
  });

  // each resonator's own damage open beside them: the Weapon headings are cells of their own there
  it("still fits with the three Personal columns open", () => {
    cy.viewport(1440, 900);
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.visit("/rankings#tc=s6r5");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    for (const slot of [0, 1, 2]) {
      cy.get(`.skittle-root .tgrid .slothead[data-slot="${slot}"]`, { timeout: 60000 }).then(($h) => {
        if (!$h.hasClass("open")) cy.wrap($h).click();
      });
      cy.get(`.skittle-root .tgrid .slothead[data-slot="${slot}"]`).should("have.class", "open");
    }
    cy.get(".skittle-root").should("have.class", "wt-noweapons");
    cy.get(".skittle-root .tgrid .pinhead").should(($p) => {
      expect($p[0]!.getBoundingClientRect().right, "the last column's right edge").to.be.at.most(1440);
    });
  });

  // batch 36: one resonator's weapon compare opened the column in all three slots, two of them empty in every row, and
  // the team's damage stood at the window's edge with the way into the team outside it
  it("a weapon compare opens its own column alone, and the damage and the way into a team stay on screen", () => {
    cy.viewport(1440, 900);
    cy.visit("/rankings#tc=s6r5&cw=Aemeath");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root .tgrid .trow[data-team] .c.option:not(:empty)", { timeout: 60000 }).should("have.length.greaterThan", 3);
    cy.get(".skittle-root .tgrid .trow.thead > .c").should(($c) => {
      const open = [...$c].filter((c) => c.textContent === "Weapon" && c.getBoundingClientRect().width > 0);
      expect(open.length, "Weapon columns with a width").to.equal(1);
    });
    cy.get(".skittle-root .tgrid .trow[data-team] .gotodetail").first().should(($g) => {
      expect($g[0]!.getBoundingClientRect().right, "the way into a team").to.be.at.most(1440);
    });
  });

  // batch 36: at My account the table stood 1,156 px wide on a page of 1,328 (his tiers' narrower one at 1,200 px here). His fitSide() has to find its Settings box a place beside
  // the table again when the window grows, and above it when it shrinks
  it("fills the page's width under its Settings box, and stands beside it when the window is made wider", () => {
    const edges = (stacked: boolean): void => {
      cy.get(".skittle-root .tclayout").should(($l) => {
        expect($l.hasClass("stack"), "the Settings box above the table").to.eq(stacked);
        const at = (q: string): DOMRect => $l.find(q)[0]!.getBoundingClientRect();
        if (stacked) expect(at(".pinhead").right, "the table ends where the page does").to.be.closeTo($l[0]!.getBoundingClientRect().right, 1.5);
        else expect(at(".pinhead").right, "the table ends before the box").to.be.lessThan(at(".tcside").left);
      });
    };
    cy.viewport(1200, 900);
    cy.visit("/rankings#tc=s6r5");
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root .tgrid .trow[data-team]", { timeout: 60000 }).should("have.length.greaterThan", 3);
    edges(true);
    cy.viewport(1920, 1080);
    edges(false);
    cy.viewport(1200, 900);
    edges(true);
  });
});

// batch 36: at My account a slot's Personal column opens itself beside its Weapon column (someone there wears a weapon Riley
// has to name), all three on David's account: 1,156 px. On a tablet the team's damage was cut in half at the page's edge and
// the way into a team stood 330 px outside it (rankings/tableFit.ts). Here one resonator wears a battle pass sword
describe("Team rankings on a page the table is too wide for", () => {
  const row = ".skittle-root .tgrid .trow[data-team]";
  const open = (): void => {
    cy.visit("/rankings#tc=mine", {
      onBeforeLoad(win: Window) {
        const stored = JSON.parse(configOptimizer.data.character);
        const worn = stored.characters.Cartethyia;
        worn.weapon = "RedSpring";
        worn.weapons = { ...(worn.weapons ?? {}), RedSpring: { refinement: "1" } };
        win.localStorage.setItem("character", JSON.stringify(stored));
        win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      },
    });
    cy.get(row, { timeout: 180000 }).should("have.length.greaterThan", 3);
  };
  /** the team's damage and the way into the team, whole and side by side, inside the page */
  const onScreen = (): void => {
    cy.get(row).first().should(($r) => {
      const main = $r.closest("main")[0]!.getBoundingClientRect();
      const at = (q: string): DOMRect => $r.find(q)[0]!.getBoundingClientRect();
      expect(at(".gotodetail").right, "the way into the team ends inside the page").to.be.at.most(main.right + 0.5);
      expect(at(".gotodetail").width, "and is a target").to.be.at.least(35);
      expect(at(".teamdpr").right, "the damage ends before it").to.be.at.most(at(".gotodetail").left + 0.5);
      expect(at(".teamdpr").left, "and stands on the page").to.be.greaterThan(main.left);
    });
  };
  const personal = (n: number): void => {
    cy.get(".skittle-root .tgrid .thead > .c").should(($c) => expect([...$c].filter((c) => c.textContent === "Personal").length, "Personal columns").to.eq(n));
  };

  it("on a tablet the damage and the way into a team stay on screen, and the column comes back with the room", () => {
    for (const [w, h] of [[820, 1180], [768, 1024]] as const) {
      cy.viewport(w, h);
      open();
      personal(0);
      onScreen();
    }
    cy.viewport(1440, 900);
    personal(1);
    cy.get(".skittle-root .tgrid .trow[data-team] .gotodetail").first().should(($g) => {
      expect($g[0]!.getBoundingClientRect().width, "the way in has its words again").to.be.greaterThan(60);
    });
    cy.viewport(820, 1180);
    personal(0);
    onScreen();
    cy.get(`${row} .gotodetail`).first().click();
    cy.get(".skittle-root.wt-detail", { timeout: 60000 }).should("exist");
  });

  it("a Slot heading still opens its column there, and it stays open", () => {
    cy.viewport(820, 1180);
    open();
    personal(0);
    cy.get('.skittle-root .tgrid .slothead[data-slot="2"]').click();
    personal(1);
    cy.viewport(768, 1024);
    personal(1);
  });

  it("beside the docked assistant at 1440 px", () => {
    cy.viewport(1440, 900);
    open();
    personal(1);
    cy.get("[data-test-ai-open]:visible").first().click();
    cy.get("html").should("have.class", "wt-ai-docked");
    personal(0);
    onScreen();
    cy.get("[data-test-ai-close]").first().click();
    cy.get("html").should("not.have.class", "wt-ai-docked");
    personal(1);
  });
});
