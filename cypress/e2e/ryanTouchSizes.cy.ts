// Wuthering Tools+ (batch 26, check-ryan): Ryan's new small controls are a finger's size on a 412 px phone at 130 %
// text, as § 33 makes a plus page's `btn-xs` (phone.css § 49): My teams' Apply / Delete / Buffs toggle on Team Buffs
// and the Teams page's Move left / Move right (#757, #761).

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

function atLeast40(selector: string, what: string) {
  cy.get(selector).filter(":visible").should("have.length.at.least", 1).each(($el) => {
    // offset sizes: DaisyUI's button-pop scales a new button from 0.95 for a quarter second
    const el = $el[0] as HTMLElement;
    expect(el.offsetHeight, `${what} height`).to.be.at.least(40);
    expect(el.offsetWidth, `${what} width`).to.be.at.least(24);
  });
}

describe("Ryan's new controls on a phone", () => {
  it("My teams' Apply, Delete and Buffs toggle are at least 40 px tall at 412 px and 130 % text", () => {
    cy.viewport(412, 915);
    cy.visit("/", v3Phone(1.3));
    cy.selectWorkspaceCharacter("Carlotta");
    cy.get('[data-test-calculator-mobile-nav="team"]', { timeout: 30000 }).click({ force: true });
    cy.selectTeamBuffsSlotCharacter(1, "Shorekeeper");
    cy.get("[data-test-current-team-save]").click();
    cy.get("[data-test-current-team-name-input]").clear();
    cy.get("[data-test-current-team-name-input]").type("Healer");
    cy.get("[data-test-current-team-name-confirm]").click();
    cy.get("[data-test-current-team-saved]").should("be.visible");
    // a second team, so the first row shows Apply (the current one shows "Current")
    cy.get("[data-test-current-team-save-as-new]").click();
    cy.get("[data-test-current-team-name-input]").clear();
    cy.get("[data-test-current-team-name-input]").type("Second");
    cy.get("[data-test-current-team-name-confirm]").click();
    cy.get("[data-test-workspace-split-toggle]").filter(":visible").first().click();
    cy.get("[data-test-my-teams-row]").should("have.length", 2);
    atLeast40("[data-test-my-teams-apply]", "Apply");
    atLeast40("[data-test-my-teams-delete]", "Delete");
    atLeast40("[data-test-my-teams-toggle]", "Buffs toggle");
    cy.document().then((doc) => expect(doc.documentElement.scrollWidth, "no sideways scroll").to.be.at.most(doc.documentElement.clientWidth));
  });

  it("the Teams page's Move left / Move right are at least 40 px square at 412 px and 130 % text", () => {
    cy.viewport(412, 915);
    cy.visit("/teams", v3Phone(1.3));
    cy.get("[data-test-team-rotations-new]", { timeout: 30000 }).click();
    cy.selectTeamRotationSlotCharacter(0, "Carlotta");
    cy.selectTeamRotationSlotCharacter(1, "Chixia");
    cy.get('[data-test-team-rotation-slot-move-right="0"]').then(($b) => {
      const el = $b[0] as HTMLElement;
      expect(el.offsetHeight, "Move right height").to.be.at.least(40);
      expect(el.offsetWidth, "Move right width").to.be.at.least(40);
    });
    cy.get('[data-test-team-rotation-slot-move-left="1"]').then(($b) => {
      const el = $b[0] as HTMLElement;
      expect(el.offsetHeight, "Move left height").to.be.at.least(40);
      expect(el.offsetWidth, "Move left width").to.be.at.least(40);
    });
    cy.document().then((doc) => expect(doc.documentElement.scrollWidth, "no sideways scroll").to.be.at.most(doc.documentElement.clientWidth));
  });
});
