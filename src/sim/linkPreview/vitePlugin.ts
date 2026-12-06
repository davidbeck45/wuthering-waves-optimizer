// Wuthering Tools+ — the build step of link previews (preview.ts holds the rules, routes.ts the list of pages).
//
//   dev and build: index.html gets the site's Open Graph / Twitter tags, and the app shell (../perf/appShell.ts)
//   build only:    after the bundle is written, one copy of dist/index.html per listed page, under its address
//
// A copy is never written over a file that is not a copy (something else the build put at that address), and a list
// that cannot be loaded fails the build: a site whose previews silently went missing would look fine in every browser.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { Logger, Plugin } from "vite";
import { START, planPages, withPagePreview, withSitePreview, type PreviewPage } from "./preview";
import { withAppShell } from "../perf/appShell";
import { withSelfHostedFonts } from "../perf/fonts";

export function wtPlusLinkPreviews(loadPages: () => Promise<PreviewPage[]>): Plugin {
  let outDir = "";
  let building = false;
  let logger: Logger | null = null;
  return {
    name: "wt-plus-link-previews",
    configResolved(config) {
      outDir = path.resolve(config.root, config.build.outDir);
      building = config.command === "build";
      logger = config.logger;
    },
    transformIndexHtml: {
      order: "post",
      // the app shell (perf/appShell.ts: the pre-paint theme, the skeleton of the chrome) and Figtree from this site
      // only (perf/fonts.ts) ride on the same step
      handler: (html) => withAppShell(withSelfHostedFonts(withSitePreview(html))),
    },
    async closeBundle() {
      if (!building) return;
      const index = path.join(outDir, "index.html");
      // a build that made no index.html (a library or worker-only build) has no pages to copy
      if (!existsSync(index)) return;
      const html = readFileSync(index, "utf8");
      const { write, skipped } = planPages(await loadPages());
      if (!write.length) throw new Error("link previews: the list of pages came back empty");
      let written = 0;
      for (const { file, page } of write) {
        const target = path.join(outDir, file);
        // an earlier build's copy (a build into a folder that was not emptied) is replaced: it names that build's scripts
        if (existsSync(target) && !readFileSync(target, "utf8").includes(START)) {
          skipped.push(page.path);
          continue;
        }
        mkdirSync(path.dirname(target), { recursive: true });
        writeFileSync(target, withPagePreview(html, page));
        written++;
      }
      logger?.info(`link previews: ${written} pages${skipped.length ? `, skipped ${skipped.join(", ")}` : ""}`);
    },
  };
}
