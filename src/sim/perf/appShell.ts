// Wuthering Tools+ — the app shell in index.html (batch 21, perf-01).
//
// Until the entry scripts have arrived and run, index.html's body was an empty <div id="wt-app">: a phone on a slow
// connection looked at a blank, white page for 4 to 6 seconds on every address (the theme is set by the app, so even
// a dark theme started white). This module adds two things to index.html at build time (and in dev):
//
//   - a tiny script at the top of <head> that reads the saved theme (localStorage "settings" → config.theme, the
//     Pinia store Ryan's ThemeOptions.vue writes) and sets data-theme / data-theme-style on <html> before anything is
//     drawn, the way ThemeOptions does it on mount: the saved theme, else the system's dark or light. Storage that
//     cannot be read falls back to the system's setting, silently.
//   - a static skeleton of the v3 chrome inside <div id="wt-app">: the phone header (3.5rem) and bottom bar below
//     1024 px, the rail (4rem) from 1024 px, with a few grey lines where the page goes. Vue's mount() empties the div
//     and draws the real chrome in the same place, so nothing moves when the app arrives.
//
// The skeleton is coloured only with DaisyUI's theme variables. The site's stylesheet is a render-blocking <link> in
// the built head, so the first frame already has every theme's tokens; under `vite dev` the stylesheet comes with the
// scripts, so the skeleton is invisible there (nothing to see, nothing wrong). The classic UI (config.useClassicUi)
// has a different nav: the script marks <html data-wt-boot="classic"> and only the page background shows.
//
// Two more things keep the hand-over still (the coordinator, after measuring it on a throttled phone):
//   - BootHold.vue draws the same skeleton again, fixed over the layout (.wt-boot-hold below), from Vue's mount until
//     the first page's own chunk has arrived: every route is lazy and each page draws the nav itself, so without it
//     the mount swapped the skeleton for a bare page with no chrome (2.3 s to 6.3 s on that phone). The layer sits
//     over the page column only (z 45): what the shell has ready stays above it and usable, as it was over the bare
//     page (the palette, dialogs, toasts, and in the classic screens the Ask button, z 55; in the v3 screens the
//     floating Ask is not drawn before the first page, PlusShell.vue's firstPageIn). The calculator's welcome card
//     is not one of those: it has the layer's z and comes before it in PlusShell's template, so it would sit UNDER
//     the frame, links in the Tab order and all. PlusShell does not mount it before the first route exists
//     (`route.matched.length`).
//   - the layout's offsets start where the v3 chrome will be. Ryan's style.css starts --nav-h at the classic bar's
//     80 px until the first Nav has measured itself; the page column sat 80 px down and then moved to 0 (rail) or
//     3.5rem (phone header) on every page. Nav.vue's measured values are inline styles, so they still win, and they
//     are what a page is drawn with: the frame is opaque until the flush that mounts the first page, whose Nav has
//     measured itself before that paint. So the guess is never seen, right or wrong: on a desktop it says 0 while the
//     calculator, Inventory, Settings and Info measure 64 px (their section row sits in Nav's box). It is in rem:
//     a reader that parses --nav-h as a number of pixels (Ryan's TeamRotationSummaryHeader, plus's Echo Lab) must not
//     run before the first Nav has mounted. None does today.
//
// Pure: strings in, strings out. linkPreview/vitePlugin.ts calls withAppShell from its transformIndexHtml.

/** The container the app mounts into; index.html must hold it empty. */
export const APP_DIV = '<div id="wt-app"></div>';

/** Runs before anything reads storage. A browser that blocks a site's data throws on the first look at `localStorage`
 *  (an app's built-in browser may hand out null): the app's own scripts ended there, and the frame said "Loading" for
 *  ever and blamed the connection (batch 31, states-08). Storage that keeps its values in this page only takes its
 *  place, so a shared link opens and everything works until the page is closed; `data-wt-storage="blocked"` on <html>
 *  is what the shell reads to say so (STORAGE_BLOCKED_TEXT). */
export const STORAGE_SCRIPT = `<script>(function(){function mem(){var m={},has=Object.prototype.hasOwnProperty;return{getItem:function(k){k=String(k);return has.call(m,k)?m[k]:null},setItem:function(k,v){m[String(k)]=String(v)},removeItem:function(k){delete m[String(k)]},clear:function(){m={}},key:function(i){var k=Object.keys(m);return i<k.length?k[i]:null},get length(){return Object.keys(m).length}}}["localStorage","sessionStorage"].forEach(function(n){var s=null;try{s=window[n]}catch(e){}if(s)return;try{Object.defineProperty(window,n,{configurable:true,value:mem()});document.documentElement.setAttribute("data-wt-storage","blocked")}catch(e){}})})()</script>`;

/** Runs before the first paint. Kept to ES5 and one try per storage read: it runs on every browser before any polyfill. */
export const THEME_SCRIPT = `<script>(function(){var d=document.documentElement,t,c;try{var s=JSON.parse(localStorage.getItem("settings")||"null");c=s&&s.config;t=c&&c.theme}catch(e){}if(typeof t!=="string"||!/^[a-z0-9-]+$/.test(t)){t="dark";try{if(!matchMedia("(prefers-color-scheme: dark)").matches)t="light"}catch(e){}}d.setAttribute("data-theme",t);d.setAttribute("data-theme-style",/^(light|pastel|nord)$/.test(t)?"light":"dark");if(c&&c.useClassicUi===true)d.setAttribute("data-wt-boot","classic")})()</script>`;

/** After this long without the app, the skeleton says so and offers a reload (CSS only: it shows with scripts blocked
 *  too). A slow phone's first visit takes 5 to 15 s; past 20 s something is wrong (a chunk that never came). */
export const SLOW_SECONDS = 20;
/** What is left of SLOW_SECONDS `sinceStartMs` after the page began, as a CSS time. index.html's copy of the line
 *  counts from the page's start; BootHold's copy is drawn at Vue's mount and would start its own 20 s there (the line
 *  at 35 s on a phone that took 15 s to get the scripts), so it is given what the first copy had left. */
export const slowDelay = (sinceStartMs: number): string => `${Math.max(0, SLOW_SECONDS - Math.max(0, sinceStartMs) / 1000).toFixed(2)}s`;
export const SLOW_TEXT = "This is taking longer than it should. Check your connection, then";

// Sizes are the real chrome's (src/components/navigation): NavPhoneHeader h-14, NavBottomBar 1px border + pt-1.5 +
// 3.5rem items + 0.5rem and the safe area below, NavRail w-16. In rem, so 130 % text matches as well.
const CSS = `
#wt-boot{min-height:100vh;color:oklch(var(--bc))}
#wt-boot .wtb-bar{position:fixed;left:0;right:0;z-index:40;display:flex;align-items:center;background:oklch(var(--b3));border:0 solid oklch(var(--bc)/.1)}
#wt-boot .wtb-head{top:0;height:3.5rem;gap:.75rem;padding:0 1rem;border-bottom-width:1px}
#wt-boot .wtb-foot{bottom:0;display:grid;grid-template-columns:repeat(5,1fr);padding:.375rem .25rem calc(.5rem + env(safe-area-inset-bottom,0px));border-top-width:1px}
#wt-boot .wtb-slot{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.45rem;min-height:3.5rem}
#wt-boot .wtb-rail{display:none;position:fixed;top:0;bottom:0;left:0;z-index:40;width:4rem;flex-direction:column;align-items:center;gap:1.75rem;padding:1rem 0;background:oklch(var(--b3));border-right:1px solid oklch(var(--bc)/.1)}
#wt-boot .wtb-logo{width:2rem;height:2rem;border-radius:999px;flex:none}
#wt-boot .wtb-pill{width:2rem;height:1.5rem;border-radius:.5rem}
#wt-boot .wtb-label{width:3rem;height:.5rem;border-radius:.25rem}
#wt-boot .wtb-logo,#wt-boot .wtb-pill,#wt-boot .wtb-label,#wt-boot .wtb-line{background:oklch(var(--bc)/.12)}
#wt-boot .wtb-page{max-width:88rem;margin:0 auto;padding:4.75rem 1rem 6rem}
#wt-boot .wtb-line{height:1rem;border-radius:.375rem;margin:0 0 1rem}
#wt-boot .wtb-title{height:1.75rem;width:12rem;margin-bottom:1.5rem}
#wt-boot .wtb-card{height:9rem;border-radius:1rem;margin-bottom:1rem;background:oklch(var(--bc)/.06)}
#wt-boot .wtb-sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
html[data-theme="black"] #wt-boot .wtb-bar,html[data-theme="black"] #wt-boot .wtb-rail{background:oklch(var(--b1))}
@media (min-width:1024px){#wt-boot .wtb-bar{display:none}#wt-boot .wtb-rail{display:flex}#wt-boot .wtb-page{margin-left:4rem;padding:1.5rem 1.5rem 2rem}}
html[data-wt-boot="classic"] #wt-boot>*:not(.wtb-slow){display:none}
.wt-boot-hold{position:fixed;inset:0;z-index:45;overflow:hidden;background:oklch(var(--b1))}
html:not([data-wt-boot="classic"]){--nav-h:3.5rem}
@media (min-width:1024px){html:not([data-wt-boot="classic"]){--nav-h:0px;--nav-rail-w:4rem}}
#wt-boot .wtb-slow{position:fixed;z-index:41;top:4.75rem;left:1rem;right:1rem;max-width:28rem;margin:0 auto;padding:1rem;border-radius:1rem;font-size:1rem;line-height:1.5;color:oklch(var(--bc));background:oklch(var(--b2));border:1px solid oklch(var(--bc)/.2);visibility:hidden;animation:wtb-slow 0s var(--wtb-slow-at,${SLOW_SECONDS}s) forwards}
#wt-boot .wtb-slow a{color:inherit;font-weight:600;text-decoration:underline;display:inline-block;padding:.5rem 0}
@keyframes wtb-slow{to{visibility:visible}}
@media (min-width:1024px){#wt-boot .wtb-slow{left:5rem;top:1.5rem}}
`.trim().replace(/\n/g, "");

const slot = '<span class="wtb-slot"><span class="wtb-pill"></span><span class="wtb-label"></span></span>';

/** What the page shows until the app has mounted. Decorative, but for one line a screen reader can read. */
export const SKELETON =
  `<div id="wt-boot" data-wt-boot>` +
  `<span class="wtb-sr" role="status">Loading Wuthering Tools+…</span>` +
  `<div class="wtb-bar wtb-head" aria-hidden="true"><span class="wtb-logo"></span><span class="wtb-line wtb-label" style="width:8rem;margin:0"></span></div>` +
  `<div class="wtb-rail" aria-hidden="true"><span class="wtb-logo"></span>${slot.repeat(5)}</div>` +
  `<div class="wtb-page" aria-hidden="true"><div class="wtb-line wtb-title"></div><div class="wtb-line" style="width:min(36rem,90%)"></div><div class="wtb-line" style="width:min(28rem,70%);margin-bottom:1.5rem"></div><div class="wtb-card"></div><div class="wtb-card"></div></div>` +
  `<div class="wtb-bar wtb-foot" aria-hidden="true">${slot.repeat(5)}</div>` +
  `<p class="wtb-slow" data-wt-boot-slow>${SLOW_TEXT} <a href="">reload the page</a>.</p>` +
  `</div>`;

/** index.html with the theme script at the top of <head> and the skeleton inside the app's div. Throws on an index.html
 *  without an empty <div id="wt-app">: a build that silently lost its shell would look fine on a fast desk. */
export function withAppShell(html: string): string {
  if (html.includes("data-wt-boot")) return html;
  if (!html.includes(APP_DIV)) throw new Error('app shell: index.html has no empty <div id="wt-app"></div> to fill');
  // after <meta charset>: the charset must stay inside the first 1024 bytes
  const head = /<meta charset=[^>]*>/i.exec(html) ?? /<head[^>]*>/i.exec(html);
  if (!head) throw new Error("app shell: index.html has no <head>");
  const at = head.index + head[0].length;
  return (
    html.slice(0, at) + `\n    ${STORAGE_SCRIPT}\n    ${THEME_SCRIPT}\n    <style>${CSS}</style>` + html.slice(at)
  ).replace(APP_DIV, `<div id="wt-app">${SKELETON}</div>`);
}
