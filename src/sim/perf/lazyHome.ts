// Wuthering Tools+ — the calculator as a lazy route, and the two guards it needs (batch 21, perf-03).
//
// src/main.ts loads HomeView (the calculator) with its own route, so every other page stops downloading it first
// (first-load JS on /account: 552 KB → about 195 KB gzip). Two things would get worse without help:
//
//   - dev (`apply: "serve"`): Cypress runs on `vite dev`, `cy.visit` returns at the `load` event and a command then has
//     4 s. With a static import the calculator's few hundred modules arrived before `load`; as a lazy route they would
//     arrive after it, inside those 4 s, in every spec that visits `/`. So the dev server's index.html imports the page
//     itself, before `load`, and the lazy route then resolves from the module map, as before.
//   - build (`apply: "build"`): on `/` the calculator's chunks would only start downloading once the entry has run and
//     the router has asked for them: one more round trip on the most visited page. So index.html gets a small inline
//     script, ahead of the entry, that on `/` adds a modulepreload for the page's chunk and every chunk it imports
//     statically (and a stylesheet link for its CSS), so they download beside the entry as they did when eager.
//
// Pure apart from the two Vite hooks; homePreloads is unit-tested on a made-up bundle.
import type { Plugin } from "vite";

/** The calculator page's module, as the dev server and the bundle name it. */
export const HOME_MODULE = "src/pages/HomeView.vue";

interface ChunkLike {
  type: "chunk";
  fileName: string;
  isEntry: boolean;
  facadeModuleId: string | null;
  imports: string[];
  viteMetadata?: { importedCss?: Set<string> };
}
type BundleLike = Record<string, ChunkLike | { type: "asset"; fileName: string }>;

/** The files `/` needs beside the entry: the HomeView chunk and its static imports, minus what the entry already
 *  loads (the entry's own static imports, which index.html preloads already). Paths relative to the build's root. */
export function homePreloads(bundle: BundleLike): { js: string[]; css: string[] } {
  const chunks = Object.values(bundle).filter((c): c is ChunkLike => c.type === "chunk");
  const home = chunks.find((c) => (c.facadeModuleId ?? "").replace(/\\/g, "/").endsWith(`/${HOME_MODULE}`));
  if (!home) return { js: [], css: [] };
  const byName = new Map(chunks.map((c) => [c.fileName, c]));
  const walk = (from: ChunkLike[], seen: Set<string>) => {
    const stack = [...from];
    while (stack.length) {
      const c = stack.pop()!;
      if (seen.has(c.fileName)) continue;
      seen.add(c.fileName);
      for (const f of c.imports) {
        const next = byName.get(f);
        if (next) stack.push(next);
      }
    }
    return seen;
  };
  const entryLoads = walk(chunks.filter((c) => c.isEntry), new Set());
  const js: string[] = [];
  const css: string[] = [];
  for (const f of walk([home], new Set())) {
    if (entryLoads.has(f)) continue;
    js.push(f);
    for (const s of byName.get(f)?.viteMetadata?.importedCss ?? []) if (!css.includes(s)) css.push(s);
  }
  return { js, css };
}

/** The inline script that preloads them on `/` only. ES5: it runs before anything else. */
export function homePreloadScript(files: { js: string[]; css: string[] }, base = "/"): string {
  const url = (f: string) => base + f;
  return (
    `<script data-wt-home-preload>(function(){if(location.pathname!=="/")return;var h=document.head;` +
    `function a(r,f){var l=document.createElement("link");l.rel=r;l.href=f;l.crossOrigin="";h.appendChild(l)}` +
    `${JSON.stringify(files.js.map(url))}.forEach(function(f){a("modulepreload",f)});` +
    `${JSON.stringify(files.css.map(url))}.forEach(function(f){a("stylesheet",f)})})()</script>`
  );
}

/** index.html with the script placed right before the entry's module script. */
export function withHomePreload(html: string, script: string): string {
  if (html.includes("data-wt-home-preload")) return html;
  const entry = /<script type="module"[^>]*\ssrc="[^"]*"[^>]*><\/script>/.exec(html);
  if (!entry) throw new Error("lazy home: index.html has no entry module script");
  return html.slice(0, entry.index) + script + "\n    " + html.slice(entry.index);
}

export function wtPlusLazyHome(): Plugin[] {
  let base = "/";
  return [
    {
      name: "wt-plus-lazy-home-dev",
      apply: "serve",
      transformIndexHtml: () => [
        { tag: "script", attrs: { type: "module" }, children: `import "/${HOME_MODULE}";`, injectTo: "body" },
      ],
    },
    {
      name: "wt-plus-lazy-home-build",
      apply: "build",
      configResolved(config) {
        base = config.base || "/";
      },
      transformIndexHtml: {
        order: "post",
        handler(html, ctx) {
          if (!ctx.bundle) return html;
          const files = homePreloads(ctx.bundle as unknown as BundleLike);
          // a build where HomeView is still static (or renamed) has nothing to add, and must say so
          if (!files.js.length) throw new Error(`lazy home: no chunk for ${HOME_MODULE} in the bundle`);
          return withHomePreload(html, homePreloadScript(files, base));
        },
      },
    },
  ];
}
