// Wuthering Tools+ — /buffs, the Buff finder (src/sim/buffFinder/), in the v3 UI: the list in sections, the
// filters kept in the address, a resonator the list is held against (their brief's damage mix, fetched then), what the
// account has, the brief's link in, a failed fetch, a phone at 412 and 360 px with 130 % text, and contrast.
// Seeded through onBeforeLoad with public data only: upstream's Cartethyia golden fixture, and two made-up teammates.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

const TITLE = "Buff finder — Wuthering Waves Calculator & Optimizer";
const BRIEFS = /\/src\/sim\/kits\/data\/kits\.json(?!.*import)/;

function seed(options: { theme?: string; big?: boolean } = {}) {
  return {
    onBeforeLoad(win: Window) {
      win.sessionStorage.clear();
      const character = JSON.parse(configOptimizer.data.character);
      // two teammates set up the way a first weapon sets a character up (made-up records, not an account's)
      character.characters.Ciaccona = { weapon: "WoodlandAria" };
      character.characters.Chisa = { weapon: "Kumokiri" };
      win.localStorage.setItem("character", JSON.stringify(character));
      win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false, ...(options.theme ? { theme: options.theme } : {}) };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
    onLoad(win: Window) {
      if (!options.big) return;
      const style = win.document.createElement("style");
      style.textContent = "html { font-size: 130%; }";
      win.document.head.appendChild(style);
    },
  };
}

type Rgba = [number, number, number, number];
/** The WCAG contrast of an element's text against what is painted behind it: colours read through a canvas (so oklch
 *  works), backgrounds blended up to the page, the element's and its parents' opacity counted. */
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
  const layers: Rgba[] = [];
  let opacity = 1;
  for (let node: Element | null = el; node; node = node.parentElement) {
    const cs = win.getComputedStyle(node);
    opacity *= parseFloat(cs.opacity || "1");
    const c = rgba(cs.backgroundColor);
    if (c[3] > 0) layers.push(c);
  }
  let bg: Rgba = [1, 1, 1, 1];
  for (const c of layers.reverse()) bg = over(c, bg);
  const ink = rgba(win.getComputedStyle(el).color);
  const fg = over([ink[0], ink[1], ink[2], ink[3] * opacity], bg);
  const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

function expectNoHorizontalScroll(what: string, width: number): void {
  cy.window().then((win) => {
    expect(win.document.documentElement.scrollWidth, `${what} page width`).to.be.at.most(win.document.documentElement.clientWidth);
    expect(win.innerWidth, `${what} layout viewport`).to.eq(width);
  });
}

const rowIds = ($rows: JQuery<HTMLElement>): string[] => $rows.toArray().map((r) => r.getAttribute("data-test-buffs-row")!);

describe("team buffs finder", () => {
  it("lists every buff in sections by what it raises, folded, with the menu and the palette leading to it", () => {
    cy.viewport(1280, 900);
    cy.visit("/buffs", seed());
    cy.title().should("eq", TITLE);
    cy.get("[data-test-buffs-count]").invoke("text").should("match", /^\d+ buffs · \d+ on your account$/);
    // every section is named and says what it means; a long one shows its first six and the rest on a press
    cy.get("[data-test-buffs-section]").should("have.length.greaterThan", 5);
    cy.get('[data-test-buffs-section="amplify"] h2').should("contain.text", "DMG Amplify");
    cy.get('[data-test-buffs-section="amplify"] [data-test-buffs-row]').should("have.length", 6);
    cy.get('[data-test-buffs-more="amplify"]').should("have.attr", "aria-expanded", "false").invoke("text").should("match", /Show all \d+ under DMG Amplify/);
    cy.get('[data-test-buffs-more="amplify"]').click().should("have.attr", "aria-expanded", "true");
    cy.get('[data-test-buffs-section="amplify"] [data-test-buffs-row]').should("have.length.greaterThan", 20);
    cy.get('[data-test-buffs-more="amplify"]').click();
    cy.get('[data-test-buffs-section="amplify"] [data-test-buffs-row]').should("have.length", 6);
    // a buff is listed once: no row id twice on the page with everything open
    cy.get("[data-test-buffs-more]").each(($b) => cy.wrap($b).click());
    cy.get("[data-test-buffs-row]").then(($rows) => {
      const ids = rowIds($rows);
      expect(new Set(ids).size).to.eq(ids.length);
      expect(ids.length).to.be.greaterThan(150);
    });
    // each row says who brings it, what it gives with a unit, and whether the account has it, in words
    cy.get("[data-test-buffs-row]").each(($row) => {
      expect($row.find("[data-test-buffs-effects] li").length, $row.attr("data-test-buffs-row")).to.be.greaterThan(0);
      expect($row.find("[data-test-buffs-owned]").text().trim(), $row.attr("data-test-buffs-row")).to.match(/You have it|Not yet|Not yours/);
    });
    cy.get("[data-test-buffs-effects] li").each(($e) => expect($e.text()).to.match(/%|\+\d|Unlocks an attack/));
    cy.get("[data-test-buffs-source]").should("contain.text", "Team Buffs").and("contain.text", "Rotation cue cards");
    // the Tools+ menu lists it under Echoes and weapons
    cy.get(".plus-nav--rail > summary").click();
    cy.get('[data-test-nav-plus-menu]:visible [data-test-nav-plus-page="/buffs"]').should("contain.text", "Buff finder");
  });

  it("filters by what a buff raises, its element, where it comes from and words, and keeps the filters in the address", () => {
    cy.viewport(1280, 900);
    cy.visit("/buffs", seed());
    cy.get('[data-test-buffs-group="amplify"]').click().should("have.attr", "aria-pressed", "true");
    cy.location("search").should("eq", "?group=amplify");
    // the one section a filter leaves is shown whole
    cy.get("[data-test-buffs-section]").should("have.length", 1);
    cy.get("[data-test-buffs-more]").should("not.exist");
    cy.get("[data-test-buffs-row]").should("have.length.greaterThan", 20).each(($row) => expect($row.text()).to.contain("Amplify"));
    cy.get("[data-test-buffs-count]").invoke("text").should("match", /^\d+ of \d+ buffs · /);

    cy.get('[data-test-buffs-element="Aero"]').click();
    cy.location("search").should("contain", "element=Aero");
    cy.get("[data-test-buffs-row]").should("have.length.greaterThan", 2).each(($row) => expect($row.find("[data-test-buffs-effects]").text()).to.match(/Aero/));
    cy.get('[data-test-buffs-row^="resonator:Ciaccona:"]').should("exist");

    cy.get('[data-test-buffs-kind="weapon"]').click();
    cy.location("search").should("contain", "from=weapon");
    cy.get("[data-test-buffs-row]").should("have.length.greaterThan", 0).each(($row) => expect($row.attr("data-test-buffs-row")).to.match(/^weapon:/));
    // the weapon one of the seeded teammates holds: who holds it, at which rank
    cy.get('[data-test-buffs-row^="weapon:BloodpactsPledge:"]').should("exist");

    // the address is the state: a reload shows the same list, and the pressed pills
    cy.reload();
    cy.get('[data-test-buffs-group="amplify"]').should("have.attr", "aria-pressed", "true");
    cy.get('[data-test-buffs-element="Aero"]').should("have.attr", "aria-pressed", "true");
    cy.get('[data-test-buffs-kind="weapon"]').should("have.attr", "aria-pressed", "true");
    cy.get("[data-test-buffs-row]").each(($row) => expect($row.attr("data-test-buffs-row")).to.match(/^weapon:/));

    // words: who brings it
    // "any" is the pill that lifts a filter ("all" is a group of its own: All DMG)
    cy.get('[data-test-buffs-group="any"]').click().should("have.attr", "aria-pressed", "true");
    cy.get('[data-test-buffs-element="any"]').click();
    cy.get('[data-test-buffs-kind="any"]').click();
    cy.get("[data-test-buffs-search]").type("shorekeeper");
    cy.location("search").should("eq", "?q=shorekeeper");
    cy.get("[data-test-buffs-row]").should("have.length.greaterThan", 2).each(($row) => expect($row.attr("data-test-buffs-row")).to.match(/^resonator:Shorekeeper:/));
    // nothing matches: said, with a way back
    cy.get("[data-test-buffs-search]").clear().type("zzzz no such buff");
    cy.get("[data-test-buffs-row]").should("not.exist");
    cy.get("[data-test-buffs-empty]").should("contain.text", "No buff matches").and("contain.text", "zzzz no such buff");
    cy.get("[data-test-buffs-clear]").click();
    cy.location("search").should("eq", "");
    cy.get("[data-test-buffs-row]").should("have.length.greaterThan", 20);
  });

  it("holds the list against a resonator's damage, and says what the account has", () => {
    cy.viewport(1280, 900);
    cy.intercept("GET", BRIEFS).as("briefs");
    cy.visit("/buffs", seed());
    // the list alone asks for no brief
    cy.get("[data-test-buffs-row]").should("have.length.greaterThan", 20);
    cy.get("@briefs.all").should("have.length", 0);
    // the account's resonators come first in the picker
    cy.get('[data-test-buffs-for] optgroup[label="On your account"] option').should(($o) => {
      expect($o.toArray().map((o) => o.textContent)).to.include.members(["Cartethyia", "Ciaccona", "Chisa"]);
    });
    cy.get("[data-test-buffs-for]").select("Cartethyia");
    cy.location("search").should("eq", "?for=cartethyia");
    cy.wait("@briefs");
    cy.get("[data-test-buffs-who]").should("contain.text", "Cartethyia").and("contain.text", "Aero");
    cy.get("[data-test-buffs-who]").invoke("text").should("match", /their own damage: [A-Za-z ]+ \d+%/);
    cy.get("[data-test-buffs-who] a").should("have.attr", "href", "/kit/cartethyia");
    cy.get("[data-test-buffs-count]").invoke("text").should("match", /^\d+ buffs fit Cartethyia · \d+ on your account$/);
    // the element pills step aside: the resonator's element is the filter
    cy.get("[data-test-buffs-element]").should("not.exist");
    cy.get("[data-test-buffs-more]").each(($b) => cy.wrap($b).click());
    cy.get("[data-test-buffs-row]").should(($rows) => {
      const ids = rowIds($rows);
      // their own kit is not what a teammate adds; another element's buff reaches nothing of theirs
      expect(ids.filter((id) => id.startsWith("resonator:Cartethyia:"))).to.deep.eq([]);
      expect(ids).to.include("weapon:BloodpactsPledge:BloodpactsPledgeAeroDeepen");
      // the reach is said where it is part of their damage only; a row without the line reaches all of it
      const said = $rows.toArray().flatMap((row) => [...row.querySelectorAll("[data-test-buffs-fit]")].map((el) => el.textContent!.trim()));
      expect(said.length, "rows with a partial reach").to.be.within(1, $rows.length - 1);
      for (const line of said) expect(line).to.match(/reaches about (under 1|\d+)% of Cartethyia's damage/);
    });
    // a Fusion DMG Bonus does nothing for an Aero resonator (every fold is open: the row is nowhere, not hidden);
    // a Fusion support's Basic Attack amplify does reach them, by their Basic share
    cy.get('[data-test-buffs-row^="resonator:Encore:"]').should("not.exist");
    // what the account has comes first within a section, and is said in words with the reason
    cy.get('[data-test-buffs-section="element"] [data-test-buffs-row]').first().should("have.attr", "data-owned", "have");
    cy.get('[data-test-buffs-row="resonator:Ciaccona:SoloConcert"]').should("have.attr", "data-owned", "have").and("contain.text", "You have it");
    // a sequence the account's copy has not reached
    cy.get('[data-test-buffs-row^="resonator:Ciaccona:SequenceNode2"]').should("have.attr", "data-owned", "short").and("contain.text", "Not yet").and("contain.text", "Yours is S0, this needs S2");
    cy.get('[data-test-buffs-row^="resonator:Shorekeeper:"]').first().should("have.attr", "data-owned", "none").and("contain.text", "Not yours");
    // a weapon a teammate holds
    cy.get('[data-test-buffs-row^="weapon:WoodlandAria:"]').should("have.attr", "data-owned", "have").and("contain.text", "Ciaccona holds it at R1");

    cy.get("[data-test-buffs-mine]").check();
    cy.location("search").should("contain", "mine=1");
    cy.get("[data-test-buffs-row]").should("have.length.greaterThan", 2).each(($row) => expect($row.attr("data-owned")).to.eq("have"));
    cy.get("[data-test-buffs-count]").invoke("text").should("match", /^\d+ buffs fit Cartethyia$/);

    // the address alone brings the same list back (a link someone was sent)
    cy.visit("/buffs?for=cartethyia&mine=1", seed());
    cy.get("[data-test-buffs-for]").should("have.value", "cartethyia");
    cy.get("[data-test-buffs-mine]").should("be.checked");
    cy.get("[data-test-buffs-who]").should("contain.text", "Cartethyia");
    // a name nobody has a brief for filters nothing out, and the page says whose brief it did not find
    cy.visit("/buffs?for=nobody-at-all", seed());
    cy.get("[data-test-buffs-for]").should("have.value", "");
    cy.get("[data-test-buffs-for-missing]").should("contain.text", "No brief for “nobody-at-all”").and("contain.text", "Pick a resonator above");
    cy.get("[data-test-buffs-who]").should("not.exist");
    cy.get("[data-test-buffs-row]").should("have.length.greaterThan", 20);
    // picking somebody takes the note away
    cy.get("[data-test-buffs-for]").select("Cartethyia");
    cy.get("[data-test-buffs-for-missing]").should("not.exist");
    // buffs that reach under 5 % of someone's damage are folded apart, counted in words. Chisa's mix has four small
    // shares; Cartethyia's had one, the echo's 1 %, until wuwa_calc d8369cf took that press out of Cartethyia's loop
    cy.get("[data-test-buffs-for]").select("Chisa");
    cy.get("[data-test-buffs-who]").should("contain.text", "Chisa");
    cy.get("[data-test-buffs-faint] summary").invoke("text").should("match", /\d+ more reach under 5% of Chisa's damage/);
    // a name written another way is the same resonator: an app key, either Rover gender, the name the app shows
    for (const name of ["Cartethyia", "CARTETHYIA"]) {
      cy.visit(`/buffs?for=${name}`, seed());
      cy.get("[data-test-buffs-for]").should("have.value", "cartethyia");
      cy.location("search").should("eq", "?for=cartethyia");
      cy.get("[data-test-buffs-who]").should("contain.text", "Cartethyia");
    }
  });

  it("offers a buff only to who can hold it: its mode, the status its receiver must inflict, Unison, and no Rover another Rover's", () => {
    cy.viewport(1280, 900);
    const open = (): void => {
      cy.get("[data-test-buffs-row]").should("have.length.greaterThan", 5);
      cy.get("body").then(($b) => $b.find("[data-test-buffs-more]").each((_i, el) => el.click()));
    };
    // every condition is said on the row, in the order a player checks it
    cy.visit("/buffs?q=denia", seed());
    cy.get('[data-test-buffs-row="resonator:Denia:OutroSkillUnfinishedLiesTuneStrain2"] .bf-cond')
      .invoke("text")
      .should("match", /Next resonator only · Tune Strain mode · Only for a member who inflicts Tune Strain - Shifting/);
    cy.get('[data-test-buffs-row="resonator:Denia:OutroSkillUnfinishedLiesTuneStrain"] .bf-cond').should("contain.text", "Tune Strain mode");
    cy.visit("/buffs?q=suoming", seed());
    cy.get('[data-test-buffs-row="resonator:Suoming:OutroSkillCanopyRumbleUnison"] .bf-cond').should("contain.text", "Only for a member who holds Unison Boon");
    // their S2 gives 10 % to anyone and more for each stack of Unison Boon its receiver holds
    cy.get('[data-test-buffs-row="resonator:Suoming:S2BreakingThunderSlayingEvil"] [data-test-buffs-effects]').should("contain.text", "+10 to 34% Crit DMG").and("contain.text", "Unison Boon stacks its receiver holds");

    // Xuanling has no Resonance Mode and no Unison: the tiers for whoever inflicts Tune Strain, and the buffs for a
    // Unison Boon holder, are not theirs; what anybody gets from the same kits is
    cy.visit("/buffs?for=xuanling", seed());
    cy.get("[data-test-buffs-who]", { timeout: 20000 }).invoke("text").should("match", /their own damage/);
    open();
    cy.get('[data-test-buffs-row="resonator:Denia:OutroSkillUnfinishedLiesTuneStrain"]').should("exist");
    cy.get('[data-test-buffs-row="resonator:Denia:OutroSkillUnfinishedLiesTuneStrain2"]').should("not.exist");
    cy.get('[data-test-buffs-row="resonator:Suoming:S2BreakingThunderSlayingEvil"]').should("exist");
    cy.get('[data-test-buffs-row="resonator:Suoming:OutroSkillCanopyRumbleUnison"]').should("not.exist");
    cy.get('[data-test-buffs-row="resonator:Suoming:SequenceNode6NineShadowsAtHerSide"]').should("not.exist");
    // Lupa's Pack Hunt is ATK and a Fusion DMG Bonus: it fits a Havoc resonator for its ATK …
    cy.get('[data-test-buffs-row="resonator:Lupa:PackHunt"]').should("exist");
    // … and is no Element DMG buff for them
    cy.get('[data-test-buffs-group="element"]').click();
    cy.get("[data-test-buffs-row]").should("have.length.greaterThan", 2);
    cy.get('[data-test-buffs-row="resonator:Lupa:PackHunt"]').should("not.exist");

    // a Rover under the other gender's key is that Rover, and no Rover form is offered another form's buffs
    cy.visit("/buffs?for=RoverAeroMale", seed());
    cy.get("[data-test-buffs-for]").should("have.value", "aero-rover");
    cy.get("[data-test-buffs-who]", { timeout: 20000 }).invoke("text").should("match", /their own damage/);
    open();
    cy.get('[data-test-buffs-row^="resonator:Rover"]').should("not.exist");
    cy.get('[data-test-buffs-row^="resonator:Shorekeeper:"]').should("exist");
  });

  it("with no account in the browser, says nothing of whose a buff is", () => {
    cy.viewport(1280, 900);
    cy.visit("/buffs", {
      onBeforeLoad(win: Window) {
        win.sessionStorage.clear();
        win.localStorage.clear();
        win.localStorage.setItem("settings", JSON.stringify({ config: { useClassicUi: false } }));
      },
    });
    cy.get("[data-test-buffs-row]").should("have.length.greaterThan", 20);
    cy.get("[data-test-buffs-count]").invoke("text").should("match", /^\d+ buffs$/);
    // no mark at all: "Not yours" on every row told a visitor nothing
    cy.get("[data-test-buffs-owned]").should("not.exist");
    cy.get("[data-test-buffs]").should("not.contain.text", "Not yours").and("not.contain.text", "What your account already has comes first");
    cy.get("[data-test-buffs-mine]").should("be.disabled");
    cy.get("[data-test-buffs-mine]").closest("label").should("contain.text", "no account in this browser yet");
    // a resonator can still be chosen, and the count still says nothing of an account
    cy.get("[data-test-buffs-for]").select("Cartethyia");
    cy.get("[data-test-buffs-who]", { timeout: 20000 }).should("contain.text", "Cartethyia");
    cy.get("[data-test-buffs-count]").invoke("text").should("match", /^\d+ buffs fit Cartethyia$/);
    cy.get("[data-test-buffs-owned]").should("not.exist");
  });

  it("opens from a brief, on that resonator", () => {
    cy.viewport(1280, 900);
    cy.visit("/kit/cartethyia", seed());
    cy.get("[data-test-kit-buffs]", { timeout: 30000 }).should("contain.text", "Team buffs that fit Cartethyia").click();
    cy.location("pathname").should("eq", "/buffs");
    cy.location("search").should("eq", "?for=cartethyia");
    cy.get("[data-test-buffs-who]").should("contain.text", "Cartethyia");
    // a provider's name leads back to that resonator's brief
    cy.get('[data-test-buffs-row="resonator:Ciaccona:SoloConcert"] a.bf-provider').should("have.attr", "href", "/kit/ciaccona");
  });

  it("says so when the brief does not load, matches on the element meanwhile, and Try again loads it", () => {
    cy.viewport(1280, 900);
    let fail = true;
    cy.intercept("GET", BRIEFS, (req) => {
      if (fail) req.destroy();
      else req.continue();
    }).as("briefs");
    cy.visit("/buffs?for=cartethyia", seed());
    cy.get("[data-test-buffs-mix-failed]", { timeout: 20000 }).should("contain.text", "Cartethyia's brief did not load").and("contain.text", "element only");
    // still a list: their element's buffs, none of another element's, and a typed buff's reach said as not known
    cy.get("[data-test-buffs-more]").each(($b) => cy.wrap($b).click());
    cy.get('[data-test-buffs-row="resonator:Ciaccona:SoloConcert"]').should("exist");
    cy.get('[data-test-buffs-row^="resonator:Encore:"]').should("not.exist"); // a Fusion DMG Bonus, on an Aero resonator
    cy.get("[data-test-buffs-fit]").should("contain.text", "how much is in their brief");
    cy.then(() => {
      fail = false;
    });
    cy.get("[data-test-buffs-mix-retry]").click();
    cy.get("[data-test-buffs-mix-failed]").should("not.exist");
    cy.get("[data-test-buffs-who]").invoke("text").should("match", /their own damage: [A-Za-z ]+ \d+%/);
    cy.get("[data-test-buffs-fit]").should("not.contain.text", "how much is in their brief");
  });

  it("fits a phone at 412 and 360 px with 130 % text: one column, nothing sideways, controls a finger wide", () => {
    for (const [width, height] of [[412, 915], [360, 800]] as const) {
      cy.viewport(width, height);
      cy.visit("/buffs?for=cartethyia", seed({ big: true }));
      cy.get("[data-test-buffs-who]", { timeout: 20000 }).should("contain.text", "Cartethyia");
      cy.get("[data-test-buffs-row]").should("have.length.greaterThan", 5);
      expectNoHorizontalScroll(`/buffs for Cartethyia at ${width}`, width);
      cy.get("[data-test-buffs-row]").then(($rows) => {
        const boxes = $rows.toArray().slice(0, 8).map((r) => r.getBoundingClientRect());
        for (const [i, b] of boxes.entries()) {
          expect(b.left, `row ${i} left at ${width}`).to.be.at.least(0);
          expect(b.right, `row ${i} right at ${width}`).to.be.at.most(width);
          if (i) expect(b.top, `row ${i} under row ${i - 1} at ${width}`).to.be.at.least(boxes[i - 1]!.bottom - 1);
        }
      });
      // nothing inside a card pokes out of it
      cy.get("[data-test-buffs-row]").first().then(($row) => {
        const card = $row[0]!.getBoundingClientRect();
        $row.find("*").each((_i, el) => {
          const b = el.getBoundingClientRect();
          if (b.width) expect(b.right, `${el.className} inside its card at ${width}`).to.be.at.most(card.right + 0.5);
        });
      });
      // the filters fold behind one button on a phone, so the first buff is on the first screen or right under it
      cy.get('[data-test-buffs-group="amplify"]').should("not.be.visible");
      cy.get("[data-test-filter-toggle]").click().should("have.attr", "aria-expanded", "true");
      cy.get('[data-test-buffs-group="amplify"]').should("be.visible");
      // what a thumb presses is at least 40 px tall
      for (const control of ["[data-test-buffs-for]", "[data-test-buffs-search]", '[data-test-buffs-group="amplify"]', '[data-test-buffs-kind="weapon"]', "[data-test-buffs-more]"]) {
        cy.get(control).first().then(($c) => {
          const box = (control === "[data-test-buffs-search]" ? $c.closest("label")[0]! : $c[0]!).getBoundingClientRect();
          expect(box.height, `${control} height at ${width}`).to.be.at.least(39.5);
        });
      }
      // the whole list, no resonator: still inside
      cy.visit("/buffs", seed({ big: true }));
      cy.get("[data-test-buffs-row]").should("have.length.greaterThan", 20);
      expectNoHorizontalScroll(`/buffs at ${width}`, width);
      if (width === 412) cy.get("[data-test-buffs-row]").first().should(($r) => expect($r[0]!.getBoundingClientRect().top, "the first buff is on the first screen").to.be.lessThan(height));
    }
  });

  it("reads at 4.5 : 1 in light, dark and Gruvbox dark, with a resonator chosen and every state on screen", () => {
    cy.viewport(1280, 900);
    for (const theme of ["light", "dark", "gruvbox"]) {
      // Cartethyia's list holds the three ownership states and a dimmed effect; Chisa's holds the fold of faint fits
      // (Cartethyia's own went with wuwa_calc d8369cf, and this test then measured no fold at all)
      for (const who of ["cartethyia", "chisa"]) {
        cy.visit(`/buffs?for=${who}`, seed({ theme }));
        cy.get("[data-test-buffs-who]", { timeout: 20000 }).invoke("text").should("match", /their own damage/);
        cy.get("[data-test-buffs-more]").each(($b) => cy.wrap($b).click());
        if (who === "cartethyia") for (const state of ["have", "short", "none"]) cy.get(`[data-test-buffs-row][data-owned="${state}"]`).should("exist");
        else cy.get("[data-test-buffs-faint]").should("exist");
        cy.get("[data-test-buffs] details").each(($d) => {
          ($d[0] as HTMLDetailsElement).open = true;
        });
        cy.get("[data-test-buffs]").then(($page) => {
          const low: string[] = [];
          let measured = 0;
          $page.find("*").each((_i, el) => {
            const own = [...el.childNodes].some((c) => c.nodeType === 3 && c.textContent!.trim());
            if (!own || !el.getClientRects().length || el.closest('[aria-hidden="true"]') || el.tagName === "OPTION" || el.tagName === "OPTGROUP") return;
            measured++;
            const c = contrastOf(el);
            if (c < 4.5) low.push(`${c.toFixed(2)} ${el.tagName.toLowerCase()}.${String(el.className).split(/\s+/).slice(0, 3).join(".")} "${el.textContent!.trim().slice(0, 30)}"`);
          });
          expect(measured, `${theme}, ${who}: text measured`).to.be.greaterThan(300);
          expect([...new Set(low)], `${theme}, ${who}: text under 4.5 : 1`).to.deep.eq([]);
        });
      }
    }
  });
});
