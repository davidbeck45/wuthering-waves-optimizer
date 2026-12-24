import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { withoutLiftedTabs } from "./liftedTabs";

const ROOT = resolve(__dirname, "../../..");
const rules = (css: string): string[] => css.match(/[^{}]*\{[^{}]*\}/g) ?? [];

describe("DaisyUI's rule for lifted tabs, which made every class change dear", () => {
  const daisy = readFileSync(join(ROOT, "node_modules/daisyui/dist/full.css"), "utf8");

  it("is still in DaisyUI, and is the only one of its sheet that looks for a class by its attribute inside `:has()`", () => {
    expect(rules(daisy).filter((rule) => /:has\([^)]*\[\s*class/.test(rule))).toHaveLength(1);
  });

  it("goes, and nothing else does", () => {
    const out = withoutLiftedTabs(daisy);
    expect(out).not.toMatch(/:has\([^)]*\[\s*class/);
    const [was, now] = [rules(daisy), rules(out)];
    expect(now).toHaveLength(was.length - 1);
    const gone = was.filter((rule) => !now.includes(rule));
    // the one after it may start with what stood before it; the rule itself is the only thing missing
    expect(gone.some((rule) => rule.includes(".tabs-lifted:has(") && rule.includes("border-bottom-color"))).toBe(true);
    expect(daisy.length - out.length).toBeLessThan(400);
  });

  it("leaves a rule alone that styles something else too, and what stands before the rule", () => {
    const shared = ".x, .tabs-lifted:has(.a) .tab { color: red; }";
    expect(withoutLiftedTabs(shared)).toBe(shared);
    expect(withoutLiftedTabs('@import "a.css"; /* tabs */ .tabs-lifted:has(.a[class^="b"]) .tab { color: red } .c { d: e }')).toBe('@import "a.css"; /* tabs */ .c { d: e }');
    expect(withoutLiftedTabs("@media print { .tabs-lifted:has(.a) .tab { b: c } .d { e: f } }")).toBe("@media print {  .d { e: f } }");
    expect(withoutLiftedTabs(".tabs-lifted > .tab { b: c }")).toBe(".tabs-lifted > .tab { b: c }");
  });

  // the day a page uses them (Ryan's or ours), the first tab would miss the line under it: take the build step out, or say the
  // rule without `[class…]`
  it("no page of the site uses lifted tabs", () => {
    const users = readdirSync(join(ROOT, "src"), { recursive: true, encoding: "utf8" })
      .filter((file) => /\.(vue|ts|tsx|js)$/.test(file) && !/liftedTabs|hasStyle\.test/.test(file))
      .filter((file) => /tabs-lifted/.test(readFileSync(join(ROOT, "src", file), "utf8")));
    expect(users).toEqual([]);
  });

  it("runs in the build and on the dev server", () => {
    expect(readFileSync(join(ROOT, "vite.config.ts"), "utf8")).toMatch(/plugins: \[[\s\S]*wtPlusNoLiftedTabs\(\)/);
  });
});
