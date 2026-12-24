// Wuthering Tools+ resonator briefs (/kit and /kit/<name>, src/sim/kits/) in the v3 UI at the S26's 412 px and 130 %
// text: the list filters and searches, a brief opens from it, the "On your account" block reads the account, the
// brief's links lead to pages that exist, an unknown name and a failed load both say so, and nothing scrolls sideways.
// Seeded through onBeforeLoad with public data only: upstream's Cartethyia golden fixture (their build, nobody else).
import { configOptimizer } from "./calculator/data/Cartethyia/data";

const S26 = { width: 412, height: 915 };
const TITLE = " — Wuthering Waves Calculator & Optimizer";

function seed(options: { theme?: string; teammates?: boolean } = {}) {
  return {
    onBeforeLoad(win: Window) {
      win.sessionStorage.clear();
      const character = JSON.parse(configOptimizer.data.character);
      if (options.teammates) {
        // their two best teammates, set up the way a first weapon sets a character up (made-up records, not an account's)
        character.characters.Ciaccona = { weapon: "WoodlandAria" };
        character.characters.Chisa = { weapon: "Kumokiri" };
      }
      win.localStorage.setItem("character", JSON.stringify(character));
      win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false, ...(options.theme ? { theme: options.theme } : {}) };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
    onLoad(win: Window) {
      const style = win.document.createElement("style");
      style.textContent = "html { font-size: 130%; }";
      win.document.head.appendChild(style);
    },
  };
}

function expectNoHorizontalScroll(what: string): void {
  cy.window().then((win) => {
    expect(win.document.documentElement.scrollWidth, `${what} page width`).to.be.at.most(win.document.documentElement.clientWidth);
    expect(win.innerWidth, `${what} layout viewport`).to.eq(S26.width);
  });
}

type Rgba = [number, number, number, number];
/** The WCAG contrast of an element's text against what is painted behind it, colours read through a canvas (so oklch
 *  works) and backgrounds blended up to the page. `fgCss`: a mark's colour (a bar's fill, a ring) read against `el`'s background. */
function contrastOf(el: Element, fgCss?: string): number {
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
  const layers: Rgba[] = [];
  for (let node: Element | null = el; node; node = node.parentElement) {
    const c = rgba(win.getComputedStyle(node).backgroundColor);
    if (c[3] > 0) layers.push(c);
    if (c[3] >= 0.999) break;
  }
  let bg: Rgba = [1, 1, 1, 1];
  for (const c of layers.reverse()) bg = over(c, bg);
  const fg = over(rgba(fgCss ?? win.getComputedStyle(el).color), bg);
  const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

/** the pages a brief may link to */
const ROUTES = ["/kit", "/rankings", "/my-rankings", "/account", "/weapons", "/echo-plan", "/echo-lab", "/rotation", "/build-team", "/buffs"];

describe("resonator briefs", () => {
  beforeEach(() => cy.viewport(S26.width, S26.height));

  it("lists the briefs with the account's own first, and filters by element, role and search", () => {
    cy.visit("/kit", seed());
    cy.title().should("eq", `Resonator briefs${TITLE}`);
    cy.get("[data-test-kit-count]").invoke("text").should("match", /^\s*\d+ briefs · 1 on your account\s*$/);
    // the account's one character, with their sequence and weapon rank
    cy.get("[data-test-kit-mine] [data-test-kit-row]").should("have.length", 1);
    cy.get('[data-test-kit-mine] [data-test-kit-row="cartethyia"]').should("contain.text", "Cartethyia").and("contain.text", "S2 · Defier's Thorn R1");
    cy.get("[data-test-kit-others] [data-test-kit-row]").its("length").should("be.gte", 40);
    // a portrait grid: two tiles a row on the phone, each with the portrait and the element in words
    cy.get("[data-test-kit-others] [data-test-kit-row]").then(($t) => {
      const [a, b, c] = [...$t].map((t) => t.getBoundingClientRect());
      expect(Math.round(a!.top), "the first two tiles share a row").to.eq(Math.round(b!.top));
      expect(c!.top, "the third starts the next row").to.be.greaterThan(a!.bottom - 1);
    });
    cy.get('[data-test-kit-mine] [data-test-kit-row="cartethyia"] img').should("have.attr", "alt", "Cartethyia");
    cy.get('[data-test-kit-mine] [data-test-kit-row="cartethyia"]').should("contain.text", "Aero · Sword");
    expectNoHorizontalScroll("the list");

    // the chips fold behind one button on a phone (batch 31), so the resonators start on the first screen
    cy.get('[data-test-kit-element="Fusion"]').should("not.be.visible");
    cy.get("[data-test-filter-toggle]").click();
    // element: only that element is left, and their own row stays (they are Aero)
    cy.get('[data-test-kit-element="Fusion"]').click().should("have.attr", "aria-pressed", "true");
    cy.get('[data-test-kit-row="aemeath"]').should("exist");
    cy.get('[data-test-kit-row="cartethyia"]').should("not.exist");
    cy.get('[data-test-kit-row="jiyan"]').should("not.exist");
    cy.get("[data-test-kit-count]").invoke("text").should("match", /^\s*\d+ of \d+ briefs\s*$/);
    cy.get('[data-test-kit-element="all"]').click();

    // role: the sustain supports, not a main DPS
    cy.get('[data-test-kit-role="sustain"]').click();
    cy.get('[data-test-kit-row="shorekeeper"]').should("exist");
    cy.get('[data-test-kit-row="aemeath"]').should("not.exist");
    cy.get('[data-test-kit-role="all"]').click();

    // search, by the name the app shows
    cy.get("[data-test-kit-search]").type("aem");
    cy.get("[data-test-kit-row]").should("have.length", 1).first().should("have.attr", "data-test-kit-row", "aemeath");
    cy.get("[data-test-kit-search]").clear().type("rover aero");
    cy.get("[data-test-kit-row]").should("have.length", 1).first().should("have.attr", "data-test-kit-row", "aero-rover");

    // nothing matches: say so, and one tap brings the list back
    cy.get("[data-test-kit-search]").clear().type("zzz");
    cy.get("[data-test-kit-row]").should("not.exist");
    cy.get("[data-test-kit-empty]").should("contain.text", "No brief matches").and("contain.text", "zzz");
    cy.get("[data-test-kit-clear]").click();
    cy.get("[data-test-kit-search]").should("have.value", "");
    cy.get('[data-test-kit-row="cartethyia"]').should("exist");
    cy.location("search").should("eq", "");

    // the filters live in the address: Back from a brief lands on the list as it was left
    cy.get('[data-test-kit-element="Fusion"]').click();
    cy.get('[data-test-kit-role="main"]').click();
    cy.location("search").should("eq", "?element=Fusion&role=main");
    cy.get('[data-test-kit-row="aemeath"]').click();
    cy.location("pathname").should("eq", "/kit/aemeath");
    cy.go("back");
    cy.location("pathname").should("eq", "/kit");
    cy.location("search").should("eq", "?element=Fusion&role=main");
    cy.get('[data-test-kit-element="Fusion"]').should("have.attr", "aria-pressed", "true");
    cy.get('[data-test-kit-role="main"]').should("have.attr", "aria-pressed", "true");
    cy.get('[data-test-kit-row="cartethyia"]').should("not.exist");
    cy.get('[data-test-kit-row="aemeath"]').should("exist");
    // an address that names an element no brief has filters nothing out
    cy.visit("/kit?element=Plasma&role=boss&q=aem", seed());
    cy.get("[data-test-kit-row]").should("have.length", 1).first().should("have.attr", "data-test-kit-row", "aemeath");
    cy.get('[data-test-kit-element="all"]').should("have.attr", "aria-pressed", "true");
    cy.get('[data-test-kit-role="all"]').should("have.attr", "aria-pressed", "true");
  });

  it("opens a brief from the list: every section, read against the account, with links that lead somewhere", () => {
    cy.visit("/kit", seed());
    cy.get('[data-test-kit-row="cartethyia"]').click();
    cy.location("pathname").should("eq", "/kit/cartethyia");
    cy.title().should("eq", `Cartethyia: resonator brief${TITLE}`);
    cy.get("[data-test-kit-title]").should("have.text", "Cartethyia");
    // the header: their portrait, and what the account holds in short (known before the briefs load)
    cy.get("[data-test-kit-head] img").should("have.attr", "alt", "Cartethyia");
    cy.get("[data-test-kit-head-own]").invoke("text").invoke("trim").should("eq", "Yours: S2 R1");
    cy.get("[data-test-kit-head]").should(($h) => expect($h[0]!.getBoundingClientRect().height, "the header's height on a phone").to.be.lessThan(220));
    cy.get("[data-test-kit-account]", { timeout: 20000 }).should("be.visible");

    // whose figures these are, and in which unit
    cy.get("[data-test-kit-basis]").should("contain.text", "wuwa_calc's team DPS").and("contain.text", "Riley's standard builds").and("contain.text", "not your account's");

    // on your account: owned at S2 with their weapon; alone, so Riley's best team and who is missing; no roster ranking saved
    cy.get("[data-test-kit-owned]").should("not.exist"); // the header and the build's lines say it
    cy.get("[data-test-kit-next]").invoke("text").should("match", /^You are at S2\. No sequence changes how Cartethyia is played/);
    // Riley's c37c7f4 had Buling · Aero Rover among Cartethyia's top teams, which every account can field (4★ and Rover);
    // Riley's 4745416 (2026-12-01) put a Cartethyia + Lynae line in its place, so an account with Cartethyia alone is told
    // Riley's best team and who of it is missing (onAccount.test.ts reads the line itself)
    cy.get("[data-test-kit-missing-members]").invoke("text").invoke("trim")
      .should("match", /^You cannot field one of Cartethyia's top teams yet\. For this one you are missing .+\./);
    cy.get("[data-test-kit-account] [data-test-kit-team]").first().should("contain.text", "Cartethyia");
    cy.get("[data-test-kit-ranked]").should("not.exist");
    cy.get("[data-test-kit-rank]").should("have.attr", "href", "/my-rankings");
    cy.get('[data-test-kit-link="cost"]').should("have.attr", "href", "/account?focus=Cartethyia&section=cost");
    cy.get('[data-test-kit-link="weapons"]').should("have.attr", "href", "/weapons?focus=Cartethyia");
    cy.get('[data-test-kit-link="echo-plan"]').should("have.attr", "href", "/echo-plan");
    // no team the account can field, so no build link (a fieldable team gets one: the test further down, with teammates)
    cy.get('[data-test-kit-link="build"]').should("not.exist");

    // the sections of the brief
    cy.get("[data-test-kit-role-section]").should("contain.text", "Cartethyia is a main DPS");
    cy.get("[data-test-kit-loop]").its("length").should("be.gte", 1);
    cy.get("[data-test-kit-cue]").invoke("attr", "href").should("match", /^\/rotation#chars=[A-Za-z]+,[A-Za-z]+,[A-Za-z]+$/);
    cy.get("[data-test-kit-no-changes]").should("be.visible");
    // all six in words are a fold under the strip, which says them one by one
    cy.get("[data-test-kit-every-sequence]").should("not.have.attr", "open");
    cy.get("[data-test-kit-sequence]").should("have.length", 6);
    // the build in seven lines, each against what the account wears, and how old the figures are; the rest behind one line
    cy.get("[data-test-kit-age]").invoke("text").should("match", /^From version \d\.\d, [A-Z][a-z]{2} \d+/);
    cy.get('[data-test-kit-glance="weapon"]').should("contain.text", "Defier's Thorn").find("[data-test-kit-glance-ok]").should("exist");
    cy.get('[data-test-kit-glance="mains"]').invoke("text").should("match", /4: .+ · 1: /);
    cy.get('[data-test-kit-glance="energy"]').should("contain.text", "About").and("contain.text", "yours:");
    cy.get("[data-test-kit-build-more]").should("not.have.attr", "open");
    cy.get("[data-test-kit-build-more]").should("contain.text", "Substats, in order").and("contain.text", "Riley's standard order");
    cy.get("[data-test-kit-compare-mains]").invoke("attr", "href").should("match", /^\/rankings#r=.*Cartethyia.*&cm=Cartethyia$/);
    // ten Team Costs: Riley's nine and the fork's own S6R5 DPS · S2R1 team (in the briefs since the 87afee7 regeneration)
    // the one that fits the account and the first of the others stand out, eight are one fold
    cy.get("[data-test-kit-cost]").should("have.length", 10);
    cy.get("[data-test-kit-other-costs]").should("not.have.attr", "open");
    cy.get("[data-test-kit-other-costs] > summary").should("contain.text", "At the other 8 Team Costs");
    cy.get("[data-test-kit-other-costs] [data-test-kit-cost]").should("have.length", 8);
    cy.get('[data-test-kit-other-costs] [data-test-kit-cost="s2r1mdps"]').should("not.exist");
    // and as wide in the fold as out of it (the fold's reading width cut them short on a desktop)
    cy.get("[data-test-kit-other-costs]").invoke("attr", "open", "open");
    cy.get("[data-test-kit-teams]").should(($teams) => {
      const width = (selector: string) => $teams.find(selector)[0]!.getBoundingClientRect().width;
      expect(width("[data-test-kit-other-costs] [data-test-kit-cost]"), "a card in the fold").to.be.greaterThan(width(".kit-list > [data-test-kit-cost]") - 40);
    });
    cy.get("[data-test-kit-other-costs]").invoke("removeAttr", "open");
    // the card that stands open is the Team Cost the account's team is read at. With no top team it can field (Riley's
    // 4745416), that is Riley's best team at the Team Cost nearest to S2 (one main DPS at S2), the one marked "nearest to
    // yours", and only that one; the rest are one line each (on c37c7f4 it was S6R1 DPS, where Buling · Aero Rover stood)
    cy.get('[data-test-kit-cost="s2r1mdps"]').should("have.attr", "open");
    cy.get('[data-test-kit-cost="s6r1mdps"]').should("not.have.attr", "open");
    cy.get('[data-test-kit-cost="s2r1mdps"] > summary').should("contain.text", "nearest to yours");
    cy.get('[data-test-kit-cost="s6r1mdps"] > summary').should("not.contain.text", "nearest to yours");
    cy.get('[data-test-kit-cost="s2r1mdps"] [data-test-kit-team]').its("length").should("be.gte", 1);
    cy.get('[data-test-kit-cost="s2r1mdps"] [data-test-kit-team-dps]').first().invoke("text").should("match", /^[\d.,]+[KM]? team DPS, wuwa_calc$/);
    cy.get('[data-test-kit-cost="s2r1mdps"] [data-test-kit-team]').first().should("contain.text", "S2");
    cy.get('[data-test-kit-cost="s0r1"]').should("not.have.attr", "open");
    cy.get('[data-test-kit-cost="s0r1"] > summary').invoke("text").should("match", /S0R1 all.+ · .+team DPS/);
    cy.get('[data-test-kit-cost="s6r5"]').should("not.have.attr", "open");
    cy.get("[data-test-kit-ladder-seq]").should("contain.text", "Team DPS").and("contain.text", "S6");
    // the ladder's charts: a bar per row of each table, labelled with the table's own figure; their S2 marked, the biggest step said
    cy.get("[data-test-kit-ladder-seq] > span").then(($cells) => {
      const figures = [...$cells].slice(4).filter((_, i) => i % 4 === 1).map((c) => c.textContent!.trim());
      cy.get('[data-test-kit-chart="seq"] [data-test-kit-chart-bar]').should("have.length", figures.length);
      cy.get('[data-test-kit-chart="seq"] [data-test-kit-chart-value]').then(($v) => expect([...$v].map((v) => v.textContent!.trim())).to.deep.eq(figures));
    });
    cy.get('[data-test-kit-chart="seq"] [data-test-kit-chart-bar="S2"]').should("have.attr", "data-test-kit-chart-marks").and("contain", "you");
    cy.get('[data-test-kit-chart="seq"] [data-test-kit-chart-bar="S2"]').should("contain.text", "you are here");
    cy.get('[data-test-kit-chart="seq"] [data-test-kit-chart-marks~="you"]').should("have.length", 1);
    cy.get("[data-test-kit-ladder-biggest]").invoke("text").should("match", /^The biggest step is S\d to S\d: \+\d+\.\d% team DPS over S\d\.$/);
    cy.get('[data-test-kit-ladder-figures="seq"]').should("not.have.attr", "open");
    cy.get("[data-test-kit-ladder-weapons] > span").then(($cells) => {
      cy.get('[data-test-kit-chart="weapons"] [data-test-kit-chart-bar]').should("have.length", ($cells.length - 3) / 3);
    });
    cy.get('[data-test-kit-chart="weapons"] [data-test-kit-chart-marks~="held"]').should("have.length", 1).and("contain.text", "Defier's Thorn");
    cy.get('[data-test-kit-chart="weapons"] [data-test-kit-chart-bar="Defier\'s Thorn"]').should("have.attr", "data-test-kit-chart-marks", "held you");
    cy.get("[data-test-kit-cost-bar]").should("have.length", 10);
    // the strip reads their S2: S1 and S2 had, S2 theirs
    cy.get('[data-test-kit-strip-step="2"]').should("have.attr", "data-test-kit-strip-marks", "have current");
    cy.get('[data-test-kit-strip-step="1"]').should("have.attr", "data-test-kit-strip-marks", "have");
    cy.get('[data-test-kit-strip-step="3"]').should("have.attr", "data-test-kit-strip-marks", "");
    cy.get("[data-test-kit-signature]").should("contain.text", "the signature");
    expectNoHorizontalScroll("the brief");

    // a collapsed Team Cost opens on a tap and shows its best team; the others open on a second tap
    cy.get("[data-test-kit-other-costs] > summary").click();
    cy.get('[data-test-kit-cost="s6r5"] > summary').click();
    cy.get('[data-test-kit-cost="s6r5"] [data-test-kit-team]').first().should("be.visible").and("contain.text", "S6");
    // (a closed <details> keeps its content laid out but unpainted, which Cypress calls visible and which still has a
    // height: the fold's own `open` and the browser's checkVisibility() are what say it is shut)
    cy.get('[data-test-kit-more-teams="s6r5"]').should("not.have.attr", "open");
    cy.get('[data-test-kit-cost="s6r5"] [data-test-kit-team]').eq(1).should(($t) => expect($t[0]!.checkVisibility(), "a folded team is painted").to.eq(false));
    cy.get('[data-test-kit-more-teams="s6r5"] > summary').invoke("text").should("match", /^\d more teams? at S6R5 all$/);
    cy.get('[data-test-kit-more-teams="s6r5"] > summary').click();
    cy.get('[data-test-kit-more-teams="s6r5"]').should("have.attr", "open");
    cy.get('[data-test-kit-cost="s6r5"] [data-test-kit-team]').eq(1).should(($t) => expect($t[0]!.checkVisibility(), "an unfolded team is painted").to.eq(true));
    expectNoHorizontalScroll("the brief with a Team Cost and its other teams open");

    // every link inside the brief goes to a page of the app
    cy.get("[data-test-kit-brief] a[href]").each(($a) => {
      const href = $a.attr("href")!;
      if (href.startsWith("#")) return; // the section chips
      const path = href.split(/[?#]/)[0]!;
      expect(ROUTES.some((r) => path === r || path.startsWith(`${r}/`)), href).to.eq(true);
    });

    // Riley's table at that Team Cost, on the teams with these three
    cy.get('[data-test-kit-cost="s0r1"] [data-test-kit-team-rankings]').first().invoke("attr", "href").should("match", /^\/rankings#r=[A-Za-z]+,[A-Za-z]+,[A-Za-z]+$/);
    cy.get('[data-test-kit-cost="s2r1mdps"] [data-test-kit-team-rankings]').first().invoke("attr", "href").should("match", /^\/rankings#tc=s2m&r=/);
    cy.get('[data-test-kit-cost="s6r5"] [data-test-kit-team-rankings]').first().invoke("attr", "href").should("match", /^\/rankings#tc=s6r5&r=/);
    cy.get('[data-test-kit-cost="s2r1mdps"] [data-test-kit-team-mine]').first().invoke("attr", "href").should("match", /^\/rankings#tc=mine&r=.+&sb=m$/);
  });

  it("a phone: the build on the first screen, and the section list stays under the header with the section on screen marked", () => {
    cy.visit("/kit/cartethyia", seed());
    cy.get("[data-test-kit-account]", { timeout: 20000 }).should("be.visible");
    // whose figures these are is one line that opens; the build is on the first screen down to its Energy Regen
    cy.get("[data-test-kit-basis]").should("not.have.attr", "open");
    cy.get('[data-test-kit-glance="energy"]').should(($d) => expect($d[0]!.getBoundingClientRect().top, "the build's lines on the first screen").to.be.lessThan(S26.height - 92));
    // one row that slides sideways inside itself, never the page
    cy.get(".kit-toc").should(($t) => {
      const links = $t[0]!.querySelectorAll("[data-test-kit-jump]");
      const tops = new Set([...links].map((a) => Math.round(a.getBoundingClientRect().top)));
      expect(tops.size, "the section chips in one row").to.eq(1);
    });
    expectNoHorizontalScroll("the brief");
    // jump to a section far down: the list stays at the top, under the phone header, and marks where the reader is
    cy.get('[data-test-kit-jump="kit-teams"]').click();
    cy.get('[data-test-kit-jump="kit-teams"]').should("have.attr", "aria-current", "location");
    cy.window().should((win) => expect(win.scrollY, "the page scrolled").to.be.greaterThan(1500));
    cy.get(".kit-toc").should(($t) => {
      const doc = $t[0]!.ownerDocument;
      const navH = parseFloat(doc.defaultView!.getComputedStyle(doc.documentElement).getPropertyValue("--nav-h")) || 0;
      const top = $t[0]!.getBoundingClientRect().top;
      expect(top, "the list sits right under the phone header").to.be.within(navH - 2, navH + 2);
      expect(top, "the phone header is there").to.be.greaterThan(40);
    });
    cy.get("#kit-teams").should(($s) => {
      const toc = $s[0]!.ownerDocument.querySelector(".kit-toc")!.getBoundingClientRect();
      expect($s[0]!.getBoundingClientRect().top, "the section lands below the list, not behind it").to.be.at.least(toc.bottom - 1);
    });
    // scrolling back marks the section on screen again
    cy.get("#kit-account").then(($s) => $s[0]!.scrollIntoView({ block: "start" }));
    cy.get('[data-test-kit-jump="kit-account"]').should("have.attr", "aria-current", "location");
    cy.get(".kit-toc [aria-current]").should("have.length", 1);
  });

  it("a wide screen: the section list is a column beside the brief that stays in sight, and the text keeps its read width", () => {
    cy.viewport(1440, 900);
    cy.visit("/kit/cartethyia", seed());
    cy.get("[data-test-kit-account]", { timeout: 20000 }).should("be.visible");
    const beside = (): void => {
      cy.get(".kit-toc").should(($t) => {
        const toc = $t[0]!.getBoundingClientRect();
        const card = $t[0]!.ownerDocument.querySelector("[data-test-kit-account]")!.getBoundingClientRect();
        const last = [...$t[0]!.querySelectorAll("[data-test-kit-jump]")].at(-1)!.getBoundingClientRect();
        expect(toc.right, "the list is left of the brief, not over it").to.be.at.most(card.left);
        expect(last.bottom, "every section in sight").to.be.at.most(900);
        expect(toc.top, "beside the top of the brief, under its header").to.be.within(0, 400);
      });
    };
    beside();
    cy.get("[data-test-kit-account]").should(($c) => {
      const doc = $c[0]!.ownerDocument;
      const rem = parseFloat(doc.defaultView!.getComputedStyle(doc.documentElement).fontSize);
      expect($c[0]!.getBoundingClientRect().width, "the text keeps the read width (60rem at most)").to.be.within(500, 60 * rem - 3 * 16 + 1);
    });
    cy.get('[data-test-kit-jump="kit-teams"]').click();
    cy.get('[data-test-kit-jump="kit-teams"]').should("have.attr", "aria-current", "location");
    cy.window().should((win) => expect(win.scrollY, "the page scrolled").to.be.greaterThan(1000));
    cy.get("[data-test-kit-jump]").first().should("be.visible");
    cy.get(".kit-toc").should(($t) => expect($t[0]!.getBoundingClientRect().top, "the list stays at the top").to.be.within(0, 60));
    cy.document().should((doc) => expect(doc.documentElement.scrollWidth, "no sideways scroll").to.be.at.most(doc.documentElement.clientWidth));
  });

  it("the brief's links arrive: Cost to max opens their drawer, whose Kit brief link comes back", () => {
    cy.visit("/kit/cartethyia", seed());
    cy.get('[data-test-kit-link="cost"]', { timeout: 20000 }).click();
    cy.location("pathname").should("eq", "/account");
    cy.get("[data-test-account-drawer]", { timeout: 60000 }).should("have.attr", "open");
    // on its own line under the meta line, a tap target of a finger's height
    cy.get("[data-test-account-drawer] [data-test-account-open-kit]").should("have.attr", "href", "/kit/cartethyia").and(($a) => {
      expect($a[0]!.getBoundingClientRect().height, "the link's height").to.be.at.least(30);
      expect($a[0]!.getBoundingClientRect().top, "below the meta line").to.be.at.least($a.prev()[0]!.getBoundingClientRect().bottom - 6);
    });
    cy.get("[data-test-account-drawer] [data-test-account-open-kit]").click();
    cy.location("pathname").should("eq", "/kit/cartethyia");
    cy.get("[data-test-kit-title]").should("have.text", "Cartethyia");

    // the team's link into Team rankings lands on Riley's table with the team's three resonators picked
    // the Team Cost nearest to the account's S2 stands open while no top team is one it can field (the test above); a
    // card that stands closed is opened first (a tap on an open one would close it)
    cy.get('[data-test-kit-cost="s2r1mdps"]', { timeout: 20000 }).then(($d) => {
      if (!$d.attr("open")) cy.wrap($d).find("> summary").click();
    });
    cy.get('[data-test-kit-cost="s2r1mdps"]').should("have.attr", "open");
    cy.get('[data-test-kit-cost="s2r1mdps"] [data-test-kit-team-rankings]').first().click();
    cy.location("pathname").should("eq", "/rankings");
    cy.location("hash").should("match", /^#tc=s2m&r=.*Cartethyia/);
  });

  it("a resonator who is not on the account, an address under another name, and a name nobody has", () => {
    cy.visit("/kit/aemeath", seed());
    cy.get("[data-test-kit-owned]", { timeout: 20000 }).should("have.text", "Aemeath is not on your account in this app: their weapon slot is empty.");
    cy.get("[data-test-kit-head-own]").should("not.exist");
    // the S1–S6 strip: S1 changes their opener, it opens selected with its note; a tap shows another step's
    cy.get("[data-test-kit-strip-step]").should("have.length", 6);
    cy.get('[data-test-kit-strip-step="1"]').should("have.attr", "data-test-kit-strip-marks", "change").and("have.attr", "aria-pressed", "true");
    cy.get('[data-test-kit-strip-step="3"]').should("have.attr", "data-test-kit-strip-marks", "");
    cy.get("[data-test-kit-strip-note]").should("contain.text", "S1 · ").and("contain.text", "new opener");
    cy.get('[data-test-kit-strip-step="3"]').click().should("have.attr", "aria-pressed", "true");
    cy.get("[data-test-kit-strip-note]").should("contain.text", "S3 · ").and("not.contain.text", "new opener");
    cy.get('[data-test-kit-change="1-chain"]').should("exist"); // the text list stays under the strip
    cy.get('[data-test-kit-chart="seq"] [data-test-kit-chart-marks~="you"]').should("not.exist");
    cy.get('[data-test-kit-link="cost"]').should("not.exist");
    cy.get('[data-test-kit-link="rank"]').should("exist");
    cy.get("[data-test-kit-changes] [data-test-kit-change]").should("have.length", 1).first().should("contain.text", "S1 changes only the opener");
    expectNoHorizontalScroll("a brief of a resonator not owned");

    // an app key is an address too: it settles on the brief's own
    cy.visit("/kit/RoverAeroMale", seed());
    cy.location("pathname").should("eq", "/kit/aero-rover");
    cy.get("[data-test-kit-title]").invoke("text").should("match", /^Aero Rover/);

    cy.visit("/kit/nobody-at-all", seed());
    cy.get("[data-test-kit-missing]").should("contain.text", "No brief for “nobody-at-all”");
    cy.get("[data-test-kit-missing] a").should("have.attr", "href", "/kit");
    cy.get("[data-test-kit-account]").should("not.exist");
  });

  it("with their teammates set up: the team the account can field, read at the Team Cost nearest to their sequence, and links that carry it", () => {
    cy.visit("/kit/cartethyia", seed({ teammates: true }));
    cy.get("[data-test-kit-account]", { timeout: 20000 }).should("be.visible");
    cy.get("[data-test-kit-missing-members]").should("not.exist");
    // Cartethyia · Ciaccona + Chisa, them at S2: Riley's figure at the cost that runs one main DPS at S2
    cy.get("[data-test-kit-account] [data-test-kit-team]").first().should("contain.text", "Cartethyia · Ciaccona + Chisa").and("contain.text", "S2 · Defier's Thorn R1");
    // below 100K the figure carries one decimal (85.7K on Riley's c37c7f4)
    cy.get("[data-test-kit-account] [data-test-kit-team-dps]").first().invoke("text").should("match", /^\d+(\.\d)?K team DPS, wuwa_calc$/);
    cy.get("[data-test-kit-team-basis]").should("contain.text", "is wuwa_calc's figure on Riley's standard builds at S2R1 DPS · R1 supports, the Team Cost nearest to your sequence, not on yours.");
    cy.get("[data-test-kit-rank]").should("have.attr", "href", "/my-rankings");
    cy.get('[data-test-kit-link="build"]').invoke("attr", "href").should("match", /^\/build-team\?members=(Ciaccona|Chisa|Cartethyia),(Ciaccona|Chisa|Cartethyia),(Ciaccona|Chisa|Cartethyia)&only=Cartethyia$/);
    cy.get('[data-test-kit-link="rotation"]').invoke("attr", "href").should("match", /^\/rotation#chars=(Ciaccona|Chisa|Cartethyia),/);
    cy.get("[data-test-kit-cue]").should("contain.text", "Cartethyia · Ciaccona + Chisa");
    // the list counts all three as the account's
    cy.visit("/kit", seed({ teammates: true }));
    cy.get("[data-test-kit-mine] [data-test-kit-row]").should("have.length", 3);
    expectNoHorizontalScroll("the list with three on the account");
  });

  it("reads at AA contrast on a light and a dark theme: links, chips, pills and the small print", () => {
    for (const theme of ["light", "dark"]) {
      cy.visit("/kit/cartethyia", seed({ theme, teammates: true }));
      cy.get("[data-test-kit-account]", { timeout: 20000 }).should("be.visible");
      cy.get("html").should("have.attr", "data-theme", theme);
      cy.get("[data-test-kit-brief]").find(".kit-link, .kit-pill, .kit-chip, .kit-muted, .kit-note, .kit-sub, .kit-team__unit, .kit-th, dt, .kit-chart__label, .kit-chart__value, .kit-chart__note, .kit-chart__mark").each(($el) => {
        if (!$el.text().trim()) return;
        expect(contrastOf($el[0]!), `${theme}: "${$el.text().trim().slice(0, 40)}" (${$el[0]!.className})`).to.be.at.least(4.5);
      });
      cy.visit("/kit", seed({ theme, teammates: true }));
      cy.get("[data-test-kit-list]").find(".kit-row__name, .kit-chip, .kit-pill, .kit-muted, .kit-intro").each(($el) => {
        expect(contrastOf($el[0]!), `${theme} list: "${$el.text().trim().slice(0, 40)}" (${$el[0]!.className})`).to.be.at.least(4.5);
      });
    }
  });

  it("a tile's caption sits on its element tint, so it takes the tinted-surface floor (4.03 : 1 in dark before)", () => {
    // contrastOf reads background colours, not the tile's element gradient: check the floor the gradient needs instead
    // (a11y.css --wt-muted-tint, measured for each theme against a tinted surface)
    for (const theme of ["dark", "black", "gruvbox"]) {
      cy.visit("/kit", seed({ theme }));
      cy.get("html").should("have.attr", "data-theme", theme);
      cy.get(".kit-tile__el").should("have.length.at.least", 1).each(($el) => {
        const win = $el[0]!.ownerDocument.defaultView!;
        const floor = parseFloat(win.getComputedStyle($el[0]!.ownerDocument.documentElement).getPropertyValue("--wt-muted-tint"));
        const alpha = /\/\s*([\d.]+)\s*\)$/.exec(win.getComputedStyle($el[0]!).color)?.[1];
        expect(alpha === undefined ? 1 : parseFloat(alpha), `${theme}: "${$el.text().trim()}"'s text alpha`).to.be.at.least(floor - 0.001);
      });
    }
  });

  it("draws its chart marks at 3:1 in light, dark and Gruvbox dark, and the account's own bar like the rest, marked by a ring and words, not green", () => {
    for (const theme of ["light", "dark", "gruvbox"]) {
      cy.visit("/kit/cartethyia", seed({ theme }));
      cy.get('[data-test-kit-chart="seq"] [data-test-kit-chart-bar="S2"]', { timeout: 20000 }).should("contain.text", "you are here");
      cy.get("html").should("have.attr", "data-theme", theme);
      cy.get("#kit-ladder").then(($card) => {
        const card = $card[0]!;
        const win = card.ownerDocument.defaultView!;
        const fill = (el: Element): string => win.getComputedStyle(el).fill;
        const own = card.querySelector('[data-test-kit-chart="seq"] [data-test-kit-chart-bar="S2"] rect')!;
        const other = card.querySelector('[data-test-kit-chart="seq"] [data-test-kit-chart-bar="S1"] rect')!;
        // the own bar is the chart's colour (green would read as "good" on a damage chart); the ring and the words say "yours"
        expect(fill(own), `${theme}: the own bar's fill`).to.eq(fill(other));
        card.querySelectorAll(".kit-chart__bar").forEach((r) => expect(contrastOf(card, fill(r)), `${theme}: bar ${r.closest("[data-test-kit-chart-bar]")!.getAttribute("data-test-kit-chart-bar")}`).to.be.at.least(3));
        const ring = win.getComputedStyle(card.querySelector('[data-test-kit-chart="seq"] .kit-chart__row--you .kit-chart__track')!).boxShadow.match(/(?:rgba?|oklch|oklab|color)\([^)]*\)/)![0];
        expect(contrastOf(card, ring), `${theme}: the own bar's ring`).to.be.at.least(3);
      });
      cy.get("[data-test-kit-strip]").then(($strip) => {
        const win = $strip[0]!.ownerDocument.defaultView!;
        const card = $strip[0]!.closest(".kit-card")!;
        const have = $strip[0]!.querySelector('[data-test-kit-strip-marks~="have"]')!;
        const current = $strip[0]!.querySelector('[data-test-kit-strip-marks~="current"]')!;
        expect(contrastOf(have, win.getComputedStyle(have).borderBottomColor), `${theme}: the strip's "you have it" edge`).to.be.at.least(3);
        expect(contrastOf(card, win.getComputedStyle(current).outlineColor), `${theme}: the strip's ring on your sequence`).to.be.at.least(3);
      });
      // a sequence that reads lower than the one below (Suisui's S3 in Riley's run): its bar, in the state colour, at 3:1
      cy.visit("/kit/suisui", seed({ theme }));
      cy.get('[data-test-kit-chart="seq"] [data-test-kit-chart-bar="S3"]', { timeout: 20000 }).should("contain.text", "lower than the one below");
      cy.get("#kit-ladder").then(($card) => {
        const lower = $card[0]!.querySelector(".kit-chart__bar--lower")!;
        expect(contrastOf($card[0]!, $card[0]!.ownerDocument.defaultView!.getComputedStyle(lower).fill), `${theme}: the lower bar`).to.be.at.least(3);
      });
    }
  });

  it("a ladder that starts above S0 (Jianxin's, at S2) draws no S0 or S1 and says so; one that starts at S0 says nothing", () => {
    cy.visit("/kit/jianxin", seed());
    cy.get('[data-test-kit-chart="seq"] [data-test-kit-chart-bar]', { timeout: 20000 }).first().should("have.attr", "data-test-kit-chart-bar", "S2");
    cy.get('[data-test-kit-chart="seq"] [data-test-kit-chart-bar="S0"], [data-test-kit-chart="seq"] [data-test-kit-chart-bar="S1"]').should("not.exist");
    cy.get("[data-test-kit-ladder-from]").should("contain.text", "starts at S2").and("contain.text", "S0 to S1 are not in it");
    cy.visit("/kit/cartethyia", seed());
    cy.get('[data-test-kit-chart="seq"] [data-test-kit-chart-bar="S0"]', { timeout: 20000 }).should("exist");
    cy.get("[data-test-kit-ladder-from]").should("not.exist");
  });

  it("Lily: their released kit with no 3.8 beta note, no press listed short of its gauge, where their figures are on Riley's table, and one main echo per loop", () => {
    cy.visit("/kit/lily", seed());
    cy.get("[data-test-kit-account]", { timeout: 20000 }).should("be.visible");
    // Riley's engine had their 3.8 beta kit until the 2026-11-21 update, and the brief opened with a note saying so
    cy.get("[data-test-kit-differs]").should("not.exist");
    // their Woven heavies get their 300 Forte gauge on the released kit; their Outro short of Concerto in one team is left
    // Riley's rebuilt engine (c37c7f4) no longer reports a press short of its gauge: no brief carries the list
    cy.get("[data-test-kit-unmet]").should("not.exist");
    // where their figures can be found on Riley's table, and in which column
    cy.get("[data-test-kit-table-hint]").should("contain.text", "“Avg damage / rotation” heading there for team DPS");
    // since Riley's f63d70a the table's figure (the solver's) and this page's (the fight the engine plays) differ for
    // some teams, up to about 6 %: the hint says so instead of calling the two one figure
    cy.get("[data-test-kit-table-hint]").should("contain.text", "the solver's estimate").and("not.contain.text", "the figure on this page");
    // a support's Team Costs raise the main DPS, not them: said, since their own S2 reads another figure in the ladder
    cy.get("[data-test-kit-support-costs]").should("contain.text", "raise the main DPS of each team, not Lily");
    // a brief whose engine kit is the released game's says nothing of the kind
    cy.visit("/kit/cartethyia", seed());
    cy.get("[data-test-kit-account]", { timeout: 20000 }).should("be.visible");
    cy.get("[data-test-kit-differs]").should("not.exist");
    cy.get("[data-test-kit-support-costs]").should("not.exist"); // they are a main DPS
    cy.get("[data-test-kit-unmet]").should("not.exist");
    // a 4★ support is S6 at every Team Cost on Riley's table: the line would be wrong there
    cy.visit("/kit/sanhua", seed());
    cy.get("[data-test-kit-account]", { timeout: 20000 }).should("be.visible");
    cy.get("[data-test-kit-support-costs]").should("not.exist");
    // the loop names the main echoes a build may carry as one step
    cy.visit("/kit/lily", seed());
    cy.get("[data-test-kit-loop]", { timeout: 20000 }).first().find(".kit-step__press").then(($p) => expect([...$p].filter((x) => x.textContent!.trim() === "Echo Skill")).to.have.length(1));
    expectNoHorizontalScroll("Lily's brief");
  });

  it("a kit with several builds: the switch changes the build and its loop, and the address keeps the choice", () => {
    cy.visit("/kit/anna", seed());
    cy.get("select[data-test-kit-build-pick] option", { timeout: 20000 }).should("have.length", 3);
    cy.get("[data-test-kit-build]").invoke("attr", "data-test-kit-build").then((lead) => {
      const other = lead === "ANNA_CONCORD" ? "ANNA_RUPTURE_MDPS" : "ANNA_CONCORD";
      cy.get("select[data-test-kit-build-pick]").select(other);
      cy.get("[data-test-kit-build]").should("have.attr", "data-test-kit-build", other);
      cy.location("search").should("eq", `?build=${other.toLowerCase()}`);
      cy.get("[data-test-kit-loop]").first().find(".kit-h3").should("contain.text", other === "ANNA_CONCORD" ? "Concord" : "main DPS");
      cy.reload();
      cy.get("[data-test-kit-build]", { timeout: 20000 }).should("have.attr", "data-test-kit-build", other);
      cy.get("select[data-test-kit-build-pick]").select(lead!);
      cy.location("search").should("eq", "");
    });
    // a resonator the account lacks: the build alone, no ticks and no "yours"
    cy.get('[data-test-kit-glance="weapon"]').should("not.contain.text", "yours").find("[data-test-kit-glance-ok]").should("not.exist");
    // no marker and no engine word in the steps
    cy.get("[data-test-kit-steps]").invoke("text").should("not.match", /Marker|Resolver|Echo - /);
  });

  it("the stats to aim for, which skills first and who instead: worked out on the player's build, the last two only when opened", () => {
    cy.visit("/kit/cartethyia", seed());
    cy.get('[data-test-kit-glance="aim"]:not([aria-hidden])', { timeout: 20000 }).should("contain.text", "Crit Rate").and("contain.text", "good to perfect substats");
    cy.get("[data-test-kit-skills-list]").should("not.exist");
    cy.get("[data-test-kit-skills] summary").click();
    cy.get("[data-test-kit-skills-list] li", { timeout: 30000 }).should("have.length", 5).first().invoke("text").should("match", /\+\d+\.\d%/);
    cy.get("[data-test-kit-skills-all]").should("have.attr", "href").and("match", /^\/account\?focus=Cartethyia&section=levels$/);
    cy.get("[data-test-kit-instead-slot]").should("not.exist");
    cy.get("[data-test-kit-instead] summary").first().click();
    cy.get("[data-test-kit-instead-slot]").should("have.length", 3);
    cy.get("[data-test-kit-instead-row]").first().invoke("text").should("match", /[+−-]\d+\.\d%|the same/);
    cy.get("[data-test-kit-instead]").first().should("contain.text", "Brings +"); // the Buff finder's row, once it has loaded
  });

  it("another tab saves levels and unequips the echoes: the open skill order and the build's lines follow", () => {
    cy.visit("/kit/cartethyia", seed());
    cy.get('[data-test-kit-glance="aim"]:not([aria-hidden])', { timeout: 20000 }).should("contain.text", "your gear").and("contain.text", "yours:");
    cy.get("[data-test-kit-skills] summary").click();
    cy.get("[data-test-kit-skills-list] li", { timeout: 30000 }).should("have.length", 5).first().should("not.contain.text", "yours:");
    cy.window().then((win) => {
      const write = (key: string, change: (state: any) => void) => {
        const oldValue = win.localStorage.getItem(key)!;
        const state = JSON.parse(oldValue);
        change(state);
        const newValue = JSON.stringify(state);
        win.localStorage.setItem(key, newValue);
        win.dispatchEvent(new win.StorageEvent("storage", { key, oldValue, newValue, storageArea: win.localStorage }));
      };
      write("character", (st) => Object.assign(st.characters.Cartethyia, { characterLevel: "90", talents: { basic: 6, skill: 6, forte: 6, liberation: 6, intro: 6 }, echoes: {} }));
    });
    cy.get("[data-test-kit-skills-list] li", { timeout: 30000 }).first().should("contain.text", "yours: 6");
    cy.get("[data-test-kit-skills-next]").should("contain.text", "Next to buy: ");
    cy.get('[data-test-kit-glance="set"]').should("contain.text", "no echoes on");
    cy.get('[data-test-kit-glance="aim"]:not([aria-hidden])', { timeout: 20000 }).should("not.contain.text", "your gear");
  });

  it("no account: nobody is called the player's, and the build stands alone", () => {
    cy.visit("/kit/sanhua", { onBeforeLoad: (win) => { seed().onBeforeLoad(win); win.localStorage.removeItem("character"); win.localStorage.removeItem("inventory"); } });
    cy.get('[data-test-kit-glance="team"]', { timeout: 20000 }).should("contain.text", "team DPS").and("not.contain.text", "missing");
    cy.get('[data-test-kit-glance="team"] [data-test-kit-glance-ok]').should("not.exist");
    cy.get("[data-test-kit-instead] summary").first().click();
    // Baizhi and Buling are 4★: Riley's table counts them as everyone's, this account has nobody
    cy.get("[data-test-kit-instead-row]").should("have.length.gte", 3).each(($r) => expect($r.text()).not.to.contain("yours"));
    cy.get("[data-test-kit-instead]").first().should("not.contain.text", "Resonators you have");
  });

  it("a damaged briefs file: says so, and Try again loads it once the file is whole; the list never fetches it", () => {
    let damaged = true;
    cy.intercept("GET", /\/src\/sim\/kits\/data\/kits\.json(?!.*import)/, (req) => {
      if (damaged) req.reply({ statusCode: 200, headers: { "content-type": "application/json" }, body: '{"_meta": {"generatedBy": "export_kits.mjs"}, "builds": [' });
      else req.continue();
    }).as("briefs");
    cy.visit("/kit", seed());
    cy.get("[data-test-kit-row]", { timeout: 20000 }).should("have.length.greaterThan", 40);
    cy.get("@briefs.all").should("have.length", 0); // the list reads the small index only
    cy.visit("/kit/cartethyia", seed());
    cy.get("[data-test-kit-failed]", { timeout: 30000 }).should("contain.text", "Cartethyia's brief did not load");
    cy.then(() => {
      damaged = false;
    });
    cy.get("[data-test-kit-retry]").click();
    cy.get("[data-test-kit-account]", { timeout: 20000 }).should("be.visible");
    cy.get("[data-test-kit-failed]").should("not.exist");
  });

  it("says so when the brief does not load, and Try again loads it", () => {
    // the briefs are a file of their own, fetched by the page; under the dev server (what CI runs) it is this address
    let fail = true;
    // (the page's own module import of that address, "…kits.json?import&url", is left alone: only the data is lost)
    cy.intercept("GET", /\/src\/sim\/kits\/data\/kits\.json(?!.*import)/, (req) => {
      if (fail) req.destroy();
      else req.continue();
    }).as("briefs");
    cy.visit("/kit/cartethyia", seed());
    cy.get("[data-test-kit-failed]", { timeout: 20000 }).should("contain.text", "Cartethyia's brief did not load");
    cy.get("[data-test-kit-title]").should("have.text", "Cartethyia"); // who it is about still shows, from the small index
    cy.then(() => {
      fail = false;
    });
    cy.get("[data-test-kit-retry]").click();
    cy.get("[data-test-kit-account]", { timeout: 20000 }).should("be.visible");
    cy.get("[data-test-kit-failed]").should("not.exist");
  });
});
