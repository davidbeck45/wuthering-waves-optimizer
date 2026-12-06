// Wuthering Tools+ batch 21 (ideas-06): a character's drawer on /account opens every plus tool for that character
// (src/sim/account/characterLinks.ts, the same list as the brief's). In the v3 UI at the S26's 412 px and 130 % text:
// the row wraps inside the sheet with 44 px links, and "Weapon value" lands on /weapons with the character's row open.
// Seeded with public data only: upstream's Cartethyia golden fixture plus two made-up armed teammates.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

function seed() {
  return {
    onBeforeLoad(win: Window) {
      win.sessionStorage.clear();
      const character = JSON.parse(configOptimizer.data.character);
      character.characters.Ciaccona = { weapon: "Cadenza" };
      character.characters.Chisa = { weapon: "Kumokiri" };
      win.localStorage.setItem("character", JSON.stringify(character));
      win.localStorage.setItem("inventory", configOptimizer.data.inventory);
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

describe("a character's drawer opens every tool for them", () => {
  it("phone 412 at 130 %: the Tools row wraps with 44 px links, and Weapon value opens their row on /weapons", () => {
    cy.viewport(412, 915);
    cy.visit("/account?focus=Cartethyia", seed());
    cy.get("[data-test-account-drawer]", { timeout: 60000 }).should("have.attr", "open");
    cy.get("[data-test-account-drawer-tools]").should("contain.text", "Tools for Cartethyia");
    cy.get("[data-test-account-drawer-tool]").then(($a) => {
      const ids = [...$a].map((a) => a.getAttribute("data-test-account-drawer-tool"));
      // Cost to max is a section of the drawer itself
      expect(ids).to.include.members(["weapons", "echo-lab", "buffs"]);
      expect(ids).not.to.include("cost");
    });
    cy.get('[data-test-account-drawer-tool="echo-lab"]').should("have.attr", "href", "/echo-lab?tab=reroll&character=Cartethyia");
    cy.get('[data-test-account-drawer-tool="buffs"]').should("have.attr", "href", "/buffs?for=Cartethyia");
    cy.get('[data-test-account-drawer-tool="weapons"]').scrollIntoView();
    cy.get("[data-test-account-drawer-tool]").should(($a) => {
      const sheet = $a[0]!.closest("[data-test-account-drawer]")!.getBoundingClientRect();
      for (const a of $a) {
        const r = a.getBoundingClientRect();
        expect(r.height, `${a.textContent} is a finger's height`).to.be.at.least(44);
        expect(r.left, `${a.textContent} inside the sheet`).to.be.at.least(sheet.left - 0.5);
        expect(r.right, `${a.textContent} inside the sheet`).to.be.at.most(sheet.right + 0.5);
      }
    });
    cy.get("[data-test-account-drawer]").should(($d) => expect($d[0]!.scrollWidth, "no sideways scroll in the sheet").to.be.at.most($d[0]!.clientWidth));
    cy.get('[data-test-account-drawer-tool="weapons"]').should("have.attr", "href", "/weapons?focus=Cartethyia");
    cy.get('[data-test-account-drawer-tool="weapons"]').click();
    cy.location("pathname").should("eq", "/weapons");
    cy.location("search").should("eq", "?focus=Cartethyia");
    cy.get('[data-test-weapons-detail="Cartethyia"]', { timeout: 120000 }).should("be.visible");
    cy.get('[data-test-weapons-row="Cartethyia"]').should("have.class", "wv-row--open");
    // Back returns to the drawer the player left
    cy.go("back");
    cy.location("pathname").should("eq", "/account");
    cy.get("[data-test-account-drawer]", { timeout: 60000 }).should("have.attr", "open");
    cy.get("[data-test-account-drawer-tools]").should("contain.text", "Tools for Cartethyia");
  });
});

// Opened from an address (?focus=: the brief's Cost to max, the palette, Today's rows, Back), a link that also closed the
// drawer did nothing: closing replaces the address without focus, and that replace cancelled the link's own navigation
const alive = () => {
  cy.document().should((doc) => {
    expect(doc.querySelectorAll("dialog[open]").length, "no sheet left open").to.eq(0);
    expect(doc.querySelectorAll("[inert]").length, "nothing left inert").to.eq(0);
    expect(getComputedStyle(doc.body).overflow, "the page scrolls").not.to.eq("hidden");
    expect(getComputedStyle(doc.documentElement).overflow, "the page scrolls").not.to.eq("hidden");
  });
};
describe("the drawer's other links land when it was opened from the address", () => {
  it("phone 412: Build history lands alive, and Back opens the drawer again", () => {
    cy.viewport(412, 915);
    cy.visit("/account?focus=Cartethyia", seed());
    cy.get("[data-test-account-drawer]", { timeout: 60000 }).should("have.attr", "open");
    cy.get("[data-test-account-open-history]").scrollIntoView();
    cy.get("[data-test-account-open-history]").click();
    cy.location("pathname").should("eq", "/build-history");
    cy.location("search").should("contain", "char=Cartethyia");
    cy.get("[data-test-build-history-character]", { timeout: 60000 }).should("have.value", "Cartethyia");
    alive();
    cy.go("back");
    cy.location("pathname").should("eq", "/account");
    cy.location("search").should("contain", "focus=Cartethyia");
    cy.get("[data-test-account-drawer]", { timeout: 60000 }).should("have.attr", "open");
  });

  it("desktop 1440: Kit brief and Substats land alive", () => {
    cy.viewport(1440, 900);
    cy.visit("/account?focus=Cartethyia", seed());
    cy.get("[data-test-account-drawer]", { timeout: 60000 }).should("have.attr", "open");
    cy.get("[data-test-account-drawer] [data-test-account-open-kit]").click();
    cy.location("pathname").should("eq", "/kit/cartethyia");
    cy.get("[data-test-kit-title]", { timeout: 30000 }).should("have.text", "Cartethyia");
    alive();
    cy.go("back");
    cy.location("search").should("contain", "focus=Cartethyia");
    cy.get("[data-test-account-drawer]", { timeout: 60000 }).should("have.attr", "open");
    cy.get("[data-test-account-open-substats]").scrollIntoView();
    cy.get("[data-test-account-open-substats]").click();
    cy.location("pathname").should("eq", "/my-rankings");
    cy.location("search").should("contain", "focus=Cartethyia");
    alive();
  });
});
