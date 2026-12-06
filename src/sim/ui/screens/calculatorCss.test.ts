// Wuthering Tools+ — src/sim/ui/screens/calculator.css (batch 21, the calculator lane): rules a browser would drop
// silently, and the ones that must hold at every width.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import postcss, { type Rule } from "postcss";
import { describe, expect, it } from "vitest";

const css = readFileSync(resolve(dirname(fileURLToPath(import.meta.url)), "calculator.css"), "utf8");
const root = postcss.parse(css);
const rules: Rule[] = [];
root.walkRules((rule) => {
  rules.push(rule);
});
const inMedia = (rule: Rule) => rule.parent?.type === "atrule" && (rule.parent as postcss.AtRule).name === "media";

describe("calculator.css", () => {
  it("has no :has() inside a :has() (an invalid selector: the browser drops the whole rule)", () => {
    for (const rule of rules) {
      for (const selector of rule.selectors) {
        const first = selector.indexOf(":has(");
        if (first === -1) continue;
        // walk to the end of the first :has( … ) and look for another :has( inside it
        let depth = 0;
        let end = first + 5;
        for (let i = first + 4; i < selector.length; i += 1) {
          if (selector[i] === "(") depth += 1;
          if (selector[i] === ")") depth -= 1;
          if (depth === 0) {
            end = i;
            break;
          }
        }
        expect(selector.slice(first + 5, end), selector).not.toContain(":has(");
      }
    }
  });

  it("captions the rotation action's stat-bonus counter at every width (calc-10)", () => {
    const rule = rules.find((r) => r.selector.includes(".buffsCount.badge::after"));
    expect(rule).toBeDefined();
    expect(inMedia(rule!)).toBe(false);
    expect(rule!.toString()).toContain('content: "stat bonuses"');
  });

  it("captions the damage-change badges at every width (calc-04)", () => {
    const captions = rules.filter((r) => r.toString().includes("Red and green badges"));
    expect(captions.length).toBe(2);
    for (const rule of captions) expect(inMedia(rule)).toBe(false);
  });

  it("hides the optimizer's repeated target name on rows 2-5 only, and with visibility (calc-05)", () => {
    const rule = rules.find((r) => r.selector.includes("data-test-optimizer-workspace-leaderboard-row"));
    expect(rule).toBeDefined();
    expect(rule!.selector).toContain(':not([data-test-optimizer-workspace-leaderboard-row="0"])');
    expect(rule!.toString()).toContain("visibility: hidden");
    expect(rule!.toString()).not.toContain("display: none");
  });

  it("gives Forte Max All and the stat-bonus chips 40 px on a phone only (a11y-10)", () => {
    const rule = rules.find((r) => r.selector.includes("[data-test-workspace-forte-max-all]"));
    expect(rule).toBeDefined();
    expect(rule!.selector).toContain("[data-test-workspace-stat-bonus]");
    expect(inMedia(rule!)).toBe(true);
    expect(rule!.toString()).toContain("min-height: 40px");
  });

  it("lets substat names (phone) and weapon names (every width) take two lines inside the calculator only (calc-11, calc-14)", () => {
    const sub = rules.find((r) => r.selector.includes("[data-test-echo-item-substat]"));
    const weapon = rules.find((r) => r.selector.includes("[data-test-workspace-weapon-equipped]"));
    expect(sub && inMedia(sub)).toBe(true);
    expect(weapon && inMedia(weapon)).toBe(false);
    for (const rule of [sub!, weapon!]) {
      for (const selector of rule.selectors) expect(selector.startsWith(".calculations__screens ")).toBe(true);
      expect(rule.toString()).toContain("-webkit-line-clamp: 2");
    }
  });
});
