// Wuthering Tools+ (batch 21, 2026-12-06, lane rankings): Riley's pages on every theme. Each test here was red before
// the fix it names (src/sim/skittle-theme.css, src/sim/rankings/RankingsCards.vue).
import { configOptimizer } from "./calculator/data/Cartethyia/data";

const THEMES = ["light", "dark", "synthwave", "pastel", "night", "nord", "dracula", "black", "gruvbox"];
const LIGHT = ["light", "pastel", "nord"];

function seed(theme: string, v3 = false) {
  return {
    onBeforeLoad(win: Window) {
      win.localStorage.setItem("character", configOptimizer.data.character);
      win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, theme, ...(v3 ? { useClassicUi: false } : {}) };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
  };
}

/** WCAG contrast of an element's text (or of `ink`, a rim drawn on it) on what is painted behind it: its own and its
 *  ancestors' backgrounds, and `over`, a sibling laid between the two. */
function contrastOf(win: Window, el: Element, { ink, over }: { ink?: string; over?: Element } = {}): number {
  const ctx = win.document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
  const rgba = (css: string): number[] => {
    ctx.clearRect(0, 0, 1, 1);
    ctx.fillStyle = "#000";
    ctx.fillStyle = css;
    ctx.fillRect(0, 0, 1, 1);
    const d = ctx.getImageData(0, 0, 1, 1).data;
    return [d[0]!, d[1]!, d[2]!, d[3]! / 255];
  };
  const layers: number[][] = over ? [rgba(win.getComputedStyle(over).backgroundColor)] : [];
  for (let e: Element | null = el; e; e = e.parentElement) {
    const c = rgba(win.getComputedStyle(e).backgroundColor);
    if (c[3]! > 0) layers.push(c);
    if (c[3]! >= 1) break;
  }
  let bg = [255, 255, 255];
  for (const c of layers.reverse()) bg = bg.map((v, i) => v * (1 - c[3]!) + c[i]! * c[3]!);
  const fg = rgba(ink ?? win.getComputedStyle(el).color);
  const text = bg.map((v, i) => v * (1 - fg[3]!) + fg[i]! * fg[3]!);
  const lum = (c: number[]): number => {
    const f = (v: number): number => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(c[0]!) + 0.7152 * f(c[1]!) + 0.0722 * f(c[2]!);
  };
  const [a, b] = [lum(text), lum(bg)].sort((x, y) => y - x);
  return (a! + 0.05) / (b! + 0.05);
}

/** Switch the theme in place (no reload) and wait out DaisyUI's 200 ms colour transitions. */
function theme(t: string) {
  cy.document().then((doc) => {
    doc.documentElement.setAttribute("data-theme", t);
    doc.documentElement.setAttribute("data-theme-style", LIGHT.includes(t) ? "light" : "dark");
  });
  cy.wait(400); // a transition to wait out, not proof: the assertions below read the settled colours
}

describe("Riley's pages follow the theme's colour scheme (rankings-04)", () => {
  it("Roster value on the light theme: his root is light, so an unticked box is not drawn as a dark square", () => {
    cy.viewport(1440, 900);
    cy.visit("/roster-value", seed("light"));
    cy.get(".wt-riley-pages #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".wt-riley-pages input[type=checkbox]").should("exist");
    cy.window().then((win) => {
      const root = win.document.querySelector(".wt-riley-pages")!;
      expect(win.getComputedStyle(root).colorScheme).to.eq("light");
      const box = win.document.querySelector(".wt-riley-pages input[type=checkbox]")!;
      expect(win.getComputedStyle(box).colorScheme).to.eq("light");
    });
  });
});

describe("The share of the top team reads at 4.5:1 on all nine themes (rankings-02)", () => {
  it("desktop: Riley's Compare column", () => {
    cy.viewport(1440, 900);
    cy.visit("/rankings#tc=r1m", seed("dark"));
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root .tgrid.hued .trow:not(.thead) .c.baseline.wt-pct", { timeout: 180000 }).should("have.length.greaterThan", 5);
    for (const t of THEMES) {
      theme(t);
      cy.window().then((win) => {
        const cells = [...win.document.querySelectorAll(".skittle-root .tgrid.hued .trow:not(.thead) .c.baseline.wt-pct")].slice(0, 30);
        for (const el of cells) expect(contrastOf(win, el), `${el.textContent} on ${t}`).to.be.at.least(4.5);
      });
    }
  });

  it("phone: the share chip on each card", () => {
    cy.viewport(412, 915);
    cy.visit("/rankings#tc=r1m", seed("dark", true));
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get("[data-test-rankings-card-share]", { timeout: 180000 }).should("have.length.greaterThan", 5);
    for (const t of THEMES) {
      theme(t);
      cy.window().then((win) => {
        const chips = [...win.document.querySelectorAll("[data-test-rankings-card-share]")].slice(0, 30);
        for (const el of chips) expect(contrastOf(win, el), `${el.textContent} on ${t}`).to.be.at.least(4.5);
      });
    }
  });
});

describe("A team's page reads on all nine themes (rankings-03)", () => {
  it("the rotation log's member names read at 4.5:1, and the donut has a name", () => {
    cy.viewport(1440, 900);
    cy.visit("/rankings#tc=r1m", seed("dark"));
    cy.get(".skittle-root #app .gotodetail[data-team]", { timeout: 180000 }).first().click();
    cy.get(".skittle-root .c.member", { timeout: 120000 }).should("have.length.greaterThan", 3);
    for (const t of THEMES) {
      theme(t);
      cy.window().then((win) => {
        const names = [...win.document.querySelectorAll(".skittle-root .c.member")].filter((el) => el.textContent?.trim()).slice(0, 20);
        for (const el of names) expect(contrastOf(win, el), `${el.textContent} on ${t}`).to.be.at.least(4.5);
      });
    }
    cy.get(".skittle-root svg.donut").should("have.attr", "aria-label").and("match", /^Share of the team's damage by slice: \d/);
    // batch 36: two slices of 1 % printed "11%" between them: a slice under 4 % keeps its colour, not its figure
    cy.get(".skittle-root svg.donut text.pc").should(($t) => {
      for (const t of $t) expect(getComputedStyle(t).display !== "none", `${t.textContent}: shown`).to.eq(parseInt(t.textContent!) >= 4);
    });
  });
});

describe("Riley's table headings read at 4.5:1 on all nine themes (rankings-09)", () => {
  it("desktop /rankings: every heading of the team table", () => {
    cy.viewport(1440, 900);
    cy.visit("/rankings#tc=r1m", seed("dark"));
    cy.get(".skittle-root .tgrid .trow.thead > .c", { timeout: 180000 }).should("have.length.greaterThan", 4);
    cy.get(".skittle-root .tgrid .trow:not(.thead):not(.tghost)", { timeout: 180000 }).should("have.length.greaterThan", 3);
    for (const t of THEMES) {
      theme(t);
      cy.window().then((win) => {
        const heads = [...win.document.querySelectorAll(".skittle-root .tgrid .trow.thead > .c")].filter((el) => el.textContent?.trim());
        for (const el of heads) expect(contrastOf(win, el), `${el.textContent} on ${t}`).to.be.at.least(4.5);
      });
    }
  });
});

describe("The chosen part of a switch is drawn on all nine themes (batch 30)", () => {
  it("the DPR / DPS pill has a rim at 3:1 on a dark theme, and its label reads at 4.5:1 on every theme", () => {
    cy.viewport(1440, 900);
    cy.visit("/rankings#tc=r1m", seed("dark"));
    cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root div.seg > .knob", { timeout: 60000 }).should("exist");
    for (const t of THEMES) {
      theme(t);
      cy.window().then((win) => {
        const strip = [...win.document.querySelectorAll<HTMLElement>(".skittle-root div.seg")].find((e) => e.offsetWidth > 0)!;
        const knob = strip.querySelector(":scope > .knob")!, on = strip.querySelector("button.on")!;
        expect(contrastOf(win, on, { over: knob }), `${on.textContent} on its pill, ${t}`).to.be.at.least(4.5);
        if (LIGHT.includes(t)) return;
        const rim = win.getComputedStyle(knob);
        expect(parseFloat(rim.borderTopWidth), `a rim on ${t}`).to.be.greaterThan(0);
        expect(contrastOf(win, strip, { ink: rim.borderTopColor }), `the pill's rim, ${t}`).to.be.at.least(3);
      });
    }
  });
});
