// Wuthering Tools+ — Figtree from this site only (batch 21, perf-12).
//
// Ryan's index.html links Google Fonts' Figtree stylesheet (render-blocking, on a second and a third host) while
// src/style.css already serves the same upright face from /fonts/figtree-variable.woff2, byte for byte Google's latin
// file. A phone paid two extra connections before its first paint for a font it had twice. This step, run on
// index.html at build time (and in dev) by linkPreview/vitePlugin.ts:
//
//   - takes out the Google preconnects, the preload and the stylesheet
//   - preloads the upright face the first paint uses (crossorigin: fonts are always fetched in CORS mode)
//   - declares what the Google stylesheet brought and style.css does not: the italic (passive and buff text uses it)
//     and the latin-ext letters, from Google's own files copied into public/fonts. They download only when a page
//     uses an italic or such a letter (unicode-range).
//
// Pure: strings in, strings out.

/** The Google Fonts tags of Ryan's index.html: two preconnects, a preload of the stylesheet, the stylesheet. */
const GOOGLE_TAG = /[ \t]*<link\s[^>]*href="https:\/\/fonts\.(?:googleapis|gstatic)\.com[^"]*"[^>]*>\s*\n?/g;

export const FONT_PRELOAD = '<link rel="preload" as="font" type="font/woff2" href="/fonts/figtree-variable.woff2" crossorigin />';

const LATIN_EXT =
  "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C4,U+2113,U+2C60-2C7F,U+A720-A7FF";
const LATIN =
  "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD";
const face = (style: string, file: string, range: string) =>
  `@font-face{font-family:"Figtree";font-style:${style};font-weight:300 900;font-display:swap;src:url("/fonts/${file}") format("woff2");unicode-range:${range}}`;

/** The faces style.css lacks. Files: public/fonts (Google Fonts' Figtree v9, SIL Open Font License). */
export const FONT_FACES =
  `<style>${face("italic", "figtree-italic-variable.woff2", LATIN)}${face("italic", "figtree-italic-variable-latin-ext.woff2", LATIN_EXT)}` +
  `${face("normal", "figtree-variable-latin-ext.woff2", LATIN_EXT)}</style>`;

/** The font files FONT_FACES and FONT_PRELOAD name, for the test that they are in the build. */
export const FONT_FILES = ["figtree-variable.woff2", "figtree-italic-variable.woff2", "figtree-italic-variable-latin-ext.woff2", "figtree-variable-latin-ext.woff2"];

export function withSelfHostedFonts(html: string): string {
  if (html.includes(FONT_PRELOAD)) return html;
  const close = html.indexOf("</head>");
  if (close < 0) throw new Error("fonts: index.html has no </head>");
  const head = html.slice(0, close).replace(GOOGLE_TAG, "");
  // early in the head, ahead of the scripts' preloads, so the font is asked for first
  const meta = /<meta charset=[^>]*>/i.exec(head);
  const at = meta ? meta.index + meta[0].length : head.length;
  return `${head.slice(0, at)}\n    ${FONT_PRELOAD}\n    ${FONT_FACES}${head.slice(at)}${html.slice(close)}`;
}
