// Wuthering Tools+ (batch 30): Tools+ beside Ryan's language switch (#784). Plus pages and plus sentences stay English
// in every language, and nothing of plus's stops working because Ryan's labels around it changed language.
const OPENS = { timeout: 30000 };

function visit(path: string, language: string, config: object = {}, inventory?: object) {
  cy.visit(path, {
    onBeforeLoad(win) {
      if (inventory) win.localStorage.setItem("inventory", JSON.stringify(inventory));
      win.localStorage.setItem("settings", JSON.stringify({ config: { language, useClassicUi: false, ...config } }));
      win.localStorage.setItem("character", JSON.stringify({ activeCharacter: "Carlotta", characters: { Carlotta: { level: "90" } } }));
    },
  });
}

describe("Tools+ while another language is chosen", () => {
  it("shows its pages in English, marked as English, under a German nav", () => {
    cy.viewport(1440, 900);
    for (const [path, words] of [["/today", "Waveplates"], ["/buffs", "Buff finder"], ["/whats-new", "What's new"]] as const) {
      visit(path, "de");
      cy.get("html", OPENS).should("have.attr", "lang", "de");
      cy.get("[data-test-nav-calculator]").should("contain.text", "Rechner");
      cy.get("[data-wt-main]", OPENS).should("contain.text", words).and("have.attr", "lang", "en");
    }
    // Ryan's own page follows the choice again
    cy.get("[data-test-nav-team-rotations]").click();
    cy.location("pathname", OPENS).should("eq", "/teams");
    cy.get("[data-wt-main]", OPENS).should("contain.text", "Team-Rotationen").and("not.have.attr", "lang");
  });

  it("marks its own sentences on Ryan's German pages as English", () => {
    // a screen reader reads what is not marked with a German voice; the delete card's warning is one of them
    cy.viewport(1440, 900);
    const english = (selector: string) =>
      cy.get(selector, OPENS).should(($el) => {
        expect($el[0]!.closest("[lang]")!.getAttribute("lang"), selector).to.equal("en");
      });
    // the "Download a copy first" line shows only for an account with something in it
    const inventory = {
      echoes: [{ echoId: "a", echo: "SabercatProwler", echoSet: "SoundofTrueName", type: 3, rank: 5, stat: "ATK", echoSubStatsType1: "CritRate", echoSubStatsValue1: 9.3 }],
      equipped: {},
    };
    visit("/settings?section=danger-zone", "de", {}, inventory);
    cy.get("html", OPENS).should("have.attr", "lang", "de");
    english("[data-test-delete-what]");
    english("[data-test-backup-copy-first]");
    cy.get("[data-test-delete-what]").parent().should(($card) => {
      expect($card[0]!.closest("[lang]")!.getAttribute("lang"), "Ryan's own card around it").to.equal("de");
    });
    visit("/settings?section=backup-restore", "de", {}, inventory);
    english("[data-test-backup-kept-note]");
    english("[data-test-backup-all]");
  });

  it("keeps the sequence breakpoints card in the calculator's rotation presets", () => {
    cy.viewport(1440, 900);
    visit("/", "de");
    cy.get('[data-test-calculator-nav="rotations"]', OPENS).should("contain.text", "Rotationen");
    cy.get('[data-test-calculator-nav="rotations"]').click();
    cy.get("[data-test-rotations-empty-presets]", OPENS).should("exist");
    cy.get("[data-test-rotations-empty-presets]").click();
    cy.get("[data-test-rotations-presets-modal]", OPENS).should("have.attr", "open");
    cy.get("[data-test-rotations-breakpoints]", OPENS).should("contain.text", "Sequence breakpoints").and("contain.text", "What each sequence does");
  });

  it("keeps every item of the desktop rail inside a laptop's window", () => {
    // the Language item made the rail taller than a 1366 x 768 laptop's window; 720 is the first height with Ask in it
    for (const height of [657, 720, 789]) {
      cy.viewport(1366, height);
      visit("/today", "de");
      cy.get(".nav-rail [data-test-options-menu]", OPENS).should(($menu) => {
        expect($menu[0]!.getBoundingClientRect().bottom, `the menu's bottom edge at ${height}`).to.be.at.most(height);
      });
      cy.get(".nav-rail").should(($rail) => {
        expect($rail[0]!.scrollHeight, `the rail fits at ${height}`).to.be.at.most(height);
      });
    }
  });

  it("opens the classic bar's language list inside a 360 px phone", () => {
    cy.viewport(360, 780);
    visit("/teams", "de", { useClassicUi: true });
    cy.document().then((doc) => {
      doc.documentElement.style.fontSize = "130%";
    });
    cy.get("[data-test-language-chooser] [role=button]", OPENS).focus();
    cy.get("[data-test-language-options]").should(($list) => {
      const box = $list[0]!.parentElement!.getBoundingClientRect();
      expect(box.left, "left edge").to.be.at.least(0);
      expect(box.right, "right edge").to.be.at.most(360);
    });
  });

  it("keeps the classic bar's nine buttons apart on a 360 px phone, and Escape closes its language list", () => {
    cy.viewport(360, 800);
    visit("/", "de", { useClassicUi: true });
    cy.get("[data-test-language-chooser] [role=button]", OPENS).should("be.visible");
    cy.get("[data-test-nav-rankings]").should(($tools) => {
      const tools = $tools[0].getBoundingClientRect();
      const language = Cypress.$("[data-test-language-chooser] [role=button]")[0].getBoundingClientRect();
      expect(tools.width, "Tools+ keeps its width").to.be.at.least(36);
      expect(tools.right, "Tools+ ends before Language").to.be.at.most(language.left + 1);
    });
    cy.get("[data-test-language-chooser] [role=button]").focus();
    cy.get("[data-test-language-options]").should("be.visible");
    cy.focused().trigger("keydown", { key: "Escape" });
    cy.get("[data-test-language-options]").should("not.be.visible");
  });
});
