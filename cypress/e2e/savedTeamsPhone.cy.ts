// Wuthering Tools+ (batch 26): Ryan's saved teams (#757, #759) on a 360 px phone at 130 % text. His Team Buffs header
// row holds Save team / Save as new, New team and Reset all in a row that did not wrap: Reset all ran past the card's
// right edge and was cut off. phone.css § 48 lets them wrap.

function v3Phone(fontScale: number) {
  return {
    onBeforeLoad(win: Window) {
      win.localStorage.setItem("settings", JSON.stringify({ config: { useClassicUi: false }, labs: {} }));
    },
    onLoad(win: Window) {
      const style = win.document.createElement("style");
      style.textContent = `html { font-size: ${fontScale * 100}%; }`;
      win.document.head.appendChild(style);
    },
  };
}

/** Every button and field of the header row lies inside the row, and the page does not scroll sideways. */
function headerFits(state: string) {
  cy.get("[data-test-current-team]").then(($row) => {
    const row = $row[0]!.getBoundingClientRect();
    const parts = [...$row[0]!.querySelectorAll("button, input")].filter((el) => el.getBoundingClientRect().width > 0);
    expect(parts.length, `${state}: controls in the header`).to.be.greaterThan(1);
    for (const el of parts) {
      const r = el.getBoundingClientRect();
      const name = el.textContent?.trim() || el.getAttribute("aria-label");
      expect(r.right, `${state}: ${name} ends inside the row`).to.be.at.most(row.right + 0.5);
      expect(r.left, `${state}: ${name} starts inside the row`).to.be.at.least(row.left - 0.5);
    }
  });
  cy.document().then((doc) => expect(doc.documentElement.scrollWidth, `${state}: no sideways scroll`).to.be.at.most(doc.documentElement.clientWidth));
}

describe("Saved teams on a phone", () => {
  it("keeps Save team, New team and Reset all inside the Team Buffs card at 360 px and 130 % text", () => {
    cy.viewport(360, 800);
    cy.visit("/", v3Phone(1.3));
    cy.selectWorkspaceCharacter("Carlotta");
    cy.get('[data-test-calculator-mobile-nav="team"]', { timeout: 30000 }).click({ force: true });
    cy.selectTeamBuffsSlotCharacter(1, "Shorekeeper");
    cy.get("[data-test-current-team-unsaved]").should("be.visible");
    cy.get("[data-test-team-buffs-workspace-reset]").should("be.visible");
    headerFits("unsaved team");

    cy.get("[data-test-current-team-save]").click();
    cy.get("[data-test-current-team-name-input]").should("be.visible");
    headerFits("naming the team");

    cy.get("[data-test-current-team-name-input]").clear().type("Healer");
    cy.get("[data-test-current-team-name-confirm]").click();
    cy.get("[data-test-current-team-saved]").should("be.visible");
    cy.get("[data-test-current-team-save-as-new]").should("be.visible");
    headerFits("saved team");

    // his My teams list sits in the folded "Team Contribution & Active Buffs" on a phone: the name is readable there
    cy.get("[data-test-workspace-split-toggle]").filter(":visible").first().click();
    cy.get("[data-test-my-teams-name]").should("contain.text", "Healer").then(($name) => {
      expect($name[0]!.getBoundingClientRect().width, "the team's name has room").to.be.at.least(100);
    });
  });

  it("shows all three buttons of New team's \"save it first?\" question on a 360 px phone at 130 % text", () => {
    cy.viewport(360, 800);
    cy.visit("/", v3Phone(1.3));
    cy.selectWorkspaceCharacter("Carlotta");
    cy.get('[data-test-calculator-mobile-nav="team"]', { timeout: 30000 }).click({ force: true });
    cy.selectTeamBuffsSlotCharacter(1, "Shorekeeper");
    cy.get("[data-test-current-team-unsaved]").should("be.visible");
    cy.get("[data-test-current-team-new]").click();
    // a top-layer <dialog> reads as opacity 0 while it animates in Cypress's Electron: assert open, then geometry
    cy.get(".confirm-dialog").should("have.attr", "open");
    cy.get(".confirm-dialog .modal-box").then(($box) => {
      const box = $box[0]!.getBoundingClientRect();
      const buttons = [...$box[0]!.querySelectorAll(".modal-action > button")];
      expect(buttons.map((b) => b.textContent?.trim())).to.deep.equal(["Discard", "Cancel", "Save first"]);
      for (const b of buttons) {
        const r = b.getBoundingClientRect();
        expect(r.left, `${b.textContent?.trim()} starts inside the dialog`).to.be.at.least(box.left - 0.5);
        expect(r.right, `${b.textContent?.trim()} ends inside the dialog`).to.be.at.most(box.right + 0.5);
      }
    });
    cy.get(".confirm-dialog .modal-action").contains("button", "Cancel").click();
    cy.get("[data-test-current-team-unsaved]").should("be.visible");
  });
});
