// Wuthering Tools+ (batch 5, 2026-11-23, lane riley-pages): Riley31415's Tier List and Value pages inside the app,
// /tier-list and /roster-value (src/sim/rileyPages/). His modules straight from the submodule; Roster value opens on
// the account's roster (ownedSet.ts). Synthetic account: the Cartethyia fixture (one limited resonator set up).
import { configOptimizer } from "./calculator/data/Cartethyia/data";

const S26 = { width: 412, height: 915 };
/** a press that opens a page loads its code first, and a cold server takes more than four seconds over it */
const PAGE = { timeout: 30000 };

function seed(opts: { v3?: boolean; big?: boolean; extra?: (win: Window) => void } = {}) {
  return {
    onBeforeLoad(win: Window) {
      win.localStorage.setItem("character", configOptimizer.data.character);
      win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      if (opts.v3) {
        const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
        settings.config = { ...settings.config, useClassicUi: false };
        win.localStorage.setItem("settings", JSON.stringify(settings));
      }
      opts.extra?.(win);
    },
    onLoad(win: Window) {
      if (!opts.big) return;
      const style = win.document.createElement("style");
      style.textContent = "html { font-size: 130% !important; }";
      win.document.head.appendChild(style);
    },
  };
}

const loaded = () => cy.get(".wt-riley-pages #loading", { timeout: 180000 }).should("have.attr", "hidden");
const tierRows = () => cy.get(".wt-riley-tierlist .trow:not(.thead) .tcard");
const scoreLine = () => cy.get(".wt-riley-value .summary-label .hint");
// his ticks are drawn once the roster is solved; the shared overlay can read hidden for a moment before his boot shows it
const box = (name: string) => cy.get(`.wt-riley-value input[data-name="${name}"]`, { timeout: 60000 });

function expectNoSidewaysScroll(what: string): void {
  cy.document().then((doc) => {
    expect(doc.documentElement.scrollWidth, `${what}: page width`).to.be.at.most(doc.documentElement.clientWidth);
  });
}

describe("Riley's Tier List and Value pages inside the app", () => {
  it("opens the Tier list from the Tools+ menu, and a card opens that resonator's teams on /rankings and Back returns", () => {
    cy.viewport(1280, 900);
    cy.visit("/whats-new", seed());
    cy.get("[data-test-nav-rankings]").filter(":visible").first().click();
    cy.get('[data-test-nav-plus-page="/tier-list"]').filter(":visible").first().click();
    cy.location("pathname", PAGE).should("eq", "/tier-list");
    cy.title().should("contain", "Tier list");
    loaded();
    // the page opens on the Board (TierBoard.vue, batch 6): his table one tap away
    cy.get('[data-test-riley-switch-to="table"]').click();
    tierRows().should("have.length.greaterThan", 30);
    cy.get(".wt-riley-tierlist .trow .c.tier").first().should("have.text", "T0");
    cy.get("[data-test-riley-lead]").should("contain.text", "T0 best");
    // his README (it names a frame-data site) stays hidden; the line says what the figures are
    cy.get(".wt-riley-tierlist [data-note='readme']").should("not.be.visible");
    cy.get("[data-test-riley-about] summary").click();
    cy.get("[data-test-riley-about]").should("contain.text", "wuwa_calc").and("contain.text", "damage per rotation").and("contain.text", "20% resistance").and("not.contain.text", "wuwalab");
    // the app is not reloaded by his hash handling: a marker on the window survives
    cy.window().then((win) => { (win as unknown as { wtMarker: number }).wtMarker = 7; });
    // since his 87afee7 a card opens the table on that resonator in that role (`m=` main DPS, `r=` other), not a team page
    cy.get(".wt-riley-tierlist .trow a.tcard").first().then(($a) => {
      const name = $a.attr("data-wt-name")!;
      $a[0]!.click();
      cy.location("pathname", PAGE).should("eq", "/rankings");
      cy.location("hash").should("match", /(^|[#&])(m|r)=/);
      cy.get(".skittle-root #loading", { timeout: 180000 }).should("have.attr", "hidden");
      cy.get(".skittle-root:not(.wt-detail) .tgrid .trow:not(.thead):not(.tghost)", { timeout: 120000 })
        .should("have.length.greaterThan", 0)
        .each(($r) => expect($r.text(), "every row fields the resonator").to.contain(name));
    });
    cy.window().its("wtMarker").should("eq", 7);
    cy.go("back");
    cy.location("pathname", PAGE).should("eq", "/tier-list");
    tierRows().should("have.length.greaterThan", 30);
    cy.window().its("wtMarker").should("eq", 7);
  });

  it("follows a Team Cost, and a link with another Team Cost re-reads it", () => {
    cy.viewport(1280, 900);
    cy.visit("/tier-list", seed());
    loaded();
    cy.get(".wt-riley-tierlist .trow:not(.thead) .tcard-dpr").first().invoke("text").then((s0r1) => {
      cy.get("[data-test-riley-tier]").select("s6r5");
      loaded();
      cy.location("hash").should("include", "tc=s6r5");
      cy.get(".wt-riley-tierlist .trow:not(.thead) .tcard-dpr").first().invoke("text").should("not.eq", s0r1);
    });
    cy.window().then((win) => { (win as unknown as { wtMarker: number }).wtMarker = 3; });
    // a hash typed over the page (or a link) is read without reloading the app
    cy.window().then((win) => { win.location.hash = "#tc=r0"; });
    cy.get(".wt-riley-tierlist #cost", { timeout: 60000 }).should("have.value", "s0r0");
    cy.window().its("wtMarker").should("eq", 3);
  });

  it("Roster value opens ticked from the account, a tick changes the score, the account's set comes back on request", () => {
    cy.viewport(1280, 900);
    cy.visit("/roster-value", seed());
    loaded();
    cy.title().should("contain", "Roster value");
    // the account owns Cartethyia; 4-stars and Rover forms are everyone's (his engine's rule); Verina and his free
    // 5-stars are not ticked when the account lacks them
    box("Cartethyia").should("be.checked");
    box("Sanhua").should("be.checked");
    box("Havoc Rover").should("be.checked");
    box("Verina").should("not.be.checked");
    box("Encore").should("not.be.checked");
    cy.get("[data-test-riley-owned-line]").invoke("text").should("match", /^Your account's \d+ resonators, \d+ of them not set up\. Tick another to try a pull\.$/);
    cy.get("[data-test-riley-owned-clear]").should("not.exist");
    // the top row of the unowned side is the pull that adds most: ticking it moves the account's score
    cy.get(".wt-riley-value .trow:not(.thead) > .sec:nth-child(1) input[data-name]").first().invoke("attr", "data-name").then((name) => {
      const top = String(name);
      scoreLine().invoke("text").then((before) => {
        box(top).check({ force: true });
        scoreLine().invoke("text").should("not.eq", before);
      });
      box(top).should("be.checked");
      cy.get("[data-test-riley-owned-line]").should("contain.text", `, and 1 you are trying: ${top}.`);
      // someone owned, unticked: a what-if of this visit
      box("Cartethyia").uncheck({ force: true });
      cy.get("[data-test-riley-owned-line]").should("contain.text", "Left out for this visit: Cartethyia.");
      // a reload keeps the pull tried and ticks whoever the account has
      cy.reload();
      loaded();
      box(top).should("be.checked");
      box("Cartethyia").should("be.checked");
      cy.get("[data-test-riley-owned-line]").should("contain.text", `, and 1 you are trying: ${top}.`).and("not.contain.text", "Left out");
      cy.get("[data-test-riley-owned-clear]").click();
      box(top).should("not.be.checked");
      cy.get("[data-test-riley-owned-line]").should("contain.text", "Tick another to try a pull");
    });
    // his Reset Account still does what he wrote: his free resonators and Verina
    cy.get(".wt-riley-value .resetlink").click();
    box("Verina").should("be.checked");
    cy.get("[data-test-riley-owned-line]").should("contain.text", "Riley's default roster");
    cy.window().then((win) => expect(win.localStorage.getItem("wuwa.owned.v1")).to.eq(null));
    // the next open is the account's again
    cy.reload();
    loaded();
    box("Verina").should("not.be.checked");
    cy.get("[data-test-riley-owned-line]").should("contain.text", "Tick another to try a pull");
  });

  it("/rankings first, then Roster value, then Back: each page keeps its own loading box and rows", () => {
    cy.viewport(1280, 900);
    cy.visit("/rankings#tc=s6r5", seed());
    cy.get(".skittle-root:not(.wt-riley-pages) #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root:not(.wt-riley-pages) .trow:not(.thead)", { timeout: 120000 }).should("have.length.greaterThan", 5);
    cy.window().then((win) => { (win as unknown as { wtMarker: number }).wtMarker = 5; });
    cy.get("[data-test-nav-rankings]").filter(":visible").first().click();
    cy.get('[data-test-nav-plus-page="/roster-value"]').filter(":visible").first().click();
    cy.location("pathname", PAGE).should("eq", "/roster-value");
    loaded();
    box("Cartethyia").should("be.checked");
    cy.go("back");
    cy.location("pathname", PAGE).should("eq", "/rankings");
    cy.location("hash").should("include", "tc=s6r5");
    cy.get(".skittle-root:not(.wt-riley-pages) #loading", { timeout: 180000 }).should("have.attr", "hidden");
    cy.get(".skittle-root:not(.wt-riley-pages) .trow:not(.thead)").should("have.length.greaterThan", 5);
    // /rankings' own line has both pages
    cy.get("[data-test-rankings-to-tierlist]").should("be.visible");
    cy.get("[data-test-rankings-to-value]").should("be.visible");
    cy.go("forward");
    cy.location("pathname", PAGE).should("eq", "/roster-value");
    loaded();
    box("Cartethyia").should("be.checked");
    cy.window().its("wtMarker").should("eq", 5);
  });

  it("a link to the table at his default Team Cost stays on the table when his page rewrites the address", () => {
    cy.viewport(1280, 900);
    // his syncHash drops `tc=s0r1` (his default) from the hash; the router's copy of that address once lost `?view=table`
    cy.visit("/tier-list?view=table#tc=s0r1", seed());
    loaded();
    tierRows().should("have.length.greaterThan", 30);
    cy.location("search").should("eq", "?view=table");
    cy.get(".wt-riley-tierlist .tgrid").should("be.visible");
    cy.get("[data-test-tier-board]").should("not.exist");
    // the figure and tag under each portrait are said in words with the table, and each card has its name for a screen reader
    cy.get("[data-test-riley-table-key]").should("be.visible").and("contain.text", "their best team's damage per rotation")
      .and("contain.text", "S2R1");
    cy.get(".wt-riley-tierlist .tcard").first().should("have.attr", "aria-label").and("match", /^\S.*, R1: [\d,]+ damage per rotation of the best team$/);
    cy.get("[data-test-riley-switch-to=board]").click();
    cy.get("[data-test-riley-table-key]").should("not.exist");
  });

  it("My account is one tap away, never started unasked", () => {
    cy.viewport(1280, 900);
    cy.visit("/tier-list", seed());
    loaded();
    cy.get(".wt-riley-tierlist #cost").should("have.value", "s0r1");
    cy.get("[data-test-riley-mine-button]").should("contain.text", "My account").and("have.attr", "aria-checked", "false").click();
    loaded();
    cy.get(".wt-riley-tierlist #cost").should("have.value", "mine");
    cy.location("hash").should("include", "tc=mine");
    cy.get("[data-test-riley-mine-on]").should("be.visible");
    tierRows().should("have.length.greaterThan", 3);
    // back to Riley's tiers, and another one picked there
    cy.get("[data-test-riley-tier]").should("not.exist");
    cy.get("[data-test-riley-tiers-button]").click();
    cy.get("[data-test-riley-tier]").should("have.value", "").select("s6r5");
    cy.get("[data-test-riley-mine-button]").should("have.attr", "aria-checked", "false");
    cy.get("[data-test-riley-mine-on]").should("not.exist");
    // the switch goes back to the tier My account was picked from, not to the page's default
    cy.get("[data-test-riley-mine-button]").click();
    loaded();
    cy.location("hash").should("include", "tc=mine");
    cy.get("[data-test-riley-tiers-button]").click();
    loaded();
    cy.get(".wt-riley-tierlist #cost").should("have.value", "s6r5");
  });

  it("the choice holds for both pages and Team rankings: picked on one, the next opens on it, after a reload too", () => {
    cy.viewport(1280, 900);
    cy.visit("/tier-list", seed());
    loaded();
    cy.get("[data-test-riley-tier]").select("s6r5");
    loaded();
    cy.window().then((win) => expect(win.localStorage.getItem("wtplus:rankings:tier:v1")).to.eq("s6r5"));
    cy.get("[data-test-riley-to-value]").click();
    cy.location("pathname", PAGE).should("eq", "/roster-value");
    loaded();
    cy.get(".wt-riley-value #cost").should("have.value", "s6r5");
    cy.get("[data-test-riley-tier]").should("have.value", "s6r5");
    cy.get("[data-test-riley-mine-button]").click();
    loaded();
    cy.visit("/tier-list");
    loaded();
    cy.location("hash").should("eq", "#tc=mine");
    cy.get("[data-test-riley-mine-button]").should("have.attr", "aria-checked", "true");
    // its own link pressed in the menu while it is open: still My account
    cy.get("[data-test-nav-rankings]").filter(":visible").first().click();
    cy.get('[data-test-nav-plus-page="/tier-list"]').filter(":visible").first().click();
    cy.location("hash").should("eq", "#tc=mine");
    cy.get(".wt-riley-tierlist #cost").should("have.value", "mine");
  });

  it("Roster value comes back on My account within a visit when it was left there, and Back still leaves it", () => {
    cy.viewport(1280, 900);
    cy.visit("/roster-value", seed());
    loaded();
    cy.get(".wt-riley-value #cost").should("have.value", "s0r1");
    cy.get("[data-test-riley-mine-button]").click();
    loaded();
    cy.location("hash").should("include", "tc=mine");
    const menuTo = (path: string) => {
      cy.get("[data-test-nav-rankings]").filter(":visible").first().click();
      cy.get(`[data-test-nav-plus-page="${path}"]`).filter(":visible").first().click();
      cy.location("pathname", PAGE).should("eq", path);
    };
    menuTo("/buffs");
    menuTo("/roster-value");
    loaded();
    cy.get(".wt-riley-value #cost").should("have.value", "mine");
    cy.get("[data-test-riley-mine-button]").should("have.attr", "aria-checked", "true");
    cy.go("back");
    cy.location("pathname", PAGE).should("eq", "/buffs");
  });

  it("follows the account: a character set up since the last visit is ticked, and is no pull to try any more", () => {
    cy.viewport(1280, 900);
    cy.visit("/roster-value", seed());
    loaded();
    box("Phrolova").check({ force: true });
    cy.get("[data-test-riley-owned-line]").should("contain.text", "1 you are trying: Phrolova.");
    cy.window().then((win) => {
      const store = JSON.parse(win.localStorage.getItem("character") ?? "{}") as { characters: Record<string, unknown> };
      store.characters.Phrolova = JSON.parse(JSON.stringify(store.characters.Cartethyia));
      win.localStorage.setItem("character", JSON.stringify(store));
    });
    cy.reload();
    loaded();
    box("Phrolova").should("be.checked");
    cy.get("[data-test-riley-owned-line]").should("contain.text", "Tick another to try a pull").and("not.contain.text", "Phrolova");
  });

  // a backup holds the ticks (`wuwa.owned.v1`) and, before 2026-12-24, no record that Tools+ had written them: every one
  // read as the player's own, and the page told them to pull whoever the account had gained since
  it("ticks restored from an older backup follow the account, and the pull tried beside them is kept", () => {
    cy.viewport(1280, 900);
    cy.visit("/roster-value", seed({ extra: (win) => win.localStorage.setItem("wuwa.owned.v1", JSON.stringify(["Phoebe", "Sanhua"])) }));
    loaded();
    box("Cartethyia").should("be.checked");
    box("Phoebe").should("be.checked");
    cy.get("[data-test-riley-owned-line]").should("contain.text", "1 you are trying: Phoebe.");
  });

  it("a pull tried in another tab is ticked here too, and one tried here does not take it away", () => {
    cy.viewport(1280, 900);
    cy.visit("/roster-value", seed());
    loaded();
    box("Phoebe").should("not.be.checked");
    // the browser sends `storage` to every other tab when one writes
    cy.window().then((win) => {
      const key = "wtplus:rosterValue.tries";
      const was = win.localStorage.getItem(key);
      const now = JSON.stringify(["Phoebe"]);
      win.localStorage.setItem(key, now);
      win.dispatchEvent(new win.StorageEvent("storage", { key, oldValue: was, newValue: now }));
    });
    box("Phoebe").should("be.checked");
    box("Phrolova").check({ force: true });
    cy.get("[data-test-riley-owned-line]").should("contain.text", "2 you are trying: Phoebe and Phrolova.");
  });

  it("a Team Cost change keeps this tab's ticks, whatever another tab wrote into Riley's list meanwhile", () => {
    const otherTab = () => cy.window().then((win) => win.localStorage.setItem("wuwa.owned.v1", JSON.stringify(["Cartethyia", "Aalto"])));
    cy.viewport(1280, 900);
    cy.visit("/roster-value", seed());
    loaded();
    box("Cartethyia").uncheck({ force: true });
    cy.get("[data-test-riley-owned-line]").should("contain.text", "Left out for this visit: Cartethyia.");
    otherTab();
    cy.get("[data-test-riley-tier]").select("r0");
    cy.location("hash").should("eq", "#tc=r0");
    cy.get(".wt-riley-host").should("not.have.class", "is-working");
    loaded();
    box("Sanhua").should("be.checked");
    box("Cartethyia").should("not.be.checked");
    // ticked beside Riley's default: a Team Cost change drops none of that default
    cy.get(".wt-riley-value .resetlink").click();
    box("Phoebe").check({ force: true });
    cy.get("[data-test-riley-tier]").select("s6r5");
    cy.location("hash").should("eq", "#tc=s6r5");
    cy.get(".wt-riley-host").should("not.have.class", "is-working");
    loaded();
    box("Phoebe").should("be.checked");
    box("Verina").should("be.checked");
    // and after a Reset Account Riley's default stays, as the line says
    cy.get(".wt-riley-value .resetlink").click();
    otherTab();
    cy.get("[data-test-riley-tier]").select("");
    cy.location("hash").should("eq", "");
    cy.get(".wt-riley-host").should("not.have.class", "is-working");
    loaded();
    cy.get("[data-test-riley-owned-line]").should("contain.text", "Riley's default roster is ticked (Reset account)");
    box("Verina").should("be.checked");
    box("Cartethyia").should("not.be.checked");
  });

  // the page's first screen: three names a side, the figures the table's own, each with its team and its kit brief
  it("answers who would add the most, as the table under it says, and opens their kit brief", () => {
    cy.viewport(1280, 900);
    cy.visit("/roster-value", seed());
    loaded();
    const side = (n: number, key: string) => cy.document().should((doc) => {
      const rows = [...doc.querySelectorAll(`.wt-riley-value .trow:not(.thead) > .sec:nth-child(${n})`)].slice(0, 3);
      const picks = [...doc.querySelectorAll(`[data-test-roster-answer-side="${key}"] [data-test-roster-pick]`)];
      expect(picks.length, `${key}: names`).to.be.within(1, 3);
      picks.forEach((p, i) => {
        expect(p.textContent, `${key} ${i + 1}`).to.contain(rows[i]!.querySelector(".res-label")!.textContent!).and.to.contain(rows[i]!.querySelector(".total")!.textContent!.trim());
      });
    });
    side(1, "not-owned");
    side(2, "owned");
    // it follows a tick
    cy.get('[data-test-roster-answer-side="not-owned"] [data-test-roster-pick]').first().invoke("text").then((was) => {
      cy.get(".wt-riley-value .trow:not(.thead) > .sec:nth-child(1) input[data-name]").first().check({ force: true });
      cy.get('[data-test-roster-answer-side="not-owned"] [data-test-roster-pick]').first().invoke("text").should("not.eq", was);
    });
    side(1, "not-owned");
    cy.get("[data-test-roster-pick-kit]").first().click();
    cy.location("pathname", PAGE).should("match", /^\/kit\/[a-z-]+$/);
    cy.go("back");
    cy.location("pathname", PAGE).should("eq", "/roster-value");
    loaded();
    cy.get("[data-test-roster-pick-team]").first().click();
    cy.location("pathname", PAGE).should("eq", "/rankings");
    cy.location("hash").should("match", /(^|[#&])t=/);
  });

  it("on a phone the Team Cost is under Options", () => {
    cy.viewport(S26.width, S26.height);
    cy.visit("/tier-list", seed({ v3: true, big: true }));
    loaded();
    cy.get("[data-test-riley-tier]").should("not.be.visible");
    cy.get("[data-test-riley-options]").click().should("have.attr", "aria-expanded", "true");
    cy.get("[data-test-riley-tier]").should("be.visible").select("s6r5");
    loaded();
    cy.location("hash").should("include", "tc=s6r5");
    cy.get('[data-test-riley-switch-to="table"]').should("be.visible");
    expectNoSidewaysScroll("tier list with Options open");
    cy.get("[data-test-riley-options]").click();
    cy.get("[data-test-riley-tier]").should("not.be.visible");
  });

  it("an empty account keeps his default roster and says how to get your own", () => {
    cy.viewport(1280, 900);
    cy.visit("/roster-value", { onBeforeLoad(win) { win.localStorage.removeItem("character"); } });
    loaded();
    box("Verina").should("be.checked");
    cy.get("[data-test-riley-owned-line]").should("contain.text", "Riley's default roster is ticked");
    // nobody set up: there is no account to switch to, from a link neither
    cy.get("[data-test-riley-tier]").should("be.enabled");
    cy.get("[data-test-riley-mine]").should("not.exist");
    cy.visit("/tier-list#tc=mine");
    loaded();
    cy.get("[data-test-riley-tier]").should("be.enabled").and("have.value", "");
    cy.get("[data-test-riley-mine-on]").should("not.exist");
  });

  for (const width of [412, 360]) {
    it(`both pages fit a ${width} px phone at 130 % text, one block at a time`, () => {
      cy.viewport(width, S26.height);
      cy.visit("/tier-list?view=table", seed({ v3: true, big: true }));
      loaded();
      cy.get("[data-test-riley-views]").should("be.visible");
      expectNoSidewaysScroll(`tier list ${width}`);
      cy.get(".wt-riley-tierlist .thead .c:visible").should("contain.text", "Main DPS").and("not.contain.text", "Support");
      cy.get('[data-test-riley-view="2"]').click().should("have.attr", "aria-checked", "true");
      cy.get(".wt-riley-tierlist .thead .c:visible").should("contain.text", "Support").and("not.contain.text", "Main DPS");
      cy.get('[data-test-riley-view="2"]').should(($b) => expect($b[0]!.getBoundingClientRect().height).to.be.at.least(44));
      expectNoSidewaysScroll(`tier list support ${width}`);
      cy.visit("/roster-value", seed({ v3: true, big: true }));
      loaded();
      expectNoSidewaysScroll(`roster value ${width}`);
      cy.get(".wt-riley-value .trow:not(.thead) .c.check:visible").first().should(($c) => {
        const r = $c[0]!.getBoundingClientRect();
        expect(r.height, "tick target height").to.be.at.least(44);
        expect(r.width, "tick target width").to.be.at.least(44);
      });
      box("Cartethyia").should("not.be.visible");
      cy.get('[data-test-riley-view="1"]').click();
      box("Cartethyia").should("be.visible");
      expectNoSidewaysScroll(`roster value owned ${width}`);
    });
  }
});
