// The theme tokens in a11y.css, measured against DaisyUI's own colours for every theme the app offers (useTheme.ts
// THEME_OPTIONS): DaisyUI's convertColorFormat turns each theme into the --bc / --b1 … oklch triplets the page uses.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { THEME_OPTIONS } from "../../composables/useTheme";
import { contrast, oklabToRgb, oklchToOklab, oklchToRgb, over, parseOklch, type Rgb } from "./contrast";

const here = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const daisyThemes = require("daisyui/src/theming/themes.js") as Record<string, Record<string, string>>;
const daisyFunctions = require("daisyui/src/theming/functions.js") as { convertColorFormat: (t: Record<string, string>) => Record<string, string> };
// tailwind.config.js is CommonJS in a "type": "module" package (Tailwind loads it with its own loader): evaluate it
const tailwind = (() => {
  const mod = { exports: {} as { daisyui: { themes: Array<string | Record<string, Record<string, string>>> } } };
  new Function("module", "exports", "require", readFileSync(resolve(here, "../../../tailwind.config.js"), "utf8"))(mod, mod.exports, require);
  return mod.exports;
})();
const css = readFileSync(resolve(here, "a11y.css"), "utf8");

const customThemes: Record<string, Record<string, string>> = {};
for (const t of tailwind.daisyui.themes) if (typeof t === "object") Object.assign(customThemes, t);
const varsOf = (theme: string): Record<string, string> => daisyFunctions.convertColorFormat(customThemes[theme] ?? daisyThemes[theme]!); // a method: it calls this.…

/** The custom properties a11y.css sets for `[data-theme="<theme>"]`. */
function tokensOf(theme: string): Record<string, string> {
  const block = new RegExp(`\\[data-theme="${theme}"\\]\\s*\\{([^}]*)\\}`).exec(css);
  if (!block) return {};
  return Object.fromEntries([...block[1]!.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)].map((m) => [m[1]!, m[2]!.trim()]));
}

const STATUS = ["p", "s", "a", "in", "su", "wa", "er"] as const;
/** --wt-text-X: the theme's colour with its oklch lightness set to --wt-l-X (relative colour syntax), else as is. */
function statusText(vars: Record<string, string>, tokens: Record<string, string>, k: string): Rgb {
  const [L, C, H] = parseOklch(vars[`--${k}`]!);
  const l = tokens[`--wt-l-${k}`] ? parseFloat(tokens[`--wt-l-${k}`]!) : L;
  const [x, a, b] = oklchToOklab([l, C, H]);
  return oklabToRgb(x, a, b);
}

describe("contrast arithmetic", () => {
  it("measures the WCAG reference pairs", () => {
    expect(contrast([0, 0, 0], [1, 1, 1])).toBeCloseTo(21, 5);
    expect(contrast([0.4667, 0.4667, 0.4667], [1, 1, 1])).toBeCloseTo(4.48, 1); // #777 on white
    expect(oklchToRgb("100% 0 0").map((x) => Math.round(x * 255))).toEqual([255, 255, 255]);
  });
  it("matches what the audit measured in the browser for dark base-content at 0.6 (3.46 : 1)", () => {
    const v = varsOf("dark");
    const bg = oklchToRgb(v["--b1"]!);
    expect(contrast(over(oklchToRgb(v["--bc"]!), 0.6, bg), bg)).toBeCloseTo(3.46, 1);
  });
});

describe("a dim that is the information", () => {
  it("keeps ToA's unearned crest stars off the text floor: at 0.8 in dark, 1 of 3 crests read as three stars", () => {
    const floored = new Set([...css.matchAll(/\.opacity-(\d+)\b/g)].map((m) => m[1]!));
    expect(floored.has("25") && floored.has("30"), "the utilities a11y.css floors").toBe(true);
    for (const file of ["../endgame/ToaFloorCard.vue", "../endgame/ToaPlan.vue"]) {
      const template = readFileSync(resolve(here, file), "utf8").replace(/<!--[\s\S]*?-->/g, "");
      const stars = template.split("\n").filter((line) => line.includes("★") && line.includes("opacity-"));
      expect(stars.length, `${file}: the dimmed star line`).toBeGreaterThan(0);
      for (const line of stars) {
        for (const m of line.matchAll(/\bopacity-(\d+)\b/g)) expect(floored.has(m[1]!), `${file}: ${line.trim()}`).toBe(false);
      }
    }
  });
});

describe("a11y.css theme tokens", () => {
  it("has a block for every theme the app offers", () => {
    for (const theme of THEME_OPTIONS) expect(tokensOf(theme)["--wt-muted"], theme).toBeTruthy();
  });

  it.each(THEME_OPTIONS)("%s: muted text reads at 4.5 : 1 on base-100/200/300 and on a 5 % base-content tint", (theme) => {
    const v = varsOf(theme);
    const t = tokensOf(theme);
    const bc = oklchToRgb(v["--bc"]!);
    const b1 = oklchToRgb(v["--b1"]!);
    const backgrounds = [b1, oklchToRgb(v["--b2"]!), oklchToRgb(v["--b3"]!), over(bc, 0.05, b1)];
    const alpha = parseFloat(t["--wt-muted"]!);
    for (const bg of backgrounds) expect(contrast(over(bc, alpha, bg), bg)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(THEME_OPTIONS)("%s: on a tinted surface (chips, cards) the raised floor reads on a 10 %% base-content tint", (theme) => {
    const v = varsOf(theme);
    const t = tokensOf(theme);
    const bc = oklchToRgb(v["--bc"]!);
    const tinted = over(bc, 0.1, oklchToRgb(v["--b1"]!));
    const tint = parseFloat(t["--wt-muted-tint"]!);
    expect(tint).toBeGreaterThanOrEqual(parseFloat(t["--wt-muted"]!));
    expect(contrast(over(bc, tint, tinted), tinted)).toBeGreaterThanOrEqual(4.5);
  });

  it.each(THEME_OPTIONS)("%s: form-field borders reach 3 : 1 on base-100 and base-200", (theme) => {
    const v = varsOf(theme);
    const bc = oklchToRgb(v["--bc"]!);
    const alpha = parseFloat(tokensOf(theme)["--wt-edge"]!);
    for (const k of ["--b1", "--b2"]) {
      const bg = oklchToRgb(v[k]!);
      expect(contrast(over(bc, alpha, bg), bg)).toBeGreaterThanOrEqual(3);
    }
  });

  it.each(THEME_OPTIONS)("%s: status colours as text (and the focus ring) read at 4.5 : 1, also on their own 15 % tint", (theme) => {
    const v = varsOf(theme);
    const t = tokensOf(theme);
    const bases = ["--b1", "--b2", "--b3"].map((k) => oklchToRgb(v[k]!));
    for (const k of STATUS) {
      const own = oklchToRgb(v[`--${k}`]!);
      const text = statusText(v, t, k);
      for (const bg of [...bases, over(own, 0.15, bases[0]!), over(own, 0.15, bases[1]!)]) {
        expect(contrast(text, bg), `${theme} --wt-text-${k}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("declares the text tokens on every [data-theme] element, so a share card in its own theme reads its own colours", () => {
    // a custom property's var()s resolve where it is declared: on :root alone, a light card on a dark page got the page's primary
    const defaults = /:root,\s*\[data-theme\]\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
    for (const k of STATUS) {
      expect(defaults, `--wt-text-${k}`).toMatch(new RegExp(`--wt-text-${k}:\\s*oklch\\(from oklch\\(var\\(--${k}\\)\\)`));
      expect(defaults, `--wt-l-${k} reset`).toMatch(new RegExp(`--wt-l-${k}:\\s*initial;`));
    }
  });

  it("leaves a theme's colour alone where it already reads (no lightness override in synthwave or night)", () => {
    expect(Object.keys(tokensOf("synthwave")).filter((k) => k.startsWith("--wt-l-"))).toEqual([]);
    expect(Object.keys(tokensOf("night")).filter((k) => k.startsWith("--wt-l-"))).toEqual([]);
  });
});

describe("Ryan's keyword text (calc-01, batch 21)", () => {
  const LIGHT = ["light", "pastel", "nord"];
  const postcss = require("postcss") as { parse: (s: string) => { walkRules: (f: (r: { selector: string; toString(): string }) => void) => void } };
  const rule = (selector: RegExp): string => {
    let found = "";
    postcss.parse(css).walkRules((r) => {
      if (!found && selector.test(r.selector)) found = r.toString().replace(/\s+/g, " ");
    });
    return found;
  };

  it("colours .Highlight / .param with --wt-text-wa on every page, not only in the plus scope", () => {
    const r = rule(/^:is\(\.Highlight, \.highlight, \.ingame-Highlight, \.param, \.Param\)$/);
    expect(r).toContain("color: var(--wt-text-wa)");
    expect(r).not.toContain("data-wt-plus");
  });

  it("swaps the description box's opacity for a text alpha in the light themes only", () => {
    for (const a of ["70", "90"]) {
      const r = rule(new RegExp(`\\.opacity-${a}:has\\(:is\\(\\.Highlight`));
      expect(r.startsWith('html[data-theme-style="light"] '), r).toBe(true);
      expect(r).toContain("opacity: 1");
      expect(r).toContain(`oklch(var(--bc) / 0.${a[0]})`);
    }
  });

  it.each(LIGHT)("%s: the keywords read at 4.5 : 1 on white-ish bases once the box is not dimmed, and failed through opacity-70", (theme) => {
    const v = varsOf(theme);
    const t = tokensOf(theme);
    const kw = statusText(v, t, "wa");
    for (const k of ["--b1", "--b2"]) {
      const bg = oklchToRgb(v[k]!);
      expect(contrast(kw, bg), `${theme} ${k}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(over(kw, 0.7, bg), bg), `${theme} ${k} through opacity-70`).toBeLessThan(4.5); // why the swap exists
    }
  });
});

describe("the calculator's text floors (calc-02, batch 21)", () => {
  it("covers the headline figure's text-secondary and the dimmed captions, text only", () => {
    expect(css).toContain(":where(.calculations__screens, .command-bar) .text-secondary { color: var(--wt-text-s); }");
    expect(css).toMatch(/:where\(\.calculations__screens, \.command-bar\) :is\(span, p, small, label, h2, h3, h4, li, div\)\.opacity-50:not\(:has\(img, svg, canvas, input, select, button, \.btn\)\)/);
  });
  it("comes before the keyword rules, so the light themes' undimmed description box (opacity: 1) wins the tie", () => {
    expect(css.indexOf("/* calc-02 (batch 21)")).toBeGreaterThan(0);
    expect(css.indexOf("/* calc-02 (batch 21)")).toBeLessThan(css.indexOf("/* calc-01 (batch 21)"));
  });
});

describe("the rail's inactive labels (a11y-08, batch 21)", () => {
  it("floors Ryan's 0.7 opacity at the theme's muted alpha, not while hovered or on the active page", () => {
    expect(css).toMatch(/\.nav-rail \.nav-rail__item:not\(\.nav-rail__item--active\):not\(:hover\) \{\s*opacity: max\(0\.7, var\(--wt-muted\)\);/);
  });
  it("does the same for the section tabs and the phone bottom bar", () => {
    expect(css).toMatch(/\.nav-section-tabs > button\.opacity-70:not\(:hover\),\s*\.nav-bottom-bar \.nav-bottom-bar__item:not\(\.nav-bottom-bar__item--active\) \{\s*opacity: max\(0\.7, var\(--wt-muted\)\);/);
  });
  it.each(THEME_OPTIONS)("%s: an inactive label reads at 4.5 : 1 on the rail (base-300)", (theme) => {
    const v = varsOf(theme);
    const alpha = Math.max(0.7, parseFloat(tokensOf(theme)["--wt-muted"]!));
    const bg = oklchToRgb(v["--b3"]!);
    expect(contrast(over(oklchToRgb(v["--bc"]!), alpha, bg), bg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("a dimmed line with a coloured word in it (a11y-06, batch 21)", () => {
  it.each(["50", "60", "70"])("opacity-%s: a line holding a link or a status-coloured word is dimmed by colour, not opacity", (a) => {
    expect(css).toContain(`.opacity-${a}:has(a[href], .text-primary, .link-primary, .text-secondary, .text-accent, .text-info, .text-success, .text-warning, .text-error):not(`);
  });
  it.each(THEME_OPTIONS)("%s: primary text through opacity-60 failed, at full strength it reads", (theme) => {
    const v = varsOf(theme);
    const t = tokensOf(theme);
    const bg = oklchToRgb(v["--b1"]!);
    const p = statusText(v, t, "p");
    expect(contrast(p, bg)).toBeGreaterThanOrEqual(4.5);
  });
});

describe("an off toggle switch (a11y-15, batch 21)", () => {
  it("takes the form-field border's alpha in the plus scope, off and enabled only", () => {
    expect(css).toMatch(/\.toggle:not\(:checked\):not\(:indeterminate\):not\(:disabled\) \{ color: oklch\(var\(--bc\) \/ max\(0\.5, var\(--wt-edge\)\)\); \}/);
  });
  it.each(THEME_OPTIONS)("%s: the off track reaches 3 : 1 on base-100 and base-200", (theme) => {
    const v = varsOf(theme);
    const alpha = Math.max(0.5, parseFloat(tokensOf(theme)["--wt-edge"]!));
    for (const k of ["--b1", "--b2"]) {
      const bg = oklchToRgb(v[k]!);
      expect(contrast(over(oklchToRgb(v["--bc"]!), alpha, bg), bg)).toBeGreaterThanOrEqual(3);
    }
  });
});

describe("an outlined error button (a11y-07 /backups Delete, batch 21)", () => {
  it("is error text at the readable lightness in the plus scope, not when hovered, pressed or disabled", () => {
    expect(css).toMatch(/\.btn-outline\.btn-error:not\(:hover\):not\(\.btn-active\):not\(:disabled\) \{ color: var\(--wt-text-er\); \}/);
  });
});

describe("a primary link on Ryan's pages in the light themes (batch 21 sweep)", () => {
  it("takes the readable primary there, and only there", () => {
    expect(css).toMatch(/html\[data-theme-style="light"\]:not\(\[data-wt-plus\]\) \.link-primary:not\(:hover\) \{\s*color: var\(--wt-text-p\);/);
  });
});

describe("a count inside a segmented switch (check-a11y, batch 21)", () => {
  it("keeps the item's own (floored) colour: its 0.85 opacity read 3.85 : 1 in light, 4.17 dark, 4.49 gruvbox on /whats-new", () => {
    expect(css).toMatch(/\.plus-seg \.plus-seg__count \{\s*opacity: 1;\s*\}/);
  });
});

describe("/kit's element-tinted tiles (check-a11y, batch 21)", () => {
  it("are a tinted surface: their element captions read 4.03–4.47 : 1 in dark, black and gruvbox at the page's floor", () => {
    const list = css.match(/:is\(([^)]*)\) \{\s*--wt-muted: var\(--wt-muted-tint, 0\.9\);/)?.[1] ?? "";
    expect(list.split(",").map((s) => s.trim())).toContain(".kit-tile");
  });
});

describe("the count chip beside a section title (sweep-themes, batch 21)", () => {
  it("is a tinted surface: /account's .acc-count, /my-rankings' .mr-count and /build-team's .bt-count read 4.16–4.45 : 1 in dark and gruvbox at the page's floor", () => {
    const list = css.match(/:is\(([^)]*)\) \{\s*--wt-muted: var\(--wt-muted-tint, 0\.9\);/)?.[1] ?? "";
    const names = list.split(",").map((s) => s.trim());
    for (const chip of [".acc-count", ".mr-count", ".bt-count"]) expect(names).toContain(chip);
  });
});

describe("the Tools+ badge on the Backups card Settings shows (sweep-themes, batch 21)", () => {
  it("takes the theme's text-safe primary outside the plus scope: 3.5 : 1 in nord on /settings", () => {
    expect(css).toMatch(/\[data-test-backup-status\] \.badge-outline\.badge-primary \{ color: var\(--wt-text-p\); \}/);
  });
});

describe("a count dimmed inside a filled primary button (sweep-themes, batch 21)", () => {
  it("is not dimmed: Echo plan's selected filter count read 3.18 : 1 in light and 3.85 in nord", () => {
    expect(css).toMatch(/:where\(html\[data-wt-plus\]\) \.btn-primary :is\(\.opacity-50, \.opacity-60, \.opacity-70, \.opacity-80\) \{\s*opacity: 1;\s*\}/);
  });
});

describe("/kit/<name>'s element-tinted head (sweep-themes, batch 21)", () => {
  it("is a tinted surface: its element · weapon · tier line read 4.32–4.38 : 1 in dark, black and gruvbox at the page's floor", () => {
    const list = css.match(/:is\(([^)]*)\) \{\s*--wt-muted: var\(--wt-muted-tint, 0\.9\);/)?.[1] ?? "";
    expect(list.split(",").map((s) => s.trim())).toContain(".kit-head--hero");
  });
});

describe("a plus field's placeholder (sweep-themes, batch 21)", () => {
  it("is not Tailwind's grey-400: 2.27 to 2.54 : 1 on the light themes in every plus search box", () => {
    expect(css).toMatch(/\) :is\(input, textarea\)::placeholder \{ color: oklch\(var\(--bc\) \/ var\(--wt-muted\)\); \}/);
  });
});

describe("/account's character drawer (sweep-themes, batch 21)", () => {
  it("is a tinted surface: its counts, meta line and notes read 3.64–4.45 : 1 in dark and night under the element wash", () => {
    const list = css.match(/:is\(([^)]*)\) \{\s*--wt-muted: var\(--wt-muted-tint, 0\.9\);/)?.[1] ?? "";
    expect(list.split(",").map((s) => s.trim())).toContain(".dr__inner");
  });
});
