// Wuthering Tools+ — the app shell in index.html (perf-01): the pre-paint theme and the skeleton of the chrome.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { withSitePreview } from "../linkPreview/preview";
import { APP_DIV, SKELETON, SLOW_SECONDS, SLOW_TEXT, STORAGE_SCRIPT, THEME_SCRIPT, slowDelay, withAppShell } from "./appShell";

const root = resolve(__dirname, "../../..");
const indexHtml = readFileSync(resolve(root, "index.html"), "utf8");
const nav = (f: string) => readFileSync(resolve(root, "src/components/navigation", f), "utf8");

/** Runs the head script against a pretend browser and returns the attributes it set on <html>. */
function runScript(opts: { stored?: string | null; storageThrows?: boolean; dark?: boolean | "throws" | "missing" }) {
  const attrs: Record<string, string> = {};
  const document = { documentElement: { setAttribute: (k: string, v: string) => (attrs[k] = v) } };
  const localStorage = {
    getItem: () => {
      if (opts.storageThrows) throw new DOMException("denied", "SecurityError");
      return opts.stored ?? null;
    },
  };
  const matchMedia =
    opts.dark === "missing"
      ? undefined
      : () => {
          if (opts.dark === "throws") throw new Error("no media");
          return { matches: opts.dark === true };
        };
  const body = THEME_SCRIPT.replace(/^<script>/, "").replace(/<\/script>$/, "");
  new Function("document", "localStorage", "matchMedia", body)(document, localStorage, matchMedia);
  return attrs;
}
const saved = (config: object) => JSON.stringify({ config, labs: {} });

describe("the theme before the first paint", () => {
  it("uses the saved theme, with the light / dark style ThemeOptions gives it", () => {
    expect(runScript({ stored: saved({ theme: "gruvbox" }), dark: false })).toEqual({ "data-theme": "gruvbox", "data-theme-style": "dark" });
    expect(runScript({ stored: saved({ theme: "nord" }), dark: true })).toEqual({ "data-theme": "nord", "data-theme-style": "light" });
    expect(runScript({ stored: saved({ theme: "pastel" }) })["data-theme-style"]).toBe("light");
    expect(runScript({ stored: saved({ theme: "black" }) })["data-theme-style"]).toBe("dark");
  });

  it("with nothing saved, follows the system: dark or light", () => {
    expect(runScript({ stored: null, dark: true })["data-theme"]).toBe("dark");
    expect(runScript({ stored: null, dark: false })["data-theme"]).toBe("light");
    expect(runScript({ stored: saved({}), dark: false })["data-theme"]).toBe("light");
  });

  it("storage that refuses to be read, or holds junk, falls back to the system without an error", () => {
    expect(runScript({ storageThrows: true, dark: false })).toEqual({ "data-theme": "light", "data-theme-style": "light" });
    expect(runScript({ storageThrows: true, dark: true })["data-theme"]).toBe("dark");
    expect(runScript({ stored: "{not json", dark: true })["data-theme"]).toBe("dark");
    expect(runScript({ stored: saved({ theme: '"><img src=x>' }), dark: false })["data-theme"]).toBe("light");
    expect(runScript({ stored: saved({ theme: 7 }), dark: false })["data-theme"]).toBe("light");
  });

  it("a browser without matchMedia, or one that throws, gets the app's dark", () => {
    expect(runScript({ stored: null, dark: "missing" })["data-theme"]).toBe("dark");
    expect(runScript({ stored: null, dark: "throws" })["data-theme"]).toBe("dark");
  });

  it("marks the classic UI, whose nav the skeleton does not draw", () => {
    expect(runScript({ stored: saved({ theme: "dark", useClassicUi: true }) })["data-wt-boot"]).toBe("classic");
    expect(runScript({ stored: saved({ theme: "dark", useClassicUi: false }) })["data-wt-boot"]).toBeUndefined();
  });
});

describe("index.html with the shell", () => {
  const html = withAppShell(withSitePreview(indexHtml));

  it("index.html still holds the empty app div the shell fills", () => {
    expect(indexHtml).toContain(APP_DIV);
  });

  it("puts the skeleton inside the div Vue mounts into, and the script in <head> after the charset", () => {
    expect(html).toContain(`<div id="wt-app">${SKELETON}</div>`);
    const head = html.slice(0, html.indexOf("</head>"));
    expect(head).toContain(THEME_SCRIPT);
    // the charset is read from the first 1024 bytes only
    expect(html.indexOf("<meta charset")).toBeLessThan(1024);
    expect(head.indexOf("<meta charset")).toBeLessThan(head.indexOf(THEME_SCRIPT));
    // and the script comes before every stylesheet, so the first frame is drawn in the saved theme
    expect(head.indexOf(THEME_SCRIPT)).toBeLessThan(head.indexOf("stylesheet") === -1 ? Infinity : head.indexOf("stylesheet"));
  });

  it("runs once: a second pass changes nothing", () => {
    expect(withAppShell(html)).toBe(html);
  });

  it("refuses an index.html without the empty app div", () => {
    expect(() => withAppShell("<html><head></head><body><div id=app></div></body></html>")).toThrow(/wt-app/);
  });

  it("colours only with the theme's variables (no raw colour), so all nine themes come out right", () => {
    const css = /<style>([\s\S]*?)<\/style>/.exec(html.slice(html.indexOf(THEME_SCRIPT)))![1];
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i);
    expect(css).toMatch(/oklch\(var\(--b3\)\)/);
  });

  it("is the size of the real chrome: the phone header 3.5rem (h-14), the rail 4rem (w-16), switching at 1024 px", () => {
    expect(nav("NavPhoneHeader.vue")).toMatch(/nav-phone-header[^"]*\bh-14\b/);
    expect(nav("NavRail.vue")).toMatch(/nav-rail[^"]*\bw-16\b/);
    expect(nav("Nav.vue")).toContain('useMediaQuery("(min-width: 1024px)")');
    expect(nav("NavBottomBar.vue")).toMatch(/min-height: 3\.5rem/);
    expect(html).toContain(".wtb-head{top:0;height:3.5rem");
    expect(html).toContain("width:4rem");
    expect(html).toContain("@media (min-width:1024px)");
  });

  it("an app that never arrives is not a skeleton forever: after SLOW_SECONDS a line offers a reload, CSS only (scripts may be what failed), in the classic UI too", () => {
    expect(SKELETON).toContain(`<p class="wtb-slow" data-wt-boot-slow>${SLOW_TEXT} <a href="">reload the page</a>.</p>`);
    expect(SLOW_SECONDS).toBeGreaterThanOrEqual(15);
    expect(html).toMatch(new RegExp(`\\.wtb-slow\\{[^}]*visibility:hidden;animation:wtb-slow 0s var\\(--wtb-slow-at,${SLOW_SECONDS}s\\) forwards`));
    expect(html).toContain("@keyframes wtb-slow{to{visibility:visible}}");
    expect(html).toContain('html[data-wt-boot="classic"] #wt-boot>*:not(.wtb-slow){display:none}');
  });

  it("the copy Vue draws at its mount waits only what is left of SLOW_SECONDS since the page began", () => {
    expect(slowDelay(0)).toBe(`${SLOW_SECONDS}.00s`);
    expect(slowDelay(15000)).toBe(`${SLOW_SECONDS - 15}.00s`);
    expect(slowDelay(2345.6)).toBe(`${(SLOW_SECONDS - 2.3456).toFixed(2)}s`);
    expect(slowDelay(60000), "already late: at once").toBe("0.00s");
    expect(slowDelay(-5), "a clock that reads before the start").toBe(`${SLOW_SECONDS}.00s`);
  });

  it("gives a screen reader one line while it loads, and hides the drawing", () => {
    expect(SKELETON).toContain('role="status"');
    expect((SKELETON.match(/aria-hidden="true"/g) ?? []).length).toBe(4);
  });
});

describe("STORAGE_SCRIPT", () => {
  const run = (win: object, html: { setAttribute: (name: string, value: string) => void }): void => {
    const code = STORAGE_SCRIPT.replace(/^<script>/, "").replace(/<\/script>$/, "");
    new Function("window", "document", code)(win, { documentElement: html });
  };
  const blockedWindow = (): Record<string, Storage> => {
    const win = {} as Record<string, Storage>;
    for (const name of ["localStorage", "sessionStorage"])
      Object.defineProperty(win, name, {
        configurable: true,
        get() {
          throw new DOMException("denied", "SecurityError");
        },
      });
    return win;
  };

  it("puts storage that lasts as long as the page in the place of a browser's that refuses, and marks the page", () => {
    const win = blockedWindow();
    const marks: string[] = [];
    run(win, { setAttribute: (n, v) => void marks.push(`${n}=${v}`) });
    expect(marks).toContain("data-wt-storage=blocked");
    const store = win.localStorage!;
    store.setItem("a", "1");
    store.setItem("hasOwnProperty", "2");
    expect([store.getItem("a"), store.getItem("hasOwnProperty"), store.getItem("toString"), store.length, store.key(0), store.key(9)]).toEqual(["1", "2", null, 2, "a", null]);
    store.removeItem("a");
    expect(store.length).toBe(1);
    store.clear();
    expect(store.getItem("hasOwnProperty")).toBeNull();
    expect(win.sessionStorage!.getItem("a")).toBeNull();
  });

  it("does the same for a null, and leaves a working browser alone", () => {
    const mark = { setAttribute: () => {} };
    const inApp = { localStorage: null, sessionStorage: null } as unknown as Record<string, Storage>;
    run(inApp, mark);
    inApp.localStorage!.setItem("x", "y");
    expect(inApp.localStorage!.getItem("x")).toBe("y");
    const real = { getItem: () => "kept" };
    const fine = { localStorage: real, sessionStorage: real };
    run(fine, mark);
    expect(fine.localStorage).toBe(real);
  });

  it("runs before the theme is read, at the top of the page", () => {
    const html = withAppShell('<html><head><meta charset="UTF-8" /></head><body><div id="wt-app"></div></body></html>');
    expect(html.indexOf("data-wt-storage")).toBeGreaterThan(0);
    expect(html.indexOf("data-wt-storage")).toBeLessThan(html.indexOf("prefers-color-scheme"));
  });
});
