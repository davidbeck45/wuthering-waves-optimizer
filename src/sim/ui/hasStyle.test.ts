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

/** Text cut at a sign that stands outside every bracket. */
function cut(text: string, at: RegExp): string[] {
  const parts = [""];
  let depth = 0;
  for (const sign of text) {
    if (sign === "(" || sign === "[") depth += 1;
    if (sign === ")" || sign === "]") depth -= 1;
    if (depth === 0 && at.test(sign)) parts.push("");
    else parts[parts.length - 1] += sign;
  }
  return parts.map((part) => part.trim()).filter(Boolean);
}
/** The selectors that hang `:has()` on a box around the whole page and style something inside that box. */
function pageWide(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const selectors = [...text.matchAll(/([^{};]+)\{/g)].map((m) => m[1]!.trim()).filter((s) => s && !s.startsWith("@")).flatMap((s) => cut(s, /,/));
  return selectors.filter((selector) => cut(selector, /[\s>+~]/).slice(0, -1).some((box) => box.includes(":has(") && /^(html|body|:root|#wt-app|#app|\.contain|\.content|\.page)(?![\w-])/.test(box)));
}

describe("`:has()` in the site's styles", () => {
  it("never looks for inline styles, nor for a class by its attribute", () => {
    expect(sheets.flatMap(({ css }) => insideHas(css)).length, "the scan reads the rules").toBeGreaterThan(200);
    expect(sheets.flatMap(({ file, css }) => costly(css).map((inside) => `${file}: :has(${inside})`))).toEqual([]);
  });

  // `#wt-app:has([data-test-ai-open-header]) .contain > .content` stood in phone.css from 2026-11-23 to batch 36. A `:has()`
  // on a box is asked again at every element that comes or goes inside it, and when the rule styles something further in,
  // the browser styles the whole box again: 4 to 97 ms a time on every phone page, half of the calculator's answer to an edit.
  // Say it with a media query, `html[data-ui="v3"]`, or a class a component puts on <html> (nav/navTucked.ts).
  it("is never hung on a box around the page to style something inside it", () => {
    expect(sheets.filter(({ file }) => file.startsWith("sim")).flatMap(({ file, css }) => pageWide(css).map((selector) => `${file}: ${selector}`))).toEqual([]);
    expect(pageWide("@media (max-width: 9px) { #wt-app:has([data-x]) .contain > .content { a: b; } }")).toHaveLength(1);
    expect(pageWide("html:not(:has(.a, .b)) .toast.x, body:has(.y) > p { a: b; }")).toHaveLength(2);
    expect(pageWide("#wt-app .contain > .content:has(.rankings-page), html:has(.a > .b), .card:has(.x) .y, .content-a:has(.b) i { a: b; }")).toEqual([]);
  });

  it("the scan catches the rule that was live, and reads past nested brackets and comments", () => {
    expect(costly('.a .opacity-70:has(span[style*="color:"]) { opacity: 1; }')).toHaveLength(1);
    expect(costly('.a:has(:is(b, i:not(.c)) [ class ^= "x"]) {}')).toHaveLength(1);
    expect(costly('/* .a:has([style]) */ .a:has(> .b) [style*="color:"] {}')).toEqual([]);
  });
});
