// Wuthering Tools+ (batch 26, check-ryan): Ryan's 3-second "Equip loadout" (#762) from the keyboard. His Equip button
// is replaced by the "Equipping…" row, so focus fell to <body> and Tab started again from the top of the page, out of
// reach of Cancel in three seconds. a11y/equipCountdown.ts moves focus to Cancel, and back to Equip after Cancel;
// Escape on Cancel cancels.
import { configOptimizer } from "./calculator/data/Augusta/data";

describe("Optimizer Equip countdown from the keyboard", () => {
  it("Enter on Equip puts focus on Cancel; Enter or Escape on Cancel stops the equip and puts focus back on Equip", () => {
    // classic import (the support file seeds classic), then the v3 workspace through the real Preferences toggle
    cy.visit("/");
    cy.importCharacterData(configOptimizer);
    cy.get("[data-test-nav-calculator]").click();
    cy.get(".character__selection.Augusta").should("be.visible");
    cy.get("[data-test-options-menu]").click();
    cy.get("[data-test-options-settings]").click();
    cy.get("[data-test-use-classic-ui]").uncheck();
    cy.get("[data-test-nav-calculator]").click();
    cy.get('[data-test-workspace-avatar="Augusta"]').should("exist");
    cy.get('[data-test-calculator-nav="optimizer"]').click();
    cy.get("[data-test-optimizer-workspace]").should("be.visible");
    // eslint-disable-next-line cypress/no-unnecessary-waiting -- his own spec's settle before Run (the buff panels emit their state first)
    cy.wait(300);
    cy.get("[data-test-optimizer-workspace-optimize-btn]").click();
    cy.get("[data-test-optimizer-workspace-spotlight]", { timeout: 30000 }).should("be.visible");

    cy.get("[data-test-optimizer-workspace-equip-btn]").should("not.be.disabled");
    cy.get("[data-test-optimizer-workspace-equip-btn]").focus();
    cy.focused().should("contain.text", "Equip loadout").type("{enter}");
    cy.get("[data-test-loadout-equip-pending]").should("contain.text", "Equipping");
    cy.focused().should("have.attr", "data-test-loadout-equip-cancel");
    cy.get("#wt-announce-polite").should("contain.text", "Equipping this loadout in 3 seconds");

    cy.focused().type("{enter}");
    cy.get("[data-test-loadout-equip-pending]").should("not.exist");
    cy.focused().should("contain.text", "Equip loadout").and("not.have.attr", "data-test-loadout-equip-cancel");
    cy.get("#wt-announce-polite").should("contain.text", "Equip cancelled.");
    // Escape on the countdown's Cancel stops it too
    cy.focused().type("{enter}");
    cy.focused().should("have.attr", "data-test-loadout-equip-cancel");
    cy.focused().type("{esc}");
    // well inside the 3 seconds: the countdown's own end must not pass for a cancel
    cy.get("[data-test-loadout-equip-pending]", { timeout: 1000 }).should("not.exist");
    cy.focused().should("contain.text", "Equip loadout");
    // the equip was stopped: past the 3 seconds the button still offers it
    // eslint-disable-next-line cypress/no-unnecessary-waiting -- proves the absence of an equip at 3 s, as his spec does
    cy.wait(3500);
    cy.get("[data-test-optimizer-workspace-equip-btn]").should("not.be.disabled").and("contain.text", "Equip loadout");
  });
});
