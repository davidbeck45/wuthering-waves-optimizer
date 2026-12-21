// Wuthering Tools+: Ryan's private sign-in and the assistant behind it stay off here (src/sim/signIn/startSignIn.ts).
// No page load asks the server who is signed in, /login says so without asking, and no menu offers either.
const V3 = JSON.stringify({ config: {}, labs: { liveResultBar: { isEnabled: true } } });
const CLASSIC = JSON.stringify({ config: { useClassicUi: true }, labs: {} });

function visit(path: string, settings = V3) {
  cy.visit(path, {
    onBeforeLoad: (win) => {
      win.localStorage.setItem("settings", settings);
      // the browser's record stops at 250 requests by default, and a dev server's page makes more
      win.performance.setResourceTimingBufferSize(20_000);
    },
  });
}

/** What the page itself has fetched from the sign-in and assistant endpoints, from the browser's own record. */
function noSignInRequest() {
  cy.window().then((win) => {
    const asked = win.performance.getEntriesByType("resource").map((e) => new URL(e.name).pathname);
    expect(asked.length, "the page's requests are on record").to.be.greaterThan(0);
    expect(asked.filter((p) => /^\/api\/(auth|agent)\//.test(p))).to.deep.equal([]);
  });
  cy.get("@private.all").should("have.length", 0);
}

describe("Ryan's sign-in and assistant are off on Tools+", () => {
  beforeEach(() => {
    // Even a server that would answer "signed in" is not asked.
    cy.intercept(/\/api\/(auth|agent)\//, {
      statusCode: 200,
      body: { configured: true, loggedIn: true, user: { id: "42", name: "Rover" }, grants: ["private"] },
    }).as("private");
  });

  it("the calculator loads without asking, and no menu offers them (v3, desktop)", () => {
    cy.viewport(1440, 900);
    visit("/");
    cy.get("[data-test-options-menu]", { timeout: 30_000 }).should("be.visible");
    cy.get("[data-test-options-menu]").click();
    cy.get("[data-test-options-menu-v3]").should("be.visible");
    cy.get("[data-test-options-logout], [data-test-options-agent], [data-test-nav-agent], [data-test-agent-panel]").should("not.exist");
    noSignInRequest();
  });

  it("nor on a phone", () => {
    cy.viewport(360, 780);
    visit("/updates");
    cy.get("h1", { timeout: 30_000 }).should("exist");
    cy.get("[data-test-options-agent], [data-test-nav-agent], [data-test-agent-panel]").should("not.exist");
    noSignInRequest();
  });

  it("nor in the classic look", () => {
    cy.viewport(1440, 900);
    visit("/", CLASSIC);
    cy.get("[data-test-options-menu]", { timeout: 30_000 }).should("be.visible");
    cy.get("[data-test-options-menu]").click();
    cy.get("[data-test-options-logout], [data-test-options-agent], [data-test-nav-agent]").should("not.exist");
    noSignInRequest();
  });

  it("/login says it isn't set up, without asking, and links nowhere", () => {
    visit("/login");
    cy.get("[data-test-login-not-configured]", { timeout: 30_000 }).should("be.visible");
    cy.get("[data-test-login-discord], [data-test-login-loading]").should("not.exist");
    cy.get('meta[name="robots"]').should("have.attr", "content", "noindex, nofollow");
    noSignInRequest();
  });

  it("no address and no stored value turns it on", () => {
    cy.visit("/login?__wtSignIn=true&VITE_SIGN_IN=1#__wtSignIn=true", {
      onBeforeLoad: (win) => {
        win.localStorage.setItem("settings", V3);
        for (const store of [win.localStorage, win.sessionStorage]) {
          store.setItem("__wtSignIn", "true");
          store.setItem("VITE_SIGN_IN", "1");
        }
      },
    });
    cy.get("[data-test-login-not-configured]", { timeout: 30_000 }).should("be.visible");
    cy.window().its("__wtSignIn").should("eq", undefined);
    noSignInRequest();
  });

  for (const [look, settings] of [["v3", V3], ["classic", CLASSIC]] as const) {
    it(`the privacy page says first what holds on this site (${look}), and it fits a phone`, () => {
      cy.viewport(360, 780);
      visit("/privacy", settings);
      cy.get("[data-test-privacy-plus]", { timeout: 30_000 })
        .should("be.visible")
        .and("contain.text", "This site has no sign-in")
        .and("contain.text", "Anthropic")
        .and("contain.text", "Google Photos")
        .and("contain.text", "record server");
      cy.get("[data-test-privacy-plus]").should(($note) => {
        expect($note.length, "one note").to.eq(1);
        const box = $note[0]!.getBoundingClientRect();
        expect(box.right, "inside the screen").to.be.at.most($note[0]!.ownerDocument.documentElement.clientWidth);
        expect($note[0]!.scrollWidth, "no text cut off at the side").to.be.at.most($note[0]!.clientWidth);
      });
      noSignInRequest();
    });
  }
});
