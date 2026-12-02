// The selector scoping of scripts/skittle-sync.mjs, on its own so a unit test can reach it
// (scripts/skittle-scope.test.mjs): Riley's stylesheet is scoped under .skittle-root, except what his code appends to
// <body>, and his [popover] reset is re-written for exactly what his page/layer.ts lifts into the top layer.
export const ROOT = ".skittle-root";
// selectors for elements Riley appends to document.body — they must stay global (the damage chart's
// `.barpop` hover and the pick menu's `.pickbox` outline included). Since his 97e3b9d the team page's copy menu
// (`.copymenu.teamcopy`) and the loading box (`#loading`, on an error: loading.ts showError) are lifted there too.
export const GLOBAL = [/^\.pop\b/, /^\.ctxmenu\b/, /^\.barpop\b/, /^\.pickbox\b/, /^\.copymenu\b/, /^#loading\b/, /^body\.coldrag/];
// ...and what he renders INSIDE those (the DPR breakdown's `.rtable` grid, `.gear`/`.stat` tables, `.cols`, the copy
// menu's `.ctxitem` buttons, the loading box's status, bar and error text) is styled by the same generic rules as the
// page, so every scoped rule also applies under them. `:where()` keeps the id out of the specificity: a scoped rule
// weighs what it always did (one class), so the plus sheets that override his rules still win.
export const HOSTS = [ROOT, ".pop", ".ctxmenu", ".copymenu", ":where(body > #loading)"];
// What his page/layer.ts lifts into the browser's top layer (`lift()`: popover="manual", appended to document.body),
// read from its ORDER list (a class each, the loading box by id), so a kind he adds is covered by the next sync.
/** The class (or id) of each kind his layer.ts lifts, from its ORDER list; [] when `source` has none. */
export function liftedFrom(source) {
  return [...(source.match(/const ORDER = \[([^\]]*)\]/)?.[1] ?? "").matchAll(/"([\w-]+)"/g)].map((m) => m[1]);
}
// His `[popover]` rule undoes the browser's own popover look (centred, bordered, canvas-coloured) on what he lifts.
// Those elements sit on <body>, outside .skittle-root, so the rule names them instead: zero weight in `:where()`, so it
// keeps his rule's own weight (one attribute) and his later `.pop { padding … }` still overrides it, as on his page.
/** `scope(selector)` for one sync, given what his layer.ts lifts. */
export function makeScope(LIFTED) {
  const POPOVER_RESET = `:where(${LIFTED.flatMap((k) => [`.${k}`, `#${k}`]).join(", ")})[popover]`;
  return function scope(sel) {
    const s = sel.trim();
    if (s === "[popover]") {
      if (!LIFTED.length) throw new Error("skittle-sync: a [popover] rule and no layer.ts ORDER to name its elements");
      return POPOVER_RESET;
    }
    if (GLOBAL.some((re) => re.test(s))) return s;
    if (s.startsWith(":root")) return s.replace(":root", ROOT);
    if (/^html\b/.test(s)) return s.replace(/^html/, ROOT);
    if (/^body\b/.test(s)) return s.replace(/^body/, ROOT);
    return HOSTS.map((host) => `${host} ${s}`).join(", ");
  };
}
