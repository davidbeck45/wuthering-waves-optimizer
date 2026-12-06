#!/usr/bin/env node
// Wuthering Tools+ — the first-load budget (batch 21, perf-02). What every address downloads before the app can
// draw anything is dist/index.html's entry script plus every <link rel="modulepreload"> it names; this sums their
// gzip sizes and fails above the budget, so the entry does not creep back up unnoticed (452 KB gzip after the
// 2026-10-26 diet, 603 KB when batch 21 measured it). The stylesheet is reported beside it, outside the budget.
//
//   node src/sim/perf/budget.mjs [dist folder, default dist] [--max <KB gzip>, default 470] [--json]
//
// Run it after `vite build`. Exit 0 within the budget, 1 above it, 2 when the folder holds no built index.html.
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

export const DEFAULT_MAX_KB = 470;

/** The files index.html makes every visit load first: the entry module, its modulepreloads, its stylesheets. */
export function firstLoadFiles(html) {
  const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([a-z-]+)(?:="([^"]*)")?/gi)].slice(1).map((m) => [m[1].toLowerCase(), m[2] ?? ""]));
  const js = [];
  const css = [];
  for (const [tag] of html.matchAll(/<(?:script|link)\b[^>]*>/gi)) {
    const a = attrs(tag);
    if (tag.toLowerCase().startsWith("<script") && a.type === "module" && a.src) js.push(a.src);
    else if (a.rel === "modulepreload" && a.href) js.push(a.href);
    else if (a.rel === "stylesheet" && a.href && !/^https?:/i.test(a.href)) css.push(a.href);
  }
  return { js: [...new Set(js)], css: [...new Set(css)] };
}

const gz = (file) => gzipSync(readFileSync(file), { level: 9 }).length;

/** Sizes in bytes: raw and gzip of the first-load JS, gzip of the CSS, and each JS file's gzip, biggest first. */
export function measure(distDir) {
  const index = path.join(distDir, "index.html");
  if (!existsSync(index)) throw new Error(`no index.html in ${distDir}: run vite build first`);
  const { js, css } = firstLoadFiles(readFileSync(index, "utf8"));
  const local = (href) => path.join(distDir, href.replace(/^\//, ""));
  const files = js.map((href) => ({ href, raw: readFileSync(local(href)).length, gzip: gz(local(href)) })).sort((a, b) => b.gzip - a.gzip);
  return {
    jsFiles: files.length,
    jsRaw: files.reduce((s, f) => s + f.raw, 0),
    jsGzip: files.reduce((s, f) => s + f.gzip, 0),
    cssGzip: css.reduce((s, href) => s + gz(local(href)), 0),
    files,
  };
}

const kb = (n) => `${(n / 1024).toFixed(1)} KB`;

function main(argv) {
  const json = argv.includes("--json");
  const at = argv.indexOf("--max");
  const maxKb = at >= 0 ? Number(argv[at + 1]) : DEFAULT_MAX_KB;
  const dist = argv.find((a, i) => !a.startsWith("--") && argv[i - 1] !== "--max") ?? "dist";
  let m;
  try {
    m = measure(path.resolve(dist));
  } catch (e) {
    console.error(`budget: ${e.message}`);
    return 2;
  }
  const over = m.jsGzip > maxKb * 1024;
  if (json) console.log(JSON.stringify({ ...m, maxKb, over }, null, 2));
  else {
    console.log(`first-load JS: ${m.jsFiles} files, ${kb(m.jsRaw)} raw, ${kb(m.jsGzip)} gzip (budget ${maxKb} KB) · CSS ${kb(m.cssGzip)} gzip`);
    for (const f of m.files.slice(0, 8)) console.log(`  ${kb(f.gzip).padStart(9)}  ${f.href}`);
    console.log(over ? `OVER the budget by ${kb(m.jsGzip - maxKb * 1024)}` : "within the budget");
  }
  return over ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exit(main(process.argv.slice(2)));
