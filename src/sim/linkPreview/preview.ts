// Wuthering Tools+ — link previews (batch 14, 2026-12-03). A link to a page of this site pasted into Discord, a chat
// or a search result is read by a crawler that runs no script: it sees the one index.html every address is answered
// with, so every page previewed as the same bare title and no picture. This module writes the head a crawler reads:
//
//   - the Open Graph and Twitter Card tags of the site (title, description, address, picture), put into index.html
//   - one copy of that index.html per listed page, under the page's own address (dist/buffs/index.html), with that
//     page's name, description and address in those tags
//
// The copies are the same app: the browser loads the same scripts and the router shows the page as before. Vercel
// answers an address with the file of that name before it falls back to "/" (vercel.json's last rewrite), so a
// listed page is served its own tags and an address with no copy still gets index.html.
//
// A copy differs from index.html in that block of tags and nowhere else. Its <title> and description stay the
// site's on purpose: useDocumentTitle.ts reads the two as "the site-wide ones" when the app starts and puts them
// back whenever a page without its own (the calculator, the inventory) is shown. A copy with the page's title in it
// would leave "Team buffs" in the tab on the calculator for anyone who arrived through /buffs. The page's own title
// is set by the page, as before.
//
// Pure: strings in, strings out. vitePlugin.ts does the reading and writing; routes.ts lists the pages.

/** The site's public address: the one the sitemap and robots.txt name. */
export const SITE = "https://wuthering-tools-plus.vercel.app";
export const SITE_NAME = "Wuthering Tools+";

/** The preview picture: public/og/wuthering-tools-plus.png, drawn from card.html in this folder (README, "Link previews"). */
export const PREVIEW_IMAGE = {
  path: "/og/wuthering-tools-plus.png",
  width: 1200,
  height: 630,
  alt: "Wuthering Tools+: a Wuthering Waves calculator and optimizer for your own account",
} as const;

export interface PreviewPage {
  /** the router path, from the root ("/buffs", "/kit/xuanling") */
  path: string;
  /** the page's own name ("Team buffs") */
  title: string;
  /** one or two sentences for the preview's text */
  description: string;
}

/** Opens the block of preview tags; a file that holds it is one this module wrote. */
export const START = "<!-- wt-preview -->";
export const END = "<!-- /wt-preview -->";

/** Text as an attribute's value. */
export const attr = (s: string): string => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const unattr = (s: string): string => s.replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const oneLine = (s: string): string => s.replace(/\s+/g, " ").trim();

/** A page's address on the site: no trailing slash but the root's. */
export const pageUrl = (path: string): string => (path === "/" || path === "" ? `${SITE}/` : `${SITE}/${path.replace(/^\/+|\/+$/g, "")}`);

/** The preview's text is cut by every reader somewhere past 200 characters: end ours on a word before that. */
export function previewText(description: string, limit = 200): string {
  const text = oneLine(description);
  if (text.length <= limit) return text;
  const cut = text.slice(0, limit - 1);
  return `${cut.slice(0, Math.max(cut.lastIndexOf(" "), limit - 40)).replace(/[\s,;:.]+$/, "")}…`;
}

/**
 * The tags a crawler reads, between two markers so a page's copy can swap them whole.
 *
 * `own`: the file is served for this one address, so it may name it (og:url, the canonical link). index.html is not:
 * it answers every address that has no copy (Ryan's pages, an account's deep links), and naming the root there would
 * tell a search engine that all of them are the home page.
 */
export function previewTags(page: PreviewPage, own: boolean): string {
  const title = page.path === "/" ? page.title : `${page.title} · ${SITE_NAME}`;
  const rows: Array<[kind: "property" | "name", key: string, value: string]> = [
    ["property", "og:site_name", SITE_NAME],
    ["property", "og:type", "website"],
    ["property", "og:title", title],
    ["property", "og:description", previewText(page.description)],
    ...(own ? ([["property", "og:url", pageUrl(page.path)]] as Array<["property", string, string]>) : []),
    ["property", "og:image", `${SITE}${PREVIEW_IMAGE.path}`],
    ["property", "og:image:width", String(PREVIEW_IMAGE.width)],
    ["property", "og:image:height", String(PREVIEW_IMAGE.height)],
    ["property", "og:image:alt", PREVIEW_IMAGE.alt],
    ["name", "twitter:card", "summary_large_image"],
    ["name", "twitter:title", title],
    ["name", "twitter:description", previewText(page.description)],
    ["name", "twitter:image", `${SITE}${PREVIEW_IMAGE.path}`],
  ];
  const tags = rows.map(([kind, key, value]) => `<meta ${kind}="${key}" content="${attr(value)}" />`);
  if (own) tags.push(`<link rel="canonical" href="${attr(pageUrl(page.path))}" />`);
  return [START, ...tags, END].join("\n    ");
}

const TITLE_RE = /<title>([\s\S]*?)<\/title>/i;
const DESCRIPTION_RE = /<meta\s+name="description"\s+content="([^"]*)"\s*\/?>/i;

/** The site's own page as index.html words it: its <title> and description. */
export function homePage(html: string): PreviewPage {
  const title = oneLine(unattr(TITLE_RE.exec(html)?.[1] ?? SITE_NAME));
  const description = oneLine(unattr(DESCRIPTION_RE.exec(html)?.[1] ?? ""));
  return { path: "/", title, description };
}

function withTags(html: string, tags: string): string {
  const from = html.indexOf(START);
  const to = html.indexOf(END);
  if (from >= 0 && to > from) return `${html.slice(0, from)}${tags}${html.slice(to + END.length)}`;
  if (!/<\/head>/i.test(html)) throw new Error("link previews: index.html has no </head> to put the tags before");
  return html.replace(/([ \t]*)<\/head>/i, (_all, indent: string) => `${indent}  ${tags}\n${indent}</head>`);
}

/** index.html with the site's own preview tags (read from its title and description). Applying it twice changes nothing. */
export function withSitePreview(html: string): string {
  return withTags(html, previewTags(homePage(html), false));
}

/** A page's copy of index.html: the page's preview tags in place of the site's; everything else byte for byte. */
export function withPagePreview(html: string, page: PreviewPage): string {
  if (!html.includes(START)) throw new Error("link previews: index.html carries no preview tags to replace (withSitePreview runs first)");
  return withTags(html, previewTags(page, true));
}

/** Where a page's copy goes in the build: "/kit/xuanling" → "kit/xuanling/index.html". Null for an address that can
 *  have no file of its own: the root (index.html itself), one with a query, a dot segment, or characters a path
 *  on disk should not carry. */
export function pageFile(path: string): string | null {
  const clean = path.replace(/^\/+|\/+$/g, "");
  if (!clean) return null;
  const parts = clean.split("/");
  if (!parts.every((p) => /^[a-z0-9][a-z0-9-]*$/i.test(p))) return null;
  // /assets is the build's own folder, /api the server's
  if (parts[0] === "assets" || parts[0] === "api") return null;
  return `${parts.join("/")}/index.html`;
}

/** The listed pages, each with a file, each once; what could not be written is returned to be reported, not dropped
 *  in silence. */
export function planPages(pages: readonly PreviewPage[]): { write: Array<{ file: string; page: PreviewPage }>; skipped: string[] } {
  const write: Array<{ file: string; page: PreviewPage }> = [];
  const skipped: string[] = [];
  const seen = new Set<string>();
  for (const page of pages) {
    const file = pageFile(page.path);
    if (!file || seen.has(file) || !page.title.trim() || !page.description.trim()) {
      skipped.push(page.path);
      continue;
    }
    seen.add(file);
    write.push({ file, page });
  }
  return { write, skipped };
}
