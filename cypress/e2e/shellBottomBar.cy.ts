// Wuthering Tools+ (batch 21, shell-06 / calc-16 / responsive-11; batch 36): on a phone Tools+ is an item of the bottom
// bar, lit on every plus page, and all six labels fit at 360 px / 130 % and at 412 px / 160 % text without being drawn
// smaller than the five were. v3 UI.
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

const ITEM = "[data-test-nav-bottom-bar] [data-test-nav-rankings]";

const labelsFit = (): void => {
  cy.get("[data-test-nav-bottom-bar] .nav-bottom-bar__item > .truncate").should("have.length", 6).each((el) => {
    const s = el[0] as HTMLElement;
    const win = s.ownerDocument.defaultView!;
    expect(s.scrollWidth, `"${s.textContent}" fits`).to.be.lte(s.clientWidth);
    expect(parseFloat(win.getComputedStyle(s).fontSize), `"${s.textContent}" as large as before`).to.be.gte(win.innerWidth * 0.031 - 0.1);
    const item = s.parentElement!.getBoundingClientRect();
    expect(item.width, `"${s.textContent}" has a finger's width`).to.be.gte(44);
    expect(item.height, `"${s.textContent}" has a finger's height`).to.be.gte(44);
  });
};

describe("the phone's bars", () => {
  it("labels fit at 360 px and 130 % text, and Tools+ is named and marked on a plus page", () => {
    cy.viewport(360, 780);
    cy.visit("/today", v3(1.3));
    cy.get("[data-test-nav-bottom-bar]", { timeout: 60000 }).should("be.visible");
    labelsFit();
    cy.get("[data-test-nav-plus-caption]:visible").should("have.text", "Tools+");
    cy.get(ITEM).should("have.class", "nav-bottom-bar__item--active").and("contain.text", "you are on Today");
    cy.get("[data-test-nav-bottom-bar] .nav-bottom-bar__item--active").should("have.length", 1);
  });

  it("labels fit at 412 px and 160 % text; Ryan's pages leave Tools+ unmarked", () => {
    cy.viewport(412, 915);
    cy.visit("/inventory", v3(1.6));
    cy.get("[data-test-nav-bottom-bar]", { timeout: 60000 }).should("be.visible");
    labelsFit();
    cy.get(ITEM).should("not.have.class", "nav-bottom-bar__item--active");
  });

  it("a press beside the sheet closes it and does nothing else", () => {
    cy.viewport(412, 915);
    cy.visit("/today", v3(1.3));
    cy.get(ITEM, { timeout: 60000 }).should("be.visible").click();
    cy.get("details.plus-nav--bottom").should("have.attr", "open");
    // the logo, a link to the calculator, lies under this point
    cy.get("[data-test-nav-logo]").then(($logo) => {
      const r = $logo[0].getBoundingClientRect();
      const at = $logo[0].ownerDocument.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)!;
      expect(at.hasAttribute("data-test-nav-plus-dim"), "the dim lies over the page and the header").to.eq(true);
      cy.wrap(at).click(r.left + r.width / 2, r.top + r.height / 2, { force: true }); // force: its middle is under the sheet
    });
    cy.get("details.plus-nav--bottom").should("not.have.attr", "open");
    cy.location("pathname").should("eq", "/today");
  });

  it("the sheet stands on the bar when the bar was tucked away the moment before", () => {
    cy.viewport(412, 915);
    cy.visit("/today", v3(1.3));
    cy.get(ITEM, { timeout: 60000 }).should("be.visible");
    cy.scrollTo(0, 900);
    cy.get("[data-test-nav-bottom-bar]").should("have.class", "nav-bottom-bar--tucked");
    // a keyboard: focus brings the bar up, Enter opens the sheet in the same breath
    cy.get(ITEM).then(($s) => {
      $s[0].focus();
      $s[0].click();
    });
    cy.get("[data-test-nav-plus-menu]:visible").should(($menu) => {
      const doc = $menu[0].ownerDocument;
      const m = $menu[0].getBoundingClientRect();
      const bar = doc.querySelector("[data-test-nav-bottom-bar]")!.getBoundingClientRect();
      expect(bar.bottom, "the bar is up").to.be.closeTo(915, 1);
      expect(m.bottom, "the sheet ends over the bar").to.be.lte(bar.top);
      expect(m.top, "and starts on the screen").to.be.gte(0);
    });
  });

  it("a message stands over the bottom bar, and comes down with the page's bar when the bottom bar is tucked away", () => {
    cy.viewport(412, 915);
    cy.visit("/today", v3(1.3));
    cy.get(ITEM, { timeout: 60000 }).should("be.visible");
    // a page's own bar (the live team line) is 60 px here, and a stack stands in the message layer
    cy.document().then((doc) => {
      doc.documentElement.style.setProperty("--plus-bar-h", "60px");
      const stack = doc.createElement("div");
      stack.className = "toast toast-top toast-end";
      stack.dataset.testProbe = "";
      doc.querySelector(".toast-layer")!.append(stack);
    });
    const gap = (name: string) => cy.get("[data-test-probe]").then(($t) => cy.wrap(parseFloat(getComputedStyle($t[0]!).bottom)).as(name));
    gap("up");
    cy.scrollTo(0, 900);
    cy.get("[data-test-nav-bottom-bar]").should("have.class", "nav-bottom-bar--tucked");
    gap("tucked");
    cy.get("@tucked").should("be.closeTo", 60 + 0.5 * 16 * 1.3, 1);
    cy.get("@up").should("be.greaterThan", 60 + 0.5 * 16 * 1.3 + 40);
  });

  it("Beta features at the sheet's foot opens Settings, Labs", () => {
    cy.viewport(360, 780);
    cy.visit("/today", v3(1.3));
    cy.get(ITEM, { timeout: 60000 }).should("be.visible").click();
    cy.get("[data-test-nav-plus-beta]:visible").should("contain.text", "Beta features").click();
    cy.location("pathname").should("eq", "/settings");
    cy.location("search").should("contain", "section=labs");
  });

  it("Beta features opens Labs again after another section of Settings was chosen", () => {
    cy.viewport(412, 915);
    cy.visit("/settings?section=labs", v3(1.3));
    cy.get("[data-test-nav-section-title]", { timeout: 60000 }).should("contain.text", "Labs");
    // Ryan's page changes its section and leaves the address
    cy.get("[data-test-nav-section-switcher]:visible").focus();
    cy.get(".nav-phone-header .dropdown-content button").contains("Backup").click();
    cy.get("[data-test-nav-section-title]").should("contain.text", "Backup");
    cy.get(ITEM).click();
    cy.get("[data-test-nav-plus-beta]:visible").click();
    cy.get("[data-test-nav-section-title]").should("contain.text", "Labs");
    cy.location("search").should("eq", "?section=labs");
  });

  it("steps aside for a scroll again after Tools+ was pressed a second time to close it, and after Back", () => {
    cy.viewport(412, 915);
    cy.visit("/today", v3(1.3));
    const bar = "[data-test-nav-bottom-bar]";
    const scrollAndCome = (): void => {
      cy.focused().should("have.attr", "data-test-nav-rankings"); // focus is handed back to the item
      cy.get("[data-wt-main]").first().trigger("pointerdown", 200, 200, { force: true }); // a finger on the page
      cy.scrollTo(0, 900);
      cy.get(bar).should("have.class", "nav-bottom-bar--tucked");
      cy.scrollTo(0, 0);
      cy.get(bar).should("not.have.class", "nav-bottom-bar--tucked");
    };
    cy.get(ITEM, { timeout: 60000 }).should("be.visible").click();
    cy.get("details.plus-nav--bottom").should("have.attr", "open");
    cy.get(ITEM).click();
    cy.get("details.plus-nav--bottom").should("not.have.attr", "open");
    scrollAndCome();
    cy.get(ITEM).click();
    cy.get("details.plus-nav--bottom").should("have.attr", "open");
    cy.go("back");
    cy.get("details.plus-nav--bottom").should("not.have.attr", "open");
    scrollAndCome();
  });

  it("the sheet closes when Tab leaves it: More does not open over it", () => {
    cy.viewport(900, 800);
    cy.visit("/today", v3(1));
    cy.get(ITEM, { timeout: 60000 }).should("be.visible").click();
    cy.get("[data-test-nav-plus-beta]:visible").focus();
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.focused().should("have.attr", "data-test-nav-bottom-more");
    cy.get("details.plus-nav--bottom").should("not.have.attr", "open");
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
