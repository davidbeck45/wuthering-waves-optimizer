// Wuthering Tools+ — the first-load budget script (perf-02) on a made-up build folder.
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { afterAll, describe, expect, it } from "vitest";
// @ts-expect-error a plain .mjs script, no types
import { firstLoadFiles, measure } from "./budget.mjs";

const dir = mkdtempSync(path.join(tmpdir(), "wt-budget-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const html = `<!doctype html><html><head>
<link rel="preconnect" href="https://example.com" />
<script type="module" crossorigin src="/assets/index-a.js"></script>
<link rel="modulepreload" crossorigin href="/assets/vue-b.js">
<link rel="modulepreload" crossorigin href="/assets/vue-b.js">
<link rel="stylesheet" crossorigin href="/assets/index-c.css">
<link rel="stylesheet" href="https://fonts.example/x.css">
<link rel="icon" href="/favicon.ico" />
</head><body><div id="wt-app"></div><script>var inline=1</script></body></html>`;
mkdirSync(path.join(dir, "assets"));
writeFileSync(path.join(dir, "index.html"), html);
// random text barely compresses, so the gzip sizes are close to the raw ones
const noise = (n: number) => Array.from({ length: n }, (_, i) => ((i * 2654435761) >>> 0).toString(36)).join("");
writeFileSync(path.join(dir, "assets/index-a.js"), noise(30_000));
writeFileSync(path.join(dir, "assets/vue-b.js"), noise(10_000));
writeFileSync(path.join(dir, "assets/index-c.css"), "a{color:red}".repeat(100));
const script = path.join(__dirname, "budget.mjs");

describe("the first-load budget", () => {
  it("counts the entry module and each modulepreload once, and local stylesheets apart", () => {
    expect(firstLoadFiles(html)).toEqual({ js: ["/assets/index-a.js", "/assets/vue-b.js"], css: ["/assets/index-c.css"] });
  });

  it("sums their gzip sizes, biggest file first", () => {
    const m = measure(dir);
    expect(m.jsFiles).toBe(2);
    expect(m.files[0].href).toBe("/assets/index-a.js");
    expect(m.jsGzip).toBe(m.files[0].gzip + m.files[1].gzip);
    expect(m.jsGzip).toBeGreaterThan(100_000);
    expect(m.cssGzip).toBeGreaterThan(0);
  });

  it("exits 0 within the budget, 1 above it, 2 without a build", () => {
    const run = (...args: string[]) => {
      try {
        execFileSync(process.execPath, [script, ...args], { stdio: "pipe" });
        return 0;
      } catch (e) {
        return (e as { status: number }).status;
      }
    };
    expect(run(dir, "--max", "10000")).toBe(0);
    expect(run(dir, "--max", "10")).toBe(1);
    expect(run(path.join(dir, "nothing-here"))).toBe(2);
  }, 30_000);
});
