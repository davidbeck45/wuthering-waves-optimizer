// Wuthering Tools+: how the site's stylesheets may use `:has()` (README, "What a page costs while it works").
//
// Batch 33: none may look for inline styles inside it. While one rule does (`.opacity-70:has(span[style*="color:"])` did, live
// for a night), the browser has to ask at every inline style change anywhere, a solving bar's step included, whether an
// ancestor's `:has()` now answers otherwise, and restyles from the top of the page: while the Tier list solved, its long tasks
// took 3.6 s of every 6, not 2.4 (phone size, a quarter of a desktop's speed). `[class…]` in there does the same at every class
// change; DaisyUI's one rule of that kind is taken out by the build (perf/liftedTabs.ts). Name the boxes instead.
//
// Batch 36: none may hang it on a box around a page, nor on a box without a name, to style something inside that box.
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
/** A page's own root, or a box around it. */
const PAGE = /^(html|body|:root|#wt-app|#app|\.contain|\.content|\.page|\.plus-page|\.rankings-page|\.page-team-rotations|\.wt-riley-page|\.inventory__content|\.calculations__screens|\.calculator-character-workspace|\.skittle-(?:root|host)|\[data-test-calculator-page\])(?![\w-])/;
/** Tailwind's and DaisyUI's everyday classes: a box with nothing else to its name is every second box of every page. (A `.join` is
 *  a row of buttons and nothing more, so it may.) */
const EVERYDAY = /^(?:(?:inline-)?flex|grid|block|contents|hidden|relative|absolute|sticky|fixed|btn|badge|card|card-body|card-title|card-compact|modal-box|(?:flex|grid|col|row|gap|items|justify|self|place|space|divide|order|w|h|size|min|max|m[xytblrse]?|p[xytblrse]?|text|font|bg|border|rounded|shadow|opacity|overflow|z)-[\w./\\[\]-]+)$/;
/** A box's own names: its classes, ids and attributes, whatever stands in brackets behind a colon left out. */
function namesOf(box: string): string[] {
  let bare = "";
  let depth = 0;
  for (const sign of box) {
    if (sign === "(") depth += 1;
    if (depth === 0) bare += sign;
    if (sign === ")") depth -= 1;
  }
  return [...bare.matchAll(/\.((?:\\.|[\w-])+)|#([\w-]+)|(\[[^\]]*\])/g)].map((m) => m[1] ?? m[2] ?? m[3]!);
}
const nameless = (box: string): boolean => namesOf(box).every((name) => EVERYDAY.test(name.replace(/\\/g, "")));
/** `:is(.a, .b:has(.c))` is asked one by one: only the box that carries the `:has()` counts. */
const boxesOf = (box: string): string[] => {
  const list = /^:(?:is|where)\(([\s\S]*)\)$/.exec(box);
  return (list ? cut(list[1]!, /,/) : [box]).filter((one) => one.includes(":has("));
};
/** A selector's boxes, each with the sign that leads to the next one (" ", ">", "+" or "~"). */
function steps(selector: string): Array<{ box: string; to: string }> {
  const out = [{ box: "", to: " " }];
  let depth = 0;
  let between = false;
  for (const sign of selector) {
    if (depth === 0 && /[\s>+~]/.test(sign)) {
      between = true;
      if (sign.trim()) out[out.length - 1]!.to = sign;
      continue;
    }
    if (between) out.push({ box: "", to: " " });
    between = false;
    if (sign === "(" || sign === "[") depth += 1;
    if (sign === ")" || sign === "]") depth -= 1;
    out[out.length - 1]!.box += sign;
  }
  return out;
}
/** The selectors that hang `:has()` on a box around the whole page and style something inside it, or do so with a box without a
 *  name: one that anything may stand in (" "), or that only another nameless box leads up to. */
function wide(css: string): string[] {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  const selectors = [...text.matchAll(/([^{};]+)\{/g)].map((m) => m[1]!.trim()).filter((s) => s && !s.startsWith("@")).flatMap((s) => cut(s, /,/));
  return selectors.filter((selector) => {
    const all = steps(selector);
    return all.some(({ box, to }, i) => i < all.length - 1 && boxesOf(box).some((one) => PAGE.test(one) || (nameless(one) && (to === " " || nameless(all[i + 1]!.box)))));
  });
}

describe("`:has()` in the site's styles", () => {
  it("never looks for inline styles, nor for a class by its attribute", () => {
    expect(sheets.flatMap(({ css }) => insideHas(css)).length, "the scan reads the rules").toBeGreaterThan(200);
    expect(sheets.flatMap(({ file, css }) => costly(css).map((inside) => `${file}: :has(${inside})`))).toEqual([]);
  });

  // The browser marks every box a `:has()` was ever asked on, whatever the answer, and at each element that comes or goes
  // inside a marked box styles all of it again when the rule styles something further in. `#wt-app:has([data-test-ai-open-header])
  // .contain > .content` (phone.css, 2026-11-23 to batch 36) marked the site: 4 to 97 ms a time on every phone page.
  // `.rankings-page:has(.wt-detail) .wt-chiprow` marked Team rankings, 220 ms on a slowed phone, 9 without it. And
  // `.flex:has(> input + button) > :first-child`, meant for one row of the optimizer, marked every flex box of every page: the
  // browser reads a selector from its end, so `.calculations__screens` in front of it is asked last.
  // Say it with a media query, `html[data-ui="v3"]`, a class from the component that knows (rankings/controller.ts
  // `rankingsTeamOpen`), or ask the piece itself: `header:has(~ .empty)`, `select:has(+ input + button)`. A `:has()` on what the
  // rule styles costs next to nothing, on a page's root too, and may hand a variable down (ui/screens/teams.css).
  it("is never hung on a box around the page, or on a box without a name, to style something inside it", () => {
    expect(sheets.filter(({ file }) => file !== "sim/skittle.css").flatMap(({ file, css }) => wide(css).map((selector) => `${file}: ${selector}`))).toEqual([]);
    const caught = [
      "@media (max-width: 9px) { #wt-app:has([data-x]) .contain > .content { a: b; } }",
      "html:not(:has(.a, .b)) .toast.x { a: b; }",
      "body:has(.y) > p { a: b; }",
      ".rankings-page:has(.skittle-root.wt-detail) .wt-chiprow { a: b; }",
      ".page-team-rotations:not(:has(> [data-x])) > header { a: b; }",
      ".calculations__screens .flex:has(> input.max-w-xs + button.size-12) > :first-child { a: b; }",
      ".app-modal__body > .grid.grid-cols-1:has([data-x]) .chip__name, .x { a: b; }",
      ".team__header > .flex:has(> [data-x]) > .btn { a: b; }",
      ".x__header > :has(> [data-x]) > span { a: b; }",
    ];
    expect(caught.filter((css) => wide(css).length !== 1)).toEqual([]);
    const fine = [
      "#wt-app .contain > .content:has(.rankings-page) { a: b; }",
      "html:has(.a > .b) { a: b; }",
      ".card__x:has(.x) .y, .content-a:has(.b) i { a: b; }",
      ".page-team-rotations:has(> .teams__header) { a: b; }",
      ".page-team-rotations > header:has(~ [data-x]), .flex > .max-w-xs:has(+ input + button) { a: b; }",
      ".plus-page .join:has(> .btn + .btn) > .btn { a: b; }",
      ":is(.inventory__content, .app-modal:has([data-x])) .badge { a: b; }",
      "div:has(> button[aria-pressed='true']) > button[aria-pressed='false'] { a: b; }",
    ];
    expect(fine.flatMap(wide)).toEqual([]);
  });

  it("the scan catches the rule that was live, and reads past nested brackets and comments", () => {
    expect(costly('.a .opacity-70:has(span[style*="color:"]) { opacity: 1; }')).toHaveLength(1);
    expect(costly('.a:has(:is(b, i:not(.c)) [ class ^= "x"]) {}')).toHaveLength(1);
    expect(costly('/* .a:has([style]) */ .a:has(> .b) [style*="color:"] {}')).toEqual([]);
  });
});
