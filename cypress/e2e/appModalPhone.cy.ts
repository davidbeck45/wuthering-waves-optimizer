// Wuthering Tools+: Ryan's dialogs on a phone since his #648 put every one of them on AppModal.vue (phone.css § 6 and
// § 42). Plus used to style them by their old markup (ids, a `.modal-box` with its own ✕); these check that plus's
// rules reach the new markup and no longer fight it. 412 and 360 px at 130 % text, as on David's phone.
const SIZES = [
  [412, 915],
  [360, 780],
] as const;

function phone(fontScale: number, classic: boolean) {
  return {
    onBeforeLoad(win: Window) {
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: classic };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
    onLoad(win: Window) {
      const style = win.document.createElement("style");
      style.textContent = `html { font-size: ${fontScale * 100}%; }`;
      win.document.head.appendChild(style);
    },
  };
}

const openImporter = (): void => {
  cy.visit("/inventory", phone(1.3, false));
  cy.contains("button", "Import echoes").click({ force: true });
  cy.get("dialog.app-modal[open] [data-test-phone-echo-batch]", { timeout: 30000 }).should("exist");
};

describe("Ryan's AppModal dialogs on a phone", () => {
  // phone.css § 6 made every phone modal a padded bottom sheet 2 rem short of the top; on his sheet it added 1 rem of
  // padding around his own title bar and body and pushed the ✕ 41 px down
  it("leaves his full-screen sheet full-screen", () => {
    for (const [width, height] of SIZES) {
      cy.viewport(width, height);
      openImporter();
      cy.get("dialog.app-modal[open] .app-modal__box").should(($box) => {
        const box = $box[0]!;
        const rect = box.getBoundingClientRect();
        expect(rect.top, `the sheet's top at ${width}`).to.be.closeTo(0, 1);
        // Cypress's Electron keeps a 15 px scrollbar: the screen is the root's client box
        const screen = box.ownerDocument.documentElement;
        expect(rect.height, `the sheet's height at ${width}`).to.be.closeTo(screen.clientHeight, 1);
        expect(rect.width, `the sheet's width at ${width}`).to.be.closeTo(screen.clientWidth, 1);
        expect(getComputedStyle(box).paddingTop, `the sheet's padding at ${width}`).to.equal("0px");
      });
    }
  });

  // § 42 a (was § 31 b, keyed on an id the importer lost): on a phone the screenshot batch comes before his
  // Discord-bot importer
  it("puts the phone-screenshot batch first in Import echoes", () => {
    for (const [width, height] of SIZES) {
      cy.viewport(width, height);
      openImporter();
      cy.get("dialog.app-modal[open] .app-modal__body").should(($body) => {
        const batch = $body[0]!.querySelector<HTMLElement>("[data-test-phone-echo-batch]")!;
        const others = [...$body[0]!.children].filter((el) => el !== batch && el.getClientRects().length);
        expect(others.length, "his importer is in the body too").to.be.greaterThan(0);
        for (const other of others) {
          expect(batch.getBoundingClientRect().top, `the batch above his importer at ${width}`).to.be.lessThan(other.getBoundingClientRect().top);
        }
      });
    }
  });

  // § 42 c: his title is `truncate`, and his ✕ is `btn-sm` (42 px at 130 %)
  it("shows the whole title and a 44 px close button", () => {
    for (const [width, height] of SIZES) {
      cy.viewport(width, height);
      openImporter();
      cy.get("dialog.app-modal[open] .app-modal__box h3").should(($h) => {
        expect($h[0]!.scrollWidth, `the title fits its line at ${width}`).to.be.at.most($h[0]!.clientWidth + 1);
        expect($h[0]!.scrollHeight, `the title is not cut at ${width}`).to.be.at.most($h[0]!.clientHeight + 1);
      });
      cy.get('dialog.app-modal[open] .app-modal__box button[aria-label="Close"]').should(($b) => {
        const rect = $b[0]!.getBoundingClientRect();
        expect(rect.width, `the ✕'s width at ${width}`).to.be.at.least(44);
        expect(rect.height, `the ✕'s height at ${width}`).to.be.at.least(44);
        expect(rect.right, `the ✕ on the screen at ${width}`).to.be.at.most(width);
      });
      cy.get('dialog.app-modal[open] .app-modal__box button[aria-label="Close"]').click();
      cy.get("dialog.app-modal[open]").should("not.exist");
    }
  });

  // § 42 b (was § 26, keyed on an id the guide lost): the classic rating guide's "Points for this character" table
  it("fits the rating guide's table on a 360 px screen", () => {
    // the classic Echoes screen's menu is reached on a computer; the dialog is then looked at on a phone's width
    cy.viewport(1440, 900);
    cy.visit("/", phone(1.3, true));
    cy.get('[data-test-calculator-nav="echoes"]', { timeout: 30000 }).filter(":visible").click();
    // a real click focuses the trigger and the focus scroll closes the menu (guideDrawer.cy.ts does the same)
    cy.get('[data-test="calculator-echoes-overflow-menu"]:visible').trigger("click");
    cy.contains("button", "Rating Guide").then(($button) => $button[0]!.click());
    cy.get("dialog.app-modal[open] .app-modal__body table.table").should("exist");
    cy.viewport(360, 780);
    cy.get("dialog.app-modal[open] .app-modal__body table.table").should(($t) => {
      const body = $t[0]!.closest(".app-modal__body")!;
      expect($t[0]!.getBoundingClientRect().right, "the table inside the guide").to.be.at.most(body.getBoundingClientRect().right + 1);
      expect(body.scrollWidth, "the guide does not scroll sideways").to.be.at.most(body.clientWidth + 1);
    });
  });

  // § 42 d: plus's Sequence breakpoints block above his preset cards in the Rotation presets dialog
  it("keeps the rotation presets' cards on the first screen under the Sequence breakpoints block", () => {
    cy.viewport(1440, 900);
    cy.visit("/", phone(1.3, true));
    cy.richSelect("[data-test-character-select]", "Aemeath", { search: "Aemeath" });
    cy.get('[data-test-calculator-nav="rotations"]').click();
    cy.get('[data-test="rotations-overflow-menu"]').click();
    cy.get('[data-test-rotations-action="presets"]').click();
    cy.get("[data-test-rotations-presets-modal]", { timeout: 30000 }).should("have.attr", "open");
    cy.get("[data-test-rotations-breakpoints]", { timeout: 30000 }).should("contain.text", "Sequence breakpoints");
    cy.viewport(360, 780);
    cy.get("[data-test-rotations-presets-modal] .app-modal__body").should(($body) => {
      const body = $body[0]!;
      const block = body.querySelector<HTMLElement>("[data-test-rotations-breakpoints]")!;
      const card = body.querySelector<HTMLElement>("[data-test-rotations-presets] .card")!;
      expect(block.getBoundingClientRect().height, "the breakpoints block's height").to.be.at.most(780 * 0.45);
      expect(card.getBoundingClientRect().top, "the first preset card inside the dialog's first screen").to.be.lessThan(body.getBoundingClientRect().bottom);
    });
  });
});
