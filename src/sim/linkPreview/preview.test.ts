// Wuthering Tools+ — link previews: the head a crawler reads, on the app's real index.html.
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { isRosterCharacter } from "../display/names";
import { KIT_INDEX_ENTRIES } from "../kits/load";
import { PLUS_PAGES } from "../shell/plusPages";
import { END, PREVIEW_IMAGE, SITE, START, attr, homePage, pageFile, pageUrl, planPages, previewTags, previewText, withPagePreview, withSitePreview, type PreviewPage } from "./preview";
import { previewPages } from "./routes";

const root = resolve(__dirname, "../../..");
const indexHtml = readFileSync(resolve(root, "index.html"), "utf8");
const main = readFileSync(resolve(root, "src/main.ts"), "utf8");
const meta = (html: string, key: string): string | null => new RegExp(`<meta (?:property|name)="${key}" content="([^"]*)"`).exec(html)?.[1] ?? null;
const buffs: PreviewPage = { path: "/buffs", title: "Team buffs", description: "Every buff a teammate can bring." };

describe("the site's own preview, in index.html", () => {
  const html = withSitePreview(indexHtml);

  it("reads the title and description index.html already has", () => {
    const home = homePage(indexHtml);
    expect(home.title).toContain("Wuthering Tools+");
    expect(home.description.length).toBeGreaterThan(40);
    expect(meta(html, "og:title")).toBe(attr(home.title));
    expect(meta(html, "og:description")).toBe(attr(previewText(home.description)));
    expect(meta(html, "twitter:card")).toBe("summary_large_image");
  });

  it("names a picture that is in the build, at the size it says", () => {
    expect(meta(html, "og:image")).toBe(`${SITE}${PREVIEW_IMAGE.path}`);
    const file = resolve(root, "public", PREVIEW_IMAGE.path.slice(1));
    expect(existsSync(file)).toBe(true);
    // a PNG's size: big-endian at bytes 16 and 20
    const png = readFileSync(file);
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([PREVIEW_IMAGE.width, PREVIEW_IMAGE.height]);
    // chat apps refuse a preview picture past a few megabytes
    expect(png.length).toBeLessThan(600_000);
  });

  it("names no address: index.html answers every page that has no copy of its own", () => {
    expect(meta(html, "og:url")).toBeNull();
    expect(html).not.toContain('rel="canonical"');
  });

  it("changes nothing when applied again, and nothing outside the tags", () => {
    expect(withSitePreview(html)).toBe(html);
    const [before, rest] = html.split(START);
    expect(indexHtml.startsWith(before!.trimEnd())).toBe(true);
    expect(rest).toContain('<script type="module" src="/src/main.ts"></script>');
  });
});

describe("a page's copy", () => {
  const site = withSitePreview(indexHtml);
  const html = withPagePreview(site, buffs);

  it("carries the page's name, description and address in the tags", () => {
    expect(meta(html, "og:title")).toBe("Team buffs · Wuthering Tools+");
    expect(meta(html, "og:description")).toBe("Every buff a teammate can bring.");
    expect(meta(html, "twitter:title")).toBe("Team buffs · Wuthering Tools+");
    expect(meta(html, "og:url")).toBe(`${SITE}/buffs`);
    expect(html).toContain(`<link rel="canonical" href="${SITE}/buffs" />`);
    expect(meta(html, "og:image")).toBe(`${SITE}${PREVIEW_IMAGE.path}`);
  });

  it("differs from index.html in the block of tags and nowhere else", () => {
    const outside = (text: string): string => `${text.slice(0, text.indexOf(START))}|${text.slice(text.indexOf(END) + END.length)}`;
    expect(outside(html)).toBe(outside(site));
    expect(html.split(START)).toHaveLength(2);
  });

  it("keeps the site's <title> and description: the app reads them as the ones to go back to", () => {
    // useDocumentTitle.ts takes document.title at start as the site-wide title and restores it on pages without their
    // own; a copy titled "Team buffs" would put that in the calculator's tab
    const title = (text: string): string => /<title>([\s\S]*?)<\/title>/.exec(text)![1]!;
    expect(title(html)).toBe(title(indexHtml));
    expect(meta(html, "description")).toBe(meta(site, "description"));
    expect(html.match(/<title>/g)).toHaveLength(1);
  });

  it("writes a name with an ampersand, a quote or a dollar sign as text", () => {
    const odd = withPagePreview(site, { path: "/share", title: 'Share & import "builds" for $1', description: "A <b> & a $& sign" });
    expect(meta(odd, "og:title")).toBe("Share &amp; import &quot;builds&quot; for $1 · Wuthering Tools+");
    expect(meta(odd, "og:description")).toBe("A &lt;b&gt; &amp; a $&amp; sign");
  });

  it("fails loudly on an index.html it cannot read, so a changed template is seen at build time", () => {
    expect(() => withPagePreview("<html><head><title>x</title></head></html>", buffs)).toThrow(/no preview tags/);
    expect(() => withSitePreview("<html><body></body></html>")).toThrow(/<\/head>/);
  });
});

describe("where a copy goes", () => {
  it("under the page's address, one folder a segment", () => {
    expect(pageFile("/buffs")).toBe("buffs/index.html");
    expect(pageFile("/kit/xuanling")).toBe("kit/xuanling/index.html");
    expect(pageFile("/whats-new/")).toBe("whats-new/index.html");
    expect(pageUrl("/kit/xuanling/")).toBe(`${SITE}/kit/xuanling`);
    expect(pageUrl("/")).toBe(`${SITE}/`);
  });

  it("nowhere for the root, a query, a dot segment, a parameter, or the build's and the server's own folders", () => {
    for (const path of ["/", "", "/buffs?for=x", "/../etc", "/kit/:name", "/a b", "/assets/x", "/api/ask", "/kit/.hidden"]) expect(pageFile(path), path).toBeNull();
  });

  it("plans each page once and reports what it leaves out", () => {
    const { write, skipped } = planPages([buffs, { ...buffs, title: "Again" }, { path: "/", title: "Home", description: "x" }, { path: "/x", title: " ", description: "y" }]);
    expect(write.map((w) => w.file)).toEqual(["buffs/index.html"]);
    expect(skipped).toEqual(["/buffs", "/", "/x"]);
  });

  it("ends a long description on a word, under the length readers cut at", () => {
    const long = "word ".repeat(80);
    const cut = previewText(long);
    expect(cut.length).toBeLessThanOrEqual(200);
    expect(cut.endsWith("word…")).toBe(true);
    expect(previewText("  two\n  lines ")).toBe("two lines");
  });

  it("puts the address tags in a page's copy only", () => {
    expect(previewTags(buffs, true)).toContain("og:url");
    expect(previewTags(buffs, false)).not.toContain("og:url");
    expect(previewTags(buffs, false)).not.toContain("canonical");
  });
});

describe("the pages that get a copy", () => {
  const pages = previewPages();
  const { write, skipped } = planPages(pages);

  it("every Tools+ page of the menu, each with a file", () => {
    expect(skipped).toEqual([]);
    for (const p of PLUS_PAGES) expect(write.some((w) => w.page.path === p.path), p.path).toBe(true);
  });

  it("every brief the app shows, and none for a resonator it does not list", () => {
    const briefs = pages.filter((p) => p.path.startsWith("/kit/"));
    const shown = KIT_INDEX_ENTRIES.filter((k) => isRosterCharacter(k.appKey));
    expect(briefs).toHaveLength(shown.length);
    expect(shown.length).toBeGreaterThan(0);
    // nothing a page says may name a resonator the app holds back
    const held = KIT_INDEX_ENTRIES.filter((k) => !isRosterCharacter(k.appKey));
    for (const k of held) for (const p of pages) expect(`${p.path} ${p.title} ${p.description}`.toLowerCase(), k.name).not.toContain(k.name.toLowerCase());
  });

  it("only addresses the router answers", () => {
    // main.ts: { path: "/buffs", … } and { path: "/kit/:name", … }
    const routes = [...main.matchAll(/\{ path: "(\/[^"]*)"/g)].map((m) => m[1]!);
    const answers = (path: string): boolean => routes.some((r) => new RegExp(`^${r.replace(/:[a-zA-Z]+\??/g, "[^/]+")}$`).test(path));
    for (const p of pages) expect(answers(p.path), p.path).toBe(true);
  });

  it("words each one: a title, a sentence, no markup", () => {
    for (const p of pages) {
      expect(p.title.trim().length, p.path).toBeGreaterThan(2);
      expect(p.description.trim().length, p.path).toBeGreaterThan(30);
      expect(p.description, p.path).toMatch(/[.!?]$/);
      expect(`${p.title}${p.description}`, p.path).not.toMatch(/[<>]|undefined|\.\.$/);
    }
  });
});
