// Wuthering Tools+ (batch 33): no stylesheet in `src` may look for inline styles inside `:has()`.
// While one rule does (`.opacity-70:has(span[style*="color:"])` did, live for a night), the browser has to ask at every
// inline style change anywhere, a solving bar's step included, whether an ancestor's `:has()` now answers otherwise, and
// restyles from the top of the page: while the Tier list solved, its long tasks took 3.6 s of every 6, not 2.4 (phone size,
// a quarter of a desktop's speed). `[class…]` in there would do the same at every class change. Name the boxes instead.
// (DaisyUI has one of the second kind in the build, `.tabs-lifted:has(.tab-content[class^=…])`: README, batch 33.)
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = resolve(__dirname, "../..");
const sheets = readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((file) => /\.(css|vue)$/.test(file)).map((file) => {
  const text = readFileSync(join(SRC, file), "utf8");
  return { file, css: file.endsWith(".vue") ? [...text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n") : text };
});

/** What stands inside each `:has( … )` of a stylesheet, comments left out. */
function insideHas(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const found: string[] = [];
  for (let at = text.indexOf(":has("); at !== -1; at = text.indexOf(":has(", at + 5)) {
    let end = at + 5;
    for (let depth = 1; end < text.length; end += 1) {
      if (text[end] === "(") depth += 1;
      else if (text[end] === ")" && --depth === 0) break;
    }
    found.push(text.slice(at + 5, end));
  }
  return found;
}
const costly = (css: string): string[] => insideHas(css).filter((inside) => /\[\s*(style|class)\b/.test(inside));

describe("`:has()` in the site's styles", () => {
  it("never looks for inline styles, nor for a class by its attribute", () => {
    expect(sheets.flatMap(({ css }) => insideHas(css)).length, "the scan reads the rules").toBeGreaterThan(200);
    expect(sheets.flatMap(({ file, css }) => costly(css).map((inside) => `${file}: :has(${inside})`))).toEqual([]);
  });

  it("the scan catches the rule that was live, and reads past nested brackets and comments", () => {
    expect(costly('.a .opacity-70:has(span[style*="color:"]) { opacity: 1; }')).toHaveLength(1);
    expect(costly('.a:has(:is(b, i:not(.c)) [ class ^= "x"]) {}')).toHaveLength(1);
    expect(costly('/* .a:has([style]) */ .a:has(> .b) [style*="color:"] {}')).toEqual([]);
  });
});
