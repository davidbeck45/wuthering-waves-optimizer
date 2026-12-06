// Wuthering Tools+ (batch 12, 2026-12-02, lane page): Riley's pages never ask for art the app does not host. His
// f63d70a plays an animated backdrop behind a team page (banners.ts ANIMATED_ART, backdropanim.ts, 150 MB under
// images/animated/ and a Spine runtime under vendor/) and his roster.ts / index.ts fetch a team's art the moment a team
// link is pressed (watchTeamLinks → stashBackdrop → `new Image().src`). The app copies none of it (batch 9: no
// banners; batch 12: no animated sets), so not one request for it may leave: whichever of his pages opens first, a row
// pressed, a card pressed, a pasted team link, a reload on a team page. The rule is asserted, never a team or a key.

const ART = /\/images\/(animated|banners|peebs)\/|\/vendor\/spine/;

function watchArt(): string[] {
  const asked: string[] = [];
  cy.intercept({ url: ART }, (req) => {
    asked.push(req.url);
    req.reply({ statusCode: 404, body: "" });
  });
  return asked;
}

/** Nothing of his backdrop on the page, and no art named in what he keeps for his team.html head script. */
function noBackdrop(asked: string[]): void {
  cy.get("body > .backdrop").should("not.exist");
  cy.get(".backdrop canvas").should("not.exist");
  cy.get("body").should("not.have.class", "backdropped");
  cy.window().then((win) => {
    const kept = JSON.parse(win.localStorage.getItem("wuwa.backdrops") ?? "{}") as Record<string, string>;
    expect(Object.values(kept).filter(Boolean), "art kept for a team page").to.deep.equal([]);
    expect(asked, "requests for art the app does not host").to.deep.equal([]);
  });
}

const rows = () => cy.get(".skittle-root #app .gotodetail[data-team]", { timeout: 120000 });
const teamPage = () => cy.get(".skittle-root #app .logbar", { timeout: 120000 }).should("exist");

describe("Riley's pages ask for no banner or animated art", () => {
  it("a team card pressed on the Tier list, opened first, fetches no art; nor does the team page it opens", () => {
    cy.viewport(1280, 900);
    const asked = watchArt();
    cy.visit("/tier-list");
    cy.get(".wt-riley-pages #loading", { timeout: 180000 }).should("have.attr", "hidden");
    // since Riley's 87afee7 a tier card (`a.tcard`) names its team in data-team and links to the resonator's teams
    // (m= / r=), no longer to a team page (t=)
    cy.get(".wt-riley-pages a.tcard[data-team]", { timeout: 60000 }).should("have.length.greaterThan", 5);
    // his watchTeamLinks listens to pointerdown (capture): press several cards, then follow one
    cy.get(".wt-riley-pages a.tcard[data-team]").then(($a) => {
      for (const a of [...$a].slice(0, 8)) a.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    });
    cy.wait(500); // lets a started image request reach the intercept; the assertion below is on what was asked
    noBackdrop(asked);
    // the page opens on the Board; his table holds the cards. A card opens the resonator's teams, a row their team page
    cy.get('[data-test-riley-switch-to="table"]').click();
    cy.get(".wt-riley-tierlist a.tcard[data-team]").filter(":visible").first().click();
    cy.location("pathname", { timeout: 30000 }).should("eq", "/rankings");
    rows().should("have.length.greaterThan", 0);
    noBackdrop(asked);
    rows().eq(0).click({ force: true });
    teamPage();
    noBackdrop(asked);
  });

  it("rows pressed on /rankings, a pasted team link and a reload on a team page fetch no art", () => {
    cy.viewport(1440, 900);
    const asked = watchArt();
    cy.visit("/rankings#tc=s6r5");
    rows().should("have.length.greaterThan", 5);
    rows().then(($r) => {
      for (const r of [...$r].slice(0, 8)) r.dispatchEvent(new PointerEvent("pointerdown", { bubbles: true }));
    });
    rows().eq(0).click({ force: true });
    teamPage();
    noBackdrop(asked);
    // the same team page as a pasted link, and reloaded
    cy.location("hash").then((hash) => {
      cy.visit("/whats-new");
      cy.visit(`/rankings${hash}`);
    });
    teamPage();
    cy.reload();
    teamPage();
    cy.wait(500);
    noBackdrop(asked);
  });
});
