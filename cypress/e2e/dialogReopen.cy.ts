// Wuthering Tools+: a window opened again in the moment it closes keeps its new opening (src/sim/shell/staleClose.ts).
// The browser reports a dialog's closing a moment late; before 2026-12-21 the page took that report for the new opening:
// Ryan's echo picker stood empty, and a second question answered itself with Cancel. Two specs lost a test each to it on
// a busy machine (echoAddPhone, teamRotations). Here the second press is made inside that moment, every time.
const v3 = {
  onBeforeLoad(win: Window) {
    const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
    settings.config = { ...settings.config, useClassicUi: false };
    win.localStorage.setItem("settings", JSON.stringify(settings));
  },
};

/** Press `close`, and press `open` again as soon as `dialog` is closed: in the same task, before the browser's report. */
async function closeAndOpenAgain(dialog: HTMLDialogElement, close: HTMLElement, open: HTMLElement): Promise<void> {
  close.click();
  for (let turn = 0; turn < 200 && dialog.open; turn++) await Promise.resolve();
  expect(dialog.open, "closed, its report still on the way").to.equal(false);
  open.click();
}

describe("a window closed and opened again at once", () => {
  it("the echo picker comes up with its echoes", () => {
    cy.viewport(412, 915);
    cy.visit("/inventory", v3);
    cy.contains("button", "Add echo").click();
    cy.get("[data-test-echo-edit-panel] [data-test-echo-edit-find]").click();
    cy.get("dialog.app-modal[open] [data-test-echo-picker-option]").should("have.length.at.least", 10);
    cy.window().then(async (win) => {
      const dialog = win.document.querySelector<HTMLDialogElement>("dialog.app-modal[open]")!;
      const find = win.document.querySelector<HTMLElement>("[data-test-echo-edit-panel] [data-test-echo-edit-find]")!;
      await closeAndOpenAgain(dialog, dialog.querySelector<HTMLElement>("button[aria-label='Close']")!, find);
    });
    // the late report has come by now: what stands after it is what stays
    cy.wait(300);
    cy.get("dialog.app-modal[open] [data-test-echo-picker-option]").should("have.length.at.least", 10);
  });

  it("a second question waits for its answer", () => {
    cy.visit("/settings?section=danger-zone", v3);
    cy.contains("button.btn-error", "Delete").as("ask").click();
    cy.get(".confirm-dialog[open] .modal-action").should("be.visible");
    cy.get("@ask").then(async ($ask) => {
      const dialog = $ask[0]!.ownerDocument.querySelector<HTMLDialogElement>(".confirm-dialog[open]")!;
      const cancel = [...dialog.querySelectorAll<HTMLElement>(".modal-action button")].find((b) => b.textContent?.trim() === "Cancel")!;
      await closeAndOpenAgain(dialog, cancel, $ask[0]!);
    });
    cy.wait(300);
    cy.get(".confirm-dialog[open] .modal-action").should("be.visible").contains("button", "Cancel").click();
    cy.get(".confirm-dialog[open]").should("not.exist");
  });
});
