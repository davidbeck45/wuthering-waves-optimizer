// Wuthering Tools+ — perf-03: the lazy calculator route's build guard picks the right files, and the calculator's
// global rules that other pages wear stay in the main stylesheet.
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { HOME_MODULE, homePreloadScript, homePreloads, withHomePreload } from "./lazyHome";

const chunk = (fileName: string, imports: string[], extra: Partial<{ isEntry: boolean; facadeModuleId: string; css: string[] }> = {}) => ({
  type: "chunk" as const,
  fileName,
  imports,
  isEntry: extra.isEntry ?? false,
  facadeModuleId: extra.facadeModuleId ?? null,
  viteMetadata: { importedCss: new Set(extra.css ?? []) },
});

// entry → vue, shared; HomeView → shared, calc, util; calc → util, deep; deep → vue; another lazy page apart
const bundle = {
  "assets/index-a.js": chunk("assets/index-a.js", ["assets/vue-b.js", "assets/shared-c.js"], { isEntry: true, facadeModuleId: "/w/src/main.ts" }),
  "assets/vue-b.js": chunk("assets/vue-b.js", []),
  "assets/shared-c.js": chunk("assets/shared-c.js", ["assets/vue-b.js"]),
  "assets/HomeView-d.js": chunk("assets/HomeView-d.js", ["assets/shared-c.js", "assets/calc-e.js", "assets/util-f.js"], {
    facadeModuleId: `/w/${HOME_MODULE}`,
    css: ["assets/HomeView-d.css"],
  }),
  "assets/calc-e.js": chunk("assets/calc-e.js", ["assets/util-f.js", "assets/deep-g.js"], { css: ["assets/calc-e.css"] }),
  "assets/util-f.js": chunk("assets/util-f.js", []),
  "assets/deep-g.js": chunk("assets/deep-g.js", ["assets/vue-b.js"]),
  "assets/Account-h.js": chunk("assets/Account-h.js", ["assets/util-f.js"], { facadeModuleId: "/w/src/pages/AccountView.vue" }),
  "assets/index-a.css": { type: "asset" as const, fileName: "assets/index-a.css" },
};

describe("homePreloads", () => {
  it("lists the HomeView chunk and everything it imports statically, minus what the entry already loads", () => {
    const { js, css } = homePreloads(bundle);
    expect(js.sort()).toEqual(["assets/HomeView-d.js", "assets/calc-e.js", "assets/deep-g.js", "assets/util-f.js"]);
    expect(css.sort()).toEqual(["assets/HomeView-d.css", "assets/calc-e.css"]);
  });

  it("finds nothing in a build where HomeView is part of the entry (the plugin then fails the build)", () => {
    const eager = { ...bundle, "assets/HomeView-d.js": { ...bundle["assets/HomeView-d.js"], facadeModuleId: null } };
    expect(homePreloads(eager)).toEqual({ js: [], css: [] });
  });

  it("accepts a Windows path for the facade module", () => {
    const win = { ...bundle, "assets/HomeView-d.js": { ...bundle["assets/HomeView-d.js"], facadeModuleId: "C:\\w\\src\\pages\\HomeView.vue" } };
    expect(homePreloads(win).js).toContain("assets/HomeView-d.js");
  });
});

describe("the inline script", () => {
  const script = homePreloadScript({ js: ["assets/a.js"], css: ["assets/a.css"] });

  it("preloads on / only, with the entry's CORS mode", () => {
    const head = { appended: [] as Array<Record<string, string>>, appendChild(l: Record<string, string>) { this.appended.push(l); } };
    const run = (pathname: string) => {
      head.appended = [];
      const doc = { head, createElement: () => ({}) as Record<string, string> };
      const body = /<script data-wt-home-preload>([\s\S]*)<\/script>/.exec(script)![1];
      new Function("location", "document", body)({ pathname }, doc);
      return head.appended;
    };
    expect(run("/")).toEqual([
      { rel: "modulepreload", href: "/assets/a.js", crossOrigin: "" },
      { rel: "stylesheet", href: "/assets/a.css", crossOrigin: "" },
    ]);
    expect(run("/account")).toEqual([]);
  });

  it("goes right before the entry's module script, once", () => {
    const html = `<head><meta charset="UTF-8" />\n    <script type="module" crossorigin src="/assets/index-a.js"></script>\n</head>`;
    const out = withHomePreload(html, script);
    expect(out.indexOf("data-wt-home-preload")).toBeLessThan(out.indexOf('src="/assets/index-a.js"'));
    expect(withHomePreload(out, script)).toBe(out);
    expect(() => withHomePreload("<head></head>", script)).toThrow(/entry module script/);
  });
});

describe("the calculator's global rules other pages wear", () => {
  const root = path.resolve(__dirname, "../../..");
  const read = (f: string) => readFileSync(path.join(root, f), "utf8");

  it("main.ts imports the copy, and the calculator is a lazy route", () => {
    const main = read("src/main.ts");
    expect(main).toMatch(/import "\.\/sim\/perf\/calculatorGlobals\.css";/);
    expect(main).toMatch(/const HomeView = \(\) => import\("\.\/pages\/HomeView\.vue"\)/);
  });

  it("the copy of .calculator__damages td matches CalculatorDamages.vue's unscoped rule", () => {
    const ryan = read("src/components/CalculatorDamages.vue");
    const block = /<style lang="scss">([\s\S]*?)<\/style>/.exec(ryan)![1];
    const rule = /\.calculator__damages\s*\{\s*td\s*\{([^}]*)\}/.exec(block)![1];
    const decls = (s: string) => s.split(";").map((d) => d.trim().replace(/\s+/g, " ")).filter(Boolean).sort();
    const copy = /\.calculator__damages td\s*\{([^}]*)\}/.exec(read("src/sim/perf/calculatorGlobals.css"))![1];
    expect(decls(copy)).toEqual(decls(rule));
    // the Teams page still wears the class (if it stops, the copy can go)
    expect(read("src/components/TeamRotationDamages.vue")).toMatch(/class="calculator__damages /);
  });
});
