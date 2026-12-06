import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

// batch 21 check-teamtools: the "wuwa_calc" source chip in the account hero read 4.0 : 1 on light and 4.27 : 1 on
// gruvbox (a11y.mjs --contrast, 412 px / 130 %), the hero's element tint behind it. Held here so a later edit does
// not put the bare accent back as the chip's text.
const src = readFileSync(resolve(process.cwd(), "src/sim/display/PresetNameLabel.vue"), "utf8");
const rule = (sel: string): string => {
  const i = src.indexOf(`${sel} {`);
  expect(i, sel).toBeGreaterThanOrEqual(0);
  return src.slice(i, src.indexOf("}", i));
};

describe("PresetNameLabel source chips", () => {
  it("mixes the theme's text into the wuwa_calc chip's accent", () => {
    const r = rule(".wt-chip--wuwa_calc");
    expect(r).toMatch(/color: color-mix\(in oklab, var\(--wt-text-a\) 65%, oklch\(var\(--bc\)\)\);/);
    expect(r).not.toMatch(/color: oklch\(var\(--a\)\);/);
  });
});
