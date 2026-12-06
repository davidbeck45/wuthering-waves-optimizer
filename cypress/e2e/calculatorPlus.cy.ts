// Wuthering Tools+: what plus adds to Ryan's calculator (`/`) from outside his files: src/sim/ui/screens/calculator.css
// and the installs in src/sim/calculator/ (batch 21, the calculator lane). Phone checks run in the v3 UI at 130 % text,
// 412 and 360 px wide, as on David's phone.

const PHONES = [
  [412, 915],
  [360, 780],
] as const;

function v3(fontScale = 1, extra: Record<string, unknown> = {}) {
  return {
    onBeforeLoad(win: Window) {
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false, ...extra };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
    onLoad(win: Window) {
      if (fontScale === 1) return;
      const style = win.document.createElement("style");
      style.textContent = `html { font-size: ${fontScale * 100}%; }`;
      win.document.head.appendChild(style);
    },
  };
}

/** The calculator mounts its workspace twice after a visit: press again until what the press opens is there. */
function pressUntilOpen(button: string, opened: string): void {
  cy.get(button, { timeout: 30000 }).filter(":visible").first().click();
  let pressedAt = 0;
  cy.get("body", { timeout: 60000 }).should(($body) => {
    pressedAt ||= Date.now();
    const open = $body.find(opened).length;
    if (!open && Date.now() - pressedAt > 3000) {
      pressedAt = Date.now();
      ($body.find(button).filter(":visible")[0] as HTMLElement | undefined)?.click();
    }
    expect(open, `${opened} after pressing ${button}`).to.be.greaterThan(0);
  });
}

const PICKER_OPEN = "dialog.app-modal[open] [data-test-character-browse-select]";

describe("plus on Ryan's calculator", () => {
  // calc-03: the v3 character picker was one card per row below 640 px (65 cards, a 26,564 px list)
  it("shows two characters per row in the v3 character picker on a phone", () => {
    for (const [width, height] of PHONES) {
      cy.viewport(width, height);
      cy.visit("/", v3(1.3, { characterBrowserView: "grid" }));
      pressUntilOpen('[title="Choose a different character"]', PICKER_OPEN);
      cy.get(PICKER_OPEN).should(($buttons) => {
        expect($buttons.length, "characters listed").to.be.greaterThan(2);
        const first = $buttons[0]!.getBoundingClientRect();
        const second = $buttons[1]!.getBoundingClientRect();
        expect(second.top, `the second card shares the first card's row at ${width}`).to.be.closeTo(first.top, 2);
        expect(second.left, `the second card sits right of the first at ${width}`).to.be.greaterThan(first.right);
        const body = $buttons[0]!.closest(".app-modal__body") as HTMLElement;
        expect(body.scrollWidth, `no sideways scroll at ${width}`).to.be.at.most(body.clientWidth);
        // every card's content stays inside its card (the status and the Build Score badge)
        for (const card of Array.from(body.querySelectorAll<HTMLElement>(".character__item")).slice(0, 4)) {
          const box = card.getBoundingClientRect();
          for (const part of Array.from(card.querySelectorAll<HTMLElement>(".badge, .app-rich-select__trigger"))) {
            const r = part.getBoundingClientRect();
            expect(r.left, `inside the card at ${width}`).to.be.at.least(box.left - 0.5);
            expect(r.right, `inside the card at ${width}`).to.be.at.most(box.right + 0.5);
          }
        }
      });
    }
  });
});
