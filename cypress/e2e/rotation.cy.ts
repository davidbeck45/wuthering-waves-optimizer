// Wuthering Tools+ — /rotation (src/sim/rotation/): a wuwa_calc team's traced run as a cue card (one line per swap,
// play-along mode, pop-out) and a fight timeline, on the v3 UI with an account seeded through onBeforeLoad (the
// support file seeds classic otherwise). The engine is real (the app's solver worker); Screen Wake Lock and the
// pop-out window are stubbed — headless Electron has neither a user gesture nor a Picture-in-Picture window.
import { configOptimizer } from "./calculator/data/Cartethyia/data";

// Shorekeeper · Lynae · Iuno, a stock wuwa_calc team, by its three members: his keys are positions in his list and move
// with it (t404 before his 211d7d0, t425 on it, t622 on his c37c7f4, where t425 names another team)
const STOCK_HASH = "#chars=Shorekeeper,Lynae,Iuno";
const STOCK = `/rotation${STOCK_HASH}`;

function seed(extra: (win: Window) => void = () => undefined) {
  return {
    onBeforeLoad(win: Window) {
      win.localStorage.setItem("character", configOptimizer.data.character);
      win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: false };
      win.localStorage.setItem("settings", JSON.stringify(settings));
      win.localStorage.removeItem("wtplus:rotation:v1");
      // Screen Wake Lock: a sentinel the test can see
      const w = win as Window & { __wakeRequests?: number };
      w.__wakeRequests = 0;
      Object.defineProperty(win.navigator, "wakeLock", {
        configurable: true,
        value: {
          request: () => {
            w.__wakeRequests! += 1;
            return Promise.resolve({ release: () => Promise.resolve(), addEventListener: () => undefined });
          },
        },
      });
      extra(win);
    },
  };
}

/* eslint-disable no-unused-vars -- the parameters of method types */
type AppRouter = { currentRoute: { value: { path: string } }; push(to: string): Promise<unknown> };
/* eslint-enable no-unused-vars */
/** the app's router, for a move inside the app that no link on the page makes */
const routerOf = (doc: Document): AppRouter =>
  (doc.querySelector("[data-v-app]") as unknown as { __vue_app__: { config: { globalProperties: { $router: AppRouter } } } }).__vue_app__.config.globalProperties.$router;

describe("rotation view", () => {
  it("writes the cue card: an opener and the loop, one line per swap, with checkpoints", () => {
    cy.viewport(1280, 900);
    cy.visit(STOCK, seed());
    cy.get("[data-test-rotation-cue]", { timeout: 90000 }).should("be.visible");
    cy.get("[data-test-rotation-title]").should("contain.text", "Shorekeeper").and("contain.text", "Iuno");
    // main DPS first, as every plus page names a team (display/names.ts teamLabel)
    cy.title().should("contain", "Iuno · Shorekeeper + Lynae rotation"); // teamLabel: the main DPS, then the others joined by +
    cy.get('[data-test-rotation-block="opener"]').should("be.visible");
    cy.get('[data-test-rotation-block="loop1"]').should("contain.text", "Loop").and("contain.text", "×3");
    cy.get('[data-test-rotation-block="loop1"] [data-test-rotation-visit]').should("have.length", 3);
    cy.get('[data-test-rotation-block="loop1"] [data-test-rotation-visit="Lynae"] [data-test-rotation-chip]').should("contain.text", "Echo").and("contain.text", "R");
    cy.get("[data-test-rotation-checkpoint]").should("contain.text", "R ready").and("contain.text", "Outro ready");
    cy.get("[data-test-rotation-loop-target]").invoke("text").should("match", /\d+\.\ds/);
    // the blocks add up to the fight: a folded loop shows all its passes' damage, the footnote the cut-off swap-in's seconds
    cy.get('[data-test-rotation-block="loop1"] [data-test-rotation-block-damage]').should("contain.text", "in all 3");
    // the footnote names who the loop starts over with (with the cut-off swap-in's seconds where the fight ends on one)
    cy.get("[data-test-rotation-wrap]").invoke("text").should("match", /again( for the fight's last \d+\.\ds.*)?: the loop starts over/);
    cy.get("[data-test-rotation-member]").should("have.length", 3);
    // Riley scores the team's Tune Break as a fourth slot: the card names its share, so the shares add up (Lynae's team)
    cy.get("[data-test-rotation-share-rest]").should("have.length", 1).and("contain.text", "Tune Break").and("contain.text", "% of team DPS");
    // the substat spread switch re-runs the team
    cy.get('[data-test-rotation-subs-option="standard"]').click();
    cy.location("hash").should("contain", "subs=standard");
    cy.get('[data-test-rotation-block="loop1"]', { timeout: 90000 }).should("be.visible");
  });

  it("plays along: Space starts the clock and walks the swaps, the screen is kept on", () => {
    cy.viewport(1280, 900);
    cy.visit(STOCK, seed());
    cy.get("[data-test-rotation-play-open]", { timeout: 90000 }).click();
    cy.get("[data-test-rotation-play]").should("be.visible");
    cy.window().its("__wakeRequests").should("be.greaterThan", 0);
    cy.get("[data-test-rotation-wake]").should("contain.text", "Screen stays on");
    cy.get("[data-test-rotation-now]").should("have.text", "Shorekeeper");
    cy.get("[data-test-rotation-start-hint]").should("be.visible");
    cy.get("body").trigger("keydown", { key: " " });
    cy.get("[data-test-rotation-start-hint]").should("not.exist");
    cy.get("[data-test-rotation-now]").should("have.text", "Shorekeeper");
    cy.get("body").trigger("keydown", { key: " " });
    cy.get("[data-test-rotation-now]").should("have.text", "Lynae");
    cy.get("[data-test-rotation-next]").should("contain.text", "Iuno");
    cy.get("body").trigger("keydown", { key: "ArrowLeft" });
    cy.get("[data-test-rotation-now]").should("have.text", "Shorekeeper");
    // tapping the stage advances too
    cy.get("[data-test-rotation-stage-tap]").click();
    cy.get("[data-test-rotation-now]").should("have.text", "Lynae");
    cy.get("[data-test-rotation-lap]").invoke("text").should("match", /Opener\s*\d+\.\ds/);
    cy.get("body").trigger("keydown", { key: "Escape" });
    cy.get("[data-test-rotation-play]").should("not.exist");
  });

  it("pops the cue out into a small window", () => {
    cy.viewport(1280, 900);
    cy.visit(STOCK, seed());
    cy.get("[data-test-rotation-pop]", { timeout: 90000 }).should("be.visible");
    cy.document().then((doc) => {
      const frame = doc.createElement("iframe");
      frame.setAttribute("data-test-fake-pip", "");
      frame.style.cssText = "position:fixed;right:0;bottom:0;width:340px;height:220px;border:0;z-index:99999";
      doc.body.appendChild(frame);
    });
    cy.window().then((win) => {
      const frame = win.document.querySelector<HTMLIFrameElement>("[data-test-fake-pip]")!;
      cy.stub(win, "open").returns(frame.contentWindow);
    });
    cy.get("[data-test-rotation-pop]").click();
    cy.get("[data-test-fake-pip]").its("0.contentDocument.body").find("[data-test-rotation-stage]").should("exist");
    cy.get("[data-test-fake-pip]").its("0.contentDocument.body").find("[data-test-rotation-now]").should("have.text", "Shorekeeper");
    cy.get("[data-test-fake-pip]").its("0.contentDocument.body").find("[data-test-rotation-stage-tap]").click().click();
    cy.get("[data-test-fake-pip]").its("0.contentDocument.body").find("[data-test-rotation-now]").should("have.text", "Lynae");
  });

  it("draws the fight timeline: lanes, a kill time, buff uptime", () => {
    cy.viewport(1280, 900);
    cy.visit(STOCK, seed());
    cy.get('[data-test-rotation-tabs] [data-test-seg-option="timeline"]', { timeout: 90000 }).click();
    cy.location("hash").should("contain", "tab=timeline");
    cy.get("[data-test-rotation-timeline]", { timeout: 90000 }).should("be.visible");
    cy.get("[data-test-rotation-lane]").should("have.length", 3);
    cy.get("[data-test-rotation-kill]").first().invoke("text").should("match", /kills 1\.5M at \d+\.\ds/);
    cy.get("[data-test-rotation-buff]").should("have.length.greaterThan", 5);
    cy.get("[data-test-rotation-buff-uptime]").first().invoke("text").should("match", /\d+%|always/);
    // the loop only, then a custom HP line
    cy.get('[data-test-rotation-range-option="loop1"]').click();
    cy.get('[data-test-rotation-range-option="loop1"]').should("have.attr", "aria-checked", "true");
    cy.get("[data-test-rotation-hp]").type("20M{enter}");
    cy.get("[data-test-rotation-kill]").should("contain.text", "20M");
  });

  it("rates what the loop asks of the hands: a level, the count behind it, and what the count is", () => {
    cy.viewport(1280, 900);
    cy.visit(STOCK, seed());
    cy.get("[data-test-rotation-cue]", { timeout: 90000 }).should("be.visible");
    cy.get("[data-test-rotation-effort]").should("be.visible").invoke("attr", "data-effort-level").should("match", /^(light|moderate|busy|intense)$/);
    cy.get("[data-test-rotation-effort-level]").invoke("text").should("match", /^(Light|Moderate|Busy|Intense)$/);
    cy.get("[data-test-rotation-effort-line]")
      .invoke("text")
      .should("match", /^\d+ inputs a minute( · \d+ of them dodge or jump cancels)? · a swap every \d+\.\ds$/);
    // folded until asked; opened, it says what was counted and what was not, with the line's own figure
    // (a closed <details> is read off its `open`: Cypress calls its hidden content visible)
    cy.get("[data-test-rotation-effort]").should("not.have.attr", "open");
    cy.get("[data-test-rotation-effort] summary").click();
    cy.get("[data-test-rotation-effort]").should("have.attr", "open");
    cy.get("[data-test-rotation-effort-about]").should("be.visible").and("contain.text", "button presses").and("contain.text", "not how exact they must be");
    cy.get("[data-test-rotation-effort-line]")
      .invoke("text")
      .then((line) => {
        cy.get("[data-test-rotation-effort-about]").should("contain.text", `${/^(\d+) inputs a minute/.exec(line)![1]} a minute`);
      });
    // the level word and the level the page marks are one
    cy.get("[data-test-rotation-effort]").then(($note) => {
      expect($note.find("[data-test-rotation-effort-level]").text().toLowerCase()).to.eq($note.attr("data-effort-level"));
    });
  });

  it("names the busiest five seconds, and opens Play along there, from the fight timeline too", () => {
    cy.viewport(1280, 900);
    cy.visit(STOCK, seed());
    cy.get("[data-test-rotation-busiest]", { timeout: 90000 }).invoke("text").should("match", /^Busiest: \d:\d\d to \d:\d\d, \d+ presses/);
    cy.get('[data-test-rotation-tabs] button').last().click();
    cy.get("[data-test-rotation-busiest]").click();
    cy.get("[data-test-rotation-play]").should("be.visible").and("contain.text", "Loop");
    cy.get("[data-test-rotation-play-exit]").click();
    cy.get("[data-test-rotation-cue]").should("be.visible");
  });

  it("measures the range on screen: the whole fight is the header's DPS, a loop and a dragged span have their own", () => {
    cy.viewport(1280, 900);
    cy.visit(STOCK, seed());
    cy.get('[data-test-rotation-tabs] [data-test-seg-option="timeline"]', { timeout: 90000 }).click();
    cy.get('[data-test-rotation-span][data-span-kind="fight"]', { timeout: 90000 }).should("be.visible");
    // the whole fight is the fight: the header's number, to the unit
    cy.get("[data-test-rotation-dps]")
      .invoke("text")
      .then((dps) => {
        cy.get("[data-test-rotation-span-dps]").should("have.text", dps.trim());
      });
    // since Riley's 87afee7 a fight is the opener and three loops, ending on the last swap (it was 2:00.00 flat): the
    // end time and the seconds beside it are one length, and the fight is not cut at two minutes
    cy.get("[data-test-rotation-span-time]").should(($time) => {
      const m = /0:00\.00 to (\d+):(\d\d\.\d\d) · (\d+\.\d)s/.exec($time.text());
      expect(m, `the span's time line: ${$time.text()}`).to.not.eq(null);
      const end = Number(m![1]) * 60 + Number(m![2]);
      expect(Math.abs(end - Number(m![3]))).to.be.lessThan(0.06);
      expect(end).to.be.greaterThan(30);
      expect(end).to.not.eq(120);
    });
    // who dealt it, as shares that add up (each rounded to a whole percent)
    cy.get("[data-test-rotation-span-parts] li").should(($rows) => {
      expect($rows.length).to.be.greaterThan(1);
      const shares = $rows.toArray().map((r) => Number(/(\d+)%/.exec(r.textContent ?? "")?.[1] ?? 0));
      expect(shares.reduce((a, b) => a + b, 0)).to.be.within(100 - $rows.length, 100 + $rows.length);
    });
    // a loop: its own seconds and DPS, held against the fight's
    cy.get('[data-test-rotation-range-option="loop1"]').click();
    cy.get('[data-test-rotation-span][data-span-kind="loop"]').should("be.visible");
    // "79,774 DPS (6 % above the fight's DPS)": the bracket stands off the figure (it ran into it once)
    cy.get("[data-test-rotation-span-figures]")
      .invoke("text")
      .should("match", / DPS \((\d+% (above|below) the fight's DPS|the fight's own DPS)\)\s*$/);
    cy.get("[data-test-rotation-span-tail]").should("not.exist");
    // the chart under the lanes and the strip above them measure one range by one rule: one figure
    const chartIsTheStrip = (): void => {
      cy.get("[data-test-rotation-span-damage]")
        .invoke("text")
        .then((damage) => {
          cy.get("[data-test-rotation-cumulative-damage]").should("have.text", damage);
        });
    };
    chartIsTheStrip();
    // a span dragged across the lanes is measured too, and Reset zoom goes back to the loop
    cy.get(".rv-tl").then(($tl) => {
      const box = $tl[0]!.getBoundingClientRect();
      const y = box.top + 60;
      const [x0, x1] = [box.left + 280 + 120, box.left + 280 + 420];
      cy.wrap($tl).trigger("pointerdown", { clientX: x0, clientY: y, button: 0, pointerId: 1 });
      cy.wrap($tl).trigger("pointermove", { clientX: x1, clientY: y, pointerId: 1 });
      cy.wrap($tl).trigger("pointerup", { clientX: x1, clientY: y, pointerId: 1 });
    });
    cy.get('[data-test-rotation-span][data-span-kind="zoom"]').should("be.visible").and("contain.text", "Your span").and("contain.text", "A hit counts where it lands");
    cy.get("[data-test-rotation-span-time]").invoke("text").should("match", /\d:\d\d\.\d\d to \d:\d\d\.\d\d · \d+\.\ds/);
    chartIsTheStrip();
    cy.get("[data-test-rotation-zoom-reset]").click();
    cy.get('[data-test-rotation-span][data-span-kind="loop"]').should("be.visible");
  });

  it("opens a Team rankings row from its team page's bar", () => {
    cy.viewport(1280, 900);
    // Riley's default tier: an account that is set up opens /rankings on My account (tierMemory.ts), solved in workers
    const rileyTier = (win: Window): void => win.localStorage.setItem("wtplus:rankings:tier:v1", "");
    cy.visit("/rankings", seed(rileyTier));
    // the first row without an unreleased member (his row keys move with his commits: never pinned here)
    cy.get(".trow .gotodetail[data-team]", { timeout: 90000 })
      .should("have.length.greaterThan", 1)
      .then(($els) => {
        const el = [...$els].find((e) => !(e.parentElement?.textContent ?? "").includes("Lily"))!;
        const rowKey = el.getAttribute("data-team")!;
        el.dispatchEvent(new MouseEvent("click", { bubbles: true }));
        // the link names the row's three members beside Riley's key: his key is a place in his list and moves with
        // Riley's updates, and /rotation opens the three when the key names another team by then
        // and the wuwa_calc commit it was made on (`&e=`, batch 26: rotation/hash.ts)
        const withMembers = new RegExp(`team=${rowKey.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}&e=[0-9a-f]{7,}&chars=[^,&]+,[^,&]+,[^,&]+$`);
        cy.get("#topbar [data-test-team-place='play']", { timeout: 90000 })
          .should("be.visible")
          .invoke("attr", "href")
          .should("match", withMembers)
          .and("match", /^\/rotation#team=/);
        cy.get("#topbar [data-test-team-place='play']").click();
        // /rotation's code loads on this first press: 5.0 s on a cold dev server at load 100 (measured with router
        // hooks: the push starts at once and lands, nothing cancels it), past Cypress's 4 s default
        cy.location("pathname", { timeout: 30000 }).should("eq", "/rotation");
        cy.location("hash").should("match", withMembers);
      });
    cy.get("[data-test-rotation-cue]", { timeout: 90000 }).should("be.visible");
    cy.get("[data-test-rotation-header]").should("contain.text", "the Team rankings row you opened");
    // a member the account lacks runs as the row has them (its own S / R), and the notice says so — never "S0 R1"
    cy.get("body").then(($body) => {
      const notice = $body.find("[data-test-rotation-not-fieldable]");
      if (notice.length) expect(notice.text()).to.contain("the Team rankings row you opened runs");
    });
  });

  it("keeps the /rankings detail's team bar and Import button on a phone screen", () => {
    cy.viewport(412, 915);
    cy.visit("/rankings", {
      ...seed((win) => win.localStorage.setItem("wtplus:rankings:tier:v1", "")), // Riley's default tier (tierMemory.ts)
      onLoad(win: Window) {
        const style = win.document.createElement("style");
        style.textContent = "html { font-size: 130%; }";
        win.document.head.appendChild(style);
      },
    });
    cy.get(".trow .gotodetail[data-team]", { timeout: 90000 })
      .should("have.length.greaterThan", 1)
      .then(($els) => $els[0]!.dispatchEvent(new MouseEvent("click", { bubbles: true })));
    cy.get("#topbar [data-test-team-place='play']", { timeout: 90000 }).should("be.visible");
    for (const sel of ["#topbar [data-test-team-place='play']", "#topbar [data-test-team-more]", "[data-test-rankings-import-team]"]) {
      cy.get(sel).then(($el) => {
        const box = $el[0]!.getBoundingClientRect();
        expect(box.left, `${sel} left`).to.be.at.least(0);
        expect(box.right, `${sel} right`).to.be.at.most(412);
      });
    }
  });

  it("says why a team cannot run, and lists teams to pick from", () => {
    cy.viewport(1280, 900);
    // Lily's team: "not released in this app" until Ryan's 3.8 (#685) brought her in; it runs now, with no problem line
    cy.visit("/rotation#chars=Lily,Sanhua,Suoming", seed()); // by members: t4, then t5 on his 211d7d0, t13 on his c37c7f4 (t5 is a team with an unreleased resonator there)
    cy.get("[data-test-rotation-cue]", { timeout: 90000 }).should("be.visible");
    cy.get("[data-test-rotation-title]").should("contain.text", "Lily");
    cy.get("[data-test-rotation-problem]").should("not.exist");
    // a /rankings team code it cannot read
    cy.visit("/rotation#team=AbCdEf", seed());
    cy.get('[data-test-rotation-problem="code"]', { timeout: 90000 }).should("contain.text", "is not a team link this page can read");
    // a real one (Shorekeeper · Lynae · Iuno, every pick his first): its team, run at the account instead, with a notice saying so
    cy.visit("/rotation#team=bP6aLXA_3VxwKm0bfqMmeZJhKvqx-kZ2", seed());
    cy.get("[data-test-rotation-notice]", { timeout: 90000 }).should("contain.text", "at your account");
    cy.get("[data-test-rotation-title]").should("contain.text", "Shorekeeper").and("contain.text", "Iuno");
    cy.get('[data-test-rotation-block="loop1"]').should("be.visible");
    // no team: the picker
    cy.visit("/rotation?pick=1", seed());
    cy.get("[data-test-rotation-picker]").should("be.visible");
    cy.get("[data-test-rotation-picker-stock]", { timeout: 90000 }).should("have.length.greaterThan", 5);
    cy.get("[data-test-rotation-picker-search]").type("Shorekeeper");
    cy.get("[data-test-rotation-picker-stock]").first().find("[data-test-rotation-open-cue]").click();
    cy.location("hash").should("match", /^#chars=/);
    cy.get("[data-test-rotation-cue]", { timeout: 90000 }).should("be.visible");
  });

  it("on a phone a team opens at its top: picked far down the list, and from far down another page", () => {
    cy.viewport(412, 915);
    cy.visit("/rotation?pick=1", seed());
    cy.get("[data-test-rotation-picker-stock]", { timeout: 90000 }).should("have.length.greaterThan", 12);
    cy.scrollTo(0, 800);
    cy.window().its("scrollY").should("eq", 800);
    cy.get("[data-test-rotation-picker-stock] [data-test-rotation-open-cue]").then(($links) => {
      const inView = [...$links].find((a) => a.getBoundingClientRect().top > 200 && a.getBoundingClientRect().bottom < 700);
      expect(inView, "a team in the middle of the screen").to.not.equal(undefined);
      cy.wrap(inView!).click({ scrollBehavior: false });
    });
    cy.location("hash").should("match", /^#chars=/);
    cy.get("[data-test-rotation-cue]", { timeout: 90000 }).should("be.visible");
    cy.window().its("scrollY").should("eq", 0);
    // from another page: the hash names a team, not a section to scroll to, so the other page's scroll stayed (68 px)
    cy.visit("/whats-new", seed());
    cy.document().should((doc) => expect(routerOf(doc).currentRoute.value.path).to.eq("/whats-new"));
    cy.scrollTo(0, 900);
    cy.window().its("scrollY").should("eq", 900);
    cy.document().then((doc) => void routerOf(doc).push(STOCK));
    cy.get("[data-test-rotation-cue]", { timeout: 90000 }).should("be.visible");
    cy.window().its("scrollY").should("eq", 0);
  });

  it("lists a Rover's stock teams under the Rover the account plays, with that portrait on the opened team", () => {
    cy.viewport(412, 915);
    // a male Rover of another element than the stock teams': Rover is one resonator, so every Rover team is his
    const maleRover = (win: Window): void => {
      const store = JSON.parse(win.localStorage.getItem("character")!);
      const bare = JSON.parse(JSON.stringify(store.characters.Cartethyia));
      for (const slot of Object.values(bare.echoes ?? {}) as Array<{ echoId: string | null }>) slot.echoId = null;
      store.characters.RoverAeroMale = bare;
      win.localStorage.setItem("character", JSON.stringify(store));
    };
    cy.visit("/rotation", seed(maleRover));
    cy.get("[data-test-rotation-picker-stock]", { timeout: 90000 }).should("have.length.greaterThan", 5);
    cy.get("[data-test-rotation-picker-search]").type("rover");
    cy.get("[data-test-rotation-picker-stock]")
      .should("have.length.greaterThan", 3)
      .each(($tile) => {
        expect($tile.text()).to.match(/(Aero|Electro|Fusion|Glacio|Havoc|Spectro) Rover/); // Havoc since Riley's 211d7d0
        expect($tile.text()).not.to.match(/Female|Rover(Aero|Electro|Havoc|Spectro)/);
        expect($tile.find("[data-test-rotation-open-cue]").attr("href")).to.match(/Rover(aero|electro|havoc|spectro)male/i);
        expect($tile.find("[data-test-rotation-open-cue]").attr("href")).not.to.match(/female/i);
      });
    cy.get("[data-test-rotation-picker-stock]").first().find("[data-test-team-faces]").should("have.attr", "aria-label").and("match", /^Rover (Aero|Electro|Havoc|Spectro) \(Male\), /);
    cy.get("[data-test-rotation-picker-stock]").first().find("[data-test-team-faces] img").first().should("have.attr", "src").and("match", /Rover(aero|electro|havoc|spectro)male/i);
    // no tile wider than the phone
    cy.get("[data-test-rotation-picker-stock]").each(($tile) => expect($tile[0].getBoundingClientRect().right).to.be.at.most(412));
    cy.get("[data-test-rotation-picker-stock]").first().find("[data-test-rotation-open-cue]").click();
    cy.location("hash").should("match", /^#chars=Rover(aero|electro|havoc|spectro)male,/);
    cy.get("[data-test-rotation-cue]", { timeout: 90000 }).should("be.visible");
    cy.get("[data-test-rotation-title]").should("contain.text", "Rover");
    // wuwa_calc's run names his one Rover by the female key: the page draws the Rover this account plays
    cy.get('[data-test-rotation-member] [role="img"]').then(($imgs) => {
      const styles = [...$imgs].map((el) => el.getAttribute("style") ?? "").join(" ");
      expect(styles).to.match(/Rover(aero|electro|havoc|spectro)male/i);
      expect(styles).not.to.match(/female/i);
    });
  });

  // last on purpose: it moves through the history, and the tests above stay in the order and timing they had
  it("Back leaves Play along and stays on the loop; the next Back leaves the page", () => {
    cy.viewport(412, 915);
    cy.visit("/today", seed());
    // a move inside the app (the router's own push, as a link does), so there is a page to go back to. Only once the
    // first page is in: a push during the router's first navigation replaces the entry instead of adding one
    cy.document().should((doc) => expect(routerOf(doc).currentRoute.value.path).to.eq("/today"));
    cy.document().then((doc) => void routerOf(doc).push(STOCK));
    cy.location("hash").should("eq", STOCK_HASH);
    cy.get("[data-test-rotation-play-open]", { timeout: 90000 }).click();
    cy.get("[data-test-rotation-play]").should("be.visible");
    cy.get("body").trigger("keydown", { key: " " }); // the clock is running: this is the lap Back used to throw away
    cy.get("[data-test-rotation-start-hint]").should("not.exist");
    cy.go("back");
    cy.get("[data-test-rotation-play]").should("not.exist");
    cy.location("pathname").should("eq", "/rotation");
    cy.location("hash").should("eq", STOCK_HASH);
    cy.get("[data-test-rotation-cue]").should("be.visible");
    cy.go("back");
    cy.location("pathname").should("eq", "/today");
  });
});
