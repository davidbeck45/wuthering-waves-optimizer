// Wuthering Tools+ (batch 21, shell-05): on a phone, toasts show the newest two, above the bottom bar, clear of the
// header (src/sim/ui/screens/shell.css). Three sticky toasts are raised through the app's own useToast module (the dev
// server serves one copy of it, so the import is the instance the app uses). 360 px at 130 % text, v3 UI.
function v3() {
  return {
    onBeforeLoad(win: Window) {
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
    onLoad(win: Window) {
      const style = win.document.createElement("style");
      style.textContent = "html { font-size: 130% !important; }";
      win.document.head.appendChild(style);
    },
  };
}

describe("toasts on a phone", () => {
  it("shows the newest two, above the bottom bar and clear of the header", () => {
    cy.viewport(360, 780);
    cy.visit("/today", v3());
    cy.get("[data-test-nav-bottom-bar]", { timeout: 60000 }).should("be.visible");
    cy.window().then(async (win) => {
      const mod = await (win as unknown as { eval: (s: string) => Promise<{ useToast: () => { showToast: (m: string, v?: string, d?: number) => void } }> }).eval('import("/src/composables/useToast.ts")');
      const { showToast } = mod.useToast();
      showToast("First toast", "info", 0);
      showToast("Second toast, a little longer so that it wraps onto a second line at this width", "success", 0);
      showToast("Third toast", "error", 0);
    });
    cy.get(".toast .alert").should("have.length", 3);
    cy.get(".toast .alert:visible").should("have.length", 2).first().should("contain.text", "Second toast");
    cy.get(".toast .alert:visible").last().should("contain.text", "Third toast");
    cy.get("[data-test-nav-bottom-bar]").then((bar) => {
      const barTop = bar[0].getBoundingClientRect().top;
      const header = Cypress.$(".nav-phone-header:visible")[0]?.getBoundingClientRect().bottom ?? 0;
      cy.get(".toast .alert:visible").each((a) => {
        const r = a[0].getBoundingClientRect();
        expect(r.bottom, "above the bottom bar").to.be.lte(barTop);
        expect(r.top, "below the header").to.be.gte(header);
      });
    });
  });
});
