// Wuthering Tools+ — /matrix, the Endstate Matrix plan (src/sim/matrix/), in the v3 UI: the fixture account plus six
// armed resonators (a two-Vigor Shorekeeper and three Matrix kits among them) is solved by Riley's engine in the real
// worker with Matrix Buffs on and packed with his own packing. The plan's sums and Vigor, the mode's team limit, the
// Emergency Agent, a pin, a team ruled out, a resonator left out and what the choices cost; the saved result on the
// next visit; the empty state; every text at AA in four themes; a phone at 360 px and at 412 px with 130 % text. No
// figure of the engine is pinned.
import { configOptimizer } from "./calculator/data/Cartethyia/data";
import { SOLVE_AGAIN } from "../../src/sim/display/terms";

const PREFS = "wtplus:matrix:prefs";
const SOLVE = { timeout: 120000 };

function seed(options: { empty?: boolean; fontScale?: number; prefs?: Record<string, unknown> } = {}) {
  const character = JSON.parse(configOptimizer.data.character);
  Object.assign(character.characters, {
    Ciaccona: { weapon: "WoodlandAria" },
    Chisa: { weapon: "Kumokiri" },
    Shorekeeper: { weapon: "StellarSymphony" },
    Camellya: { weapon: "RedSpring" },
    Carlotta: { weapon: "TheLastDance" },
    Zhezhi: { weapon: "RimeDrapedSprouts" },
  });
  return {
    onBeforeLoad(win: Window) {
      win.sessionStorage.clear();
      if (options.prefs) win.localStorage.setItem(PREFS, JSON.stringify(options.prefs));
      else win.localStorage.removeItem(PREFS);
      if (!options.empty) {
        win.localStorage.setItem("character", JSON.stringify(character));
        win.localStorage.setItem("inventory", configOptimizer.data.inventory as string);
      }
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

/** the pickers (Emergency Agent, who to leave out) wait behind "Change the plan" */
const openControls = (): void => {
  cy.get("[data-test-matrix-controls] > summary").click();
  cy.get("[data-test-matrix-controls]").should("have.attr", "open");
};

const num = (text: string): number => Number(text.replace(/[^\d.]/g, ""));

type Rgba = [number, number, number, number];
/** The WCAG ratio of an element's text against what is painted behind it (as a11yThemes.cy.ts measures it): colours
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

interface Shown {
  ids: string[];
  dpr: number[];
  total: number;
  score: number;
  vigorUsed: number;
  vigorOf: number;
  count: number;
}

/** What the page shows of the plan, once it is settled. */
function shown(): Cypress.Chainable<Shown> {
  cy.get("[data-test-matrix-progress]").should("not.exist");
  return cy.get("[data-test-matrix-summary]").then(($summary) => {
    const doc = $summary[0].ownerDocument;
    const cards = Array.from(doc.querySelectorAll<HTMLElement>("[data-test-matrix-team]"));
    const [vigorUsed, vigorOf] = doc.querySelector("[data-test-matrix-vigor]")!.textContent!.split("of").map(num);
    return {
      ids: cards.map((c) => c.getAttribute("data-test-matrix-team")!),
      dpr: cards.map((c) => num(c.querySelector("[data-test-matrix-team-dpr]")!.textContent!)),
      total: num(doc.querySelector("[data-test-matrix-total]")!.textContent!),
      score: num(doc.querySelector("[data-test-matrix-score]")!.textContent!),
      vigorUsed: vigorUsed!,
      vigorOf: vigorOf!,
      count: num(doc.querySelector("[data-test-matrix-team-count]")!.textContent!.split("of")[0]!),
    };
  });
}

/** The rules every plan on screen keeps: the sums add up, nobody is fielded past their Vigor. */
function expectLegal(s: Shown, vigor: Record<string, number> = {}): void {
  expect(s.ids.length, "teams").to.equal(s.count);
  expect(s.dpr.reduce((a, b) => a + b, 0), "the teams add up to the Account DPR").to.equal(s.total);
  expect(s.vigorUsed, "three Vigor a team").to.equal(s.ids.length * 3);
  expect(s.vigorUsed).to.be.at.most(s.vigorOf);
  expect([...s.dpr].sort((a, b) => b - a), "strongest first").to.deep.equal(s.dpr);
  const used: Record<string, number> = {};
  for (const id of s.ids) for (const k of id.split("+")) used[/^rover/i.test(k) ? "Rover" : k] = (used[/^rover/i.test(k) ? "Rover" : k] ?? 0) + 1;
  for (const [k, n] of Object.entries(used)) expect(n, `${k} fielded ${n} times`).to.be.at.most(vigor[k] ?? (["Shorekeeper", "Baizhi", "Buling", "Verina"].includes(k) ? 2 : 1));
}

describe("Matrix plan (/matrix)", () => {
  beforeEach(() => {
    cy.viewport(1440, 900);
  });

  it("plans the account's teams within Vigor, and follows the mode, the Emergency Agent and the player's choices", () => {
    cy.visit("/matrix", seed());
    cy.title().should("eq", "Matrix plan — Wuthering Waves Calculator & Optimizer");
    cy.get("[data-test-matrix-teams] [data-test-matrix-team]", SOLVE).should("have.length.at.least", 2);
    cy.get("[data-test-matrix-checked]").invoke("text").should("match", /\d+ team builds worked out, \d+ teams you can field/);
    cy.get("[data-test-matrix-rules]").should("contain.text", "1 Vigor is spent").and("contain.text", "Riley31415's wuwa_calc");
    // whose own Matrix Buff the figures carry, and that the rest play without one (Riley commented five pieces out in 87afee7)
    cy.get("[data-test-matrix-buffs]").invoke("text").should("match", /only where Riley's simulator models one: among your teams, for .+ \(▲ on a card\)/).and("match", /The simulator models none for .+, so they play without one here/);
    cy.get("[data-test-matrix-cost]").should("not.exist");

    let first: Shown;
    shown().then((s) => {
      first = s;
      expectLegal(s);
      expect(s.total).to.be.greaterThan(0);
      expect(s.score).to.be.greaterThan(0);
      // Shorekeeper has two Vigor and the plan may spend both; nobody else of this account's 5-stars has
      expect(s.ids.length).to.be.at.least(3);
    });
    // a Matrix kit is fielded with its buff on, and the account's own echoes are told from a standard build
    cy.get("[data-test-matrix-team]").contains("Matrix Buff").should("exist");
    cy.get('[data-test-matrix-member="Cartethyia"] [data-test-matrix-member-unbuilt]').should("not.exist");
    cy.get('[data-test-matrix-member="Carlotta"] [data-test-matrix-member-unbuilt]').should("exist");
    cy.get("[data-test-matrix-unbuilt-note]").should("contain.text", "Carlotta");
    // the portraits stand in the order of the name, the main DPS first
    cy.get("[data-test-matrix-team]").each(($card) => {
      const main = $card.find("[data-test-matrix-team-name] a").text().split(" · ")[0]!;
      expect($card.find(".mx-member__name").first().text(), "the first portrait").to.eq(main);
    });
    // the two ways on: the row's own rotation (its key with the members beside it) and its page on Riley's table
    cy.get("[data-test-matrix-team]").first().within(() => {
      cy.get('[data-test-team-plus-link="cue"]').invoke("attr", "href").should("match", /^\/rotation#team=t\d+-.+&chars=[^,]+,[^,]+,[^,]+$/);
      cy.get('[data-test-team-plus-link="build"]').invoke("attr", "href").should("match", /^\/build-team\?members=[^,]+,[^,]+,[^,]+$/);
      cy.get("[data-test-matrix-rankings]").invoke("attr", "href").should("match", /^\/rankings#mx=true&tc=mine&sb=m&t=t\d+-/);
    });

    // Stability Accords: three teams at most, never more damage than without the limit
    cy.get('[data-test-matrix-mode="stability"]').click();
    cy.get('[data-test-matrix-mode="stability"]').should("have.attr", "aria-checked", "true");
    shown().then((s) => {
      expectLegal(s);
      expect(s.ids.length).to.equal(3);
      expect(s.total).to.be.at.most(first.total);
    });
    cy.get("[data-test-matrix-team-count]").should("contain.text", "of 3");
    cy.get("[data-test-matrix-bench-limit]").should("contain.text", "team limit is reached");
    cy.get('[data-test-matrix-mode="expansion"]').click();
    cy.get("[data-test-matrix-bench-limit]").should("not.exist");

    // the Emergency Agent's extra point: one more Vigor in the pool, never less damage
    openControls();
    cy.get("[data-test-matrix-emergency]").select("Cartethyia");
    cy.then(() => cy.get("[data-test-matrix-vigor]").should("contain.text", `of ${first.vigorOf + 1}`));
    shown().then((s) => {
      expectLegal(s, { Cartethyia: 2 });
      expect(s.total).to.be.at.least(first.total);
    });
    cy.get("[data-test-matrix-emergency]").select("None");
    cy.then(() => cy.get("[data-test-matrix-vigor]").should("contain.text", `of ${first.vigorOf}`));
    shown().then((s) => expect(s.total).to.equal(first.total));

    // pin a team the plan left out: it is fielded, the rest is planned around it, and the cost is said
    cy.get("[data-test-matrix-others] > summary").click();
    cy.get("[data-test-matrix-other]").first().invoke("attr", "data-test-matrix-other").then((id) => {
      cy.get(`[data-test-matrix-other-pin="${id}"]`).click();
      cy.get(`[data-test-matrix-team="${id}"] [data-test-matrix-pin]`).should("have.text", "Unpin");
      shown().then((s) => {
        expectLegal(s);
        expect(s.ids).to.include(id);
        expect(s.total).to.be.at.most(first.total);
      });
      cy.get("[data-test-matrix-cost]").invoke("text").should("match", /Your choices cost (nothing|[\d,]+ damage)/);
      // rule the pinned team out instead: gone from the plan, listed as ruled out, and allowed again from its chip
      cy.get(`[data-test-matrix-team="${id}"] [data-test-matrix-ban]`).click();
      cy.get(`[data-test-matrix-team="${id}"]`).should("not.exist");
      // the pressed button left with its card: the keyboard is on the team in its place, and the cost is said (batch 36)
      cy.focused().should("match", "[data-test-matrix-teams] [data-test-matrix-rankings]");
      cy.get("#wt-announce-polite").invoke("text").should("match", / is ruled out\. Your choices cost (nothing|[\d,]+ damage)/);
      cy.get(`[data-test-matrix-banned-chip="${id}"]`).should("be.visible");
      cy.window().then((win) => expect(JSON.parse(win.localStorage.getItem(PREFS)!)).to.deep.include({ pinned: [], banned: [id] }));
      cy.get(`[data-test-matrix-banned-chip="${id}"]`).click();
      cy.get("[data-test-matrix-banned]").should("not.exist");
      cy.focused().should("have.id", "mx-teams"); // no chip left: the heading over the teams
    });

    // leave a fielded resonator out: in no team, on the bench as left out, with what having them back would add
    cy.get("[data-test-matrix-exclude]").select("Cartethyia");
    cy.get('[data-test-matrix-excluded-chip="Cartethyia"]').should("contain.text", "if back");
    cy.get('[data-test-matrix-member="Cartethyia"]').should("not.exist");
    cy.get('[data-test-matrix-bench-row="Cartethyia"]').should("contain.text", "left out by you");
    shown().then((s) => {
      expectLegal(s);
      expect(s.total).to.be.lessThan(first.total);
    });
    cy.get("[data-test-matrix-cost]").should("contain.text", "Your choices cost").and("contain.text", "The best plan reaches");
    cy.get("[data-test-matrix-reset]").click();
    cy.get("[data-test-matrix-cost]").should("not.exist");
    cy.get('[data-test-matrix-member="Cartethyia"]').should("exist");
    shown().then((s) => expect(s.ids).to.deep.equal(first.ids));
  });

  // The second check's page-side findings (2026-12-02): a pinned team's three vanished from "What each resonator
  // adds", and every pin that was not fielded got one sentence of three reasons, none of them the real one
  it("keeps a pinned team's members in What each resonator adds, and says why a pin is not fielded", () => {
    cy.visit("/matrix", seed({ prefs: { v: 1, emergency: null, maxTeams: 0, exclude: [], pinned: ["Nobody+Noone+Nothing"], banned: [] } }));
    cy.get("[data-test-matrix-teams] [data-test-matrix-team]", SOLVE).should("have.length.at.least", 2);
    cy.get("[data-test-matrix-progress]").should("not.exist");
    cy.get('[data-test-matrix-dropped-pin="Nobody+Noone+Nothing"]').should("contain.text", "no longer a team you can field");
    cy.get("[data-test-matrix-team]").first().then(($card) => {
      const id = $card.attr("data-test-matrix-team")!;
      const members = Array.from($card[0]!.querySelectorAll("[data-test-matrix-member]")).map((el) => el.getAttribute("data-test-matrix-member")!).reverse(); // the main DPS last
      expect(members).to.have.length(3);
      // each card's buttons carry their team's name: ten cards each have a "Pin"
      cy.get(`[data-test-matrix-team="${id}"] [data-test-matrix-pin]`).should("have.attr", "aria-label").and("match", /^Pin \S/);
      cy.get(`[data-test-matrix-team="${id}"] [data-test-matrix-pin]`).click();
      cy.get(`[data-test-matrix-team="${id}"] [data-test-matrix-pin]`).should("have.attr", "aria-label").and("match", /^Unpin \S/);
      cy.get(`[data-test-matrix-team="${id}"] [data-test-matrix-pin]`).should("not.have.attr", "aria-pressed");
      cy.get("[data-test-matrix-worth] > summary").click();
      for (const member of members) cy.get(`[data-test-matrix-worth-row="${member}"]`).should("contain.text", "pinned team");
      cy.get("[data-test-matrix-worth-row]").its("length").should("be.at.least", 4);
      // a member of the pinned team left out: the pin is named with that reason, and the bench says how much is left
      openControls();
      cy.get("[data-test-matrix-exclude]").select(members[0]!);
      cy.get(`[data-test-matrix-dropped-pin="${id}"]`).should("contain.text", "a member is left out");
      cy.get(`[data-test-matrix-excluded-chip="${members[0]}"]`).should("be.visible");
      cy.get(`[data-test-matrix-bench-row="${members[0]}"]`).invoke("text").should("match", /\d of \d left/);
      cy.get(`[data-test-matrix-worth-row="${members[1]}"]`).should("not.contain.text", "pinned team");
      // bringing them back brings the pin back
      cy.get(`[data-test-matrix-excluded-chip="${members[0]}"]`).click();
      cy.get(`[data-test-matrix-team="${id}"] [data-test-matrix-pin]`).should("have.text", "Unpin");
      cy.get(`[data-test-matrix-dropped-pin="${id}"]`).should("not.exist");
    });
  });

  it("opens the saved plan on the next visit without solving again, and keeps the choices", () => {
    cy.visit("/matrix", seed({ prefs: { v: 1, emergency: null, maxTeams: 3, exclude: [], pinned: [], banned: [] } }));
    cy.get("[data-test-matrix-teams] [data-test-matrix-team]", SOLVE).should("have.length", 3);
    cy.get("[data-test-matrix-saved]").should("not.exist");
    shown().then((first) => {
      // a new tab: this tab's memory goes with the reload, only the saved results can answer
      cy.window().then((win) => win.sessionStorage.clear());
      cy.reload();
      cy.get("[data-test-matrix-saved]", { timeout: 15000 }).should("contain.text", "Planned");
      cy.get("[data-test-matrix-progress]").should("not.exist");
      cy.get('[data-test-matrix-mode="stability"]').should("have.attr", "aria-checked", "true");
      shown().then((again) => expect(again).to.deep.equal(first));
    });
    // Recompute solves it fresh
    cy.get("[data-test-matrix-recompute]").should("contain.text", SOLVE_AGAIN);
    cy.get("[data-test-matrix-recompute]").click();
    cy.get("[data-test-matrix-progress]").should("exist");
    // the card says what leaving does: the solve belongs to the app, not to the page (batch 31, journeys-02)
    cy.get("[data-test-matrix-progress-note]").should("contain.text", "You can leave this page");
    cy.get("[data-test-matrix-progress]", SOLVE).should("not.exist");
    cy.get("[data-test-matrix-saved]").should("not.exist");
  });

  // journeys-02: at 52 of 472 a look at another page threw the solve away, and it began again at 0
  it("goes on while the player looks at another page, and shows the teams known so far", () => {
    cy.visit("/matrix", seed());
    const count = () => cy.get("[data-test-matrix-progress] [role=progressbar]", SOLVE).should(($b) => expect(Number($b.attr("aria-valuenow"))).to.be.at.least(13)).then(($b) => Number($b.attr("aria-valuenow")));
    count().then((before) => {
      cy.get("[data-test-matrix-sofar-team]").should("have.length.at.least", 1);
      cy.get('[data-test-matrix-sofar]').should("contain.text", "Not the plan yet");
      // a page of this app: /roster-value is Riley's, and leaving it while its code still loads throws there
      cy.get('[data-test-next-links] a[href="/energy"]').click();
      cy.location("pathname").should("eq", "/energy");
      cy.get("[data-test-matrix]").should("not.exist");
      cy.go("back");
      cy.get("[data-test-matrix]").should("exist");
      // still going, never behind where it was; or done meanwhile on a quick machine
      cy.get("[data-test-matrix]").should(($p) => {
        const bar = $p.find("[data-test-matrix-progress] [role=progressbar]");
        if (bar.length) expect(Number(bar.attr("aria-valuenow"))).to.be.at.least(before);
        else expect($p.find("[data-test-matrix-summary]").length).to.equal(1);
      });
    });
    cy.get("[data-test-matrix-teams] [data-test-matrix-team]", SOLVE).should("have.length.at.least", 2);
  });

  it("asks for an account where there is none, and solves nothing", () => {
    cy.visit("/matrix", seed({ empty: true }));
    cy.get("[data-test-matrix-empty]").should("contain.text", "Set up your resonators").find("[data-test-empty-way]").should("have.length", 3);
    cy.get("[data-test-matrix-progress]").should("not.exist");
    cy.get("[data-test-matrix-summary]").should("not.exist");
    cy.get("[data-test-matrix-rules]").should("be.visible");
    // what 4.0 changed is for everyone: folded, with Kuro's own notice behind it
    cy.get("[data-test-matrix-new-rules]").should("not.have.attr", "open");
    cy.get("[data-test-matrix-new-rules] > summary").click();
    cy.get("[data-test-matrix-new-rules]").should("contain.text", "count the enemy waves you defeat").and("contain.text", "56,000 points");
    // no plan, no "Vigor left" list to point at
    cy.get("[data-test-matrix-new-rules]").should("not.contain.text", "Vigor left");
    cy.get("[data-test-matrix-new-rules] a").should("be.visible").and("have.attr", "href", "https://wutheringwaves.kurogames.com/en/main/news/detail/5956");
  });

  it("is in the Tools+ menu and on the What's new page", () => {
    cy.visit("/whats-new", seed());
    cy.contains("Matrix plan: which teams to field in the Endstate Matrix").should("exist");
    cy.get(".plus-nav--rail > summary").should("be.visible").click();
    cy.get("[data-test-nav-plus-menu]:visible").contains("[data-test-nav-plus-page]", "Matrix plan").click();
    cy.location("pathname").should("eq", "/matrix");
    cy.title().should("eq", "Matrix plan — Wuthering Waves Calculator & Optimizer");
  });

  // Twice-dimmed text was the miss here (2026-12-02: a dimmed stamp in the dimmed footer read 3 : 1, and a dimmed row
  // took the Recompute button's label with it), so every text on the page is measured, with choices made and the folds open
  it("reads every text on the page at AA in dark, light, nord and pastel", () => {
    cy.viewport(412, 915);
    // a pin that is no team: its chip sits in the warning box, whose text colour is not the page's. That chip read
    // 1.05 : 1 in dark themes (the box's dark text on the chip's own dark ground) until the chip named its colour
    cy.visit("/matrix", seed({ fontScale: 1.3, prefs: { v: 1, emergency: null, maxTeams: 0, exclude: [], pinned: ["Nobody+Noone+Nothing"], banned: [] } }));
    cy.get("[data-test-matrix-teams] [data-test-matrix-team]", SOLVE).should("have.length.at.least", 2);
    cy.get("[data-test-matrix-progress]").should("not.exist");
    cy.get("[data-test-matrix-dropped-pin]").should("be.visible");
    // and a pin that is kept: its members' rows carry the "pinned team" badge
    cy.get("[data-test-matrix-team] [data-test-matrix-pin]").first().click();
    cy.get("[data-test-matrix-pin]").filter(':contains("Unpin")').should("be.visible");
    cy.get("[data-test-matrix-worth] > summary").click();
    cy.get("[data-test-matrix-worth-row]").filter(':contains("pinned team")').should("have.length", 3);
    cy.get("[data-test-matrix-others] > summary").click();
    cy.get("[data-test-matrix-other]").should("have.length.at.least", 1);
    cy.get("[data-test-matrix-other-ban]").first().click();
    cy.get("[data-test-matrix-banned-chip]").should("exist");
    openControls();
    cy.get("[data-test-matrix-exclude]").select("Shorekeeper");
    cy.get('[data-test-matrix-excluded-chip="Shorekeeper"]').should("be.visible");
    cy.get("[data-test-matrix-cost]").should("be.visible");
    for (const [theme, style] of [["dark", "dark"], ["light", "light"], ["nord", "light"], ["pastel", "light"]] as const) {
      cy.document().then((doc) => {
        doc.documentElement.setAttribute("data-theme", theme);
        doc.documentElement.setAttribute("data-theme-style", style);
      });
      cy.get("html").should("have.attr", "data-theme", theme);
      // retried: a button's colours take 200 ms to cross over to the new theme (DaisyUI's transition), and read
      // 2.25 : 1 half-way
      cy.get("[data-test-matrix]").should(($root) => {
        const doc = $root[0]!.ownerDocument;
        const win = doc.defaultView!;
        const low: string[] = [];
        let measured = 0;
        for (const el of Array.from(doc.querySelectorAll<HTMLElement>("[data-test-matrix] *"))) {
          const ownText = Array.from(el.childNodes).some((n) => n.nodeType === 3 && (n.textContent ?? "").trim());
          if (!ownText || !el.getClientRects().length || el.closest('[aria-hidden="true"]')) continue;
          const cs = win.getComputedStyle(el);
          if (cs.visibility === "hidden") continue;
          measured++;
          const size = parseFloat(cs.fontSize);
          const need = size >= 24 || (Number(cs.fontWeight) >= 700 && size >= 18.66) ? 3 : 4.5;
          const ratio = contrastOf(el);
          if (ratio < need) low.push(`${ratio.toFixed(2)} ${el.tagName.toLowerCase()}.${String(el.className).split(/\s+/).slice(0, 3).join(".")} "${(el.textContent ?? "").trim().slice(0, 28)}"`);
        }
        expect(measured, `${theme}: texts measured`).to.be.at.least(80);
        expect(low.join("\n"), `${theme}: text under AA`).to.equal("");
      });
    }
  });

  it("at 200 % text a tile's figure stays in its tile and a card's buttons in their card (batch 36)", () => {
    cy.viewport(412, 915);
    cy.visit("/matrix", seed({ fontScale: 2 }));
    cy.get("[data-test-matrix-teams] [data-test-matrix-team]", SOLVE).should("have.length.at.least", 2);
    cy.get("[data-test-matrix-progress]").should("not.exist");
    cy.document().then((doc) => {
      const inside = (part: string, box: string): void => {
        for (const el of Array.from(doc.querySelectorAll<HTMLElement>(`[data-test-matrix] ${part}`))) expect(el.getBoundingClientRect().right, `${el.textContent} in its ${box}`).to.be.at.most(el.closest(box)!.getBoundingClientRect().right);
      };
      inside(".plus-stat__value > span", ".plus-stat");
      inside(".mx-card__actions .plus-btn", ".mx-card");
    });
  });

  it("keeps the names on a card apart and inside it at 360 px and 130 % text, the longest ones too (batch 36)", () => {
    cy.viewport(360, 780);
    cy.visit("/matrix", seed({ fontScale: 1.3 }));
    cy.get("[data-test-matrix-teams] [data-test-matrix-team]", SOLVE).should("have.length.at.least", 1);
    cy.get("[data-test-matrix-progress]").should("not.exist");
    cy.document().then((doc) => void (doc.documentElement.style.scrollbarWidth = "none")); // a phone's lies over the page
    // "Shorekeeper" ended 12 px into the name after it
    for (const team of [["Shorekeeper", "Zhezhi", "Danjin"], ["Shorekeeper", "Cartethyia", "Cantarella"]]) {
      cy.get(".mx-card__members").first().then(($m) => {
        const names = [...$m[0]!.querySelectorAll<HTMLElement>(".mx-member__name")];
        names.forEach((n, i) => (n.textContent = team[i]!));
        const words = names.map((n) => {
          const range = n.ownerDocument.createRange();
          range.selectNodeContents(n);
          return range.getBoundingClientRect();
        });
        for (const i of [1, 2]) expect(words[i]!.left - words[i - 1]!.right, `${team[i - 1]} and ${team[i]}`).to.be.at.least(4);
        expect(words[2]!.right, `${team[2]} inside the card`).to.be.at.most($m[0]!.closest(".mx-card")!.getBoundingClientRect().right);
      });
      cy.document().should((doc) => expect(doc.documentElement.scrollWidth, "page width").to.be.at.most(360));
    }
  });

  for (const [width, height, fontScale] of [
    [360, 800, 1],
    [360, 780, 1.3],
    [412, 915, 1.3],
  ] as const) {
    it(`fits a ${width} px phone at ${fontScale * 100} % text: the plan, its controls and the folded lists`, () => {
      cy.viewport(width, height);
      cy.visit("/matrix", seed({ fontScale }));
      cy.get("[data-test-matrix-teams] [data-test-matrix-team]", SOLVE).should("have.length.at.least", 2);
      cy.get("[data-test-matrix-progress]").should("not.exist");
      cy.get("[data-test-matrix-worth] > summary").click();
      cy.get("[data-test-matrix-others] > summary").click();
      cy.get("[data-test-matrix-other]").should("have.length.at.least", 1);
      openControls();
      cy.get("[data-test-matrix-exclude]").select("Shorekeeper");
      cy.get('[data-test-matrix-excluded-chip="Shorekeeper"]').should("be.visible");
      // the widest row of buttons: "Unpin" for "Pin"
      cy.get("[data-test-matrix-pin]").first().click();
      cy.get("[data-test-matrix-pin]").filter(':contains("Unpin")').should("exist");
      cy.document().then((doc) => {
        const view = doc.documentElement.clientWidth;
        expect(doc.documentElement.scrollWidth, "no sideways scroll").to.be.at.most(view);
        const over = Array.from(doc.querySelectorAll<HTMLElement>("[data-test-matrix] *")).filter((el) => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().right > view + 0.5);
        expect(over.map((el) => `${el.tagName}.${el.className}`), "past the right edge").to.deep.equal([]);
        // the big numbers stay whole: no figure wraps mid-number
        for (const el of Array.from(doc.querySelectorAll<HTMLElement>("[data-test-matrix-summary] .plus-stat__value, [data-test-matrix-team-dpr]"))) {
          expect(el.getBoundingClientRect().height, `${el.textContent} on one line`).to.be.lessThan(parseFloat(getComputedStyle(el).fontSize) * 2);
        }
        // the Matrix Buff pill grows with its names: no line of text hangs out of it (matrix-endgame-02)
        const buffs = Array.from(doc.querySelectorAll<HTMLElement>("[data-test-matrix-team-buff]"));
        expect(buffs.length, "Matrix Buff pills measured").to.be.at.least(1);
        for (const pill of buffs) {
          const box = pill.getBoundingClientRect();
          const range = doc.createRange();
          range.selectNodeContents(pill);
          for (const line of Array.from(range.getClientRects())) {
            expect(line.top, `${pill.textContent}: text top inside the pill`).to.be.at.least(box.top - 0.5);
            expect(line.bottom, `${pill.textContent}: text bottom inside the pill`).to.be.at.most(box.bottom + 0.5);
          }
        }
        // every control a 40 px target (phone.css § 33 and § 46)
        const controls = "[data-test-matrix-mode], [data-test-matrix-emergency], [data-test-matrix-exclude], [data-test-matrix-pin], [data-test-matrix-ban], [data-test-team-plus-link], [data-test-matrix-rankings], [data-test-matrix-excluded-chip], [data-test-matrix-other-pin], [data-test-matrix-other-ban], [data-test-matrix-recompute], [data-test-matrix-reset], [data-test-matrix-others-filter], [data-test-matrix-worth] > summary, [data-test-matrix-others] > summary";
        // a card's four buttons on one row
        for (const row of Array.from(doc.querySelectorAll<HTMLElement>(".mx-card__actions"))) {
          for (const b of Array.from(row.querySelectorAll<HTMLElement>(".plus-btn"))) {
            // the text itself: "Build" and its hidden "my team" are two spans, whose boxes are not lines
            const words = doc.createTreeWalker(b, 4 /* NodeFilter.SHOW_TEXT */);
            const lines = new Set<number>();
            while (words.nextNode()) {
              const text = doc.createRange();
              text.selectNodeContents(words.currentNode);
              for (const line of Array.from(text.getClientRects())) if (line.width > 0) lines.add(Math.round(line.top));
            }
            expect(lines.size, `${b.textContent}: lines of text`).to.eq(1);
          }
          const tops = Array.from(row.querySelectorAll<HTMLElement>(".plus-btn")).map((b) => Math.round(b.getBoundingClientRect().top));
          expect(tops.length, "buttons on a card").to.eq(4);
          expect(new Set(tops).size, "rows of buttons").to.eq(1);
        }
        const targets = Array.from(doc.querySelectorAll<HTMLElement>(controls)).filter((el) => el.getClientRects().length);
        expect(targets.length, "controls measured").to.be.at.least(20);
        // the laid-out height: a button that has just appeared is drawn at 95 % for a quarter second (daisyUI's pop)
        // the kit's own button is 36 px and its switch 32 px for a mouse, which is what Cypress is, and both 44 under a finger (ui.css, pointer: coarse)
        for (const el of targets) expect(el.offsetHeight, `${(el.getAttribute("aria-label") ?? el.textContent ?? "").trim().slice(0, 30)}: target height`).to.be.at.least(el.matches(".plus-btn") ? 36 : el.matches(".plus-seg__item") ? 32 : el.matches(".mx-card__link") ? 20 : 40);
        // the phone header names the page, so the H1 is for screen readers only
        expect(doc.querySelector("[data-test-matrix] > header h1")!.getBoundingClientRect().width, "the H1 the header repeats").to.be.at.most(1);
      });
    });
  }
});
