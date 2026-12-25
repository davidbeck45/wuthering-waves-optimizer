// Wuthering Tools+ (batch 21, a11y-01): on a phone the Ask sheet is a real modal (src/sim/a11y/modalSheet.ts in
// AssistantPanel.vue): focus starts in it, the page under it is inert, Escape closes it from anywhere and a tap on the
// dimmed page still closes it. No question is sent. 412 px at 130 % text, v3 UI, a stub key.
function v3() {
  return {
    onBeforeLoad(win: Window) {
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
      win.localStorage.setItem("wtplus:ai:key", "sk-test");
    },
    onLoad(win: Window) {
      const style = win.document.createElement("style");
      style.textContent = "html { font-size: 130% !important; }";
      win.document.head.appendChild(style);
    },
  };
}

describe("the Ask sheet on a phone", () => {
  it("is modal: focus inside, the page inert, Escape and the backdrop close it, the page comes back", () => {
    cy.viewport(412, 915);
    cy.visit("/today", v3());
    cy.get("[data-test-ai-open]", { timeout: 60000 }).should("be.visible").click();
    cy.get("[data-test-ai-panel]", { timeout: 30000 }).should("be.visible");
    cy.focused().should((el) => expect(el[0].closest("[data-test-ai-panel]"), "focus is in the sheet").to.not.eq(null));
    cy.get("[data-test-nav-bottom-bar]").should((bar) => expect(bar[0].closest("[inert]"), "the page is inert").to.not.eq(null));
    cy.get("[data-test-ai-panel]").should((p) => expect(p[0].closest("[inert]")).to.eq(null));
    cy.get("[data-test-ai-backdrop]").should((b) => expect(b[0].closest("[inert]"), "the backdrop still takes a tap").to.eq(null));

    cy.document().trigger("keydown", { key: "Escape" });
    cy.get("[data-test-ai-panel]").should("not.be.visible");
    cy.get("[data-test-nav-bottom-bar]").should((bar) => expect(bar[0].closest("[inert]")).to.eq(null));

    cy.get("[data-test-ai-open]").should("be.visible").click();
    cy.get("[data-test-ai-panel]").should("be.visible");
    cy.get("[data-test-ai-backdrop]").click(20, 20, { force: true });
    cy.get("[data-test-ai-panel]").should("not.be.visible");
    cy.get("[data-test-nav-bottom-bar]").should((bar) => expect(bar[0].closest("[inert]")).to.eq(null));
  });

  it("its settings still answer after the phone was turned and turned back", () => {
    cy.viewport(412, 915);
    cy.visit("/today", v3());
    cy.get("[data-test-ai-open]", { timeout: 60000 }).should("be.visible").click();
    cy.get("[data-test-ai-settings]", { timeout: 30000 }).should("be.visible").click();
    cy.get("[data-test-ai-settings-dialog]", { timeout: 30000 }).should("have.attr", "open");
    cy.viewport(915, 412); // Ask is a side panel now
    cy.get("[inert]").should("not.exist");
    cy.viewport(412, 915); // and a sheet again, under its settings
    cy.get("[data-test-nav-bottom-bar]").should((bar) => expect(bar[0].closest("[inert]"), "the page is inert").to.not.eq(null));
    cy.get("[data-test-ai-settings-dialog]").should((d) => expect(d[0].closest("[inert]"), "the settings are not").to.eq(null));
    cy.get("[data-test-ai-settings-close]").click();
    cy.get("[data-test-ai-settings-dialog]").should("not.exist"); // closed, it leaves the page
    cy.get("[data-test-ai-close]").click();
    cy.get("[data-test-ai-panel]").should("not.be.visible");
  });

  it("is not modal beside the page on a desktop", () => {
    cy.viewport(1440, 900);
    cy.visit("/today", v3());
    cy.get("[data-test-ai-open]:visible", { timeout: 60000 }).first().click();
    cy.get("[data-test-ai-panel]", { timeout: 30000 }).should("be.visible");
    cy.get("[inert]").should("not.exist");
  });
});
