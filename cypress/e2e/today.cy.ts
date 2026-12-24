// Wuthering Tools+ — /today (src/sim/today): the server clock and resets, the Waveplate clock, events from Kuro's
// patch notes, the double-drop banner, the self-resetting checklist and the calendar file. No live network: Kuro's
// news JSON is answered from the unit-test fixtures (the 3.7 patch notes, a trimmed menu), every other notice is a
// 404, and the clock is pinned (Date only) on the Asia server clock.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

const NEWS = "https://hw-media-cdn-mingchao.kurogame.com/akiwebsite/website2.0/json/G152/en";
const H = 3_600_000;
/** Monday 2026-10-26 12:00 UTC+8 — Whimpering Wastes turned this morning, Artisan's Search ended at 03:59 */
const MONDAY_NOON = Date.UTC(2026, 9, 26, 4, 0);
/** Thursday 2026-11-05 12:00 UTC+8 — Chord Cleansing (Nov 4–11) is on */
const DOUBLE_DROP = Date.UTC(2026, 10, 5, 4, 0);

function seed(opts: { server?: string | null; today?: Record<string, unknown>; account?: boolean } = {}) {
  return {
    onBeforeLoad(win: Window) {
      // /account shows the Today strip on an account with a set-up character only (an empty one gets the first steps)
      if (opts.account) {
        win.localStorage.setItem("character", configOptimizer.data.character);
        win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      }
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
      if (opts.server !== null) win.localStorage.setItem("wtplus:convene:prefs", JSON.stringify({ v: 1, tab: "simulator", server: opts.server ?? "asia", budgetAstrite: null, manualPity: {} }));
      if (opts.today) win.localStorage.setItem("wtplus:today:v1", JSON.stringify({ v: 1, ...opts.today }));
    },
  };
}

function interceptNews(menu: "fixture" | "down" = "fixture") {
  if (menu === "down") {
    cy.intercept("GET", `${NEWS}/ArticleMenu.json`, { statusCode: 503, body: "" }).as("menu");
    cy.intercept("GET", `${NEWS}/article/*.json`, { statusCode: 503, body: "" });
    return;
  }
  cy.readFile("src/sim/today/__fixtures__/kuroMenu.json").then((body) => cy.intercept("GET", `${NEWS}/ArticleMenu.json`, { body }).as("menu"));
  cy.readFile("src/sim/today/__fixtures__/patch37.json").then((patch) => {
    cy.intercept("GET", `${NEWS}/article/*.json`, (req) => {
      if (req.url.endsWith("/article/5571.json")) req.reply({ body: patch });
      else req.reply({ statusCode: 404, body: "" });
    }).as("article");
  });
}

/** Kuro's feed as it stood five days into 3.8: the trimmed menu plus 3.8's patch notes entry (5783, 2026-11-12 10:00
 *  UTC+8), the 3.7 and 3.8 patch notes from the unit-test fixtures, every other notice a 404. */
function interceptNews38() {
  cy.readFile("src/sim/today/__fixtures__/patch38.json").then((patch38: { articleId: number; articleTitle: string; startTime: string }) => {
    cy.readFile("src/sim/today/__fixtures__/kuroMenu.json").then((menu: unknown[]) =>
      cy.intercept("GET", `${NEWS}/ArticleMenu.json`, { body: [...menu, { articleId: patch38.articleId, articleTitle: patch38.articleTitle, articleType: 58, startTime: patch38.startTime }] }).as("menu"),
    );
    cy.readFile("src/sim/today/__fixtures__/patch37.json").then((patch37) => {
      cy.intercept("GET", `${NEWS}/article/*.json`, (req) => {
        if (req.url.endsWith("/article/5783.json")) req.reply({ body: patch38 });
        else if (req.url.endsWith("/article/5571.json")) req.reply({ body: patch37 });
        else req.reply({ statusCode: 404, body: "" });
      }).as("article");
    });
  });
}

function expectNoHorizontalScroll(what: string): void {
  cy.document().then((doc) => {
    expect(doc.documentElement.scrollWidth, `${what} page width`).to.be.at.most(doc.documentElement.clientWidth);
  });
}

describe("Today", () => {
  it("reads the events from Kuro's patch notes and buckets them on the server clock", () => {
    cy.clock(MONDAY_NOON, ["Date"]);
    interceptNews();
    cy.visit("/today", seed({ today: { timeMode: "server" } }));
    cy.title().should("eq", "Today — Wuthering Waves Calculator & Optimizer");
    cy.wait("@menu");
    cy.get("[data-test-today-feed]").should("contain.text", "Kuro's news");
    // the server clock and the resets (Asia: daily 04:00, weekly Monday 04:00)
    cy.get("[data-test-today-server-time]").should("contain.text", "12:00");
    cy.get("[data-test-today-daily]").should("contain.text", "16h").and("contain.text", "4:00 AM tomorrow");
    cy.get("[data-test-today-weekly]").should("contain.text", "6d 16h");
    // Artisan's Search ended at 03:59; the fishing web event (UTC+8) runs; Beyond the Waves and Chord Cleansing are next
    cy.get("[data-test-today-live-list]").should("contain.text", "Waking Moon Fishing").and("not.contain.text", "Artisan's Search");
    cy.get('[data-test-today-event="Waking Moon Fishing"]').should("contain.text", "Sun 9:59 AM (UTC+8)");
    cy.get("[data-test-today-upcoming-list]").should("contain.text", "Beyond the Waves: Land of Xuanfang").and("contain.text", "Chord Cleansing");
    cy.get("[data-test-today-ending-none]").should("contain.text", "No event ends in the next 3 days");
    cy.get("[data-test-today-ending-cycle]").should("not.exist");
    cy.get("[data-test-today-double-drop-soon]").should("contain.text", "Chord Cleansing").and("contain.text", "180 Waveplates");
    // the endgame cycles: Whimpering Wastes turned this morning, ToA resets Nov 9
    cy.get('[data-test-today-cycle="toa"]').should("contain.text", "Season 41").and("contain.text", "13d 16h");
    cy.get('[data-test-today-cycle="ww"]').should("contain.text", "27d 16h");
    cy.get('[data-test-today-cycle="matrix"]').should("contain.text", "Phase 3 of 4").and("contain.text", "3.8 update");
    // an event's calendar file states its end as a date on Kuro's clock (never "tomorrow"), with a SEQUENCE for re-imports
    let ics: Promise<string> | null = null;
    cy.window().then((win) => {
      cy.stub(win.URL, "createObjectURL").callsFake((blob: Blob) => {
        ics = blob.text();
        return "data:text/plain,";
      });
    });
    cy.get('[data-test-today-event-ics="Waking Moon Fishing"]').click();
    cy.then(() => ics).then((text) => {
      const unfolded = String(text).replace(/\r\n /g, "");
      expect(unfolded).to.contain("SUMMARY:Waking Moon Fishing ends").and.contain("DTEND:20261101T015959Z").and.match(/\r\nSEQUENCE:\d+\r\n/);
      expect(unfolded).to.contain("ends Nov 1\\, 09:59 (UTC+8)").and.not.contain("tomorrow");
    });
  });

  it("works out when Waveplates are full and writes a calendar file", () => {
    cy.clock(MONDAY_NOON, ["Date"]);
    interceptNews();
    cy.visit("/today", seed({ today: { timeMode: "server" } }));
    cy.get("[data-test-today-wp-empty]").should("be.visible");
    cy.get("[data-test-today-wp-input]").clear();
    cy.get("[data-test-today-wp-input]").type("100{enter}");
    // 140 to go at 6 minutes each: 14 h → 02:00 tomorrow; crystals 480 × 12 min after that
    cy.get("[data-test-today-wp-full]").should("contain.text", "2:00 AM").and("contain.text", "tomorrow").and("contain.text", "in 14h");
    cy.get("[data-test-today-wp-crystals]").should("contain.text", "2:00 AM").and("contain.text", "Sat");
    cy.get('[data-test-today-wp-spend="60"]').click();
    cy.get("[data-test-today-wp-input]").should("have.value", "40");
    cy.get("[data-test-today-wp-full]").should("contain.text", "8:00 AM");
    let ics: Promise<string> | null = null;
    cy.window().then((win) => {
      cy.stub(win.URL, "createObjectURL").callsFake((blob: Blob) => {
        ics = blob.text();
        return "data:text/plain,";
      });
    });
    cy.get("[data-test-today-wp-ics]").click();
    cy.then(() => ics).then((text) => {
      expect(text).to.contain("BEGIN:VCALENDAR").and.contain("BEGIN:VEVENT").and.contain("SUMMARY:Waveplates full (240)");
      // 08:00 UTC+8 tomorrow = 00:00 UTC
      expect(text).to.contain("DTSTART:20261027T000000Z");
      expect(text).to.contain("TRIGGER:-PT0M");
    });
  });

  it("keeps checklist ticks across a reload and clears them at the weekly reset", () => {
    cy.clock(MONDAY_NOON, ["Date"]);
    interceptNews();
    // a Weekly Challenge claim ticked last Sunday doesn't count this week
    cy.visit("/today", seed({ today: { ticks: { "weekly-boss": { n: 3, at: MONDAY_NOON - 16 * H } } } }));
    cy.get('[data-test-today-check-count="weekly-boss"]').should("contain.text", "0/3");
    // nothing to take back at 0: the minus comes with the first tick, and hands its focus on when it goes
    cy.get('[data-test-today-check-dec="weekly-boss"]').should("not.exist");
    cy.get('[data-test-today-check-inc="weekly-boss"]').click();
    cy.get('[data-test-today-check-dec="weekly-boss"]').click();
    cy.get('[data-test-today-check-inc="weekly-boss"]').should("have.focus").click();
    cy.get('[data-test-today-check-inc="weekly-boss"]').click();
    cy.get('[data-test-today-check-count="weekly-boss"]').should("contain.text", "2/3");
    cy.get('[data-test-today-check-toggle="daily-activity"]').click();
    cy.get('[data-test-today-check="daily-activity"]').should("have.attr", "data-done", "true").and("contain.text", "back in 16h");
    cy.get("[data-test-today-checklist-done]").should("contain.text", "1/");
    cy.reload();
    cy.get('[data-test-today-check-count="weekly-boss"]').should("contain.text", "2/3");
    cy.get('[data-test-today-check="daily-activity"]').should("have.attr", "data-done", "true");
    // hide an item, and bring it back
    cy.get("[data-test-today-checklist-edit]").click();
    cy.get('[data-test-today-check-hide="absorption-13"]').click();
    cy.get('[data-test-today-check="absorption-13"]').should("not.exist");
    cy.get('[data-test-today-check-unhide="absorption-13"]').click();
    cy.get('[data-test-today-check="absorption-13"]').should("exist");
    cy.window().then((win) => {
      const stored = JSON.parse(win.localStorage.getItem("wtplus:today:v1") ?? "{}");
      expect(stored.ticks["weekly-boss"].n).to.equal(2);
      expect(stored.hidden).to.deep.equal([]);
    });
  });

  it("states a live double drop as numbers and counts today's doubled claims", () => {
    cy.clock(DOUBLE_DROP, ["Date"]);
    interceptNews();
    cy.visit("/today", seed());
    cy.get('[data-test-today-double-drop="chord-cleansing"]')
      .should("contain.text", "Chord Cleansing is on")
      .and("contain.text", "3 doubled claims a day")
      .and("contain.text", "18 over the 6 days left")
      .and("contain.text", "180 Waveplates")
      .and("contain.text", "gains nothing");
    cy.get('[data-test-today-check="double-claims"]').should("exist");
    cy.get('[data-test-today-double-claim="2"]').click();
    cy.get('[data-test-today-check-count="double-claims"]').should("contain.text", "2/3");
  });

  it("guesses the server from the time zone and asks once", () => {
    cy.clock(MONDAY_NOON, ["Date"]);
    interceptNews();
    cy.visit("/today", seed({ server: null }));
    cy.get("[data-test-today-region-guess]").should("be.visible");
    // answer with a server other than the guess (on a UTC runner the guess is already Europe, and re-choosing the shown
    // option fires no change), then set Europe on the page's own select
    cy.get("[data-test-today-region-pick]").then(($pick) => {
      cy.wrap($pick).select($pick.val() === "europe" ? "asia" : "europe");
    });
    cy.get("[data-test-today-region-guess]").should("not.exist");
    cy.get("[data-test-today-region]").select("europe");
    cy.get("[data-test-today-region]").should("have.value", "europe");
    cy.window().its("localStorage").invoke("getItem", "wtplus:convene:prefs").should("contain", '"server":"europe"');
    cy.reload();
    cy.get("[data-test-today-region-guess]").should("not.exist");
  });

  it("still shows resets, Waveplates and the checklist when Kuro's feed is down", () => {
    cy.clock(MONDAY_NOON, ["Date"]);
    interceptNews("down");
    cy.visit("/today", seed());
    cy.get("[data-test-today-feed-error]").should("contain.text", "Couldn't reach Kuro's news feed").and("contain.text", "still work");
    cy.get("[data-test-today-daily]").should("be.visible");
    cy.get("[data-test-today-waveplates]").should("be.visible");
    cy.get("[data-test-today-checklist]").should("be.visible");
    cy.get("[data-test-today-ending]").should("contain.text", "once Kuro's news has been read");
  });

  // rules.json states 3.7's end (Nov 12); past it, before the next refresh, the matrix row says the phase has most
  // likely rolled over instead of sitting at "≈ 0m to reset"
  it("says the next version is out once the stated version end has passed", () => {
    cy.clock(Date.UTC(2026, 10, 13, 4, 0), ["Date"]);
    interceptNews();
    cy.visit("/today", seed({ today: { timeMode: "server" } }));
    cy.get("[data-test-today-matrix-overdue]").should("contain.text", "3.8 is out").and("contain.text", "check in game");
    cy.get('[data-test-today-cycle="matrix"]').should("contain.text", "3.8 update was due").and("not.contain.text", "to reset");
  });

  // Sunday 2026-11-08 12:00 UTC+8: the Tower of Adversity's season 41 resets Monday 04:00, in 16 hours. "Ending soon" said
  // nothing ends while the Endgame card beside it counted the Tower down in red (batch 21 audit, gear-more-02)
  it("lists an endgame reset within 3 days under Ending soon", () => {
    cy.clock(Date.UTC(2026, 10, 8, 4, 0), ["Date"]);
    interceptNews();
    cy.visit("/today", seed({ today: { timeMode: "server" } }));
    cy.wait("@menu");
    cy.get('[data-test-today-ending-cycle="toa"]').should("contain.text", "Tower of Adversity").and("contain.text", "16h").and("contain.text", "to reset");
    cy.get('[data-test-today-ending-cycle="ww"]').should("not.exist");
    cy.get('[data-test-today-cycle="toa"]').should("contain.text", "16h");
    // the Today strip on /account counts the same list: the soonest one, then "+n" for the rest (it left the Tower
    // out, one fewer than /today's Ending soon, batch 21 check). The count is read once the patch notes' events are
    // on the page: until Kuro's news is in, the card holds the hand-entered double drop and the Tower only, and the
    // strip reads the finished news cache a visit later. Read right after the Tower's row, this compared that early
    // 2 with the strip's 8: red 3 of 3 on a built site, 1 of 3 on the dev server (2026-12-06).
    cy.get('[data-test-today-ending] [data-test-today-event="Echo Erase"]').should("exist");
    cy.get("[data-test-today-ending] .td-count").invoke("text").then((count) => {
      cy.visit("/account", seed({ today: { timeMode: "server" }, account: true }));
      cy.get("[data-test-today-card] .td-strip__more").should("have.text", `+${Number(count.trim()) - 1}`);
    });
  });

  // The Tower's reset does not come from Kuro's news: it shows while the news is still loading (the card held two
  // skeletons and hid it, batch 21 check-gear), and its name link is the card's own text colour, not the browser's
  // leftover link blue (#646cff: 3.2 to 4.1 : 1, batch 21 check-a11y).
  it("shows an endgame reset under Ending soon while Kuro's news loads, in the card's text colour", () => {
    cy.clock(Date.UTC(2026, 10, 8, 4, 0), ["Date"]);
    cy.intercept("GET", `${NEWS}/ArticleMenu.json`, (req) => {
      req.reply({ delay: 60_000, statusCode: 503, body: "" });
    }).as("menu");
    cy.visit("/today", seed({ today: { timeMode: "server" } }));
    cy.get("[data-test-today-ending] .td-skel", { timeout: 30_000 }).should("exist");
    cy.get('[data-test-today-ending-cycle="toa"]').should("contain.text", "Tower of Adversity").and("contain.text", "to reset");
    cy.get('[data-test-today-ending-cycle="toa"] a').then(($a) => {
      const link = getComputedStyle($a[0]).color;
      expect(link, "not the leftover link blue").not.to.eq("rgb(100, 108, 255)");
      expect(link, "the row's own text colour").to.eq(getComputedStyle($a[0].parentElement as HTMLElement).color);
    });
  });

  // Version 3.8, five days in (2026-11-17 11:00 UTC+8). Its patch notes write the 7-day login event's dates on the
  // "✦Duration✦" line itself, which the page skipped; the material double drop of Nov 26 is in Kuro's image post only
  // (5736, a hand-entered row); 3.8 is the Endstate Matrix cycle's last version, and nothing names the one after it.
  it("lists version 3.8's week: the login event running, the double drop coming, the Matrix cycle ending with 3.8", () => {
    cy.clock(Date.UTC(2026, 10, 17, 3, 0), ["Date"]);
    interceptNews38();
    cy.visit("/today", seed({ today: { timeMode: "server" } }));
    cy.wait("@menu");
    cy.get("[data-test-today-live-list]").should("contain.text", "Gifts of Bygone Dreams").and("contain.text", "Second Coming of Solaris: Unwritten Dreams");
    cy.get('[data-test-today-event="Gifts of Bygone Dreams"]').should("contain.text", "7-Day Login Event").and("contain.text", "Dec 21, 3:59 AM");
    cy.get('[data-test-today-event="Second Coming of Solaris: Unwritten Dreams"]').should("contain.text", "Dec 21, 11:59 AM");
    cy.get("[data-test-today-ending]").should("contain.text", "No event ends in the next 3 days").and("contain.text", "Gifts of Bygone Dreams");
    cy.get("[data-test-today-upcoming-list]").should("contain.text", "Lahai-Roi Blocks: Turnabout").and("contain.text", "Bountiful Crescendo");
    cy.get('[data-test-today-event="Bountiful Crescendo"]').should("contain.text", "Limited-Time Material Double Drop Event").and("contain.text", "Nov 26, 4:00 AM");
    // more than 14 days off: December's events and the echo double drop of Dec 14 are not listed yet
    cy.get("[data-test-today-upcoming-list]").should("not.contain.text", "Chord Cleansing").and("not.contain.text", "Dreamfield Odyssey");
    // nothing of 3.7 is left on the page
    cy.get("[data-test-today-live-list]").should("not.contain.text", "Cubie Wars").and("not.contain.text", "Back to Solaris");
    cy.get('[data-test-today-cycle="toa"]').should("contain.text", "Season 42");
    cy.get('[data-test-today-cycle="matrix"]')
      .should("contain.text", "Phase 4 of 4")
      .and("contain.text", "Ends with version 3.8, ≈ Dec 22")
      .and("contain.text", "the cycle's last phase")
      .and("not.contain.text", "3.9");
    cy.get("[data-test-today-banners]").should("contain.text", "3.8 Phase I").and("contain.text", "Sigrika").and("contain.text", "Qiuyuan");
    // the new resonator's banner and her weapon's, which Kuro announced in an image only (hand-entered from post 5736)
    cy.get("[data-test-today-banners]").should("contain.text", "Lily").and("contain.text", "Bloom of Yesterday's Dreamsoil").and("contain.text", "Lullaby");
  });

  // the double drop while it runs: the banner states it as numbers (3 doubled claims a day, 40 Waveplates each)
  it("shows November's material double drop as numbers while it runs", () => {
    cy.clock(Date.UTC(2026, 10, 27, 4, 0), ["Date"]); // 2026-11-27 12:00 UTC+8
    interceptNews38();
    cy.visit("/today", seed({ today: { timeMode: "server" } }));
    cy.wait("@menu");
    cy.get('[data-test-today-double-drop="bountiful-crescendo"]')
      .should("be.visible")
      .and("contain.text", "Bountiful Crescendo is on")
      .and("contain.text", "3 doubled claims a day")
      .and("contain.text", "120 Waveplates");
    cy.get('[data-test-today-check="double-claims"]').should("exist");
  });

  /** version 4.0's second day: the update came 2026-12-22, its Endstate Matrix phase opens a week later (Kuro 5956) */
  it("lists version 4.0's first week: Anna's banner, the events, and the Matrix row counting down to its opening", () => {
    cy.clock(Date.UTC(2026, 11, 23, 4, 0), ["Date"]); // 2026-12-23 12:00 UTC+8
    cy.readFile("src/sim/today/__fixtures__/patch40.json").then((patch40: { articleId: number; articleTitle: string; startTime: string }) => {
      cy.readFile("src/sim/today/__fixtures__/kuroMenu.json").then((menu: unknown[]) =>
        cy.intercept("GET", `${NEWS}/ArticleMenu.json`, { body: [...menu, { articleId: patch40.articleId, articleTitle: patch40.articleTitle, articleType: 58, startTime: patch40.startTime }] }).as("menu"),
      );
      cy.intercept("GET", `${NEWS}/article/*.json`, (req) => {
        if (req.url.endsWith("/article/6037.json")) req.reply({ body: patch40 });
        else req.reply({ statusCode: 404, body: "" });
      });
    });
    cy.visit("/today", seed({ today: { timeMode: "server" } }));
    cy.wait("@menu");
    cy.get("[data-test-today-live-list]").should("contain.text", "Gifts of Wilderness").and("contain.text", "Square Up: Game of Fate").and("not.contain.text", "Gifts of Bygone Dreams");
    cy.get("[data-test-today-upcoming-list]").should("contain.text", "Traces of the Past");
    cy.get("[data-test-today-banners]").should("contain.text", "Anna").and("contain.text", "Nightmare's Desire").and("not.contain.text", "Lily");
    // the phase is not open yet: the row says when, counts down to it, and claims no reset
    cy.get('[data-test-today-cycle="matrix"]')
      .should("contain.text", "Nightmare's End")
      .and("contain.text", "Phase 1 opens Tue 4:00 AM")
      .and("contain.text", "the cycle runs through 4.4")
      .and("not.contain.text", "to reset");
    cy.get("[data-test-today-matrix-opens]").invoke("text").should("match", /^\s*5d 16h\s+to opening\s*$/);
    // the phase's bar ends with Anna's banner, not with the collab reruns that run on into February
    cy.get('[data-test-today-timeline]').should("contain.text", "ends in 21d 21h").and("contain.text", "opens in 5d 16h");
    // and there is no run to tick off before it opens
    cy.get('[data-test-today-check="matrix-phase"]').should("not.exist");
  });

  it("fits a phone at 130 % text, and the account page carries the Today strip", () => {
    cy.clock(MONDAY_NOON, ["Date"]);
    interceptNews();
    cy.viewport(412, 915);
    const s = seed({ today: { timeMode: "server", waveplates: { value: 120, crystals: 0, atMs: MONDAY_NOON } }, account: true });
    cy.visit("/today", {
      ...s,
      onLoad(win: Window) {
        const style = win.document.createElement("style");
        style.textContent = "html { font-size: 130%; }";
        win.document.head.appendChild(style);
      },
    });
    cy.get("[data-test-today-live-list]").should("contain.text", "Waking Moon Fishing");
    cy.get("[data-test-today-timeline]").should("not.exist");
    expectNoHorizontalScroll("/today (412, 130%)");
    // the checklist (used every day) comes right after the clock on a phone, before Waveplates (gear-more-06)
    cy.get("[data-test-today-checklist]").then(($check) => {
      cy.get("[data-test-today-ending]").then(($ending) => {
        expect($check[0].getBoundingClientRect().top, "checklist above Ending soon").to.be.below($ending[0].getBoundingClientRect().top);
      });
    });
    // an event's notice and calendar buttons are finger-sized (they were 31 px squares, 6 px apart)
    cy.get('[data-test-today-event="Waking Moon Fishing"] .td-ev__src').then(($a) => {
      const r = $a[0].getBoundingClientRect();
      expect(Math.min(r.width, r.height), "notice button size").to.be.at.least(40);
    });
    cy.visit("/account", s);
    cy.get("[data-test-today-card]").should("be.visible").and("contain.text", "Daily reset").and("contain.text", "full 12:00 AM");
    cy.get("[data-test-today-card]").click();
    cy.location("pathname").should("eq", "/today");
    // the strip on a 360 px phone at 130 %: every label fits its column ("WAVEPLATES" had 71 px for 91, account-08),
    // and at 420 px, where three columns came back and gave it 87 px (batch 21 check)
    for (const width of [360, 420]) {
      cy.viewport(width, 780);
      cy.visit("/account", {
        ...s,
        onLoad(win: Window) {
          const style = win.document.createElement("style");
          style.textContent = "html { font-size: 130%; }";
          win.document.head.appendChild(style);
        },
      });
      cy.get("[data-test-today-card]").should("be.visible");
      cy.get("[data-test-today-card]").then(($card) => {
        const card = $card[0].getBoundingClientRect();
        expect($card[0].scrollWidth, "strip width").to.be.at.most($card[0].clientWidth + 1);
        for (const label of $card[0].querySelectorAll<HTMLElement>(".td-strip__label")) {
          expect(label.scrollWidth, `"${label.textContent}" fits`).to.be.at.most(label.clientWidth);
          expect(label.getBoundingClientRect().right, `"${label.textContent}" inside the strip`).to.be.at.most(card.right);
        }
      });
    }
  });

  // batch 31: the strip's Waveplates open the field itself, and a count that cannot be read keeps the one before
  it("My account's Waveplates open the count's field, which takes whole numbers only", () => {
    cy.clock(MONDAY_NOON, ["Date"]);
    interceptNews();
    cy.viewport(412, 915);
    const s = seed({ today: { timeMode: "server" }, account: true });
    cy.visit("/account", s);
    cy.get("[data-test-today-card-waveplates]").should("contain.text", "Enter yours").click();
    cy.location("pathname").should("eq", "/today");
    cy.location("hash").should("eq", "#waveplates");
    cy.get("[data-test-today-wp-input]").should("be.focused").then(($i) => {
      const r = $i[0].getBoundingClientRect();
      expect(r.top, "the field is on screen, under the header").to.be.within(60, 800);
    });
    cy.get("[data-test-today-wp-input]").type("100{enter}");
    cy.get("[data-test-today-wp-tile]").should("contain.text", "14h").and("contain.text", "2:00 AM tomorrow");
    for (const bad of ["1e9", "-5"]) {
      cy.get("[data-test-today-wp-input]").clear();
      cy.get("[data-test-today-wp-input]").type(`${bad}{enter}`);
      cy.get("[data-test-today-wp-input]").should("have.value", "100");
    }
    cy.get("[data-test-today-wp-input]").clear().type("5000{enter}");
    cy.get("[data-test-today-wp-input]").should("have.value", "999");
    cy.get("[data-test-today-wp-typed]").should("contain.text", "999 is the most");
  });

  it("the strip on My account reads the news itself when this browser holds no copy", () => {
    cy.clock(DOUBLE_DROP, ["Date"]);
    interceptNews();
    const s = seed({ today: { timeMode: "server" }, account: true });
    cy.visit("/account", {
      ...s,
      onBeforeLoad(win: Window & { __wtTodayStripNews?: boolean }) {
        s.onBeforeLoad(win);
        win.__wtTodayStripNews = true;
      },
    });
    cy.wait("@menu");
    cy.get("[data-test-today-card]").should("contain.text", "Chord Cleansing").and("not.contain.text", "not read yet");
  });
});
