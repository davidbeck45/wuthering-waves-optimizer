// Wuthering Tools+ — Figtree from this site only (perf-12).
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { withSitePreview } from "../linkPreview/preview";
import { withAppShell } from "./appShell";
import { FONT_FACES, FONT_FILES, FONT_PRELOAD, withSelfHostedFonts } from "./fonts";

const root = resolve(__dirname, "../../..");
const indexHtml = readFileSync(resolve(root, "index.html"), "utf8");
const styleCss = readFileSync(resolve(root, "src/style.css"), "utf8");
// what the plugin does to index.html, in its order (linkPreview/vitePlugin.ts)
const html = withAppShell(withSelfHostedFonts(withSitePreview(indexHtml)));
const head = html.slice(0, html.indexOf("</head>"));

describe("Figtree from this site only", () => {
  it("index.html links Google Fonts (the reason for this step)", () => {
    expect(indexHtml).toContain("fonts.googleapis.com");
  });

  it("leaves no request to Google Fonts in the page", () => {
    expect(html).not.toMatch(/fonts\.(googleapis|gstatic)\.com/);
  });

  it("preloads the upright face style.css declares, ahead of the stylesheet", () => {
    expect(styleCss).toContain('url("/fonts/figtree-variable.woff2")');
    expect(head).toContain(FONT_PRELOAD);
    expect(head.indexOf("<meta charset")).toBeLessThan(head.indexOf(FONT_PRELOAD));
    expect(html.indexOf("<meta charset")).toBeLessThan(1024);
  });

  it("declares the italic and the latin-ext letters the Google stylesheet brought", () => {
    expect(FONT_FACES.match(/font-style:italic/g)).toHaveLength(2);
    expect(FONT_FACES).toMatch(/font-style:normal;[^}]*figtree-variable-latin-ext\.woff2/);
    expect(FONT_FACES.match(/unicode-range/g)).toHaveLength(3);
  });

  it("every font file it names is in public/fonts and is a woff2", () => {
    for (const file of FONT_FILES) {
      expect(FONT_FACES.includes(file) || FONT_PRELOAD.includes(file)).toBe(true);
      const path = resolve(root, "public/fonts", file);
      expect(existsSync(path)).toBe(true);
      expect(readFileSync(path).subarray(0, 4).toString("latin1")).toBe("wOF2");
    }
  });

  it("runs once, and keeps the rest of the head", () => {
    const once = withSelfHostedFonts(indexHtml);
    expect(withSelfHostedFonts(once)).toBe(once);
    expect(once).toContain('<link rel="manifest" href="/manifest.webmanifest" />');
    expect(once).toContain("<title>");
  });
});
