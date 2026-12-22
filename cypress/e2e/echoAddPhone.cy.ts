// Wuthering Tools+: adding an echo on a phone (phone.css § 47; § 39 c). David, from his S26 on 2026-12-04: "it is
// weirdly cut off and such. Streamline and improve the UI". Echoes › Add echo opens Ryan's edit sheet
// (CalculatorEchoEditPanel.vue) and its Find opens his echo picker (EchoPickerDialog.vue). At 412 px and 130 % text the
// picker showed its filters over an empty half screen and no echo, and a substat's menu opened upward inside the
// sheet's scroller: cut at the top (5 of 14 lines) and lying over Rank, Cost and Main stat. 412 and 360 px, 130 % text,
// the v3 UI, as on his phone; the taps are a real finger's (plusFinger.ts), since a press beside a menu is the point.
import { fingerSwipe } from "../support/plusFinger";
import { configOptimizer } from "./calculator/data/Cartethyia/data";

const SIZES = [
  [412, 915],
  [360, 780],
] as const;

function phone() {
  return {
    onBeforeLoad(win: Window) {
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
    onLoad(win: Window) {
      const style = win.document.createElement("style");
      style.textContent = "html { font-size: 130%; }";
      win.document.head.appendChild(style);
    },
  };
}

const center = (el: Element): { x: number; y: number } => {
  const r = el.getBoundingClientRect();
  return {
    x: Math.round(r.left + r.width / 2),
    y: Math.round(r.top + r.height / 2),
  };
};

/** What a finger at the middle of `el` would touch: `el` itself or something inside it, or not. */
const reachable = (el: Element): boolean => {
  const { x, y } = center(el);
  const hit = el.ownerDocument.elementFromPoint(x, y);
  return !!hit && (hit === el || el.contains(hit));
};

const addEcho = (): void => {
  cy.contains("button", "Add echo", { timeout: 30000 }).click(); // the inventory's code loads after the visit
  cy.get("[data-test-echo-edit-panel]").should("be.visible").and("contain.text", "No echo selected");
};

const openSubstat1 = (): void => {
  cy.get('[data-test-echo-edit-panel] [data-test="echo-edit-slot-type-0"]').click();
  cy.get("[data-test-echo-edit-panel] [data-test-rich-select-menu]").filter(":visible").should("have.length", 1);
};

describe("adding an echo on a phone", () => {
  it("shows the picker's echoes under its open filters, keeps the search at the top, and picks an echo with a tap on its row", () => {
    for (const [width, height] of SIZES) {
      cy.viewport(width, height);
      cy.visit("/inventory", phone());
      addEcho();
      cy.get("[data-test-echo-edit-panel] [data-test-echo-edit-find]").click();
      cy.get("dialog.app-modal[open] [data-test-echo-picker-search]").should("be.visible");
      // the panel is open until someone closes it, as on his phone
      cy.get("dialog.app-modal[open] [data-test-filter-panel-toggle]").should("have.attr", "aria-expanded", "true");
      cy.get("dialog.app-modal[open] .app-modal__body").should(($body) => {
        const body = $body[0]!.getBoundingClientRect();
        // § 39 c held the whole body to 45 % of the screen, list and all
        expect(body.height, `the picker's body at ${width}: the rest of the screen under the title`).to.be.greaterThan(
          height * 0.8,
        );
        const first = $body[0]!.querySelector("[data-test-echo-picker-option]")!.getBoundingClientRect();
        expect(first.top, `the first echo at ${width}: on the first screen, under the filters`).to.be.lessThan(
          body.bottom - 40,
        );
        const rows = Array.from($body[0]!.querySelectorAll<HTMLElement>("[data-test-echo-picker-option]")).slice(0, 12);
        // his cards were 194 px each at 412 (230 echoes, 44,600 px). A row is 94 px there, a line more where a long
        // name or the sets need one; at 360 (less Electron's scrollbar) more names take two lines
        const tall = rows.reduce((sum, row) => sum + row.getBoundingClientRect().height, 0);
        expect(tall, `the first 12 echoes at ${width}`).to.be.lessThan(12 * (width > 400 ? 125 : 160));
        for (const row of rows) {
          expect(row.getBoundingClientRect().right, `an echo's row at ${width}: inside the screen`).to.be.at.most(
            width,
          );
        }
        expect(document.documentElement.scrollWidth, `no sideways scroll at ${width}`).to.be.at.most(width);
        // with no filter set the search and Filters are one line (Clear all hides while there is nothing to clear)
        const bar = $body[0]!.querySelector(".app-filter-panel__bar")!.getBoundingClientRect();
        expect(bar.height, `the search bar at ${width}: one line`).to.be.lessThan(90);
      });
      // the row is the tap target: his "Use echo" button lies unseen over all of it, and keeps it in the Tab order
      cy.get("dialog.app-modal[open] [data-test-echo-picker-option]")
        .first()
        .then(($row) => {
          const use = Cypress.$($row).find("button:contains('Use echo')")[0]!;
          const row = $row[0]!.getBoundingClientRect();
          const cover = use.getBoundingClientRect();
          expect(getComputedStyle(use).opacity, "Use echo: unseen").to.equal("0");
          expect(cover.width * cover.height, "Use echo: covers the row").to.be.closeTo(
            row.width * row.height,
            row.width * 4,
          );
          expect(use.tabIndex, "Use echo: in the Tab order").to.be.at.least(0);
          expect(getComputedStyle(use).visibility, "Use echo: focusable").to.equal("visible");
          expect(reachable(use), "a finger on the row lands on Use echo").to.equal(true);
        });
      // a finger moves the list; the search bar stays at the top of it
      cy.get("dialog.app-modal[open] .app-modal__body").then(($body) => {
        fingerSwipe(center($body[0]!), { y: -400 });
      });
      cy.get("dialog.app-modal[open] .app-modal__body").should(($body) => {
        expect($body[0]!.scrollTop, `the picker's list at ${width}: scrolled by the finger`).to.be.greaterThan(200);
        const bar = $body[0]!.querySelector(".app-filter-panel__bar")!;
        expect(bar.getBoundingClientRect().top, `the search bar at ${width}: at the top of the list`).to.be.closeTo(
          $body[0]!.getBoundingClientRect().top,
          2,
        );
        expect(
          reachable($body[0]!.querySelector("[data-test-echo-picker-search]")!),
          `the search at ${width}: in reach`,
        ).to.equal(true);
      });
      cy.get("dialog.app-modal[open] [data-test-echo-picker-option]")
        .filter((_, row) => row.getBoundingClientRect().top > 300 && reachable(row))
        .first()
        .then(($row) => {
          const name = $row.find(".card-title").text().trim();
          fingerSwipe(center($row[0]!), {});
          cy.get("dialog.app-modal[open]").should("not.exist");
          cy.get("[data-test-echo-edit-panel]")
            .should("contain.text", name)
            .and("not.contain.text", "No echo selected");
        });
    }
  });

  it("shows a remembered filter when the picker opens again: the cost in the primary colour, the chosen set ringed", () => {
    cy.viewport(412, 915);
    cy.visit("/inventory", phone());
    addEcho();
    cy.get("[data-test-echo-edit-panel] [data-test-echo-edit-find]").click();
    cy.get('dialog.app-modal[open] [data-test-echo-picker-cost="3"]').click();
    cy.get("dialog.app-modal[open] .echo-filters__sets > button").eq(4).click();
    // closed and opened again: the filters are remembered (useEchoFinderFilters), and they show
    cy.get("dialog.app-modal[open] button[aria-label='Close']").click();
    cy.get("dialog.app-modal[open]").should("not.exist");
    cy.get("[data-test-echo-edit-panel] [data-test-echo-edit-find]").click();
    cy.get("dialog.app-modal[open] [data-test-filter-panel-active-count]").should("have.text", "2");
    cy.get('dialog.app-modal[open] [data-test-echo-picker-cost="3"]').should(($on) => {
      // DaisyUI's btn-active already shades it a little (base-300): the primary colour is what plus adds
      const probe = $on[0]!.ownerDocument.createElement("div");
      probe.style.background = "oklch(var(--p))";
      $on[0]!.ownerDocument.body.appendChild(probe);
      const primary = getComputedStyle(probe).backgroundColor;
      probe.remove();
      expect(getComputedStyle($on[0]!).backgroundColor, "the chosen cost: the primary colour").to.equal(primary);
    });
    cy.get("dialog.app-modal[open] .echo-filters__sets > button.btn-active").should(($set) => {
      expect(getComputedStyle($set[0]!).boxShadow, "the chosen set: ringed").not.to.equal("none");
      const other = $set[0]!.parentElement!.querySelector("button:not(.btn-active)")!;
      // grey: a plus opacity is floored at the theme's muted level (src/sim/a11y/vitePlugin.ts)
      expect(getComputedStyle(other).filter, "a set not chosen: grey").to.contain("grayscale(1)");
    });
  });

  it("opens the sheet's menus at the foot of the screen with every line in reach, and a tap beside one closes only the menu", () => {
    for (const [width, height] of SIZES) {
      cy.viewport(width, height);
      cy.visit("/inventory", phone());
      addEcho();
      // a finger's size: Rank's four segments and Find
      cy.get("[data-test-echo-edit-panel] [data-test-echo-edit-rank]").each(($rank) => {
        expect($rank[0]!.getBoundingClientRect().height, `a Rank button at ${width}`).to.be.at.least(40);
      });
      cy.get("[data-test-echo-edit-panel] [data-test-echo-edit-find]").should(($find) => {
        expect($find[0]!.getBoundingClientRect().height, `Find at ${width}`).to.be.at.least(36);
      });
      openSubstat1();
      cy.get("[data-test-echo-edit-panel] [data-test-rich-select-menu]")
        .filter(":visible")
        .should(($menu) => {
          const menu = $menu[0]!.getBoundingClientRect();
          expect(menu.top, `the menu at ${width}: below the top of the screen`).to.be.at.least(0);
          expect(menu.bottom, `the menu at ${width}: above the foot of the screen`).to.be.at.most(height);
          const options = Array.from($menu[0]!.querySelectorAll<HTMLElement>("[data-test-rich-select-option]"));
          expect(options.length, "Choose substat and the 13 substats").to.equal(14);
          // the first lines were cut by the sheet's scroller before: "Choose substat" and HP could not be touched
          expect(reachable(options[0]!), `"${options[0]!.textContent?.trim()}" at ${width}: in reach`).to.equal(true);
          expect(reachable(options[1]!), `"${options[1]!.textContent?.trim()}" at ${width}: in reach`).to.equal(true);
          for (const option of options) {
            expect(
              option.getBoundingClientRect().height,
              `"${option.textContent?.trim()}" at ${width}: a finger's line`,
            ).to.be.at.least(40);
          }
        });
      // a tap on the dimmed sheet closes the menu and does nothing else. On Find, so a click that went through would
      // open the picker: his handler closes the menu on the press, and a finger's click comes at the lift
      cy.get("[data-test-echo-edit-panel] [data-test-echo-edit-find]").then(($find) => {
        fingerSwipe(center($find[0]!), {});
      });
      cy.get("[data-test-echo-edit-panel] [data-test-rich-select-menu]").filter(":visible").should("have.length", 0);
      cy.get("[data-test-echo-edit-panel]").should("be.visible");
      cy.wait(600);
      cy.get("dialog.app-modal[open]").should("not.exist");
      // and a press held long (a phone's touch-and-hold set to Long) is no different
      openSubstat1();
      cy.get("[data-test-echo-edit-panel] [data-test-echo-edit-find]").then(($find) => {
        fingerSwipe(center($find[0]!), {}, 900);
      });
      cy.get("[data-test-echo-edit-panel] [data-test-rich-select-menu]").filter(":visible").should("have.length", 0);
      cy.wait(600);
      cy.get("dialog.app-modal[open]").should("not.exist");
      cy.get('[data-test-echo-edit-panel] [data-test-echo-edit-rank="5"]').should("have.attr", "aria-pressed", "true");
      cy.get('[data-test-echo-edit-panel] [data-test="echo-edit-slot-type-0"]').should(
        "contain.text",
        "Choose substat",
      );
      // the list moves under a finger inside its box, and a line of it chooses
      openSubstat1();
      cy.get("[data-test-echo-edit-panel] [data-test-rich-select-menu]")
        .filter(":visible")
        .find("ul")
        .then(($list) => {
          fingerSwipe(center($list[0]!), { y: -250 });
        });
      cy.get("[data-test-echo-edit-panel] [data-test-rich-select-menu]")
        .filter(":visible")
        .find("ul")
        .should(($list) => {
          expect($list[0]!.scrollTop, `the menu's list at ${width}: scrolled by the finger`).to.be.greaterThan(100);
        });
      cy.get('[data-test-echo-edit-panel] [data-test-rich-select-menu] [data-test-rich-select-option="CritRate"]')
        .filter(":visible")
        .should(($line) =>
          expect(reachable($line[0]!), `Crit Rate at ${width}: in reach after the scroll`).to.equal(true),
        )
        .then(($line) => {
          const label = $line.text().trim();
          fingerSwipe(center($line[0]!), {});
          // the next tap, as soon as Substat 1's slider is in (which moves Substat 2 down), is a tap: Substat 2 opens.
          // A dim kept 0.45 s after closing ate it
          cy.get('[data-test-echo-edit-panel] [data-test-echo-edit-slot="0"] [data-test-echo-edit-slot-value]').should(
            "exist",
          );
          cy.get('[data-test-echo-edit-panel] [data-test="echo-edit-slot-type-1"]').then(($two) => {
            fingerSwipe(center($two[0]!), {});
          });
          cy.get("[data-test-echo-edit-panel] [data-test-rich-select-menu]")
            .filter(":visible")
            .should("have.length", 1);
          cy.get('[data-test-echo-edit-panel] [data-test="echo-edit-slot-type-0"]').should("contain.text", label);
        });
    }
  });

  // the calculator's echo tile (CalculatorEchoTile.vue) edits with the same fields: its menus opened upward over the
  // substats above, a tap beside one also set Rank, and its selects ran 12 px (412) / 21 px (360) past their cards
  // a test per size: the app's own keys from a first pass (builds, history) remounted the echoes screen during the second
  for (const [width, height] of SIZES) {
    it(`gives an expanded echo tile of the calculator the same menus, a finger's Rank, and selects inside their cards (${width} px)`, () => {
      cy.viewport(width, height);
      cy.visit("/", {
        onBeforeLoad(win: Window) {
          win.localStorage.setItem("character", configOptimizer.data.character as string);
          win.localStorage.setItem("inventory", configOptimizer.data.inventory as string);
          phone().onBeforeLoad(win);
        },
        onLoad: phone().onLoad,
      });
      cy.get("[data-test-live-result-bar]").should("be.visible");
      cy.get('[data-test-calculator-mobile-nav="echoes"]').click({
        force: true,
      });
      cy.get(".echoes-mobile-score [data-test-echo-insights-build-score]", {
        timeout: 30000,
      }).should("contain.text", "%");
      // his echoes screen is keyed on the character's active build, which the app creates a moment after the first
      // render (one remount, about 2 s after the load, and after the score on a busy machine): it closed the editor
      cy.window()
        .its("localStorage")
        .should((storage: Storage) => {
          const saved = JSON.parse(storage.getItem("character") ?? "{}") as {
            characters?: Record<string, { activeBuildId?: string } | null>;
          };
          const built = Object.values(saved.characters ?? {}).some((character) => !!character?.activeBuildId);
          expect(built, "the character's active build exists").to.equal(true);
        });
      cy.get('[data-test-echo-item="1"] [data-test-echo-item-edit="1"]').should("exist");
      cy.get('[data-test-echo-item="1"]').should(($tile) => {
        const open = (): boolean => $tile[0]!.querySelector("[data-test-echo-edit-rank]") !== null;
        if (!open()) {
          const edit = $tile[0]!.querySelector<HTMLElement>('[data-test-echo-item-edit="1"]');
          (edit && edit.getClientRects().length ? edit : $tile[0]!).click();
        }
        expect(open(), "echo tile 1 is open for editing").to.equal(true);
      });
      cy.get('[data-test-echo-item="1"]').should(($tile) => {
        for (const slot of Array.from($tile[0]!.querySelectorAll<HTMLElement>(".echo-edit-panel__slot"))) {
          const select = slot.querySelector(".app-rich-select")!.getBoundingClientRect();
          expect(select.right, `a substat select at ${width}: inside its card`).to.be.at.most(
            slot.getBoundingClientRect().right + 1,
          );
        }
        for (const rank of Array.from($tile[0]!.querySelectorAll<HTMLElement>("[data-test-echo-edit-rank]"))) {
          expect(rank.getBoundingClientRect().height, `a Rank button at ${width}`).to.be.at.least(40);
        }
      });
      // the menu's top first (open, measure, Escape), then an unpressed Rank in the dimmed strip between the header and
      // the menu: the page settles after a scroll (the header shrinks), so scroll until it holds still there
      const TILE = '[data-test-echo-item="1"]';
      const TRIGGER = `${TILE} [data-test="echo-edit-slot-type-0"]`;
      const MENU = `${TILE} [data-test-rich-select-menu]`;
      const UNPRESSED = `${TILE} [data-test-echo-edit-rank][aria-pressed="false"]`;
      const header = (): number => Cypress.$("[data-test-live-result-bar]")[0]!.getBoundingClientRect().bottom;
      let menuTop = 0;
      cy.get(TRIGGER).then(($trigger) => $trigger[0]!.scrollIntoView({ block: "center" }));
      cy.get(TRIGGER).click({ scrollBehavior: false });
      cy.get(MENU)
        .filter(":visible")
        .should(($menu) => {
          const menu = $menu[0]!.getBoundingClientRect();
          expect(menu.bottom, `the tile's menu at ${width}: at the foot of the screen`).to.be.closeTo(height - 16, 12);
          const first = $menu[0]!.querySelector<HTMLElement>("[data-test-rich-select-option]")!;
          expect(reachable(first), `the tile's menu at ${width}: its first line in reach`).to.equal(true);
          menuTop = menu.top;
        });
      cy.get(TRIGGER).trigger("keydown", { key: "Escape" });
      cy.get(MENU).filter(":visible").should("have.length", 0);
      let lastTop = NaN;
      cy.get(UNPRESSED, { timeout: 8000 })
        .first()
        .should(($rank) => {
          const rank = $rank[0]!.getBoundingClientRect();
          const want = (header() + menuTop) / 2 - rank.height / 2;
          const still = Math.abs(rank.top - lastTop) < 1;
          lastTop = rank.top;
          if (Math.abs(rank.top - want) > 12) $rank[0]!.ownerDocument.defaultView!.scrollBy(0, rank.top - want);
          expect(rank.top, `an unpressed Rank at ${width}: under the header`).to.be.at.least(header() + 4);
          expect(rank.bottom, `an unpressed Rank at ${width}: above the menu`).to.be.at.most(menuTop - 4);
          expect(still, "and the page holding still").to.equal(true);
          expect(reachable($rank[0]!), `that Rank at ${width}: in reach before the menu opens`).to.equal(true);
        });
      cy.get(`${TILE} [data-test-echo-edit-rank][aria-pressed="true"]`)
        .invoke("text")
        .then((rankBefore) => {
          cy.get(TRIGGER)
            .invoke("text")
            .then((substatBefore) => {
              // a tap on that Rank, dimmed, closes the menu and leaves Rank as it was: his select closes on the press,
              // and a finger's click comes at the lift, on the Rank under it by then (force: the trigger may lie under
              // the menu's own place, or the screen's foot)
              cy.get(TRIGGER).click({ scrollBehavior: false, force: true });
              cy.get(MENU).filter(":visible").should("have.length", 1);
              cy.get(UNPRESSED)
                .first()
                .then(($rank) => {
                  const { x, y } = center($rank[0]!);
                  // the dim answers there (a pseudo-element hit-tests as its tile)
                  expect($rank[0]!.ownerDocument.elementFromPoint(x, y), "the dim over that Rank").to.equal(
                    $rank[0]!.closest("[data-test-echo-item]"),
                  );
                  fingerSwipe({ x, y }, {});
                });
              cy.get(MENU).filter(":visible").should("have.length", 0);
              cy.wait(400);
              cy.get(`${TILE} [data-test-echo-edit-rank][aria-pressed="true"]`).should("have.text", rankBefore);
              cy.get(TRIGGER).should("have.text", substatBefore);
              // the dim lies over the header too: a tap on the character's name there closes the menu, and does not open his
              // command sheet (without the guard it did)
              cy.get(TRIGGER).click({ scrollBehavior: false, force: true });
              cy.get(MENU).filter(":visible").should("have.length", 1);
              cy.get("[data-test-live-result-bar-character-open]").then(($name) => {
                fingerSwipe(center($name[0]!), {});
              });
              cy.get(MENU).filter(":visible").should("have.length", 0);
              cy.wait(400);
              cy.get(".command-sheet").should("not.exist");
              cy.get(`${TILE} [data-test-echo-edit-rank]`).should("exist");
            });
        });
    });
  }
});
