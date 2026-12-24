// Wuthering Tools+ — /matrix's card of the running phase, from the game's data (src/sim/matrix/matrixPhase.ts,
// useMatrixPhase.ts, MatrixPhaseCard.vue). The feed answers from real answers cut down (the phase list and phase 9,
// "S2 Phase 4"); the released game version comes from Kuro's news cache as /today writes it (3.8, released
// 2026-11-12), or with no cache from the build's own stated version ends (rules.json versionEnds). The clock is pinned to 2026-12-07 12:00 UTC (America server, UTC−5: 07:00 that day). The account is the
// fixture account plus six armed resonators (as matrixPlan.cy.ts), which does not own Lucilla, this phase's agent.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

const PREFS = "wtplus:matrix:prefs";
const SOLVE = { timeout: 120000 };
const NOW = Date.UTC(2026, 11, 7, 12);
const LIST = "https://api-v2.encore.moe/api/en/dpmatrix";
const PHASE = "https://api-v2.encore.moe/api/en/dpmatrix/9";
const RELEASES = { "3.5": "2026-07-10 10:00:00", "3.6": "2026-08-20 10:00:00", "3.7": "2026-09-30 10:00:00", "3.8": "2026-11-12 10:00:00" };

/** the plan first (the slow part), then what the test asks about: the phase card comes from the feed and can stand on
 *  the page long before the roster it is read against (5 tests here were red on a slow runner, 2026-12-07) */
const planned = () => {
  cy.get("[data-test-matrix-summary]", SOLVE).should("be.visible");
  return cy.get("[data-test-matrix-progress]", SOLVE).should("not.exist");
};

/** the Emergency Agent's picker waits behind "Change the plan" */
const openControls = (): void => {
  cy.get("[data-test-matrix-controls]").then(($d) => {
    if (!$d.prop("open")) cy.get("[data-test-matrix-controls] > summary").click();
  });
  cy.get("[data-test-matrix-controls]").should("have.attr", "open");
};

function seed(options: { news?: boolean; fontScale?: number; prefs?: Record<string, unknown>; extra?: Record<string, { weapon: string }> } = {}) {
  const character = JSON.parse(configOptimizer.data.character);
  Object.assign(character.characters, {
    Ciaccona: { weapon: "WoodlandAria" },
    Chisa: { weapon: "Kumokiri" },
    Shorekeeper: { weapon: "StellarSymphony" },
    Camellya: { weapon: "RedSpring" },
    Carlotta: { weapon: "TheLastDance" },
    Zhezhi: { weapon: "RimeDrapedSprouts" },
    ...options.extra,
  });
  return {
    onBeforeLoad(win: Window) {
      win.sessionStorage.clear();
      if (options.prefs) win.localStorage.setItem(PREFS, JSON.stringify(options.prefs));
      else win.localStorage.removeItem(PREFS);
      for (const k of Object.keys(win.localStorage)) if (k.startsWith("wtplus:gameData:")) win.localStorage.removeItem(k);
      if (options.news !== false) win.localStorage.setItem("wtplus:today:news:v1", JSON.stringify({ v: 1, fetchedAt: NOW - 3_600_000, articles: {}, releases: RELEASES }));
      else win.localStorage.removeItem("wtplus:today:news:v1");
      win.localStorage.setItem("character", JSON.stringify(character));
      win.localStorage.setItem("inventory", configOptimizer.data.inventory as string);
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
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
/** (a copy of matrixPlan.cy.ts's) The WCAG ratio of an element's text against what is painted behind it (as a11yThemes.cy.ts measures it): colours
 *  resolved through a canvas, the element's and its ancestors' opacity applied, backgrounds blended up to the page. */
function contrastOf(el: Element): number {
  const win = el.ownerDocument.defaultView!;
  const canvas = el.ownerDocument.createElement("canvas");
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
  const over = (fg: Rgba, bg: Rgba): Rgba => [fg[0] * fg[3] + bg[0] * (1 - fg[3]), fg[1] * fg[3] + bg[1] * (1 - fg[3]), fg[2] * fg[3] + bg[2] * (1 - fg[3]), 1];
  const linear = (x: number): number => (x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
  const lum = (c: Rgba): number => 0.2126 * linear(c[0]) + 0.7152 * linear(c[1]) + 0.0722 * linear(c[2]);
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
  const [hi, lo] = [lum(text), lum(bg)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

function feedUp(delayMs = 0) {
  cy.readFile("src/sim/gameData/__fixtures__/matrixPhases.json").then((body) => cy.intercept("GET", LIST, { body, delay: delayMs }).as("list"));
  cy.readFile("src/sim/matrix/__fixtures__/matrixPhase9.json").then((body) => cy.intercept("GET", PHASE, { body, delay: delayMs }).as("phase"));
}

describe("Matrix plan: the running phase from the game's data", () => {
  beforeEach(() => {
    cy.viewport(1440, 900);
    cy.clock(NOW, ["Date"]);
  });

  it("shows S2 Phase 4 under the plan, says the agent is not on the account, and nothing above moves when it lands", () => {
    feedUp(2500);
    cy.visit("/matrix", seed());
    cy.get("[data-test-matrix-summary]", SOLVE).should("be.visible");
    cy.get("[data-test-matrix-summary]").then(($s) => {
      const top = $s[0].getBoundingClientRect().top;
      cy.get("[data-test-matrix-phase]", { timeout: 30000 }).should("exist");
      cy.get("[data-test-matrix-summary]").should(($t) => expect($t[0].getBoundingClientRect().top).to.equal(top));
    });
    cy.get("[data-test-matrix-phase]").should("have.attr", "open");
    cy.get("[data-test-matrix-phase-name]").should("have.text", "This phase: S2 Phase 4 · Adversity Vanguard");
    cy.get("[data-test-matrix-phase-agent]").should("contain.text", "Lucilla: Resonators gain additional Vigor (S2 Phase 4 only).").and("contain.text", "Not on your account");
    cy.get("[data-test-matrix-phase-buffs] li").should("have.length", 12);
    // the account's holders first, with the game's own text and no markup
    cy.get("[data-test-matrix-phase-buffs] li").first().should("contain.text", "yours");
    cy.get('[data-test-matrix-phase-buff="Camellya"]').should("contain.text", "Camellya: Resonators deal 25% more total DMG.").and("contain.text", "yours");
    cy.get("[data-test-matrix-phase-buffs]").invoke("html").should("not.contain", "<span style");
    // the picker says why nobody has the extra point; no choice was written
    cy.get("[data-test-matrix-emergency]").should("have.value", "");
    cy.get("[data-test-matrix-emergency-note]").should("have.text", "The game's data names Lucilla for S2 Phase 4, who is not on your account.");
    cy.window().then((win) => expect(JSON.parse(win.localStorage.getItem(PREFS) ?? "{}").emergency ?? null).to.equal(null));
    // a mode, opened: circuits, ranks with the letters the game names, bosses by round
    cy.get('[data-test-matrix-phase-mode="Singularity Expansion"] > summary').click();
    cy.get('[data-test-matrix-phase-mode="Singularity Expansion"] [data-test-matrix-phase-ranks]')
      .should("contain.text", "Rank B 12,000")
      .and("contain.text", "Rank SSS 37,000")
      .and("contain.text", "Rank 7 58,000");
    cy.get('[data-test-matrix-phase-mode="Singularity Expansion"]').should("contain.text", "Round 3 · level 120").and("contain.text", "Matrix Mimic · Spectro").and("contain.text", "Enhancement: Tune Break");
    // the player's own pick is for this phase, and stays
    openControls();
    cy.get("[data-test-matrix-emergency]").select("Shorekeeper");
    cy.get("[data-test-matrix-emergency-note]").should("have.text", "Your choice for S2 Phase 4; the game's data names Lucilla.");
    cy.window().its("localStorage").invoke("getItem", PREFS).then((raw) => expect(JSON.parse(raw as string)).to.include({ emergency: "Shorekeeper", emergencyPhase: 9 }));
  });

  it("a choice from before the phase was known gives way to the game's data; one made for this phase does not", () => {
    feedUp();
    cy.visit("/matrix", seed({ prefs: { v: 1, emergency: "Shorekeeper", maxTeams: 0, exclude: [], pinned: [], banned: [] } }));
    planned().get("[data-test-matrix-phase]", { timeout: 30000 }).should("exist");
    cy.get("[data-test-matrix-emergency]").should("have.value", "");
    cy.visit("/matrix", seed({ prefs: { v: 1, emergency: "Shorekeeper", emergencyPhase: 9, maxTeams: 0, exclude: [], pinned: [], banned: [] } }));
    planned().get("[data-test-matrix-phase]", { timeout: 30000 }).should("exist");
    cy.get("[data-test-matrix-emergency]").should("have.value", "Shorekeeper");
  });

  it("with the feed down: the page as it was and one quiet line", () => {
    // the support file answers the feed with a 503 on both hosts
    cy.visit("/matrix", seed());
    cy.get("[data-test-matrix-summary]", SOLVE).should("be.visible");
    cy.get("[data-test-matrix-phase-error]", { timeout: 30000 }).should("have.text", "This phase's bosses and buffs: Couldn't reach the game data feed.");
    cy.get("[data-test-matrix-phase]").should("not.exist");
    cy.get("[data-test-matrix-emergency-note]").should("have.text", "One resonator a phase gets +1 Vigor. The game names them on the Matrix screen.");
  });

  /** Kuro's news hosts: /matrix must never call them (it reads only what the browser already holds) */
  function trapKuro() {
    cy.intercept({ url: /kurogames?\.com/ }, (req) => {
      throw new Error(`/matrix asked Kuro's host: ${req.url}`);
    });
  }

  it("on a first visit with no news cache, inside 3.8 by the build's own dates: the card and the filled-in agent, and Kuro is never asked", () => {
    trapKuro();
    feedUp();
    cy.visit("/matrix", seed({ news: false, extra: { Lucilla: { weapon: "StellarSymphony" } } }));
    planned().get("[data-test-matrix-phase]", { timeout: 30000 }).should("exist");
    cy.get("[data-test-matrix-phase-name]").should("have.text", "This phase: S2 Phase 4 · Adversity Vanguard");
    cy.get("[data-test-matrix-emergency]").should("have.value", "Lucilla");
    cy.get("[data-test-matrix-emergency-note]").should("have.text", "From the game's data for S2 Phase 4. Pick another, or None, to change it.");
    cy.get("[data-test-matrix-summary]", SOLVE).should("be.visible");
    cy.get("[data-test-matrix-phase-agent]").should("not.contain.text", "Not on your account");
  });

  it("past 3.8's stated end (2026-12-23) with no news cache: asks the feed nothing and shows nothing of it", () => {
    let asked = 0;
    trapKuro();
    cy.intercept("GET", "https://api-v2.encore.moe/api/en/dpmatrix*", (req) => {
      asked++;
      req.reply({ statusCode: 503, body: "" });
    });
    cy.clock().then((c) => c.restore());
    cy.clock(Date.UTC(2026, 11, 23, 12), ["Date"]);
    cy.visit("/matrix", seed({ news: false, extra: { Lucilla: { weapon: "StellarSymphony" } } }));
    cy.get("[data-test-matrix-summary]", SOLVE).should("be.visible");
    cy.get("[data-test-matrix-phase]").should("not.exist");
    cy.get("[data-test-matrix-phase-error]").should("not.exist");
    cy.get("[data-test-matrix-emergency]").should("have.value", "");
    // 4.0 is live by then, and Kuro dated its first phase a week after the update: the page says when, in the player's
    // own time (04:00 on Tuesday, December 29 on the server is that Tuesday in Chicago and in UTC too)
    cy.get("[data-test-matrix-phase-opens]").invoke("text").should("match", /^\s*Phase 1 of Nightmare's End opens Tue \d+:00 AM your time\. Its bosses, Matrix Buffs and Emergency Agent show here once it has\.\s*$/);
    cy.get("[data-test-plus-head-intro]").invoke("text").should("match", /^\s*Nightmare's End opens Tue \d+:00 AM your time\. The teams/);
    cy.then(() => expect(asked, "requests to the feed").to.equal(0));
  });

  /** the feed's answers for the first phase of the next cycle: its real row of the list, and phase 9's body under its
   *  names (what the phase holds is the game's to show once it is open) */
  const PHASE_10 = { Season: 10, Name: "S3 Phase 1", CycleName: "S3 Phase 1", SeasonId: 3, SeasonName: "Nightmare's End", EndVersion: "4.4", LevelIds: [19, 20] };
  function feedUpWith10() {
    cy.readFile("src/sim/gameData/__fixtures__/matrixPhases.json").then((body) =>
      cy.intercept("GET", LIST, { body: [...body, { ...PHASE_10, LevelNames: ["Stability Accords", "Singularity Expansion"] }] }).as("list"),
    );
    cy.readFile("src/sim/matrix/__fixtures__/matrixPhase9.json").then((body) =>
      cy.intercept("GET", "https://api-v2.encore.moe/api/en/dpmatrix/10", { body: { ...body, ...PHASE_10 } }).as("phase"),
    );
  }

  for (const [news, says] of [["4.0", "4.0 known from Kuro's news"], ["3.8", "with a news cache that still says 3.8"], [null, "with no news cache"]] as const) {
    it(`the day after 4.0's first phase opened (2026-12-30), ${says}: the card of S3 Phase 1, and no opening line`, () => {
      trapKuro();
      feedUpWith10();
      cy.clock().then((c) => c.restore());
      cy.clock(Date.UTC(2026, 11, 30, 12), ["Date"]);
      const s = seed({ news: false, extra: { Lucilla: { weapon: "StellarSymphony" } } });
      cy.visit("/matrix", {
        onBeforeLoad(win: Window) {
          s.onBeforeLoad(win);
          if (news) win.localStorage.setItem("wtplus:today:news:v1", JSON.stringify({ v: 1, fetchedAt: Date.UTC(2026, 11, 30, 11), articles: {}, releases: news === "4.0" ? { ...RELEASES, "4.0": "2026-12-22 10:00:00" } : RELEASES }));
        },
      });
      planned().get("[data-test-matrix-phase]", { timeout: 30000 }).should("exist");
      cy.get("[data-test-matrix-phase-name]").should("have.text", "This phase: S3 Phase 1 · Nightmare's End");
      cy.get("[data-test-matrix-phase-opens]").should("not.exist");
      cy.get("[data-test-matrix-emergency-note]").should("have.text", "From the game's data for S3 Phase 1. Pick another, or None, to change it.");
    });
  }

  it("at the end of the cycle (2026-12-22 04:00 UTC+8) with the phase held and the feed down: no card, no filled-in agent", () => {
    // first visit inside the phase fills the cache with the list and phase 9
    feedUp();
    cy.visit("/matrix", seed({ extra: { Lucilla: { weapon: "StellarSymphony" } } }));
    planned().get("[data-test-matrix-phase]", { timeout: 30000 }).should("exist");
    cy.get("[data-test-matrix-emergency]").should("have.value", "Lucilla");
    // the cycle is over; the news cache still says 3.8, the feed is down, the phase is held
    cy.intercept("GET", "https://api-v2.encore.moe/api/en/dpmatrix*", { statusCode: 503, body: "" });
    cy.clock().then((c) => c.restore());
    cy.clock(Date.UTC(2026, 11, 21, 20), ["Date"]);
    cy.visit("/matrix", {
      onBeforeLoad(win: Window) {
        expect(Object.keys(win.localStorage).some((k) => k.startsWith("wtplus:gameData:")), "the phase is held").to.equal(true);
      },
    });
    cy.get("[data-test-matrix-summary]", SOLVE).should("be.visible");
    cy.get("[data-test-matrix-phase]").should("not.exist");
    cy.get("[data-test-matrix-emergency]").should("have.value", "");
    cy.get("[data-test-matrix-emergency-note]").should("have.text", "One resonator a phase gets +1 Vigor. The game names them on the Matrix screen.");
  });

  it("an account that fields Lucilla: filled in, another pick and None each survive a reload", () => {
    feedUp();
    const lucilla = { extra: { Lucilla: { weapon: "StellarSymphony" } } };
    cy.visit("/matrix", seed(lucilla));
    planned().get("[data-test-matrix-phase]", { timeout: 30000 }).should("exist");
    cy.get("[data-test-matrix-emergency]").should("have.value", "Lucilla");
    openControls();
    cy.get("[data-test-matrix-emergency]").select("Shorekeeper");
    cy.reload();
    planned().get("[data-test-matrix-phase]", { timeout: 30000 }).should("exist");
    cy.get("[data-test-matrix-emergency]").should("have.value", "Shorekeeper");
    openControls();
    cy.get("[data-test-matrix-emergency]").select("");
    cy.window().its("localStorage").invoke("getItem", PREFS).should((raw) => expect(JSON.parse(raw as string)).to.include({ emergency: null, emergencyPhase: 9 }));
    cy.reload();
    planned().get("[data-test-matrix-phase]", { timeout: 30000 }).should("exist");
    cy.get("[data-test-matrix-emergency]").should("have.value", "");
    cy.get("[data-test-matrix-emergency-note]").should("have.text", "Your choice for S2 Phase 4; the game's data names Lucilla.");
  });

  it("a hand pick made while the phase is still on its way stands when the phase lands 6 s later", () => {
    feedUp(6000);
    cy.visit("/matrix", seed({ extra: { Lucilla: { weapon: "StellarSymphony" } } }));
    cy.get("[data-test-matrix-summary]", SOLVE).should("be.visible");
    cy.get("[data-test-matrix-phase]").should("not.exist");
    openControls();
    cy.get("[data-test-matrix-emergency]").select("Shorekeeper");
    cy.get("[data-test-matrix-summary]").then(($s) => {
      const top = $s[0].getBoundingClientRect().top;
      cy.get("[data-test-matrix-phase]", { timeout: 30000 }).should("exist");
      cy.get("[data-test-matrix-summary]").should(($t) => expect($t[0].getBoundingClientRect().top).to.equal(top));
    });
    cy.get("[data-test-matrix-emergency]").should("have.value", "Shorekeeper");
  });

  it("an account that fields Lucy and Phoebe: the card says where the planner and the game's data differ", () => {
    feedUp();
    cy.visit("/matrix", seed({ extra: { Lucy: { weapon: "TheLastDance" }, Phoebe: { weapon: "StellarSymphony" } } }));
    cy.get("[data-test-matrix-summary]", SOLVE).should("be.visible");
    cy.get("[data-test-matrix-progress]").should("not.exist");
    cy.get("[data-test-matrix-phase]").should("exist");
    cy.get("[data-test-matrix-phase-disagree-row]").then(($r) => cy.log($r.toArray().map((e) => e.textContent).join(" | ")));
    cy.get('[data-test-matrix-phase-disagree-row="Phoebe"]').should("have.text", "The game's data gives Phoebe a Matrix Buff this phase; the planner counts none for them.");
  });

  it("the list answers and the phase is a 404: the quiet line, no card, no filled-in agent", () => {
    cy.readFile("src/sim/gameData/__fixtures__/matrixPhases.json").then((body) => cy.intercept("GET", LIST, { body }));
    cy.intercept("GET", PHASE, { statusCode: 404, body: { error: true, statusCode: 404, message: "Not found" } });
    cy.visit("/matrix", seed({ extra: { Lucilla: { weapon: "StellarSymphony" } } }));
    cy.get("[data-test-matrix-summary]", SOLVE).should("be.visible");
    cy.get("[data-test-matrix-phase-error]", { timeout: 30000 }).should("contain.text", "This phase's bosses and buffs:");
    cy.get("[data-test-matrix-phase]").should("not.exist");
    cy.get("[data-test-matrix-emergency]").should("have.value", "");
  });

  it("storage full when the phase arrives: the card and the agent still show for the visit", () => {
    feedUp();
    const s = seed({ extra: { Lucilla: { weapon: "StellarSymphony" } } });
    cy.visit("/matrix", {
      onBeforeLoad(win: Window) {
        s.onBeforeLoad(win);
        const set = win.Storage.prototype.setItem;
        win.Storage.prototype.setItem = function (this: Storage, k: string, v: string) {
          if (k.startsWith("wtplus:gameData:")) throw new DOMException("full", "QuotaExceededError");
          return set.call(this, k, v);
        };
      },
    });
    planned().get("[data-test-matrix-phase]", { timeout: 30000 }).should("exist");
    cy.get("[data-test-matrix-emergency]").should("have.value", "Lucilla");
    cy.window().then((win) => expect(Object.keys(win.localStorage).some((k) => k.startsWith("wtplus:gameData:"))).to.equal(false));
  });

  it("the card and its two modes are disclosures a player can see, reach with Tab and open with Space", () => {
    feedUp();
    cy.visit("/matrix", seed());
    planned().get("[data-test-matrix-phase]", { timeout: 30000 }).should("have.attr", "open");
    // a visible chevron, at least 7 px across, on each summary
    cy.get("[data-test-matrix-phase] summary").should("have.length", 3).each(($s) => {
      const before = $s[0]!.ownerDocument.defaultView!.getComputedStyle($s[0]!, "::before");
      expect(parseFloat(before.width), "chevron width").to.be.at.least(7);
      expect(before.borderRightStyle).to.equal("solid");
      expect($s[0]!.getBoundingClientRect().height, "target height").to.be.at.least(44);
    });
    const mode = '[data-test-matrix-phase-mode="Stability Accords"]';
    // from the card's own summary, one Tab reaches the first mode (Cypress's focus() refuses a summary: the DOM's does not)
    cy.get("[data-test-matrix-phase] > summary").then(($s) => ($s[0] as HTMLElement).focus());
    cy.press(Cypress.Keyboard.Keys.TAB);
    cy.focused().should("match", `${mode} > summary`);
    cy.press(Cypress.Keyboard.Keys.SPACE);
    cy.get(mode).should("have.attr", "open");
    cy.get(`${mode}`).should("contain.text", "Score each rank needs");
    // Enter is the browser's own on a native summary; cy.press's Enter does not reach a summary in Cypress's Electron
    // (it does reach a link), so the close is tested with Space again
    cy.press(Cypress.Keyboard.Keys.SPACE);
    cy.get(mode).should("not.have.attr", "open");
  });

  it("reads every text of the opened card at AA in all eight themes", () => {
    cy.viewport(412, 915);
    feedUp();
    cy.visit("/matrix", seed({ fontScale: 1.3 }));
    cy.get("[data-test-matrix-summary]", SOLVE).should("be.visible");
    cy.get("[data-test-matrix-progress]").should("not.exist");
    cy.get("[data-test-matrix-phase]").then(($d) => {
      ($d[0] as HTMLDetailsElement).open = true;
      $d[0].querySelectorAll("details").forEach((d) => (d.open = true));
    });
    for (const [theme, style] of [["dark", "dark"], ["light", "light"], ["nord", "light"], ["pastel", "light"], ["synthwave", "dark"], ["night", "dark"], ["dracula", "dark"], ["black", "dark"]] as const) {
      cy.document().then((doc) => {
        doc.documentElement.setAttribute("data-theme", theme);
        doc.documentElement.setAttribute("data-theme-style", style);
      });
      cy.get("html").should("have.attr", "data-theme", theme);
      cy.get("[data-test-matrix-phase]").should(($root) => {
        const win = $root[0]!.ownerDocument.defaultView!;
        const low: string[] = [];
        let measured = 0;
        for (const el of Array.from($root[0]!.querySelectorAll<HTMLElement>("*"))) {
          const ownText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? "").trim());
          if (!ownText || !el.getClientRects().length) continue;
          measured++;
          const cs = win.getComputedStyle(el);
          const size = parseFloat(cs.fontSize);
          const need = size >= 24 || (Number(cs.fontWeight) >= 700 && size >= 18.66) ? 3 : 4.5;
          const ratio = contrastOf(el);
          if (ratio < need) low.push(`${ratio.toFixed(2)} ${el.tagName.toLowerCase()} "${(el.textContent ?? "").trim().slice(0, 28)}"`);
        }
        expect(measured, `${theme}: texts measured`).to.be.at.least(60);
        expect(low.join("\n"), `${theme}: text under AA`).to.equal("");
      });
    }
  });

  for (const [width, height] of [
    [360, 780],
    [412, 915],
  ] as const) {
    it(`folds the card on a ${width} px phone at 130 % text, and it opens without a sideways scroll`, () => {
      cy.viewport(width, height);
      feedUp();
      cy.visit("/matrix", seed({ fontScale: 1.3 }));
      planned().get("[data-test-matrix-phase]", { timeout: 30000 }).should("exist").and("not.have.attr", "open");
      cy.get("[data-test-matrix-phase] > summary").then(($s) => expect($s[0].getBoundingClientRect().height).to.be.at.least(44));
      cy.get("[data-test-matrix-phase] > summary").click();
      cy.get("[data-test-matrix-phase]").should("have.attr", "open");
      cy.get("[data-test-matrix-phase] details > summary").each(($s) => {
        cy.wrap($s).click();
        expect($s[0].getBoundingClientRect().height).to.be.at.least(44);
      });
      cy.document().then((doc) => expect(doc.documentElement.scrollWidth, "no sideways scroll").to.be.at.most(doc.documentElement.clientWidth));
    });
  }
});
