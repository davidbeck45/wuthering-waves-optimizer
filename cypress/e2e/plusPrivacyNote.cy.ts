// Wuthering Tools+: what the note on the privacy page says (src/sim/signIn/PrivacyPlusNote.vue), watched on the network.
// Nothing leaves this machine: the catch-all below answers every request to another host itself, and each feature's own
// stub is laid over it. A new host, a new cookie or a new thing sent out turns this red: then the note needs a sentence.
import { configOptimizer } from "./calculator/data/Cartethyia/data";
import * as recorded from "../../src/sim/echoScan/__fixtures__/claudeVisionResponses.json";

const responses = ((recorded as unknown as { default?: typeof recorded }).default ?? recorded) as typeof recorded;
const KEY = "sk-ant-api03-cypress-privacy-00000000000AbCd";
const ANTHROPIC = "https://api.anthropic.com";
const GACHA_API = "https://gmserver-api.aki-game2.net/gacha/record/query";
const RECORD_ID = "a1b2c3d4e5f60718293a4b5c6d7e8f90";
const PULLS_LINK = `https://aki-gm-resources-oversea.aki-game.net/aki/gacha/index.html#/record?svr_id=76402e5b20be2c39f095a152090afddc&player_id=500123456&lang=en&gacha_id=100001&gacha_type=1&svr_area=global&record_id=${RECORD_ID}&resources_id=917dfa695d6c6634ee4e972bb9168f6a`;
const ALBUM = "https://photos.app.goo.gl/WdNUs8kzVeFXBLRp6";

/** Hosts a page reads public files from: pictures, the font, the game's public data and news. They are sent nothing. */
const PUBLIC_FILES = [
  "ryanbenson.github.io",
  "static.nanoka.cc",
  "fonts.googleapis.com",
  "fonts.gstatic.com",
  "api-v2.encore.moe",
  "api.encore.moe",
  "s3-storage-api.encore.moe",
  "hw-media-cdn-mingchao.kurogame.com",
];

type Sent = { method: string; host: string; url: string; body: string };
let outside: Sent[];
let ownApi: Sent[];

const own = () => new URL(Cypress.config("baseUrl")!).host;
const text = (body: unknown): string => (typeof body === "string" ? body : body ? JSON.stringify(body) : "");
const toAnthropic = () => outside.filter((r) => r.host === "api.anthropic.com" && r.method === "POST");

function cors(req: { headers: Record<string, string | string[]> }): Record<string, string> {
  return {
    "access-control-allow-origin": String(req.headers.origin ?? "*"),
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "access-control-allow-headers": String(req.headers["access-control-request-headers"] ?? "*"),
  };
}

function sse(block: Record<string, unknown>, delta: Record<string, unknown>, stop: string): string {
  const usage = { input_tokens: 9, output_tokens: 9, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 };
  return [
    { type: "message_start", message: { id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5", content: [], stop_reason: null, stop_sequence: null, usage } },
    { type: "content_block_start", index: 0, content_block: block },
    { type: "content_block_delta", index: 0, delta },
    { type: "content_block_stop", index: 0 },
    { type: "message_delta", delta: { stop_reason: stop, stop_sequence: null }, usage: { output_tokens: 9 } },
    { type: "message_stop" },
  ]
    .map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`)
    .join("");
}

function v3(key = false) {
  return {
    onBeforeLoad(win: Window) {
      win.localStorage.setItem("character", configOptimizer.data.character);
      win.localStorage.setItem("inventory", configOptimizer.data.inventory);
      win.localStorage.setItem("settings", JSON.stringify({ config: { useClassicUi: false }, labs: {} }));
      if (key) win.sessionStorage.setItem("wtplus:ai:key", KEY);
    },
  };
}

/** Everything sent to another host is a plain read of a public file, but for the hosts named. */
function nothingElseLeft(...but: string[]) {
  cy.then(() => {
    const rest = outside.filter((r) => !but.includes(r.host));
    expect([...new Set(rest.map((r) => r.host))].filter((h) => !PUBLIC_FILES.includes(h)), "hosts the note does not know").to.deep.equal([]);
    expect(rest.filter((r) => r.body || !["GET", "HEAD"].includes(r.method)), "nothing is sent to them").to.deep.equal([]);
  });
}

function note(...words: string[]) {
  cy.visit("/privacy", v3());
  for (const w of words) cy.get("[data-test-privacy-plus]", { timeout: 30_000 }).should("contain.text", w);
}

describe("the privacy note says what the network shows", () => {
  beforeEach(() => {
    outside = [];
    ownApi = [];
    // Two narrow rules, not one for everything: a dev server's own modules must not each pass through a handler.
    cy.intercept({ url: new RegExp(`^https?://(?!${own().replace(/\./g, "\\.")}/)`) }, (req) => {
      if (req.method !== "OPTIONS") outside.push({ method: req.method, host: new URL(req.url).host, url: req.url, body: text(req.body) });
      req.reply({ statusCode: req.method === "OPTIONS" ? 204 : 404, headers: cors(req), body: "" });
    });
    cy.intercept({ url: new RegExp(`^https?://${own().replace(/\./g, "\\.")}/api/`) }, (req) => {
      ownApi.push({ method: req.method, host: own(), url: req.url, body: text(req.body) });
      req.reply({ statusCode: 404, body: "" });
    });
  });

  it("a walk through the site sends nothing of yours and sets no cookie", () => {
    for (const path of ["/", "/teams", "/rankings", "/account", "/today", "/convene", "/settings", "/login", "/privacy"]) {
      cy.visit(path, v3());
      cy.get("h1", { timeout: 60_000 }).should("exist");
      cy.get("[data-test-ai-open]", { timeout: 30_000 }).should("exist");
    }
    cy.get("[data-test-ai-open]:visible").first().click();
    cy.get("[data-test-ai-onboarding]", { timeout: 30_000 }).should("be.visible");
    cy.document().its("cookie").should("eq", "");
    cy.getAllCookies().should("deep.equal", []);
    cy.then(() => expect(ownApi, "this site's own functions").to.deep.equal([]));
    nothingElseLeft();
  });

  it("Ask: the question, the summary and the echoes it looks up go to Anthropic, never to this site", () => {
    let asked = 0;
    cy.intercept("POST", `${ANTHROPIC}/v1/messages*`, (req) => {
      outside.push({ method: "POST", host: "api.anthropic.com", url: req.url, body: text(req.body) });
      asked += 1;
      req.reply({
        statusCode: 200,
        headers: { ...cors(req), "content-type": "text/event-stream" },
        body:
          asked === 1
            ? sse({ type: "tool_use", id: "toolu_1", name: "search_inventory", input: {} }, { type: "input_json_delta", partial_json: '{"limit":5}' }, "tool_use")
            : sse({ type: "text", text: "" }, { type: "text_delta", text: "All five looked up." }, "end_turn"),
      });
    });
    cy.visit("/today", v3(true));
    cy.get("[data-test-ai-open]:visible", { timeout: 60_000 }).first().click();
    cy.get("[data-test-ai-input]", { timeout: 30_000 }).should("be.visible").type("Which echo is best?{enter}");
    cy.contains("All five looked up.", { timeout: 60_000 }).should("exist");
    cy.then(() => {
      const [first, second] = toAnthropic();
      expect(toAnthropic()).to.have.length(2);
      expect(first!.body).to.contain("Which echo is best?").and.contain("Account snapshot");
      expect(first!.body, "the summary carries no echo").not.to.contain("equippedBy");
      expect(second!.body, "the echoes it looked up do go").to.contain("tool_result").and.contain("equippedBy").and.contain("substats");
      expect(ownApi).to.deep.equal([]);
    });
    nothingElseLeft("api.anthropic.com");
    note("whatever Ask looks up to answer", "echoes");
  });

  it("Read with Claude: the screenshot goes to Anthropic, never to this site", () => {
    cy.intercept("POST", `${ANTHROPIC}/v1/messages*`, (req) => {
      outside.push({ method: "POST", host: "api.anthropic.com", url: req.url, body: text(req.body) });
      req.reply({ statusCode: 200, headers: { ...cors(req), "content-type": "application/json" }, body: responses.sabercat });
    });
    cy.visit("/inventory", { onBeforeLoad: (win) => win.sessionStorage.setItem("wtplus:ai:key", KEY) });
    cy.contains("button", "Import echoes", { timeout: 60_000 }).click({ force: true });
    cy.get("[data-test-phone-echo-batch-input]", { timeout: 30_000 }).selectFile("cypress/fixtures/echoScan/s26_sabercat_prowler.jpg", { force: true });
    cy.get("[data-test-claude-read-run]", { timeout: 30_000 }).should("be.enabled");
    cy.get("[data-test-claude-read-run]").click({ force: true });
    cy.get('[data-test-claude-row="done"]', { timeout: 30_000 }).should("have.length", 1);
    cy.then(() => {
      expect(toAnthropic()).to.have.length(1);
      expect(toAnthropic()[0]!.body).to.contain("image/jpeg");
      expect(ownApi).to.deep.equal([]);
    });
    nothingElseLeft("api.anthropic.com");
    note("Four features", "Read with Claude", "screenshots");
  });

  it("a Google Photos album: the link goes to this site's server, and nowhere else from the browser", () => {
    cy.intercept("GET", "/api/photos-album*", (req) => {
      ownApi.push({ method: "GET", host: own(), url: req.url, body: "" });
      req.reply({ albumId: "AF1QipTestAlbum", resolvedUrl: ALBUM, photos: [{ id: "AP1GczTestPhotoIdaaaaaaaaaaaaaaaaaaaa", url: "https://lh3.googleusercontent.com/pw/x=d" }] });
    });
    cy.visit("/inventory");
    cy.contains("button", "Import echoes", { timeout: 60_000 }).click({ force: true });
    cy.get("[data-test-phone-echo-album-url]", { timeout: 30_000 }).type(ALBUM);
    cy.get("[data-test-phone-echo-album-load]").click({ force: true });
    cy.get("[data-test-phone-echo-album-summary]", { timeout: 30_000 }).should("contain", "1 photo");
    cy.then(() => {
      // the link is in the request's address, which is what a host's request log keeps
      expect(ownApi.map((r) => new URL(r.url).searchParams.get("url"))).to.deep.equal([ALBUM]);
    });
    nothingElseLeft();
    note("pass through this site's server", "request log");
  });

  it("your pulls: the link's ids go to Kuro's record server, never to this site", () => {
    cy.intercept(GACHA_API, (req) => {
      if (req.method !== "OPTIONS") outside.push({ method: req.method, host: new URL(req.url).host, url: req.url, body: text(req.body) });
      req.reply({ statusCode: 200, headers: cors(req), body: { code: 0, message: "success", data: [] } });
    });
    cy.visit("/convene?tab=pulls", v3());
    cy.get("[data-test-convene-link]", { timeout: 30_000 }).type(PULLS_LINK, { delay: 0 });
    cy.get("[data-test-convene-import-link]").click();
    cy.get("[data-test-convene-import-message]", { timeout: 30_000 }).should("exist");
    cy.then(() => {
      const asked = outside.filter((r) => r.host === new URL(GACHA_API).host);
      expect(asked.length).to.be.greaterThan(0);
      for (const r of asked) expect(r.body).to.contain(RECORD_ID);
      expect(ownApi).to.deep.equal([]);
    });
    nothingElseLeft(new URL(GACHA_API).host);
    note("Kuro Games' own record server");
  });
});
