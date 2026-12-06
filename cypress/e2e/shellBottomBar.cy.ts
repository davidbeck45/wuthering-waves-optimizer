// Wuthering Tools+ (batch 21, shell-06 / calc-16 / responsive-11): on a phone, the header's Tools+ trigger says
// "Tools+" under its icon and wears the bottom bar's current-place pill on a plus page, and every bottom bar label fits
// its fifth of the width at 360 px / 130 % and at 412 px / 160 % text. v3 UI.
function v3(scale: number) {
  return {
    onBeforeLoad(win: Window) {
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
    onLoad(win: Window) {
      const style = win.document.createElement("style");
      style.textContent = `html { font-size: ${scale * 100}% !important; }`;
      win.document.head.appendChild(style);
    },
  };
}

const labelsFit = (): void => {
  cy.get("[data-test-nav-bottom-bar] .nav-bottom-bar__item > .truncate").should("have.length", 5).each((el) => {
    const s = el[0] as HTMLElement;
    expect(s.scrollWidth, `"${s.textContent}" fits`).to.be.lte(s.clientWidth);
  });
};

describe("the phone's bars", () => {
  it("labels fit at 360 px and 130 % text, and Tools+ is named and marked on a plus page", () => {
    cy.viewport(360, 780);
    cy.visit("/today", v3(1.3));
    cy.get("[data-test-nav-bottom-bar]", { timeout: 60000 }).should("be.visible");
    labelsFit();
    cy.get("[data-test-nav-plus-caption]:visible").should("have.text", "Tools+");
    cy.get(".plus-nav--header > summary").should("have.class", "plus-nav__sum--on").and("contain.text", "you are on Today");
    cy.get(".plus-nav--header > summary").then((s) => {
      const r = s[0].getBoundingClientRect();
      expect(r.width).to.be.gte(44);
      expect(r.height).to.be.gte(44);
      const cap = s[0].querySelector<HTMLElement>("[data-test-nav-plus-caption]")!.getBoundingClientRect();
      expect(cap.left).to.be.gte(r.left - 0.5);
      expect(cap.right).to.be.lte(r.right + 0.5);
    });
  });

  it("labels fit at 412 px and 160 % text; Ryan's pages leave Tools+ unmarked", () => {
    cy.viewport(412, 915);
    cy.visit("/inventory", v3(1.6));
    cy.get("[data-test-nav-bottom-bar]", { timeout: 60000 }).should("be.visible");
    labelsFit();
    cy.get(".plus-nav--header > summary").should("not.have.class", "plus-nav__sum--on");
  });
});

describe("the bottom bar on a tablet", () => {
  it("keeps its items to a 36rem column in the middle at 900 px", () => {
    cy.viewport(900, 800);
    cy.visit("/today", {
      onBeforeLoad(win: Window) {
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.config = { ...settings.config, useClassicUi: false };
        win.localStorage.setItem("settings", JSON.stringify(settings));
      },
    });
    cy.get("[data-test-nav-bottom-bar]", { timeout: 60000 }).should("be.visible");
    cy.window().then((win) => {
      const rem = parseFloat(win.getComputedStyle(win.document.documentElement).fontSize);
      cy.get("[data-test-nav-bottom-bar] .nav-bottom-bar__item").then((items) => {
        const first = items[0].getBoundingClientRect();
        const last = items[items.length - 1].getBoundingClientRect();
        expect(last.right - first.left, "the items' span").to.be.lte(36 * rem + 1);
        const mid = (first.left + last.right) / 2;
        expect(Math.abs(mid - win.innerWidth / 2), "centred").to.be.lte(20);
      });
    });
  });
});
