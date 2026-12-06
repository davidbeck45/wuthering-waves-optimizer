import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// batch 21 teamtools-01: Riley's kit colours as raw text read 1.9–3.4 : 1 on the dark themes, and the checkpoint
// badges' warning / secondary / accent text 3.1–4.2 : 1 on the light themes (a11y.mjs --contrast, nine themes). The
// rules that fixed it, held here so a later edit does not put a raw status colour back as text.
const css = readFileSync(resolve(process.cwd(), "src/sim/rotation/rotation.css"), "utf8");
const rule = (sel: string): string => {
  const i = css.indexOf(`${sel} {`);
  expect(i, sel).toBeGreaterThanOrEqual(0);
  return css.slice(i, css.indexOf("}", i));
};

describe("rotation colours as text", () => {
  it("pulls a member's kit colour toward the theme's text on dark themes and toward black on light ones", () => {
    expect(rule(".rv-hue-text")).toMatch(/color-mix\(in oklab, var\(--hue, currentColor\) 35%, oklch\(var\(--bc\)\)\)/);
    expect(rule('html[data-theme-style="light"] .rv-hue-text')).toMatch(/52%, black/);
  });

  it("writes a checkpoint badge's words in the theme's text colour, its kind on the border and diamond only", () => {
    expect(rule(".rv-cp")).toMatch(/color: oklch\(var\(--bc\)\);/);
    for (const kind of ["energy", "concerto", "tune"]) expect(rule(`.rv-cp--${kind}`)).not.toMatch(/(^|[^-])color:/);
  });
});
