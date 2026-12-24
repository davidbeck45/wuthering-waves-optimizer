// Wuthering Tools+: contrast, focus and keyboard (src/sim/a11y/, src/sim/README.md "Contrast, focus and keyboard";
// the 2026-11-02 a11y audit). Real key presses (cy.press) where the browser's own focus order is what is tested.
import { configOptimizer } from "./calculator/data/Cartethyia/data";
import * as wavescanFixture from "../../src/sim/wavescan/__fixtures__/newEchoes.json";

// Cypress's webpack build hands a JSON import over as the module namespace, without a default export
const wavescan = ((wavescanFixture as unknown as { default?: typeof wavescanFixture }).default ?? wavescanFixture) as typeof wavescanFixture;

const ENGINE = { timeout: 120000 };
const LAZY = { timeout: 30000 };

function seed(options: { fontScale?: number; theme?: string } = {}) {
  return {
    onBeforeLoad(win: Window) {
      win.sessionStorage.clear();
      win.localStorage.setItem("character", configOptimizer.data.character);
      win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false, ...(options.theme ? { theme: options.theme } : {}) };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
    onLoad(win: Window) {
      if (!options.fontScale) return;
      const style = win.document.createElement("style");
      style.textContent = `html { font-size: ${options.fontScale * 100}%; }`;
      win.document.head.appendChild(style);
    },
  };
}

type Rgba = [number, number, number, number];
const linear = (x: number): number => (x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
const lum = (c: Rgba): number => 0.2126 * linear(c[0]) + 0.7152 * linear(c[1]) + 0.0722 * linear(c[2]);
const over = (fg: Rgba, bg: Rgba): Rgba => {
  const a = fg[3];
  return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a), 1];
};

/** The WCAG ratio of an element's text against what is painted behind it: colours resolved through a canvas (so
 *  oklch and relative colours work), the element's and its ancestors' opacity applied, backgrounds composited up to
 *  the page. Works on a closed menu too: it reads computed styles, not pixels. */
function contrastOf(el: Element): number {
  const doc = el.ownerDocument;
  const win = doc.defaultView!;
  const canvas = doc.createElement("canvas");
  canvas.width = canvas.height = 1;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const rgba = (css: string): Rgba => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "#000";
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0]! / 255, d[1]! / 255, d[2]! / 255, d[3]! / 255];
  };
  let opacity = 1;
  const layers: Rgba[] = [];
  for (let node: Element | null = el; node; node = node.parentElement) {
    const cs = win.getComputedStyle(node);
    opacity *= parseFloat(cs.opacity || "1");
    const bg = rgba(cs.backgroundColor);
    if (bg[3] > 0) layers.push(bg);
  }
  let bg: Rgba = [1, 1, 1, 1];
  for (const layer of layers.reverse()) bg = over(layer, bg);
  const fg = rgba(win.getComputedStyle(el).color);
  const text = over([fg[0], fg[1], fg[2], fg[3] * opacity], bg);
  const a = lum(text), b = lum(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

const THEMES = [["dark", "dark"], ["light", "light"], ["black", "dark"], ["synthwave", "dark"], ["pastel", "light"], ["night", "dark"], ["nord", "light"], ["dracula", "dark"], ["gruvbox", "dark"]] as const;

function setTheme(theme: string, style: "light" | "dark"): void {
  cy.document().then((doc) => {
    doc.documentElement.setAttribute("data-theme", theme);
    doc.documentElement.setAttribute("data-theme-style", style);
  });
}

describe("contrast, focus and keyboard", () => {
  it("lets Tab leave Riley's search box on /rankings", () => {
    cy.viewport(1440, 900);
    cy.visit("/rankings", seed());
    cy.get(".skittle-root .tcside #optionSearch", ENGINE).should("be.visible").focus();
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.focused().should("not.have.id", "optionSearch");
    cy.focused().then(($el) => expect($el[0].closest(".tcside #optionSearch"), "focus left the search box").to.equal(null));
    // one title, on screen like every other Tools+ page's since batch 31 (a phone keeps it for a screen reader: the bar is one row there)
    cy.get("h1").should("have.length", 1).and("have.text", "Team rankings").and("not.have.class", "sr-only");
  });

  it("lets Tab leave Riley's search box with a resonator filter set (its bubble is hidden: the account bar shows the chip)", () => {
    // the link /account and /my-rankings write: his ring held the hidden bubble, so Tab "moved" to it and stayed put
    cy.viewport(1440, 900);
    cy.visit("/rankings#tc=s6r5&r=Cartethyia", seed());
    cy.get(".skittle-root .tcchips .rchip[data-resonator]", ENGINE).should("exist").and("not.be.visible");
    cy.get(".skittle-root .tcside #optionSearch", ENGINE).should("be.visible").focus();
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.focused().then(($el) => expect($el[0].closest(".tcside #optionSearch"), "focus left the search box").to.equal(null));
    cy.focused().should("be.visible");
  });

  it("reads Riley's team page at AA on light themes: weapon names in their hue, LOOP marks, action tags, the Energy Regen needed", () => {
    // his colours are tuned for his dark page: Lynae's Spectrum Blaster read 1.18 : 1 on white, LOOP n 1.36, MASH CANCEL 1.42
    cy.viewport(1440, 900);
    // a bare name: the page turns it into the build tag Riley's page uses at this Team Cost ("LynaeS6R5" since his
    // c37c7f4; "LynaeS6", which this test wrote until then, names no build any more and listed 0 teams)
    cy.visit("/rankings#tc=s6r5&r=Lynae", seed());
    cy.get(".skittle-root #app .gotodetail[data-team]", ENGINE).first().click();
    cy.get(".skittle-root .rtable .c[style*='--mem']", ENGINE).should("have.length.greaterThan", 2);
    cy.get(".skittle-root .loopbar .c.action", ENGINE).should("exist");
    cy.get(".skittle-root .ctag", ENGINE).should("exist");
    cy.get(".skittle-root .rtrow .erreq", ENGINE).should("exist");
    for (const [theme, style] of [["light", "light"], ["pastel", "light"], ["nord", "light"], ["dark", "dark"]] as const) {
      setTheme(theme, style);
      cy.document().then((doc) => {
        const weapons = Array.from(doc.querySelectorAll(".skittle-root .rtable .c[style*='--mem']")).filter((el) => (el.textContent ?? "").trim());
        const loops = Array.from(doc.querySelectorAll(".skittle-root .loopbar .c.action")).filter((el) => (el.textContent ?? "").trim()).slice(0, 3);
        const tags = Array.from(new Map(Array.from(doc.querySelectorAll(".skittle-root .ctag")).map((el) => [el.className, el])).values());
        const energy = Array.from(doc.querySelectorAll(".skittle-root .rtrow .erreq"));
        for (const el of [...weapons, ...loops, ...tags, ...energy]) {
          expect(contrastOf(el), `${theme}: ${el.className} "${(el.textContent ?? "").trim().slice(0, 24)}"`).to.be.at.least(4.5);
        }
      });
    }
  });

  it("keeps closed dialogs out of the Tab order, offers a skip link and marks the main landmark", () => {
    cy.viewport(1440, 900);
    cy.visit("/account", seed());
    cy.get("[data-test-account-source]", LAZY).should("exist");
    cy.document().then((doc) => {
      const closed = Array.from(doc.querySelectorAll("dialog.modal:not([open])"));
      expect(closed.length, "closed DaisyUI dialogs on the page").to.be.greaterThan(0);
      for (const d of closed) expect(doc.defaultView!.getComputedStyle(d).visibility, `${d.className}`).to.equal("hidden");
      expect(doc.body.firstElementChild?.matches(".wt-skip-link"), "skip link first in <body>").to.equal(true);
      expect(doc.querySelectorAll('[role="main"], main').length, "one main landmark").to.equal(1);
      expect(doc.documentElement.hasAttribute("data-wt-plus"), "plus scope on a plus page").to.equal(true);
      (doc.activeElement as HTMLElement | null)?.blur();
    });
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.focused().should("have.attr", "data-test-skip-link");
    cy.focused().then(($a) => expect($a[0].getBoundingClientRect().top, "visible once focused").to.be.at.least(0));
    cy.press(Cypress.Keyboard.Keys.ENTER);
    cy.focused().should("have.attr", "role", "main");
    // Ryan's pages keep his own look: no plus scope there
    cy.visit("/teams", seed());
    cy.get("html").should("not.have.attr", "data-wt-plus");
    // the router also serves a trailing slash and any letter case: the page is the same page
    cy.visit("/account/", seed());
    cy.get("[data-test-account-source]", LAZY).should("exist");
    cy.get("html").should("have.attr", "data-wt-plus");
    cy.visit("/Account", seed());
    cy.get("[data-test-account-source]", LAZY).should("exist");
    cy.get("html").should("have.attr", "data-wt-plus");
    cy.visit("/rankings/", seed());
    cy.get(".skittle-root main", ENGINE).should("exist");
    cy.document().then((doc) => expect(doc.querySelectorAll('[role="main"], main').length, "one main landmark on /rankings/").to.equal(1));
  });

  it("keeps ToA's unearned crest stars dim: the dim is the count, so the text floor stays off them", () => {
    cy.viewport(412, 915);
    // the season ships dated and a crest row needs a run: pin the clock inside Season 41, whose floors have their HP
    // (on the real clock this went red on 2026-11-09, the day that season ended)
    cy.clock(Date.UTC(2026, 9, 26, 12), ["Date"]);
    cy.visit("/endgame", seed());
    cy.get("[data-test-toa-crests]", ENGINE).should("have.length.greaterThan", 0);
    cy.document().then((doc) => {
      // which stars go unearned depends on the solve (this fixture earns them all), so this measures the class on a
      // real crest row; a11y.test.ts pins both templates to it
      const star = doc.createElement("span");
      star.className = "opacity-[.25]";
      star.textContent = "★";
      doc.querySelector("[data-test-toa-crests]")!.appendChild(star);
      const opacity = parseFloat(doc.defaultView!.getComputedStyle(star).opacity);
      star.remove();
      expect(opacity, "an unearned star next to an earned one at 1").to.be.below(0.4);
    });
  });

  // each Tools+ section heading carries a small icon in its section's tone (the second cue beside the words); in the
  // light theme the accent and info tones drew Teams' at 1.5 : 1 and Echoes and weapons' at 1.8 : 1 on their squares
  it("draws the Tools+ section marks at 3 : 1 on their squares in light, dark, Gruvbox dark, synthwave, nord and pastel", () => {
    cy.viewport(412, 915);
    cy.visit("/account", seed({ fontScale: 1.3 }));
    cy.get(".plus-nav__group-mark").should("have.length", 5);
    for (const [theme, style] of [["light", "light"], ["dark", "dark"], ["gruvbox", "dark"], ["synthwave", "dark"], ["nord", "light"], ["pastel", "light"]] as const) {
      setTheme(theme, style);
      cy.document().then((doc) => {
        for (const mark of Array.from(doc.querySelectorAll(".plus-nav__group-mark"))) {
          const section = mark.parentElement!.textContent!.trim();
          expect(contrastOf(mark), `${theme}: the ${section} mark`).to.be.at.least(3);
        }
      });
    }
  });

  it("reads plus muted text and the Tools+ menu at AA in dark, light, nord and pastel", () => {
    cy.viewport(412, 915);
    cy.visit("/account", seed({ fontScale: 1.3 }));
    cy.get("[data-test-account-card]", ENGINE).should("have.length.greaterThan", 0);
    const SELECTORS = [".cc__rank", ".cc__meta-text", ".acc-seg__n", ".plus-nav__group-head", ".plus-nav__eyebrow"];
    for (const [theme, style] of [["dark", "dark"], ["light", "light"], ["nord", "light"], ["pastel", "light"]] as const) {
      setTheme(theme, style);
      cy.document().then((doc) => {
        let measured = 0;
        for (const sel of SELECTORS) {
          for (const el of Array.from(doc.querySelectorAll(sel)).slice(0, 4)) {
            if (!(el.textContent ?? "").trim()) continue;
            measured++;
            expect(contrastOf(el), `${theme}: ${sel} "${(el.textContent ?? "").trim().slice(0, 24)}"`).to.be.at.least(4.5);
          }
        }
        expect(measured, `${theme}: muted labels measured`).to.be.at.least(6);
        // links and primary text on plus pages: pastel's own primary was 1.7 : 1
        for (const el of Array.from(doc.querySelectorAll(".content .link-primary, .content .text-primary")).slice(0, 6)) {
          if ((el.textContent ?? "").trim()) expect(contrastOf(el), `${theme}: primary text "${(el.textContent ?? "").trim().slice(0, 24)}"`).to.be.at.least(4.5);
        }
      });
    }
    // a box in the other theme (the share sheet's Light / Dark card) reads its own primary, not the page's
    for (const [page, card, style] of [["dark", "light", "dark"], ["light", "dark", "light"]] as const) {
      setTheme(page, style);
      cy.document().then((doc) => {
        const box = doc.createElement("div");
        box.setAttribute("data-theme", card);
        box.className = "bg-base-100 p-2";
        box.innerHTML = '<span class="text-primary">Team DPS</span>';
        doc.querySelector(".content")!.appendChild(box);
        expect(contrastOf(box.firstElementChild!), `${card} box on a ${page} page`).to.be.at.least(4.5);
        box.remove();
      });
    }
    // the outlined "Tools+" badge beside a page title (Echo Lab, Echo plan): 1.6 : 1 in pastel before the token
    for (const [theme, style] of [["pastel", "light"], ["nord", "light"], ["dark", "dark"]] as const) {
      setTheme(theme, style);
      cy.document().then((doc) => {
        const badge = doc.createElement("span");
        badge.className = "badge badge-primary badge-outline badge-sm";
        badge.textContent = "Tools+";
        doc.querySelector(".content")!.appendChild(badge);
        expect(contrastOf(badge), `${theme}: Tools+ badge`).to.be.at.least(4.5);
        badge.remove();
      });
    }
  });

  // Muted text under a second dim, and a colour-mix the build step does not rewrite: each read 2.8–4.3 : 1 somewhere
  it("reads the twice-dimmed counts and the light themes' gain colour at AA in every theme", () => {
    const measure = (selectors: string[]) => {
      cy.document().then((doc) => {
        const still = doc.createElement("style");
        still.textContent = "* { transition: none !important; }";
        doc.head.appendChild(still);
      });
      for (const [theme, style] of THEMES) {
        setTheme(theme, style);
        cy.document().then((doc) => {
          for (const sel of selectors) {
            const shown = Array.from(doc.querySelectorAll<HTMLElement>(sel)).filter((el) => (el.textContent ?? "").trim() && el.getClientRects().length);
            expect(shown.length, `${theme}: ${sel} on screen`).to.be.at.least(1);
            for (const el of shown.slice(0, 40)) expect(contrastOf(el), `${theme}: ${sel} "${(el.textContent ?? "").trim().slice(0, 24)}"`).to.be.at.least(4.5);
          }
        });
      }
    };
    cy.viewport(412, 915);
    cy.visit("/account", seed({ fontScale: 1.3 }));
    cy.get(".inv-chip__n", ENGINE).should("exist");
    cy.get(".acc-gain-up", ENGINE).should("exist");
    cy.get(".acc-refresh").should(($b) => expect($b[0].getBoundingClientRect().height, "the refresh button").to.be.at.least(39.5));
    measure([".inv-chip__n", ".acc-gain-up"]);
    cy.visit("/echo-plan", seed({ fontScale: 1.3 }));
    cy.get("article .ep-text-keep", ENGINE).should("exist"); // a card's "2 to lock": the KPI above has the class too
    measure([".ep-text-keep", ".ep-chip--keep", ".ep-chip--discard"]);
    cy.visit("/weapons", seed({ fontScale: 1.3 }));
    cy.get(".wv-pill", ENGINE).should("exist");
    measure([".wv-pill", ".wv-who__weapon"]);
    // the counts stand on the row of tabs, which a phone shows as one select
    cy.viewport(1440, 900);
    cy.visit("/echo-lab", seed());
    cy.get(".echo-lab .plus-seg__count", ENGINE).should("be.visible");
    measure([".echo-lab .plus-seg__count"]);
  });

  it("gives focus to the Ask panel and back to what opened it", () => {
    cy.viewport(1440, 900);
    cy.visit("/account", seed());
    // a click focuses the button the way a tap or Enter does (cy.press(ENTER) doesn't activate a <button> in Electron)
    cy.get("[data-test-ai-open]", LAZY).should("be.visible").click();
    cy.get("[data-test-ai-panel]", LAZY).should("be.visible");
    cy.focused().then(($el) => expect($el[0].closest("[data-test-ai-panel]"), "focus inside the panel").to.not.equal(null));
    cy.press(Cypress.Keyboard.Keys.ESC);
    cy.get("[data-test-ai-panel]").should("not.be.visible");
    cy.focused().should("have.attr", "data-test-ai-open");
    // a click on the page's text leaves focus on <body> (the main box has no standing tabindex), so Esc still closes it
    cy.get("[data-test-ai-open]").click();
    cy.get("[data-test-ai-panel]").should("be.visible");
    cy.get(".content h1").first().click();
    cy.document().then((doc) => expect(doc.activeElement, "focus after a click on page text").to.equal(doc.body));
    cy.press(Cypress.Keyboard.Keys.ESC);
    cy.get("[data-test-ai-panel]").should("not.be.visible");
    // on a phone the sheet is a modal dialog with its heading focused (no keyboard popping up over it)
    cy.viewport(412, 915);
    cy.get("[data-test-ai-open]").click();
    cy.get("[data-test-ai-panel]").should("have.attr", "role", "dialog").and("have.attr", "aria-modal", "true");
    cy.focused().should("have.attr", "data-test-ai-heading");
    cy.press(Cypress.Keyboard.Keys.ESC);
    cy.get("[data-test-ai-panel]").should("not.be.visible");
    cy.focused().should("have.attr", "data-test-ai-open");
  });

  it("moves focus into the play-along overlay, keeps the page behind it inert and gives focus back", () => {
    cy.viewport(1440, 900);
    cy.visit("/rotation#chars=Shorekeeper,Lynae,Iuno", seed());
    cy.get("[data-test-rotation-play-open]", ENGINE).should("be.visible").click();
    cy.get("[data-test-rotation-play]").should("be.visible");
    cy.focused().should("have.attr", "data-test-rotation-play");
    cy.get("#wt-app").should("have.attr", "inert");
    cy.get(".wt-skip-link").should("have.attr", "inert"); // it sits in <body>, outside #wt-app
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.focused().then(($el) => expect($el[0].closest("[data-test-rotation-play]"), "Tab stays in the overlay").to.not.equal(null));
    cy.press(Cypress.Keyboard.Keys.ESC);
    cy.get("[data-test-rotation-play]").should("not.exist");
    cy.get("#wt-app").should("not.have.attr", "inert");
    cy.get(".wt-skip-link").should("not.have.attr", "inert");
    cy.focused().should("have.attr", "data-test-rotation-play-open");
  });

  it("closes the palette from a phone's Cancel and gives focus back to the Tools+ menu", () => {
    cy.viewport(412, 915);
    cy.visit("/today", seed({ fontScale: 1.3 }));
    cy.get("[data-test-nav-rankings]:visible").first().click();
    cy.get("[data-test-nav-plus-search]:visible").first().click();
    cy.get("[data-test-palette-list]", LAZY).should("have.attr", "aria-label", "Results");
    cy.get("[data-test-palette-cancel]").should("be.visible").click();
    cy.get("[data-test-palette]").should("not.exist");
    cy.focused().should("have.attr", "data-test-nav-rankings");
    cy.get("[data-test-nav-plus-menu]").first().should("not.have.attr", "role");
  });

  it("gives /today's, /endgame's and /rotation's controls 40 px targets on a 412 px phone at 130 % text", () => {
    cy.viewport(412, 915);
    cy.visit("/today", seed({ fontScale: 1.3 }));
    cy.get("[data-test-today-check-toggle]", LAZY).should("have.length.greaterThan", 0);
    cy.document().then((doc) => {
      const groups = ["[data-test-today-check-toggle]", "[data-test-today-time-mode]", "[data-test-today-region], [data-test-today-region-pick]", ".td-ck__src", "[data-test-today-checklist-edit]"];
      for (const sel of groups) {
        const els = Array.from(doc.querySelectorAll(sel)).filter((el) => el.getClientRects().length);
        expect(els.length, `${sel} on the page`).to.be.greaterThan(0);
        for (const el of els) expect(el.getBoundingClientRect().height, `${sel} height`).to.be.at.least(39.5);
      }
    });
    // the region select (select-xs h-6) and the tabs on two fight pages
    cy.visit("/endgame", seed({ fontScale: 1.3 }));
    cy.get("[data-test-toa-region]", LAZY).should(($s) => expect($s[0].getBoundingClientRect().height, "ToA region select").to.be.at.least(39.5));
    cy.visit("/rotation#chars=Shorekeeper,Lynae,Iuno", seed({ fontScale: 1.3 }));
    cy.get("[data-test-rotation-tabs] [data-test-seg-option]", ENGINE).should("have.length.at.least", 2).each(($t) => {
      expect($t[0].getBoundingClientRect().height, "rotation tab").to.be.at.least(39.5);
    });
  });

  // It sits on Ryan's Settings page, where html[data-wt-plus] is off, so a11y.css's scope lists name it. Every line of
  // text, not a sample: the eyebrow, "Added N echoes." and the Phantom skin badge each failed on their own.
  it("reads all of WaveScan's card at AA in every theme", () => {
    const measureCard = () => {
      for (const [theme, style] of THEMES) {
        setTheme(theme, style);
        cy.get("[data-test-wavescan-new-only]").then(($card) => {
          const texts = [$card[0], ...Array.from($card[0].querySelectorAll<HTMLElement>("*"))].filter((el) => {
            const hasText = Array.from(el.childNodes).some((n) => n.nodeType === Node.TEXT_NODE && (n.textContent ?? "").trim());
            // a disabled control is exempt (WCAG 1.4.3), and "Nothing new to add" is said in the fold line too
            return hasText && el.offsetParent !== null && !el.closest("[disabled]");
          });
          expect(texts.length, `${theme}: lines measured`).to.be.at.least(40);
          for (const el of texts) expect(contrastOf(el), `${theme}: "${(el.textContent ?? "").trim().slice(0, 30)}"`).to.be.at.least(4.5);
        });
      }
    };
    cy.viewport(1440, 900);
    cy.visit("/settings?section=wavescan", {
      onBeforeLoad(win: Window) {
        win.localStorage.setItem("inventory", JSON.stringify(wavescan.inventory));
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.config = { ...settings.config, useClassicUi: false };
        win.localStorage.setItem("settings", JSON.stringify(settings));
      },
    });
    cy.get("html").should("not.have.attr", "data-wt-plus");
    cy.get("[data-test-wavescan-file-input]").selectFile(
      { contents: Cypress.Buffer.from(JSON.stringify(wavescan.scan)), fileName: "wavescan.json", mimeType: "application/json" },
      { force: true },
    );
    cy.get("[data-test-wavescan-new-only]", { timeout: 20000 }).should("be.visible");
    // .btn and .badge fade their colours for 200 ms: without this a theme change is measured halfway
    cy.document().then((doc) => {
      const still = doc.createElement("style");
      still.textContent = "* { transition: none !important; }";
      doc.head.appendChild(still);
    });
    for (const id of ["owned", "missing"]) cy.get(`[data-test-wavescan-new-only-list="${id}"] summary`).click();
    measureCard();
    setTheme("dark", "dark");
    cy.get("[data-test-wavescan-new-only-add]").click();
    cy.get(".confirm-dialog[open] .modal-action").contains("button", "Add 3 echoes").click();
    cy.get("[data-test-wavescan-new-only-done]").should("contain.text", "Added 3 echoes.");
    measureCard();
  });
});

// Batch 21, round 3 (sweep-themes): the team damage pop-up on /rankings (`.pop.dpr`, opened from a row's Avg damage, drawn
// on <body> by Riley's page) printed each member's name in the member's own colour on a light ground: Lynae (#eae477)
// and Tune Break (#c9d2de) read about 1.2 : 1 on the light theme. src/sim/skittle-theme.css now darkens those cells on light
// themes and lifts them on dark ones, as it does the same cells on the page.
describe("The team damage pop-up on Team rankings reads on all nine themes", () => {
  it("every member's name in the pop-up reads at 4.5:1", () => {
    cy.viewport(1440, 900);
    cy.visit("/rankings#tc=r1m", seed({ theme: "light" }));
    cy.get(".skittle-root", LAZY).should("exist");
    cy.document().then((doc) => {
      const still = doc.createElement("style");
      still.textContent = "* { transition: none !important; }";
      doc.head.appendChild(still);
      // a copy of what his page puts on <body> (panels.ts): opening the real one needs his hover-then-press, which
      // Cypress's click does not give; this reads the stylesheet alone
      doc.body.insertAdjacentHTML(
        "beforeend",
        '<div class="pop dpr" data-test-sweep style="position:fixed;top:0;left:0;background:var(--surface)"><div class="rtable dpr"><div class="rtrow">' +
          '<div class="c name" style="--mem:#eae477">Lynae</div></div><div class="rtrow"><div class="c name" style="--mem:#c9d2de">Tune Break</div></div>' +
          '<div class="rtrow"><div class="c name" style="--mem:#ea5d64">Lupa</div></div></div></div>',
      );
    });
    for (const [theme, style] of THEMES) {
      setTheme(theme, style);
      cy.get("[data-test-sweep] .rtrow .c.name").then(($names) => {
        for (const el of [...$names]) expect(contrastOf(el), `${theme}: "${(el.textContent ?? "").trim()}"`).to.be.at.least(4.5);
      });
    }
  });
});

// Batch 21, round 3 (sweep-themes): Riley writes a 4-star weapon's name in a fixed purple, inline (`color:#a45ee8`):
// 3.4 to 3.8 : 1 on his tinted rows, 2.9 in nord. src/sim/skittle-theme.css darkens it on light themes and lifts it on dark.
describe("A 4-star weapon's name on Team rankings reads on all nine themes", () => {
  it("every purple weapon name in the table reads at 4.5:1", () => {
    cy.viewport(1440, 900);
    cy.visit("/rankings", seed({ theme: "dark" }));
    cy.get(".skittle-root", LAZY).should("exist");
    cy.document().then((doc) => {
      const still = doc.createElement("style");
      still.textContent = "* { transition: none !important; }";
      doc.head.appendChild(still);
      // a copy of one of his rows (the test account's table need not hold a 4-star weapon): the stylesheet alone
      doc.querySelector(".skittle-root")!.insertAdjacentHTML(
        "afterbegin",
        '<div data-test-sweep class="tgrid hued"><div class="trow" style="--mem:#896fd6;background:color-mix(in srgb, #896fd6 12%, var(--bg))">' +
          '<div class="c option" data-kind="weapon" style="--mem:#896fd6;color:#a45ee8">Stringmaster R1</div></div></div>',
      );
    });
    for (const [theme, style] of THEMES) {
      setTheme(theme, style);
      cy.get('[data-test-sweep] .c.option[style*="#a45ee8" i]').then(($names) => {
        for (const el of [...$names]) expect(contrastOf(el), `${theme}: "${(el.textContent ?? "").trim()}"`).to.be.at.least(4.5);
      });
    }
  });
});

// Batch 21, round 3 (sweep-themes): three colour fixes measured on a synthetic copy of the element, so that each case
// reads the stylesheet alone (no engine, no account): the count chip beside a section title (its own tint over the
// page's muted floor: 4.16 to 4.45 : 1 in dark and gruvbox), Echo Lab's substat legend (the legend line's 80 % ink under
// "great"'s green wash, 4.32 : 1 in dark; "does nothing" 4.4 in nord) and the Tools+ badge on the Backups card in
// Ryan's Settings page (the raw primary outside the plus pages, 3.5 : 1 in nord).
describe("Small marks added tonight read on all nine themes", () => {
  const measure = (selector: string): void => {
    for (const [theme, style] of THEMES) {
      setTheme(theme, style);
      cy.get(selector).then(($els) => {
        for (const el of [...$els]) expect(contrastOf(el), `${theme}: ${selector} "${(el.textContent ?? "").trim()}"`).to.be.at.least(4.5);
      });
    }
  };
  const still = (): void => {
    cy.document().then((doc) => {
      const s = doc.createElement("style");
      s.textContent = "* { transition: none !important; }";
      doc.head.appendChild(s);
    });
  };

  // each page's own stylesheet loads with its view, so the copy goes into the page that styles it
  for (const [path, html] of [
    ["/account", '<div data-test-sweep class="acc"><h2>Characters <span class="acc-count">24</span></h2></div>'],
    ["/build-team", '<div data-test-sweep><h2>Pick a team <span class="bt-count">3</span></h2></div>'],
  ] as const) {
    it(`the count chip beside a section title on ${path}`, () => {
      cy.viewport(1440, 900);
      cy.visit(path, seed({ theme: "dark" }));
      cy.get(".plus-h1", LAZY).should("be.visible");
      still();
      cy.get("body").then(($body) => $body[0]!.insertAdjacentHTML("afterbegin", html));
      measure("[data-test-sweep] :is(.acc-count, .bt-count)");
    });
  }

  it("Echo Lab's substat legend: great, good, weak and does nothing", () => {
    cy.viewport(412, 915);
    cy.visit("/echo-lab", seed({ theme: "dark", fontScale: 1.3 }));
    cy.get("[data-test-echo-lab]", LAZY).should("exist");
    still();
    cy.get("[data-test-echo-lab]").then(($lab) => {
      $lab[0]!.insertAdjacentHTML(
        "afterbegin",
        '<p data-test-sweep class="flex flex-wrap items-center gap-x-1.5 gap-y-1 px-1 text-xs text-base-content/80">' +
          '<span class="el-line el-line--great">great</span><span class="el-line el-line--good">good</span>' +
          '<span class="el-line el-line--weak">weak</span><span class="el-line el-line--dead">does nothing</span></p>',
      );
    });
    measure("[data-test-sweep] .el-line");
  });

  it("a count inside a filled primary button (Echo plan's selected filter)", () => {
    cy.viewport(1440, 900);
    cy.visit("/whats-new", seed({ theme: "light" }));
    cy.get("html", LAZY).should("have.attr", "data-wt-plus");
    still();
    cy.get("body").then(($body) => {
      $body[0]!.insertAdjacentHTML(
        "afterbegin",
        '<div data-test-sweep><button type="button" class="btn join-item btn-sm btn-primary"><span>To do</span><span class="font-mono text-xs tabular-nums opacity-70 sm:ml-1">37</span></button></div>',
      );
    });
    measure("[data-test-sweep] .btn span");
  });

  it("a kit page's sequence step that changes the build (its warning wash under the step's own S1)", () => {
    cy.viewport(1440, 900);
    cy.visit("/kit/aemeath", seed({ theme: "dark" }));
    cy.get("[data-test-kit-head]", LAZY).should("be.visible");
    still();
    cy.get("body").then(($body) => {
      $body[0]!.insertAdjacentHTML(
        "afterbegin",
        '<div data-test-sweep class="kit-strip__steps"><button type="button" class="kit-strip__step kit-strip__step--change"><span class="kit-strip__level">S1</span></button></div>',
      );
    });
    measure("[data-test-sweep] .kit-strip__level");
  });

  it("a kit page's element-tinted head: the element · weapon · tier line", () => {
    cy.viewport(1440, 900);
    cy.visit("/kit/aemeath", seed({ theme: "dark" }));
    cy.get("[data-test-kit-head] .kit-muted", LAZY).should("be.visible");
    still();
    measure("[data-test-kit-head] .kit-muted");
  });

  it("a plus search box's placeholder (Search what's new)", () => {
    cy.viewport(1440, 900);
    cy.visit("/whats-new", seed({ theme: "light" }));
    cy.get("[data-test-whats-new-search]", LAZY).should("be.visible");
    still();
    // the placeholder's colour on the field's own ground, copied onto a probe the measure can read
    cy.get("[data-test-whats-new-search]").first().then(($input) => {
      const input = $input[0]!;
      const probe = input.ownerDocument.createElement("span");
      probe.setAttribute("data-test-sweep", "");
      probe.textContent = input.getAttribute("placeholder");
      input.parentElement!.appendChild(probe);
    });
    for (const [theme, style] of THEMES) {
      setTheme(theme, style);
      cy.get("[data-test-whats-new-search]").first().then(($input) => {
        const input = $input[0]!;
        const win = input.ownerDocument.defaultView!;
        const probe = input.ownerDocument.querySelector<HTMLElement>("[data-test-sweep]")!;
        probe.style.color = win.getComputedStyle(input, "::placeholder").color;
        probe.style.backgroundColor = win.getComputedStyle(input).backgroundColor;
        expect(contrastOf(probe), `${theme}: "${input.getAttribute("placeholder")}"`).to.be.at.least(4.5);
      });
    }
  });

  it("/account's character drawer: its counts, meta line and notes under the element wash", () => {
    cy.viewport(1440, 900);
    cy.visit("/account", seed({ theme: "dark" }));
    // Electron reports an animating top-layer <dialog> at opacity 0: no animations, and the drawer settled before measuring
    cy.document().then((doc) => {
      const s = doc.createElement("style");
      s.textContent = "* { animation: none !important; transition: none !important; }";
      doc.head.appendChild(s);
    });
    cy.get("[data-test-account-card]", LAZY).first().click();
    cy.get("[data-test-account-drawer][open] .dr__inner", LAZY).should("exist");
    cy.get("[data-test-account-drawer][open]").should(($d) => expect(getComputedStyle($d[0]!).opacity).to.equal("1"));
    measure("[data-test-account-drawer][open] :is(.dr__count, .dr__meta, .dr__note)");
  });

  it("the Tools+ badge on the Backups card in Settings", () => {
    cy.viewport(1440, 900);
    cy.visit("/settings", seed({ theme: "nord" }));
    cy.get("html").should("not.have.attr", "data-wt-plus");
    still();
    cy.get("body").then(($body) => {
      $body[0]!.insertAdjacentHTML(
        "afterbegin",
        '<section data-test-backup-status data-test-sweep class="bg-base-100 p-4"><h2>Backups <span class="badge badge-primary badge-outline badge-sm font-semibold">Tools+</span></h2></section>',
      );
    });
    measure("[data-test-sweep] .badge");
  });
});

// Batch 21, round 3 (sweep-themes): a team page's resource figures (Concerto, Forte, Energy, Off-tune) are written in their
// bar's own hue: the light themes' 45 % mix with black left Concerto's white bar at #737373 (4.12 : 1 light, 3.81 nord, on
// 128 figures of one team), a dark kit's bar read 4.29 : 1 in dark and a negative figure in his fixed red 3.13 to 3.4 : 1.
describe("A team page's resource figures on Team rankings read on all nine themes", () => {
  it("a white bar's figure, a dark kit's figure and a negative one read at 4.5:1", () => {
    cy.viewport(1440, 900);
    cy.visit("/rankings", seed({ theme: "light" }));
    cy.get(".skittle-root", LAZY).should("exist");
    cy.document().then((doc) => {
      const still = doc.createElement("style");
      still.textContent = "* { transition: none !important; }";
      doc.head.appendChild(still);
      // a copy of his bar cells (detail.ts barHtml) on a tinted row: the stylesheet alone
      const bar = (hue: string, text: string, negative = false): string =>
        `<span class="rbars"><span class="rbar" style="--bar:${hue};--fill:0.07;background:color-mix(in srgb, ${hue} 9%, transparent)">` +
        `<span class="rtext${negative ? " negative" : ""}"><span class="has">${text}</span></span></span></span>`;
      doc.querySelector(".skittle-root")!.insertAdjacentHTML(
        "afterbegin",
        `<div data-test-sweep class="rtable"><label class="r" style="background:var(--surface)">${bar("#ffffff", "7.40")}${bar("#ea5d64", "0")}${bar("#e5484d", "-4.22", true)}</label></div>`,
      );
    });
    for (const [theme, style] of THEMES) {
      setTheme(theme, style);
      cy.get("[data-test-sweep] .rtext .has").then(($figures) => {
        for (const el of [...$figures]) expect(contrastOf(el), `${theme}: "${(el.textContent ?? "").trim()}"`).to.be.at.least(4.5);
      });
    }
  });
});

// Batch 21, mop-colour: what the theme sweep measured in other agents' files. Where the test account does not reach the
// real element, a copy goes into the component that styles it, carrying that component's scoped-style attribute.
describe("The sweep's last colour misses read on all nine themes", () => {
  const measureAll = (selector: string): void => {
    for (const [theme, style] of THEMES) {
      setTheme(theme, style);
      cy.get(selector).then(($els) => {
        for (const el of [...$els]) expect(contrastOf(el), `${theme}: ${selector} "${(el.textContent ?? "").trim()}"`).to.be.at.least(4.5);
      });
    }
  };
  const noMotion = (): void => {
    cy.document().then((doc) => {
      const s = doc.createElement("style");
      s.textContent = "* { animation: none !important; transition: none !important; }";
      doc.head.appendChild(s);
    });
  };
  /** Puts `html` inside the element `host` finds, with the scoped-style attribute(s) the host carries on every new element. */
  const copyInto = (host: string, html: string): void => {
    cy.get(host).first().then(($host) => {
      const el = $host[0]!;
      const scope = [...el.attributes].filter((a) => a.name.startsWith("data-v-")).map((a) => a.name);
      const box = el.ownerDocument.createElement("div");
      box.innerHTML = html;
      for (const node of box.querySelectorAll("*")) for (const name of scope) node.setAttribute(name, "");
      el.prepend(...box.childNodes);
    });
  };

  it("a warning note inside /account's character drawer (cost to max, what each level is worth), over the element wash", () => {
    cy.viewport(1440, 900);
    cy.visit("/account", seed({ theme: "dark" }));
    noMotion();
    cy.get("[data-test-account-card]", LAZY).first().click();
    cy.get("[data-test-account-drawer][open] [data-test-cost-to-max]", LAZY).should("exist");
    cy.get("[data-test-account-drawer][open] [data-test-levels-worth]", LAZY).should("exist");
    cy.get("[data-test-account-drawer][open]").should(($d) => expect(getComputedStyle($d[0]!).opacity).to.equal("1"));
    copyInto("[data-test-account-drawer][open] [data-test-cost-to-max]", '<p data-test-sweep class="mat__note mat__note--warn">Assumed level 1: set the level first.</p>');
    copyInto("[data-test-account-drawer][open] [data-test-levels-worth]", '<p data-test-sweep class="lw__note lw__note--warn">Assumed level 1: set the level first.</p>');
    // the measure reads background colours, not gradients: the wash's top (16 % of the element colour) as a flat colour
    // on .dr__inner, for each element (names.ts ELEMENT_COLORS). Before: Fusion 4.23 : 1 in dark (David's card, as the
    // sweep measured it), Glacio 4.16, Aero 3.92, Electro 4.37, Spectro 3.73, Havoc 4.49
    for (const hex of ["#f0744e", "#41aefb", "#2fd99a", "#b46bff", "#e9cf3f", "#e649a6"]) {
      cy.get("[data-test-account-drawer][open] .dr__inner").then(($inner) => {
        $inner[0]!.style.background = `color-mix(in oklab, ${hex} 16%, transparent)`;
      });
      measureAll("[data-test-account-drawer][open] [data-test-sweep]");
    }
  });

  it("/weapons' gain figure (+5.6%) in the success hue", () => {
    cy.viewport(1440, 900);
    cy.visit("/weapons", seed({ theme: "nord" }));
    cy.get("[data-test-weapons]", LAZY).should("exist");
    noMotion();
    copyInto("[data-test-weapons]", '<span data-test-sweep class="wv-up">+5.6%</span>');
    // WeaponValueView's copy of the rule (before: 4.33 : 1 in nord); WeaponValueBar carries the same declaration, and its
    // rows need a full ranking the test account does not have
    measureAll("[data-test-weapons] > [data-test-sweep]");
  });

  it("/today's timeline bar labels on every kind's wash", () => {
    cy.viewport(1440, 900);
    cy.visit("/today", seed({ theme: "dark" }));
    cy.get("[data-test-today-timeline]", LAZY).should("be.visible");
    noMotion();
    // one bar per kind (today.css .td-kind--*), as TodayTimeline draws them; before, in dark: 3.49 on the warning bar
    // ("starts in 22h 49m"), 3.68 and 3.74 on the info bar, 4.22 ("resets in")
    const kinds = ["combat", "exploration", "login", "web", "leisure", "double-drop", "other", "cycle", "banner"];
    copyInto(
      "[data-test-today-timeline]",
      kinds
        .map((k) => `<div data-test-sweep class="td-tl__track" style="position:relative"><span class="td-tl__bar td-kind--${k}" style="left:0;width:60%"><span class="td-tl__bar-text">starts in 22h 49m</span></span></div>`)
        .join(""),
    );
    measureAll("[data-test-today-timeline] [data-test-sweep] .td-tl__bar-text");
  });

  it("/my-rankings' \"Reads too high\" pill on its warning wash", () => {
    cy.viewport(1440, 900);
    cy.visit("/my-rankings", seed({ theme: "dark" }));
    cy.get("[data-test-my-rankings-characters]", ENGINE).should("exist");
    noMotion();
    // before: 3.56 : 1 in dark (full ink on a 30 % warning mix)
    copyInto("[data-test-my-rankings-characters] th", '<span data-test-sweep class="plus-tag plus-tag--warn mr-pill mr-pill--warn">Reads too high</span>');
    measureAll("[data-test-my-rankings-characters] [data-test-sweep]");
  });

  it("/account's character cards: the grade's percentage, the S/R pills, a maxed S6 R5 and the energy tag", () => {
    cy.viewport(1440, 900);
    cy.visit("/account", seed({ theme: "dark" }));
    cy.get("[data-test-account-card]", LAZY).should("exist");
    noMotion();
    // before: the percentage 3.89 on blue, 3.97 on purple, 4.11 on green (every theme); .cc-pill 4.29 to 4.43 in dark;
    // a maxed "S6 R5" 3.75 to 4.24 in gruvbox
    const grades = ["green", "blue", "purple", "gold", "red"]
      .map((c) => `<span class="cc__grade cc__grade--${c}">A<span data-test-sweep class="cc__grade-pct">34%</span></span>`)
      .join("");
    copyInto(
      "[data-test-account-card]",
      `<div data-test-sweep-wash class="cc__mid">${grades}<span data-test-sweep class="cc-pill">S2</span><span class="cc__up"><span data-test-sweep-max class="cc__up--max">S6 R5</span></span></div>`,
    );
    // the measure reads background colours, not gradients: the card's element wash at its top (13 %) as a flat colour
    // under the copy, for each element (names.ts ELEMENT_COLORS)
    for (const hex of ["#f0744e", "#41aefb", "#2fd99a", "#b46bff", "#e9cf3f", "#e649a6"]) {
      cy.get("[data-test-sweep-wash]").then(($wash) => {
        $wash[0]!.style.background = `color-mix(in oklab, ${hex} 13%, transparent)`;
      });
      measureAll("[data-test-account-card] [data-test-sweep]");
      // the S6 R5 gold in gruvbox, the theme the sweep measured it on; at the wash's very top Spectro reads 4.36 in
      // dracula and Havoc 4.46 in light (open: on David's cards the page measures clean there)
      setTheme("gruvbox", "dark");
      cy.get("[data-test-sweep-max]").then(($max) => expect(contrastOf($max[0]!), `gruvbox ${hex}: "S6 R5"`).to.be.at.least(4.5));
    }
  });

  it("/account's energy tag on the upgrades list", () => {
    cy.viewport(1440, 900);
    cy.visit("/account", seed({ theme: "dark" }));
    cy.get("[data-test-account-own]", ENGINE).should("exist");
    noMotion();
    // before: 4.16 : 1 in dark
    copyInto("[data-test-account-own]", '<span data-test-sweep class="own-tag own-tag--energy">Energy</span>');
    measureAll("[data-test-account-own] > [data-test-sweep]");
  });
});
