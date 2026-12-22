// Wuthering Tools+: Ryan's dialogs on a phone since his #648 put every one of them on AppModal.vue (phone.css § 6 and
// § 42). Plus used to style them by their old markup (ids, a `.modal-box` with its own ✕); these check that plus's
// rules reach the new markup and no longer fight it. 412 and 360 px at 130 % text, as on David's phone.
import * as echoLabModule from "../../src/sim/echoLab/__fixtures__/echoLabAccount.json";

type LabAccount = { characters: Record<string, unknown>; echoes: Array<{ echoId: string }>; equipped: Record<string, unknown> };
// Cypress's webpack hands JSON over as the module itself (no default export)
const lab = ((echoLabModule as unknown as { default?: LabAccount }).default ?? echoLabModule) as unknown as LabAccount;

const SIZES = [
  [412, 915],
  [360, 780],
] as const;

function phone(fontScale: number, classic: boolean) {
  return {
    onBeforeLoad(win: Window) {
      const settings = JSON.parse(win.localStorage.getItem("settings") ?? "{}");
      settings.config = { ...settings.config, useClassicUi: classic };
      win.localStorage.setItem("settings", JSON.stringify(settings));
    },
    onLoad(win: Window) {
      const style = win.document.createElement("style");
      style.textContent = `html { font-size: ${fontScale * 100}%; }`;
      win.document.head.appendChild(style);
    },
  };
}

const openImporter = (): void => {
  cy.visit("/inventory", phone(1.3, false));
  cy.contains("button", "Import echoes").click({ force: true });
  cy.get("dialog.app-modal[open] [data-test-phone-echo-batch]", { timeout: 30000 }).should("exist");
};

describe("Ryan's AppModal dialogs on a phone", () => {
  // phone.css § 6 made every phone modal a padded bottom sheet 2 rem short of the top; on his sheet it added 1 rem of
  // padding around his own title bar and body and pushed the ✕ 41 px down
  it("leaves his full-screen sheet full-screen", () => {
    for (const [width, height] of SIZES) {
      cy.viewport(width, height);
      openImporter();
      cy.get("dialog.app-modal[open] .app-modal__box").should(($box) => {
        const box = $box[0]!;
        const rect = box.getBoundingClientRect();
        expect(rect.top, `the sheet's top at ${width}`).to.be.closeTo(0, 1);
        // Cypress's Electron keeps a 15 px scrollbar: the screen is the root's client box
        const screen = box.ownerDocument.documentElement;
        expect(rect.height, `the sheet's height at ${width}`).to.be.closeTo(screen.clientHeight, 1);
        expect(rect.width, `the sheet's width at ${width}`).to.be.closeTo(screen.clientWidth, 1);
        expect(getComputedStyle(box).paddingTop, `the sheet's padding at ${width}`).to.equal("0px");
      });
    }
  });

  // § 42 a (was § 31 b, keyed on an id the importer lost): on a phone the screenshot batch comes before his
  // Discord-bot importer
  it("puts the phone-screenshot batch first in Import echoes", () => {
    for (const [width, height] of SIZES) {
      cy.viewport(width, height);
      openImporter();
      // batch 21: his part is folded under its heading on a phone until asked
      cy.get("dialog.app-modal[open] [data-test-phone-echo-discord-fold] button").click();
      cy.get("dialog.app-modal[open] .app-modal__body").should(($body) => {
        const batch = $body[0]!.querySelector<HTMLElement>("[data-test-phone-echo-batch]")!;
        const others = [...$body[0]!.children].filter((el) => el !== batch && el.getClientRects().length);
        expect(others.length, "his importer is in the body too").to.be.greaterThan(0);
        for (const other of others) {
          expect(batch.getBoundingClientRect().top, `the batch above his importer at ${width}`).to.be.lessThan(other.getBoundingClientRect().top);
        }
      });
    }
  });

  // batch 21 (inventory-15): his Discord-bot importer gets a heading and stays folded on a phone; Scan and Clear wait
  // for a picked screenshot instead of showing "Scan 0 screenshots" greyed out
  it("folds the Discord-bot importer under its heading and hides Scan until screenshots are picked", () => {
    for (const [width, height] of SIZES) {
      cy.viewport(width, height);
      openImporter();
      cy.get("dialog.app-modal[open] [data-test-phone-echo-batch-scan]").should("not.exist");
      cy.get("dialog.app-modal[open] [data-test-phone-echo-discord-fold] button").scrollIntoView();
      cy.get("dialog.app-modal[open] [data-test-phone-echo-discord-fold] button")
        .should("be.visible")
        .and("have.attr", "aria-expanded", "false")
        .and("contain.text", "Discord bot build card");
      cy.get("dialog.app-modal[open] .app-modal__body").should(($body) => {
        const batch = $body[0]!.querySelector<HTMLElement>("[data-test-phone-echo-batch]")!;
        const shown = [...$body[0]!.children].filter((el) => el !== batch && el.getClientRects().length);
        expect(shown.length, `his part folded at ${width}`).to.equal(0);
      });
      cy.get("dialog.app-modal[open] [data-test-phone-echo-discord-fold] button").click();
      cy.get("dialog.app-modal[open] [data-test-phone-echo-discord-fold] button").should("have.attr", "aria-expanded", "true");
      cy.get("dialog.app-modal[open] .app-modal__body").should(($body) => {
        const batch = $body[0]!.querySelector<HTMLElement>("[data-test-phone-echo-batch]")!;
        const shown = [...$body[0]!.children].filter((el) => el !== batch && el.getClientRects().length);
        expect(shown.length, `his part open at ${width}`).to.be.greaterThan(0);
      });
    }
  });

  // batch 21 (inventory-01): on a phone Import echoes (the phone's own path) comes before Scan echoes, a PC
  // screen-share. Batch 31: both are bordered, so "Add echo" is the row's one filled button
  it("puts Import echoes before Scan echoes in the toolbar", () => {
    for (const [width, height] of SIZES) {
      cy.viewport(width, height);
      cy.visit("/inventory", phone(1.3, false));
      cy.get("[data-test-inventory-scan-echoes]").should(($scan) => {
        const scan = $scan[0]!;
        const imp = [...scan.parentElement!.querySelectorAll("button")].find((b) => b.textContent!.trim() === "Import echoes")!;
        const a = imp.getBoundingClientRect();
        const b = scan.getBoundingClientRect();
        const before = a.top < b.top - 1 || (Math.abs(a.top - b.top) <= 1 && a.left < b.left);
        expect(before, `Import before Scan at ${width}`).to.equal(true);
        const add = [...scan.parentElement!.querySelectorAll("button")].find((x) => x.textContent!.trim() === "Add echo")!;
        expect(getComputedStyle(imp).backgroundColor, "Import looks like Scan").to.equal(getComputedStyle(scan).backgroundColor);
        expect(getComputedStyle(add).backgroundColor, "Add echo is the filled one").to.not.equal(getComputedStyle(imp).backgroundColor);
      });
    }
  });

  // § 42 c: his title is `truncate`, and his ✕ is `btn-sm` (42 px at 130 %)
  it("shows the whole title and a 44 px close button", () => {
    for (const [width, height] of SIZES) {
      cy.viewport(width, height);
      openImporter();
      cy.get("dialog.app-modal[open] .app-modal__box h3").should(($h) => {
        expect($h[0]!.scrollWidth, `the title fits its line at ${width}`).to.be.at.most($h[0]!.clientWidth + 1);
        expect($h[0]!.scrollHeight, `the title is not cut at ${width}`).to.be.at.most($h[0]!.clientHeight + 1);
      });
      cy.get('dialog.app-modal[open] .app-modal__box button[aria-label="Close"]').should(($b) => {
        const rect = $b[0]!.getBoundingClientRect();
        expect(rect.width, `the ✕'s width at ${width}`).to.be.at.least(44);
        expect(rect.height, `the ✕'s height at ${width}`).to.be.at.least(44);
        expect(rect.right, `the ✕ on the screen at ${width}`).to.be.at.most(width);
      });
      cy.get('dialog.app-modal[open] .app-modal__box button[aria-label="Close"]').click();
      cy.get("dialog.app-modal[open]").should("not.exist");
    }
  });

  // § 42 b (was § 26, keyed on an id the guide lost): the classic rating guide's "Points for this character" table
  it("fits the rating guide's table on a 360 px screen", () => {
    // the classic Echoes screen's menu is reached on a computer; the dialog is then looked at on a phone's width
    cy.viewport(1440, 900);
    cy.visit("/", phone(1.3, true));
    cy.get('[data-test-calculator-nav="echoes"]', { timeout: 30000 }).filter(":visible").click();
    // a real click focuses the trigger and the focus scroll closes the menu (guideDrawer.cy.ts does the same)
    cy.get('[data-test="calculator-echoes-overflow-menu"]:visible').trigger("click");
    cy.contains("button", "Rating Guide").then(($button) => $button[0]!.click());
    cy.get("dialog.app-modal[open] .app-modal__body table.table").should("exist");
    cy.viewport(360, 780);
    cy.get("dialog.app-modal[open] .app-modal__body table.table").should(($t) => {
      const body = $t[0]!.closest(".app-modal__body")!;
      expect($t[0]!.getBoundingClientRect().right, "the table inside the guide").to.be.at.most(body.getBoundingClientRect().right + 1);
      expect(body.scrollWidth, "the guide does not scroll sideways").to.be.at.most(body.clientWidth + 1);
    });
  });

  // § 42 d: plus's Sequence breakpoints block above his preset cards in the Rotation presets dialog
  it("keeps the rotation presets' cards on the first screen under the Sequence breakpoints block", () => {
    cy.viewport(1440, 900);
    cy.visit("/", phone(1.3, true));
    cy.richSelect("[data-test-character-select]", "Aemeath", { search: "Aemeath" });
    cy.get('[data-test-calculator-nav="rotations"]').click();
    cy.get('[data-test="rotations-overflow-menu"]').click();
    cy.get('[data-test-rotations-action="presets"]').click();
    cy.get("[data-test-rotations-presets-modal]", { timeout: 30000 }).should("have.attr", "open");
    cy.get("[data-test-rotations-breakpoints]", { timeout: 30000 }).should("contain.text", "Sequence breakpoints");
    cy.viewport(360, 780);
    cy.get("[data-test-rotations-presets-modal] .app-modal__body").should(($body) => {
      const body = $body[0]!;
      const block = body.querySelector<HTMLElement>("[data-test-rotations-breakpoints]")!;
      const card = body.querySelector<HTMLElement>("[data-test-rotations-presets] .card")!;
      expect(block.getBoundingClientRect().height, "the breakpoints block's height").to.be.at.most(780 * 0.45);
      expect(card.getBoundingClientRect().top, "the first preset card inside the dialog's first screen").to.be.lessThan(body.getBoundingClientRect().bottom);
      // § 42 d after the second check: the card's Import button too, a scroll cue on the block, no finger trap
      const importButton = [...card.querySelectorAll<HTMLElement>("button")].find((b) => /import/i.test(b.textContent ?? ""))!;
      expect(importButton.getBoundingClientRect().bottom, "the first card's Import button on the dialog's first screen").to.be.at.most(body.getBoundingClientRect().bottom);
      expect(getComputedStyle(block).backgroundImage, "a shadow at the block's bottom edge while more is below").to.contain("gradient");
      expect(getComputedStyle(block).overscrollBehaviorY, "a scroll that reaches the block's end carries on into the dialog").not.to.equal("contain");
    });
  });
  // § 43 a: DaisyUI's radio tabs are a grid whose every panel spans all columns, so the widest thing in a panel set the
  // width of the tab block, cut at the right edge of his scrolling body
  const fitsTheBody = (label: string) => ($body: JQuery<HTMLElement>) => {
    const body = $body[0]!;
    const right = body.getBoundingClientRect().right;
    const past = [...body.querySelectorAll<HTMLElement>(".tab-content *")]
      .filter((el) => el.getBoundingClientRect().width > 0 && el.getBoundingClientRect().right > right + 1)
      .map((el) => `${el.className}`.slice(0, 40));
    expect(past, `${label}: what runs past the dialog's right edge`).to.deep.equal([]);
    expect(body.scrollWidth, `${label}: the body does not scroll sideways`).to.be.at.most(body.clientWidth + 1);
  };

  it("fits Forte Details' tabs and panel on a phone", () => {
    cy.viewport(412, 915);
    cy.visit("/", {
      onBeforeLoad(win: Window) {
        win.localStorage.setItem("character", JSON.stringify({ characters: lab.characters, activeCharacter: "Cartethyia" }));
        phone(1.3, false).onBeforeLoad(win);
      },
      onLoad: phone(1.3, false).onLoad,
    });
    // Calculator.vue mounts the workspace a second time once the active build's id resolves (`:key="characterBuildKey"`):
    // a tap before that opens the dialog in the instance that is thrown away, and nothing opens (GitHub's runner,
    // 2026-12-03: the tap landed, no dialog for 30 s). So the tap is repeated while no dialog is open.
    // The tap itself (GitHub's runner, red on 2026-12-05 and 12-06: "this element is currently animating"). cy.click()
    // scrolls its target to the top of the window, where it sits under the sticky bars, then scrolls back to uncover
    // it; each of those scrolls flips Ryan's scroll collapse (useScrollCollapse: the command bar shrinks going down
    // and grows going up, 26 px here), which moves the button, and on a slow machine the 4 s of the click run out
    // while it still moves, or while the page is too busy to draw the change at all (reproduced here with the CPU
    // throttled 8 times: the bar shrank 5 s after the scroll). So the button is brought to the middle
    // of the screen once, the test waits until it holds still, and the click does no scrolling of its own.
    cy.get("[data-test-workspace-forte-details]", { timeout: 30000 }).filter(":visible").first().scrollIntoView({ offset: { top: -300, left: 0 } });
    let heldAt = NaN;
    let heldSince = 0;
    cy.get("[data-test-workspace-forte-details]", { timeout: 30000 })
      .filter(":visible")
      .first({ timeout: 30000 }) // the wait below takes its time from here: a busy page can hold the button for seconds
      .should(($button) => {
        const top = Math.round($button[0]!.getBoundingClientRect().top);
        if (top !== heldAt) {
          heldAt = top;
          heldSince = Date.now();
        }
        expect(Date.now() - heldSince, `the Forte Details button holds still (top ${top})`).to.be.greaterThan(500);
      })
      .click({ scrollBehavior: false, timeout: 30000 });
    let tappedAt = 0;
    cy.get("body", { timeout: 60000 }).should(($body) => {
      tappedAt ||= Date.now();
      const open = $body.find("dialog.app-modal[open]").length;
      if (!open && Date.now() - tappedAt > 3000) {
        tappedAt = Date.now();
        $body.find("[data-test-workspace-forte-details]").filter(":visible")[0]?.click();
      }
      expect(open, "Forte Details is open").to.be.greaterThan(0);
    });
    cy.get("dialog.app-modal[open] .app-modal__body .tab-content", { timeout: 30000 }).should("have.length.at.least", 2);
    for (const [width, height] of SIZES) {
      cy.viewport(width, height);
      cy.get("dialog.app-modal[open] .app-modal__body").should(fitsTheBody(`Forte Details at ${width}`));
      cy.get("dialog.app-modal[open] .app-modal__body input.tab").last().should(($tab) => {
        expect($tab[0]!.getBoundingClientRect().right, `the last tab at ${width}`).to.be.at.most(width + 1);
      });
    }
  });

  it("fits a saved preset's card and its five echoes in the classic Echo presets dialog on a phone", () => {
    const preset = { presetId: "p1", name: "Five echoes", echo1Id: lab.echoes[0]!.echoId, echo2Id: lab.echoes[1]!.echoId, echo3Id: lab.echoes[2]!.echoId, echo4Id: lab.echoes[3]!.echoId, echo5Id: lab.echoes[4]!.echoId };
    cy.viewport(1440, 900);
    cy.visit("/", {
      onBeforeLoad(win: Window) {
        win.localStorage.setItem("character", JSON.stringify({ characters: lab.characters, activeCharacter: "Cartethyia" }));
        win.localStorage.setItem("inventory", JSON.stringify({ echoes: lab.echoes, equipped: lab.equipped, echoPresets: [preset], equippedPresets: {} }));
        phone(1.3, true).onBeforeLoad(win);
      },
      onLoad: phone(1.3, true).onLoad,
    });
    cy.get('[data-test-calculator-nav="echoes"]', { timeout: 30000 }).filter(":visible").click();
    cy.contains("button", "Use Presets").click();
    cy.get('[data-test-echo-presets-tab="mine"]').check({ force: true });
    cy.get("dialog.app-modal[open] .presetEchoes .presetEcho", { timeout: 30000 }).should("have.length", 5);
    for (const [width, height] of SIZES) {
      cy.viewport(width, height);
      cy.get("dialog.app-modal[open] .app-modal__body").should(fitsTheBody(`Echo presets at ${width}`));
    }
  });
  // § 43 b: the EXP / Tuners / Shell Credits table of the echo odds dialog at 360 px
  it("fits the echo odds' resource table on a 360 px screen", () => {
    const echo: Record<string, unknown> = { echo: "BellBorneGeochelone", echoSet: "VoidThunder", type: 4, rank: "5", stat: "CritRate" };
    ([["CritRate", 8.1], ["CritDMG", 21], ["ATK", 10.1], ["BasicAttack", 10.9], ["ATK_FLAT", 50]] as const).forEach(([type, value], i) => {
      echo[`echoSubStatsType${i + 1}`] = type;
      echo[`echoSubStatsValue${i + 1}`] = value;
    });
    // the calculator's Echoes screen is reached on a computer; the dialog is then looked at on a phone's width
    cy.viewport(1440, 900);
    cy.visit("/", {
      onBeforeLoad(win: Window) {
        win.localStorage.setItem("character", JSON.stringify({ activeCharacter: "Brant", favoriteCharacters: [], characters: { Brant: { echoes: { 0: echo } } } }));
        phone(1.3, false).onBeforeLoad(win);
      },
      onLoad: phone(1.3, false).onLoad,
    });
    cy.selectWorkspaceCharacter("Brant");
    cy.get('[data-test-calculator-nav="echoes"]').click();
    cy.get('[data-test-echo-item-odds="0"]').click();
    cy.get('[data-test-echo-score-target="higher"]').click();
    cy.viewport(360, 780);
    cy.get("dialog.app-modal[open] table[data-test-echo-resource-cost]", { timeout: 30000 }).should(($table) => {
      const body = $table[0]!.closest(".app-modal__body")!;
      const inner = body.getBoundingClientRect().right - parseFloat(getComputedStyle(body).paddingRight);
      expect($table[0]!.getBoundingClientRect().right, "the table's right edge inside the dialog's body").to.be.at.most(inner + 1);
      expect(body.scrollWidth, "the dialog does not scroll sideways").to.be.at.most(body.clientWidth + 1);
    });
  });
});
