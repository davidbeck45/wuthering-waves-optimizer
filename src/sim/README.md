# src/sim — Riley31415/wuwa_calc inside Wuthering Tools+

`/rankings` hosts Riley's team comparison table and rotation detail pages (his GitHub Pages site)
inside this app's layout. His code is **not copied**: it is the git submodule `vendor/wuwa_calc`,
imported through the Vite alias `@skittle/*` and compiled by Vite straight from his TypeScript.

| Piece | Role |
|---|---|
| `vendor/wuwa_calc` | the submodule (pinned commit); `git -C vendor/wuwa_calc pull` to update, then `node scripts/skittle-sync.mjs` |
| `skittle-modules.d.ts` | `declare module "@skittle/*"` — vue-tsc never type-checks his sources (his tsconfig differs) |
| `skittle.css` | GENERATED: his `resources/index.css` with every selector scoped under `.skittle-root` (`.pop`, `.ctxmenu`, `.barpop`, `.pickbox`, `body.coldrag` stay global because he appends those to `document.body`) |
| `rankings/controller.ts` | port of his `src/page/index.ts` (`src/index.ts` before Oct 2026): builds the DOM his page modules cache at import time (`#app`, `#topbar`, `#backLink`, `#loading`) inside a persistent `.skittle-root`, imports his modules lazily, runs his solve/run passes, routes detail views through vue-router |
| `rankings/solver.worker.ts` | worker entry: importing his `solve/solver.ts` registers `onmessage` |
| `public/dist/solves/*.json` | GENERATED: his precomputed solves; his page fetches `./dist/solves/…` relative to `/rankings` (`tests/solves/` before his d5a147e); `.gitignore` un-ignores `public/dist/` against Vite's bare `dist` |
| `public/sim/loading.gif` | GENERATED: the overlay sticker |
| `skittle-theme.css` | hand-written theme bridge (phase B2): re-derives his `--bg/--surface/--ink/--accent…` variables from DaisyUI's tokens (`oklch(var(--b1))` etc.) on `.skittle-root`, `.pop` and `.ctxmenu`, sets the app font, and darkens kit colours / hard-coded whites on `[data-theme-style="light"]` — so the page follows every app theme |
| `src/pages/RankingsView.vue` | the page: `<Nav>` + host div + credit line; a fixed-height column (`100dvh` on phones) that Riley's `#app` scrolls inside |

Things learned the hard way:
- Vue's root is `#wt-app` (index.html / main.ts) so that `#app` is free for his container.
- His `loadSolves()` probes `/__livereload`; any SPA host answers 200 with index.html, which would skip the
  shipped solves and re-solve 625 teams in the browser. The controller answers that one fetch with a 404.
- His `paint()` awaits two `requestAnimationFrame`s; rAF never fires in a background tab or headless
  Electron, so the port races it against an 80 ms timeout.
- His `body`/`html` rules become `.skittle-root { height: 100vh }` after scoping — the page's `!important`
  overrides size it to the host instead.
- The `#app` → `#wt-app` rename silently dropped upstream's `#app { width: 100% }` (style.css): `body` is a flex
  row, so the Vue root shrank to its content — the rankings page used to claim `100vw` to compensate, and on a
  phone `/settings` and `/my-rankings` grew past the viewport. `style.css` now names `#wt-app` too; nothing
  under it should size itself to the viewport.
- Visual checks: `node ~/Projects/wuwa-tools/scripts/shot.mjs http://localhost:5173/rankings --theme light --out x.png`
  (headless-Chromium DevTools screenshot; Cypress's `cy.screenshot()` hangs in this sandbox unless Electron runs with
  `ELECTRON_EXTRA_LAUNCH_ARGS=--ozone-platform=headless` — see "E2E gates" at the end).
- Cypress smoke spec: `cypress/e2e/rankings.cy.ts` (CI shard `plus` = every root-level `cypress/e2e/*.cy.ts`).
  CI must check out submodules (`.github/workflows/e2e.yml`): without `vendor/wuwa_calc` the lazy `/rankings`
  chunk fails to resolve `@skittle/*`, the page (and its Nav) never mounts, and the spec times out.
- Updating Riley: `~/Projects/wuwa-tools/scripts/sync-skittle.sh [--push]`. Sept 2026 (his "huge update" / "substat
  updates"): `index.css` and `loading.gif` moved to his repo root (`skittle-sync.mjs` looks there first), `teamWanted(key,
  members)` takes the team key, his error page is gone (errors go into the overlay's `.loading-error` box — the controller's
  `showBootError`), and a first-visit `tutorial.ts` exists that the port deliberately never shows. His substat pieces are now
  ER-tiered `ErSpread`s (`Loadout.spread(highSubs, erRolls, mySubs)`); the fork's `plus` keeps `mySubstat` as a fixed third
  piece the ER climb skips (`teamrun.ts` guard), rebased on top.
- Oct 2026 (his `ux` branch merged, ff9ab64 "big moves", 9dbffa1): `solver.ts` / `teamrun.ts` / `precompute.ts` moved to
  `src/solve/`, `display.ts` and `index.ts` to `src/page/`, `teams.ts` to `src/resonators/` — the controller's lazy imports,
  the worker and `syncTeamsHeadless.ts` follow. New in his controller and ported here: the detail page's pick menus
  (`page/pickmenu.ts` — `onSwitch` / `onSolve` hooks; the controller's `switchTo` re-opens the new row through vue-router,
  not his `reopenDetail()`'s raw `pushState`), a `tableStale` flag, and team codes (`#team=<code>`, `page/teamcode.ts`):
  read the team with `hashTeam()`, never `hashParams().get("team")`; a code leaving gear to the solver is read back after
  `solveQuiet`. A team code has no place for a "My build" spread, so such a row keeps its plain key (fork `teamTag`).
  Echo pieces became real echoes (`shared/echoes.ts`): a substat spread is a `Spread` of rolls dealt over five echoes, so
  the fork's `customSubstats` builds one with his `rolledPiece`; `comboOf` caches combos per pick id, which carries the
  My-build bit, and `setMySubstat` drops a loadout's cache. Two more elements he appends to `<body>` — the damage chart's
  `.barpop` and the pick menu's `.pickbox` outline — are global in `skittle-sync.mjs` and themed in `skittle-theme.css`.

Credit: engine, kits, rotations and solves by Riley31415 (wuwa_calc, ISC).

## Phones (2026-09-15)

Upstream's layout is already responsive (768 px breakpoint, hamburger sub-navs); the plus additions are what
broke on a phone. Rules and pieces:

| Piece | Role |
|---|---|
| `src/style.css` `#app, #wt-app { width: 100% }` | the root-width fix above — the one change that touched every page |
| `Nav.vue` below `sm` (640 px) | five icon links + hamburger + theme + `…` never fit DaisyUI's 50 %/50 % navbar halves: `navbar-start` becomes `flex-1`, `navbar-end` content-sized, icons 40 px with a 4 px gap, the `…` summary `px-2`. Fits 360 px with a desktop scrollbar (Cypress) — the gate in `phoneLayout.cy.ts` measures the Rankings icon against the theme button |
| `phone-tables.css` (`table--cards`) | a DaisyUI `table` that reflows into flex cards below 768 px: `thead` hidden, each `tr` a wrapping flex card, `td[data-label]` captions itself; the component picks the card order with `.cell--*` classes. Used by `MyRankingsView.vue` (rank · name · damage on the first line, weapon / rotation / bar / deltas / buttons below; the what-if row stays a full-width panel) and `PhoneEchoBatchParser.vue` (screenshot + cost first, the echo / set / main / substat selects below). Same markup as the desktop table, so the E2E hooks and colspan rows are unchanged |
| `Settings.vue` / `SettingsView.vue` (upstream files, two-line diffs) | the classic tab strip wraps below `sm`, page padding 1 rem — upstream's own page grows to 545 px on a phone once the root is 100 % (PR candidate, parked) |
| `RankingsView.vue` | `100dvh` height so the credit line and the bottom of Riley's table clear Android's URL bar; below 768 px the credit line is hidden and lives in the bar's ⋯ menu and "How to read" (2026-10-31). Riley's aside is a sheet docked under its header, opened from the bar's Search button (2026-10-31, below) |
| `index.html` + `public/manifest.webmanifest` + `public/icons/` | `theme-color`, standalone manifest and 192/512/apple-touch icons (rendered from `icons/icon.svg` with `rsvg-convert`) so the site installs to an Android/iOS home screen; `viewport-fit=cover` |
| **`src/sim/phone.css`** (global, imported in `main.ts`; second pass, 2026-09-15 from David's phone screenshots) | phone-only overrides keyed by upstream's own class names, so Ryan's `.vue` files stay untouched: the `.calculator__damages` / `.calculator-optimizer__damages` attack tables become two-line cards (name, then Normal · Average · Crit with `::before` captions from `nth-child`); the classic echo cards (`CalculatorEcho.vue`, `CalculatorEchoCard.vue`) reflow below `lg` into picture-beside-name + full-width stat table + one row of actions (CSS grid over `display: contents`, no markup change); DaisyUI `.collapse` tracks `minmax(0, 1fr)` so long titles wrap; `AppRichSelect` min-width capped at its container (upstream's own 480 px override never applied — the component sets the variable on itself); the pick-one browsers (characters / weapons / main echoes) two per row; modals as full-width bottom sheets; optimizer results stacked (stat tables) with loadout tiles two per row; team list / editor rows wrap; v3 strips wrap; the navbar pinned to 80 px (the old `.contain.mt-20` px fix went with Ryan's #668: AppLayout offsets by the measured `--nav-h`) |

**The budget is 360–412 px at a 130 % font size.** David's S26 Ultra renders type ~30 % larger (Samsung's font-size
setting); the four screenshots he sent (optimizer result stats, a rotation damage table, the character browser, an
inventory echo card) all fit at 100 % and broke at 130 %. `shot.mjs --font-scale 1.3` emulates it (`html { font-size:
130% }`, which is what Android's text scaling does to rem-based layout); a rule that only holds at 100 % is not done.

Gates: `cypress/e2e/phoneLayout.cy.ts` at 360 × 800 — every route inside the viewport width, the nav clear of the
utility menu, the two card tables reflowed (and back to tables at 1440), the calculator's damage tables and echo cards
reflowed with the character browser at two per row, real OCR review inside the importer; `themes.cy.ts` for the
Gruvbox dark theme (`tailwind.config.js` `gruvbox`, listed in `useTheme.ts`; morhetz's medium palette — orange / blue
/ aqua as primary / secondary / accent, bg0 page, bg0_s / bg1 cards and nav).
**v3 is the default UI since Ryan #602 (2026-10-10, ADR 0038; classic is an opt-in).** `cypress/support/e2e.ts` seeds
classic for every spec without its own settings, so all the plus specs above run classic, and `cy.importCharacterData`
only works there (it clicks the classic Settings import). The v3 gate is `phoneLayout.cy.ts`'s own v3 test: it seeds
the fixture and `useClassicUi: false` through `onBeforeLoad`, 130 % text, a wuwa_calc-length rotation name as the live
result bar's headline, at 412 × 915 (at 360 px the nav fits a real phone by 0.2 px, less than Electron's scrollbar).
`phone.css` § 12–13 came from that pass: `/updates` padding, bare URLs and the search row (both UIs), and the v3 bar's
`whitespace-nowrap` headline, which had grown the calculator page to 592 px.
`phone.css` § 14 came with Ryan #681/#682 (2026-10-31 sync; his rotation charts, behind the Labs "frame timing" flag):
RotationShareBars' % labels hide when their segment is narrower than the label (a cut-off "14%" read as "1"), and
the team lanes chart's turns-on-field table becomes two-line cards (it was 463 px wide in a 329 px scroller).
`phone.css` § 15 (2026-10-31, WaveScan "add only new echoes" and build history both hit it): DaisyUI's toast is
`nowrap` and pinned right, so a sentence-long toast ran off the left edge of a phone at 130 %; below 768 px it now
spans the screen less a margin and wraps; see that section below.
`phone.css` § 16–21 came from the 2026-10-31 shell audit (the Ask button and plus bars, Settings › Backup & Restore,
the tuning planner, the What's new pictures, the v3 calculator header, Wavescan loadout cards, light-theme Forte icons;
"Shell refinements" below).
`phone.css` § 22–23 came from the 2026-10-31 fight-pages audit (compact rotation action cards, tap targets on /endgame,
/rotation and /energy; "Fight pages, refined" below), with its edits to § 2, § 8, § 9 and § 13.
`phone.css` § 24 came from the 2026-10-31 account and rankings audit: the plus pages' own H1 hides under the v3 phone
header, which already names the page ("Account and rankings refinements" below).
`phone.css` § 25–27 came with the 2026-10-31 echoes pass (section "Echoes pages on a phone" below): the v3 inventory
tile and its sticky pager, the calculator's Set Bonuses header and rating guide, and the importer sheet's sticky ✕.
`phone.css` § 28 came with Ryan #686 (2026-11-02 sync; the v3 build vs buffs split, ADR 0051): a stat row in the
Full breakdown sheet opens the split detail in HomeView's drawer, which the sheet (fixed, z-50, later in the page)
covered on a phone; the open drawer now sits at z-51 and the Ask button steps aside while it is open. The command
sheet's chips get a one-line legend for the two-tone bar (no hover on a phone) and wrap their captions; the sheet's
three tabs take half DaisyUI's padding so "Rotations" fits 360 px; and in light themes the detail's accent text
(1.6–1.8 : 1 on white) is mixed toward black.
`phone.css` § 29 came with Cost to max (track "materials"): the drawer's From saved levels / From level 1 switch
and its "Where it goes" rows are 40 px tap targets at 130 % text.
`phone.css` § 30–31 came from the 2026-11-02 core audit ("Core pages, refined" at the end): the calculator's sections
shrink to the screen below lg (a long wuwa_calc rotation name made the optimizer 1,988 px wide, clipped, not scrolling),
no tuck / untuck loop at a section's end, Ask steps aside for Ryan's phone menus, the importer opens on the phone
screenshots, and the Teams editor's stat icons show on light themes.
`phone.css` § 32 came with "One team, one number" (track "fix-numbers", at the end): synced team names now start
with who is in it, and from 768 px up the Teams cards and leaderboard tiles get § 8's two-line clamp so the tier shows.
`phone.css` § 33 came with "Contrast, focus and keyboard" (track "fix-a11y-themes", at the end): 40 px tap targets
(`max(40px, 2rem)`) below 768 px on plus pages and in the plus shell's own surfaces.
`phone.css` § 34 came with the 2026-11-02 desktop audit (track "fix-desktop", section "Desktop and tablet" at the end),
with its edits to § 16 (the calculator's own scroller from 769 px), § 19 (the caption on every width) and § 24 (more
H1s under the phone header): a page can no longer widen Ryan's shell, and the docked assistant narrows the page column.
`phone.css` § 35 came from the batch's final gate (2026-11-03): Build my team's "Pick a team" rows let the team's
name take two lines on a phone ("Xuanling · Suisui + Chisa" instead of "Xuanling · Sui…" at 360 px).
Visual checks: `shot.mjs … --width 384 --height 854 --mobile` (touch + DPR 3), `--files "<selector>=a.jpg,b.jpg"`
for the importer, `--eval-file` with an overflow probe (the session scratchpad has one: innermost visible elements
whose right edge passes `clientWidth`).

Known, left alone: the inventory at 250 echoes is still one column of cards on a phone, but readable and pageable from
anywhere since 2026-10-31 (§ 25 and `inventoryPager.ts`; Ryan's Density › Compact setting gives a two-column tile
grid); the rotation log on Riley's detail page still scrolls sideways (Member / Action stay stuck). Fixed 2026-10-31:
the account bar is two rows of 40 px controls, and the detail's Equipment table shows one member at a time (the
section "Account and rankings refinements" at the end).


## Stock presets from wuwa_calc (phase C) — `src/sim/presets/`

| File | Role |
|---|---|
| `index.ts` | loaders: `loadWuwaCalcRotationPresets(key)` (one lazy JSON chunk per character via `import.meta.glob`; appended to the curated list by `CalculatorRotations.vue` for the Rotation presets modal and by `TeamRotationTeamEditor.vue` for the team-slot import dialog — the calculator engine and `getCharByName` never touch them), `loadWuwaCalcTeamPresets()` (lazy `data/teams.json`, joined to the curated list the first time Teams > List Presets opens) |
| `data/rotations/<Key>.json` | GENERATED — `CharacterRotationPreset[]` per character: the top steady-state loops Riley's engine ran for that resonator in each solver state (see below), team-dependent variants included (e.g. Xuanling's 3 vs 5 "Still as Withered Wood" shadows), mapped onto this app's attack keys; identical action lists across states are emitted once |
| `data/teams.json` | GENERATED — `TeamRotationPreset[]`: per solver state, for every main DPS the app knows, the best 3 distinct compositions, the three rotations interleaved in execution order, main DPS in slot 0, enemy = level 100 / 20% RES (Riley's target) |
| `data/manifest.json` | GENERATED — provenance (`wuwaCalcCommit`, `appCommit`, state, timestamp) and counts |
| `data/breakpoints.json` | GENERATED — the **sequence-breakpoints table** (`wuwa-tools/rotation-port/export_breakpoints.mjs`, kept with its prose twin in `wuwa-tools/knowledge/`): per resonator, each of Riley's loadouts with the sequence levels at which its declared loop switches (`Loadout.rotationAt` over the kit's `rotation: { 0: …, 3: … }` map) and what the switch adds/drops, plus the Sequence pieces with his own note on each. `loadSequenceBreakpoints(key)` (keyed by Riley's name, so both Rover forms match) feeds the Rotation presets modal's "Sequence breakpoints" block (`CalculatorRotationsPresetsModal.vue`, `describeBreakpoints()`). Each switch carries a `kind`: `loop` (different casts), `order` (same casts reordered) or `chain` (only an opener / first-visit / start-of-combat chain differs — Aemeath S1, Xuanling S1, Hiyuki S2, Phrolova S2); two identical Rotation objects (Jiyan's S6) are no breakpoint. 12 of 47 resonators have one, 8 of them a real loop change (2026-09-15). The import/sync hint `nextLoopChange` fires only for a real loop change |
| `wuwaCalcPresets.test.ts` | gate: every generated action resolves on its character through `resolveRotationActionToAttackData`, names unique and disjoint from the curated presets, every team a complete 3-slot team, no preset (name, teammates or description) names a resonator the app has no character for (`manifest.notInApp`) |

Generator: `~/Projects/wuwa-tools/rotation-port/emit_app_presets.py --states s6r5,s6r5mdps,s6r1mdps` (after
`export_rotations.mjs <state>` → `dump_app_tables.ts` → `map_rotations.py --state <state>` per state, see that README).
**Negative-status ticks are actions (2026-09-14):** a tick Riley's engine fires ("Aero Erosion - 9 Stacks", "Fusion Burst -
10 Stacks", "Glacio Chafe - 13 Stacks", Electro Flare, Spectro Frazzle) becomes the app's own per-tick negative-status
action (`type: "negativeStatus"`, key `ElementalEffect<Status>`, `negativeStatusStacks` = the tick's count, capped at the
stack tables' 13 / Aero Erosion 12; an Electro Flare tick also carries the Electro Rage held) — Hiyuki's converted ticks
use her own `ElementalEffectGlacioBite` forte row. Every team preset's `enemyConfig` carries the **enemy settings the run
held**: each tick status at its ceiling in the loop, Electro Rage, and Havoc Bane / Tune Strain at the count in force on
most damage casts (`enemyConfigOf` here, `enemy_config_of` in the Python mapper; 76 of 130 team presets set one).
Solver states shipped: **S6R5** (everyone S6, R5 signatures), **S6R5 DPS · S0R1 team** and **S6R1 DPS · S0R1 team**
(only the main DPS S6, everyone else S0 with R1 weapons — the realistic case when supports aren't S6/R5); names
carry the state tag, and each character preset's name states that character's own sequence and weapon. Never hand-edit `data/`. Casts the app has no action for are listed in each
preset's description as "Not ported"; none since 2026-09-12 (wuwa-tools 6c1910d mapped the last ones: the cast Riley
types "Forte Echo - Oblivion" is Lucilla's own forte, `OblivionDMG`; "Echo - Core of Collapse" is
`ReminiscenceThrenodianLeviathan`'s `CoreofCollapseDMG`; "Echo - Hecate" / "Nightmare: Hecate" are the app's
`Hecate` / `NightmareHecate`; Cantarella's "Beneath the Sea" is an override; re-checked 2026-11-02: `unmatched` 0 in
all three states). Kit multipliers Riley folds into his motion values (Hiyuki, Cantarella, Brant,
Galbrena, …) are mapped by ratio — the app applies them through the kit's buffs, so keep those enabled.
**Only loops the app can play (2026-11-02).** Riley's engine has kits the app has no character for (Lily since his
7bcbb24). He runs one loop (the same casts) in several teams, and the mapper names it after the best; 31 of the mapped
loops were named after a team with Lily, and 8 of them shipped ("Galbrena … · Lily + Qiuyuan", "Hsin … · Lily +
Suoming", …), so the Rotation presets modal offered teams nobody can field here and the rankings had to skip them by
name. The generator now decides from the app's own character list (`out/app_attacks.json`, dumped from Ryan's
`characters.ts`; no list of names): a loop whose named team has a missing member is **renamed after the best of its own
teams the app can field** (name, team sentence, rotation time and `duration` are that team's, Riley's numbers; the
actions are the loop's own), and a loop no such team plays is **left out**. Of the 8: Galbrena's S6R5 loop and Sigrika's two
are renamed (Galbrena "Lily + Qiuyuan" → "Lupa + Qiuyuan"; Sigrika "Lily + Qiuyuan" → "Shorekeeper + Qiuyuan" and
"Lily + Lucilla" → "Mornye + Lucilla", a loop with the same actions and a stronger team: the renamed loop is ranked by
its new team before the dedupe); Hiyuki's, Hsin's, Mortefi's, Rebecca's and Zhezhi's are gone: 153 → 148 character presets;
the 149 team presets never had a missing member. `manifest.json` records `notInApp`, `renamedForApp` and
`skippedNotInApp` (0 since the rule below). Rankings: a renamed loop is scored again, so Galbrena's best can be her wuwa_calc loop again (the
same actions it had before 10-31's name filter moved her to the curated one), `RANKING_CACHE_VERSION` 3; `namesTeammateOutsideApp`
stays as the guard for data made by an older generator. When Ryan registers Lily, her loops come back on the next
regeneration with no code change.
**Three playable loops per state (2026-11-04).** The rule above ran after the mapper's cut to the top 3, so a state whose
top 3 held a loop only Lily plays ended with 2. Hiyuki's S6R1 state lost its only loop on a 4-cost ATK% build that way, and
/echo-plan stopped locking "Wishes of Quiet Snowfall, 4-cost ATK%", because `wants.ts` reads every stock loop's loadout.
`map_rotations.playable_loops` now ranks each resonator's loops by the best team the app can field and drops the rest
**before** the cut, so every state keeps 3 (Changli and Zani have one loop each in Riley's table). 148 → 151:
Hiyuki "Shorekeeper + Lucilla · S6R1 DPS · S0R1 team" (43311 ATK), Rebecca "Shorekeeper + Jinhsi · S6R5 DPS · S0R1 team",
Zhezhi "Mornye + Jinhsi · S6R5 DPS · S0R1 team". Hsin's "Suisui + Suoming" loop reads S6R5 instead of S6R1: the same
actions, now first met in the S6R5 state, so the cross-state dedupe keeps that copy. No other preset changed. The count
stays near 151 and not 3 × 3 × 49 because the dedupe still drops a loop whose actions an earlier one has, and a dropped
copy is not backfilled. On David's 2026-09-16 export `rank` moves one row: Zhezhi evaluates 7 rotations, not 6, with the same
best; Hiyuki, Hsin and Rebecca have no weapon or no entry there, so they are not ranked. `RANKING_CACHE_VERSION` 5.
**Stock team names (2026-11-04).** The 149 team presets read "wuwa_calc Aemeath S6R5 · Chisa + Denia", on Ryan's Teams
page, which prints stored names. They now carry `wuwaCalcTeamName`'s form: "Aemeath · Chisa + Denia · S6R5 (wuwa_calc)", or
"… · S6R5 DPS · S0R1 team (wuwa_calc)". Only `name` and `data.name` moved, not one action. `parsePresetName` gives both forms
the same title and chips (checked on all 149), `isGeneratedTeamName` knows both, and a team saved under the old name stays as
it is until Sync my teams renames it. Whole account's rows read either form through `PresetNameLabel`, as title and chips, so neither shows the engine's tag there. To find one in List Presets, search a character, not "wuwa_calc Xuanling". A star on an old name
(`favoritePresetNames`, Ryan's store, keyed by name) is left behind: David's export has none.
E2E: `cypress/e2e/wuwaCalcPresets.cy.ts`. Credit: author field `Riley31415 (wuwa_calc)` on every preset.


## Endstate Matrix planner (track F) — pulled out 2026-09-14, rebuilt 2026-12-02

The first `/matrix` (2026-09-12: phase data, roster + ticked extras, Riley's engine scoring every composition in a
worker pool, saved plans) was removed two days later at David's request: the worker pool scored about 2 × 1,130
compositions and was a performance worry. Its code is in the history (`git log --diff-filter=D -- src/sim/matrix`);
saved plans of that version may still sit in a browser under localStorage `wuthering-tools-plus.matrix.*` (nothing
reads them). The page that is there now is another design, on the Riley run seam and his own Vigor packing, with no
pool and one solve per team: **§ Matrix plan**, at the end of this file.

## Phone-screenshot echo import (phase D) — `src/sim/echoScan/`

Batch import of echoes from phone screenshots of the in-game Echo inventory (an echo selected, its detail
panel on the right; one screenshot per echo). Lives in the Inventory › **Import echoes** modal under the PC
parser as "Phone screenshots (batch)"; emits the same `echoes-parsed` event as `CalculatorEchoParser`, so
`CalculatorEchoImporter`'s duplicate review + save flow is reused unchanged.

| File | Role |
|---|---|
| `phoneEchoScan.ts` | pure logic, **geometry first** (2026-09-12): `PHONE_LAYOUTS` (crop boxes + the stat table's geometry measured on a Galaxy S26 Ultra, 3120×1440; same-aspect sizes are scaled), `clusterRows` (the block pass's word boxes → rows: label words left, value column right), `labelKey` (whitespace/punctuation-insensitive stat aliases), `valueCandidates` / `legalValues` / `pickLegal` (a value is accepted only as a legal roll for its label — `subStatsTable`, `statsTable`, the fixed secondary row; "108%" is repaired to 10.8), `scanEcho` (walks the table from the known first-row position: observed rows are re-read from the raw pixels of their own row through a `BoxReader`, a row the block pass dropped is synthesized at its expected position — rows are 60 px apart, +46 after a wrapped label — and read the same way; stops at "Echo Skill"; everything doubtful lands in `flags`), `bestEcho` (drops the "Phantom:" skin prefix, scores every word-prefix of the name strip and the panel's first row, the COST breaks ties) / `bestSet`, `toParsedEcho` (the importer's shape with verbose labels). Twin of `wuwa-tools/echo-import/extract.py`, which reads the 198-shot "Wuwa Echos" album 198/198 |
| `ocr.ts` | tesseract.js worker wrapper: crop → scale → threshold / invert / plain grey / untouched colour → recognise; `recognizeWords` returns word boxes (the block pass), per-call whitelists (digits only for value re-reads) |
| `imageMatch.ts` | promise wrapper over the app's `echoParser.worker` (portrait pixel matching), used only as fallback when the name isn't readable; since 2026-10-31 the worker starts on that first need instead of before every scan, and the set comes from `setGlyph.ts` (see "Set from the icon next to +25" below) |
| `PhoneEchoBatchParser.vue` | the UI: multi-file input, sequential scan with progress, editable results table (echo / set / main / substats), flags per row, "Add N echoes to inventory" |
| `phoneEchoScan.test.ts` + `__fixtures__/s26UltraScanSamples.json` | replay of the word boxes and row re-reads recorded from 75 real screenshots (`wuwa-tools/echo-import/dump_scan_fixture.py`; the Python walk they come from is verified 198/198 by hand-checked records), incl. every shot whose rows had to be synthesized |
| `api/photos-album.ts`, `api/photos-image.ts`, `api/_lib/googlePhotos.ts` (+ `src/server/googlePhotos.test.ts`) | **album import (2026-09-12)**: Vercel functions (served by a Vite middleware in dev, see `vite.config.ts`) that fetch a shared Google Photos album's page and its photos same-origin — the browser cannot read either directly (HTML from another origin; no CORS header on Google's image host). Only `photos.app.goo.gl` / `photos.google.com` links and lh3 `/pw/` ids are accepted. The panel remembers per album (localStorage `wuthering-tools-plus.echoScan.albums`) which photos were added, so a later run fetches and scans only the tail; "Mark all as imported" seeds that for an album whose echoes are already in |
| `cypress/e2e/echoScanAlbum.cy.ts` | the album flow with the API stubbed (real OCR on the fixture photo): load → "1 new" → fetch & scan → add → reload shows "1 already imported · 0 new"; plus the error path |
| `skittle-theme.css` + `controller.ts` — phones (2026-09-12, B2b first cut) | below 768 px Riley's aside (README, standards, team cost, resonator search) becomes a bottom sheet behind a "Filters & options" toolbar button (backdrop / ✕ / Escape close it; the detail page hides the toolbar); desktop unchanged. E2E: `rankings.cy.ts` at 390 × 844. Still his DOM: native Vue table + detail remain the rest of B2b |
| `castMapper.ts` (2026-09-12) | every wuwa_calc cast now maps (was 10 unmatched): casts named after an echo's passive alias to their echo (Core of Collapse → Threnodian Leviathan), a resonator's own cast that wuwa_calc types as an Echo cast falls through to the kit's rows (Lucilla's Forte Echo - Oblivion), an echo with a single damage row matches per-hit without a name resemblance (Hecate = 6 × Crescent Servants — the registry's rank-5 value was corrected to the 45.59 % its own text states), and hand overrides carry kit-folded multipliers into the preset description (Cantarella's Beneath the Sea = Flowing Suffocation × 4.7 from S3; Qingxiao's Heaven's Reckoning × 2.75). Fixture `__fixtures__/wuwaCalcLoops.json` = 43 loops of 16 resonators, regenerated by `wuwa-tools/rotation-port/emit_ts_fixture.py` |
| `cypress/e2e/echoScanBatch.cy.ts` + `cypress/fixtures/echoScan/*.jpg` | real OCR end-to-end on three screenshots — two of one echo plus a Sabercat Prowler whose "8.6%" row block-only OCR used to lose (tesseract language data comes from its CDN, reference portraits from the assets CDN) |

Reading order per screenshot: name (PSM 7) → panel (PSM 6, two passes: binarised ×1.5 and greyscale ×2, rows only
the second pass saw are added and flagged) → Sonata chip (PSM 7, inverted) → if the name is still unknown, the worker
matches the portrait (cost-filtered) → for an echo with more than one set, the set icon next to +25 (`setGlyph.ts`,
among the echo's allowed sets). A Sonata filter is optional since 2026-10-31: with one on, the chip names the set and the
icon cross-checks it.


## Import any rotation from the Rankings page (C4) — `src/sim/rankings/`

Every team the `/rankings` detail page can show — any composition, solver state and pick, including the
compare axes — carries **"Import team into Wuthering Tools+"** in Riley's topbar (next to Back), with a
checkbox to also save each member's steady-state loop to that character's rotations.

| File | Role |
|---|---|
| `castMapper.ts` | TypeScript port of `wuwa-tools/rotation-port/map_rotations.py`: `appRowsOf(getCharByName(...))` / `echoRowsOf(mainEchoesData)` build the app's attack rows with level-10 motion values; `toActions()` maps executed casts through the cascade override → exact MV → aggregate → per-hit → kit ratio → tick → name-only, with `knownRatios()` pooling a kit's folded multipliers; a negative-status tick becomes a `negativeStatus` action at the tick's stack count; Tune Breaks, 0-MV utility casts and cancelled echo forms are skipped and reported. `enemyStacksOf(heldEnemy)` reads the debuff stacks a traced hit ran under and `enemyConfigOf(casts)` the team enemy settings a loop held (both mirrored in Python; the replay fixture checks both) |
| `importFromRankings.ts` | `prepareTeamImport(engine, tracedRun)` — the store-free half: turns a traced run (`runTeam(..., true)`, `hitsOf(line)` casts named through `CAST_NAME` / `NODE_NAME`) into plain data: the last section (the steady-state loop) mapped per member and interleaved in execution order with the main DPS in slot 0, the enemy settings the run held (`enemyConfigOf` over Riley's level 100 / 20 % RES target), each member's own loop, and per member `loopChangesAt` / `nextLoopChange` (`Loadout.rotationAt`). `importTeamFromRankings(mods, rowKey, { characterRotations, replaceTeamId })` is the browser path: resolves the run from the page model, prepares it, writes the stores (the Pinia stores load lazily inside it — a static import would drag lodash into the CLI). `reslotActions` / `toImportedActions` / `toCharacterRotation` are shared with the headless path |
| `syncTeamsHeadless.ts` | **Node-only** (`npm run cli -- sync-teams`): loads the fork's engine from `vendor/wuwa_calc/src` through a `file:` URL (tsx resolves Riley's `.js` imports to `.ts`; vue-tsc never sees his tree), registers the export's Account State, solves every saved wuwa_calc team's composition at `mine`, runs the best row traced and feeds `prepareTeamImport`; `writePreparedTeam` (exported since 2026-11-02, so tests reach it without the engine) writes one prepared import into the copy; returns the new teams (and characters) for `writeSyncedExport` |
| `controller.ts` | `mountImportControls(key)` after every `renderDetail`; `runImport()` → toast with the outcome (`data-test-rankings-import-done` carries the new team id for tests) |
| `castMapper.test.ts` + `__fixtures__/wuwaCalcLoops.json` | the port must reproduce the Python mapper on 33 of Riley's loops (930 casts, 12 resonators incl. ratio-, tick-, per-hit- and override-heavy kits) |

The generated stock presets (`src/sim/presets/`) remain the zero-click path for the best teams; this is the
everything-else path.



**Mapping fix 2026-09-14 (David: "the big attack is counted twice"):** `castMapper.ts` and the Python mapper
matched casts on Riley's *run* motion value (`h.mv`, after MulMv effects such as Aemeath's S3 "Finale multiplier
+100%" or S2 "Duet multiplier +100%"), so an integer multiplier read as extra hits — Finale ×2, the Duets ×2, and
17 characters' stock loops likewise (Camellya's Vining Waltz ×17, Phrolova's Scarlet Coda ×7, Cartethyia's
Liberation ×2 …). `Cast.mv` is now the kit's own `action.mv` (the app applies those multipliers through its own
chains and buffs; `mvRun` keeps the run's value for the record), a kit cast named after a status ("Forte - Seraphic
Duet: Tune Rupture") is no longer dropped as an enemy tick, and Aemeath's Mech chain has overrides for its MV ties.
On David's Mornye · Lynae · Aemeath import the app went 13.66M → 9.85M against Riley's 8.20M (the rest is engine
modelling: static buffs, no status stacks written yet — Phase 2). Regenerate after such a change: the three
`export_rotations.mjs` states → `map_rotations.py` → `emit_app_presets.py` → `emit_ts_fixture.py` (the replay test
compares TS to Python on the same loops, so both mappers move together).

**Audit fixes (2026-09-15, seven agents over the imports on David's export — vault Session Log):** the team paths map
one hit at a time, so a row that stands for N ticks was written once *per tick* (Cantarella's Diffusion ×31, Ciaccona's
Tonic ×30) — `toActions` now takes a shared `TickState` per member and `finishTicks` settles it after the loop.
Aemeath's "Forte - Seraphic Duet: Fusion Burst" (a 0-MV cast: the status at the cap rung × Fusion Trail / Stardust /
S2) was dropped — it is now her `ElementalEffectFusionBurst` at the loop's cap (`fusionBurstCapOf`: 10, or 13 beside
Denia) with the run's multiplier as an action-level `talentModifierMultiply` and her two multiplier buffs switched off
per action (`advancedConfig`), on the status's own tick too. An Electro Flare tick's Rage count is read off the
"Electro Rage - N" tick that follows (`attachRage`; Riley revokes Rage in the hook that fires the Flare). Cascade:
the aggregate rule is name-gated (sim ≥ 0.6), per-hit candidates are ranked (Rebecca's enhanced rows, Buling's two
Talismans), the ratio rule never takes a healing/shield row, and a cast the app splits in two rows (Lioness of Glory
Blast + Crash, Feilian Attack + Whirlwind) presses both (`sum2`); overrides for Jingran's swapped hold MVs and
Danjin's Crimson Erosion typo. Every import also records **`handoffs`** (who each member's Outro hands off to: the
first cast another member *presses* after it, `handoffsOf`) on the team — the team-buff derivation reads it (below).
TS and Python agree on all 1,247 loops of the three states (audit harness), 68 sim tests.

**Sync my teams (Track I phase 2, 2026-09-14):** the bar's **Sync my teams** button re-imports every saved team
whose name marks it as wuwa_calc's (`isGeneratedTeamName`: an import or stock preset "… (wuwa_calc)", the older "wuwa_calc …", or an old stock team
"… (wuwa_calc tNNN)") at the account's own state and updates it **in place** — `syncTeams.ts` (`runSync(deps)`:
`rileyTeamKeysFor` finds every loadout variant of the composition, `deps.solveBest` solves them at `mine` and the
best-scoring one wins, `deps.importInto` re-imports it; `diffActions` reports per slot/attack/main-echo/stack-count
moves and `diffEnemy` the enemy-settings fields that moved; a team is "updated" when either did), `controller.ts`
`syncMyTeams()` (the browser deps: `ensureBestPicks` + `bestPicks` with `filters.cost` switched to `mine` only
while solving and importing, restored after — the table on screen is untouched), `importFromRankings.ts`
`replaceTeamId` (actions re-slotted to the saved team's own slot order, enemy = Riley's target **plus the stacks the
run held**, the name follows the new state only while it still reads as generated; a row the table solved but never
ran is run traced on the spot). The report lists per team the moved actions (a tick as "Aero Erosion @9 0→13"), the
enemy settings that moved, and **which member's next sequence switches their loop** ("Denia S0 → S3"). Teams the
player named are left alone and listed as such. On David's export (2026-09-14 evening): 33 teams → 30 updated,
1 unchanged, 2 left alone; 17 teams got enemy settings, 8 carry a loop-change hint. Since 2026-10-31 it asks first
(a confirm naming the teams it will rewrite) and keeps an Undo for the last sync (`syncUndo.ts`, below).

**Headless:** `npm run cli -- sync-teams [--out file] [--dry-run] [--subs standard|high|mine] [--rotations]`
(`syncTeamsHeadless.ts` + `writeSyncedExport` in `cli/exportFile.ts`) does the same from the terminal in ~3 s and
writes a new export next to the source (`<name>_synced.json`; a plain export is never overwritten, a `_synced` file
syncs over itself through a temp file, so the bare command keeps working once the synced copy is the newest
download; `--rotations` replaces a member loop already saved under the same name instead of appending it again) —
Settings › Import replaces the whole app database with it. `wuwa-tools/rotation-port/sync_teams.mjs` is the front
door: it runs the command and prints, per team, Riley's DPR beside the app's own engine before and after
(`cli -- team` on both files).
## "My build" in the Substat Investment compare — `src/sim/rankings/myBuilds.ts`

Riley's Substats compare offers two spreads per resonator: his default (ChemX32) and High Invest. The
plus site adds a third row, **My build**: the substat rolls on the five echoes that character has
equipped in this app's calculator, run through his engine like any other pick.

| Piece | Role |
|---|---|
| `myBuilds.ts` | pure: `buildRollsOf(characters, inventoryEchoes)` resolves each character's `echoes[slot].echoId` against the inventory (`resolveCharacterEchoes`) and turns the five echoes' substats into `{ kind, value }` rolls in his `Substat` names (Healing Bonus has no counterpart and is skipped); `rollsKey()` tells one build from the next |
| `controller.ts` | `mountRankings(host, router, builds)` / `updateMyBuilds(builds)`: registers every build on the page's loadouts (`setMySubstat` + `customSubstats("My build", rolls)`) and posts `{ type: "mySubstats" }` to every solver worker — the worker is what builds the rows, so it has to know too |
| `solver.worker.ts` | intercepts that message ahead of Riley's `onmessage` |
| `RankingsView.vue` | computes the builds from the character + inventory stores and re-registers on change |
| fork `davidbeck45/wuwa_calc` branch `plus` | the engine side: `Loadout.mySubstat/mySubstatKey`, `customSubstats()`, `setMySubstat()`, a third entry in `buildsOf` when the axis is open, `.uKEY` in combo keys, "My build" labels, and the table grouping / twin / baseline rules for the new pick (`page/table.ts`, `rowFromKey` in `page/model.ts`) |

Only resonators with a build in the app get the row (`#r=Cartethyia&cb=Cartethyia` after an import
shows it; Mornye without one does not). The row keys carry the build's hash, so a changed build gets fresh
solves, and a `#team=` link to a stale one falls back to the table. E2E: `cypress/e2e/rankings.cy.ts`.

## My roster rankings (phase E) — `src/sim/myRankings/`

`/my-rankings` (linked from the credit line on `/rankings`, and back): the app's own damage engine ranks the
characters and teams YOU have set up — real weapon, echoes, chains and buffs — the way Riley's table ranks his
solved picks.

| File | Role |
|---|---|
| `rankRoster.ts` | pure/async `rankRoster(characters, echoes, teams, { investment, onProgress })`: for every character with a weapon (`isSetUp`) it scores every saved rotation, curated preset and wuwa_calc preset with `calcCharacterRotationDamage` on the active build and keeps the best; `investment` re-scores the best rotation with the next sequence node's chains on (first entry of a node when it has variants — an estimate) and with the weapon at R5; teams = your teams with actions + wuwa_calc / curated team presets whose three members are set up, through `calcTeamRotationDamage`. Enemy fixed at level 100 / 20 % RES (`RANKING_ENEMY`, Riley's target) so the numbers sit beside `/rankings` |
| `MyRankingsView.vue` | the page: auto-computes on first visit, two tables, empty state, wuwa_calc ⇄ My roster switch — rebuilt 2026-10-12 (fingerprint cache, progressive rows, child components): see "/my-rankings at pro level" at the end |
| `rankRoster.test.ts` + `__fixtures__/cartethyiaAccount.json` | a real exported account (the Cartethyia optimizer fixture) ranks her own, curated and wuwa_calc rotations on her build; unknown ids and weaponless characters are skipped |
| `cypress/e2e/myRankings.cy.ts` | empty state + links, then an imported account ranked in-page |

Metric: average damage per rotation (DPR). DPS appears only when a rotation carries a duration.

**Both Rover genders are one kit (2026-11-09, hunt round 2 numbers 4).** wuwa_calc has one Rover per element and the
generator files everything under the female key, so a male Rover read 0 wuwa_calc loops and 0 stock teams.
`loadWuwaCalcRotationPresets` now falls back to the kit's file for every reader, and `teamPresetForAccount` (presets)
puts a stock team's Rover under the key the account plays (`accountKeyOf`, rileyNames.ts): `teamCandidatesOf`, the
assistant's `list_team_presets` and Teams › List Presets use it. On the 9-16 export (a male Aero Rover): 1 rotation
tried, "Standard" 101,653 becomes 7 tried, 170,451; no other row or team moves. Gate: `roverForms.test.ts` (each
element, both forms). Not done here: `/rotation`'s picker (`RotationPicker.vue`) still lists stock teams by the
female key.


## Account State and the "My account" tier — `src/sim/account/` + `/rankings` (Track I, 2026-09-14)

The account-first spine: `accountState.ts` derives one snapshot of the player's account from the
stores (or the export file, on the CLI) — per character `owned` (= a weapon equipped, the bar
my-rankings and Riley's loadouts set), `sequence` (the highest enabled `SequenceNode<N>`, never the
toggle count: a node's sub-toggles once printed Aemeath at "S10"), `weapon` + `refinement`, the active
build, plus teams (`fieldable` = every member set up) and totals. `rileyAccountEntries()` turns it
into what the engine takes; `accountKeyOf()` fingerprints it so a changed account never reads a
stale solve; `rankingsMineHash()` writes the `/rankings` link at the account's own state.

**The `mine` Team Cost** lives on the wuwa_calc fork's `plus` branch (`vendor/wuwa_calc`, beside the
"My build" row): `TEAM_COSTS` gained `"mine"`, `setAccountState(entries, key)` registers the account,
and under `mine` the cost rules read it per member — `costGrant` returns the account's sequence and
weapon rank, `weaponOptions` pins the worn weapon where the loadout lists it (`accountWeapon`; no
weapon set or a resonator the account lacks reads as `s0r1`, a worn weapon the loadout never lists
runs the best standard — `weaponApproximated` says so; **a 4-star or Rover form (`Tier.Free`) counts
as owned even when the account never set it up** — Riley runs them S6 on standard/4-star weapons
throughout, so `accountOf()` synthesises S6 / default weapon at R1 for them, and a set-up one runs
the account's weapon; David's Shorekeeper · Sanhua · Camellya was hidden until this rule, Sanhua
not being in his app data), and `costTag()` suffixes row keys and
shipped-solve signatures with the account key. `precompute.ts` never ships it; the page solves it in
its workers (31 fieldable intended teams in well under a minute on David's export; the same solve is
1.3 s in Node, see `wuwa-tools/rotation-port/solve_mine.mjs`). `page/model.ts` adds `ownedOnly`
(hash `own=0` lifts it): under `mine`, `teamWanted()` drops teams with a resonator the account
lacks, so fewer teams are solved and the table reads as "teams I can field". Riley's Team Cost box
lists "My account" only while an account is registered (`hasAccountState()`).

**App side:** `RankingsView.vue` computes the Account State from the stores and hands it to
`mountRankings(host, router, builds, { entries, key })` / `updateAccountState()` (controller.ts),
which register it on the page and post `{ type: "accountState" }` to every solver worker
(`solver.worker.ts`). `RankingsAccountBar.vue` sits above his page: My account / Riley's tiers (hash
`tc=mine`), the "Teams I can field" box (`own=0`), and **saved views** — named copies of the current
hash in `localStorage["wtplus:rankings:views"]`; every control is a `router.replace` on the hash, so
his page re-reads it through `onLocationChange` like a Back button would. `/my-rankings` shows the
account card and links each character and team row to `/rankings#tc=mine&r=…`.

**One substat spread for every row (David's ask, 2026-09-14 evening):** Riley's Substats compare
opens one resonator's rows side by side (ChemX32 / High Invest / My build). The bar's **Substats**
box instead runs *every* row in one spread — `Filters.subs` (`SUBS_MODES`: `standard` / `high` /
`mine`, hash `sb=h|m`, fork `solver.ts` + `page/model.ts`): a shut Substats box's row takes the
mode's spread in `buildsOf()` (High Invest for everyone; the registered "My build" spread where a
character has echoes in the app and ChemX32 where none), `bestKey()` gains a fourth segment and
`filterSignature()` a suffix on the non-default modes so shipped solves still load for the default
and the rows re-run (never re-search: the best picks come from `picksKey`, which the mode leaves
alone — the same rule as his compare rows). The detail page names the spread per member. On David's
export the top team reads 8.20M (ChemX32) → 9.74M (High Invest) → 9.50M (his own echoes).

Gates: `accountState.test.ts`, the "My account tier" and "one substat spread" describes in
`cypress/e2e/rankings.cy.ts`, `npx tsc -p vendor/wuwa_calc --noEmit` for the engine. CLI:
`npm run cli -- state [--pretty|--riley]` (`--riley` also carries the "My build" rolls, so
`wuwa-tools/rotation-port/solve_mine.mjs --subs high|mine` reproduces the page's three spreads).

## Headless CLI — `src/sim/cli/` (`npm run cli -- <command>`)

The app's own engine from a terminal, for agents and for checking numbers across upstream syncs. The
commands hang off the repo's `ww` program (`cli/index.ts`, two-line hook) and read an **export file** as
their database (`--export <file>`, else `$WUWA_EXPORT`, else the newest `~/Downloads/character_data_*.json`);
nothing is ever written back. Output is JSON when piped, a table on a terminal (`--json` / `--pretty` force).

| Command | What it computes |
|---|---|
| `inspect` | data version, roster (sequence, weapon, builds, rotations), echoes, teams |
| `state` | the Account State (`src/sim/account/`): every character's owned / sequence / weapon / refinement / active build, teams with `fieldable`, totals; `--riley` prints it as wuwa_calc's solver takes it (`{ key, entries }`) |
| `calc <character>` | the calculator page for one character: the 17 stat cards, every attack row (normal / average / crit, healing and shield amounts), each saved rotation with its per-action rows; `--no-attacks`, `--no-rotations`; the name matches loosely (`xuanling`) |
| `team [name\|id\|index]` | `calcTeamRotationDamage` for one team or all of them: totals, per-member, DPS when the team has a duration |
| `rank [--investment]` | `rankRoster` — the `/my-rankings` page headless (best rotation per character, teams, next-S / R5 estimates) |
| `anatomy [character] [--rotation name] [--hit name] [--check]` | "Why this number" (§ near the end): a rotation by attack and skill type, one hit as the factors of the formula, what one step of each factor does. `--check` (or no character) opens every hit of every rotation of every set-up character and counts what reconciles |
| `weights <character> [--rotation name] [--team t] [--echoes]` | substat weights (§ below): what one more roll of each substat is worth on the build, scored on the best rotation as `/my-rankings` picks it (or a named one, or a team's rotation with the buffs derived from its real members — the character's share drives the weights, the team total rides along); `--echoes` adds what each equipped echo's substats are worth |
| `sync-teams [-o file] [--dry-run] [--subs mode] [--rotations]` | "Sync my teams" headless (§ C4): every wuwa_calc team re-imported at the account's own state — actions, per-tick negative-status stacks, enemy settings and handoffs from the run — written to a new export (`<source>_synced.json` by default; a plain export is never overwritten), with the per-team report; `--rotations` also saves each member's loop to that character's rotations (replacing one of the same name) |
| `team <one> --json` | also lists `actionRows`: every action's own normal / average / crit damage in execution order (what the audit compared against Riley's per-cast averages) |
| `snapshot [-o file]` | every character's stats + saved rotations and every team, as JSON (stamps the app commit) |
| `trace <team> [--subs mine\|standard\|high] [--full]` | Riley's traced team run at the account (the Riley run seam): members, DPS, seconds, energy needs, and how busy the loop is to play (§ Batch 14, effort). `<team>` is a wuwa_calc key (t404), a saved team or three names; `--full` prints the whole RunLite as JSON |
| `toa [--limit n]` | the `/endgame` clear check: this season's timed Tower of Adversity floors with the best teams' kill times and crests, then a Vigor-legal plan for all 12 stages |
| `matrix [--emergency name] [--exclude names] [--pin A+B+C] [--ban A+B+C] [--max-teams n] [--teams]` | the `/matrix` plan (§ Matrix plan): every team the account can field solved with Matrix Buffs on, packed within Vigor; the same options as the page, `--teams` lists every candidate |
| `buffs [--for name] [--group id] [--from resonator\|weapon\|set\|echo] [--element name] [--mine] [--q text]` | the Buff finder (`/buffs`, § Batch 14) from an export: every team buff by what it raises, `--for` keeps the ones that reach that resonator's damage with the share each reaches, `--mine` the ones the account has |
| `er [--team t] [--all]` | the `/energy` check: each member's ER need in the saved teams beside what their build has, the ER floor per character, crit overcap; `--all` adds every other composition the account can field |
| `build-team <team> [--only name] [--er floors] [--order names] …` | "Build my team" headless: re-gears a team from the export's inventory, no echo used twice, and prints the plan; nothing is written. `--only` re-gears one member while the teammates keep their echoes (/account's "Check my echoes" run). `--any-set`, `--any-main-stat`, `--keep-main-echo`, `--take-from-others`, `--one-order` as on the page |
| `build-account [--teams list] [--weights list] [--budget s] [--list]` | "Whole account" headless: several teams from one inventory, no echo worn twice across them, greedy in priority order and then the improvement pass; nothing is written. `--list` only lists the teams the account can field; `--budget` refuses anything but a number of seconds, 0 or more |
| `tool <name> [input]` | one of the assistant's tools on the export, without Claude (free, no API call): `energy_check`, `team_rotation`, `toa_check`, `echo_lab`, … with its JSON input, printed as Claude would read it |
| `optimizer-bench [--reps n] [--only text]` | the echo optimizer before and after its exact speedups (§ Performance, pass 2): 45 cases on the export (four kinds of character, three formats, set / main-stat filters, ER floors, `Stat:` targets, an empty pool, a pool without its main echo, a 250-echo pool), wall time median of n runs each way, the time split, loadouts scored, and whether the two top fives are the same to the last bit |
| `diff <before> <after> [--tolerance pct]` | every number that moved between two snapshots; exit code 2 when something did |

| File | Role |
|---|---|
| `engine.ts` | pure wrappers over `buildCharacterCalculationContext` + `calcDamages`, `calcCharacterRotationDamage`, `calcTeamRotationDamage`, `rankRoster`; `STAT_ROWS` = the page's stat cards with their Cypress selectors; snapshot + diff |
| `exportFile.ts` | newest-export discovery and the double-encoded export parse (v1 bare payload through v9); `readExport` runs `migrateExport` first — every migration newer than the file's `meta.version` over each store (`applyMigrationTransforms`, as Settings › Import does), since the pages read migrated localStorage (2026-10-31: a v9 file lost Cartethyia's and Rover Aero's renamed buffs, `rank` read 2–3.5 % low); `exportMigrate.test.ts` checks the engine end to end on the public Cartethyia fixture (the enabled Bell-Borne buff counts) |
| `index.ts` | the Commander commands and printers; engine calls run under `quiet()` because `attacks.ts` still has a stray `console.log` in a hot path (`WUWA_CLI_DEBUG=1` routes it to stderr) |
| `parity.test.ts` | **the gate**: replays every Cypress golden fixture (`cypress/e2e/calculator/data/<Name>/data.ts`, 11 characters) through `calcCharacter` and demands the page's exact formatted stats and attack rows — same semantics as the E2E specs (a class shared by several rows passes when any row carries the numbers) |
| `cli.test.ts` | export parsing, newest-file pick, name resolution, snapshot diff |

`src/sim/presets/index.ts` gained a Node fallback for `import.meta.glob` (reads the generated JSON from disk)
so `rank` works under plain tsx. Regression routine: `~/Projects/wuwa-tools/scripts/sync-plus.sh` snapshots
before the upstream merge and diffs after the gates (`snapshots/<sha>.json` in wuwa-tools); moved numbers
withhold `--push`. Not built: `optimize` (the workers expose nothing but `onmessage`) — only if a need appears.


## Substat weights — `src/sim/substats/` (2026-09-15)

"Which substat should I be looking for as I roll echoes, and how much is it worth?" — answered by the
engine on the build as it is: the rotation is scored once, then once more with a single extra roll of
each of the 13 substats, and the relative gain is the weight. Four sizes of "one roll" per substat since
2026-09-18: the expected roll, the median tier, the best tier and one tier step (David: "44 flat ATK is
not a roll the game can give, and what is one tier more of Crit Rate worth?"). `substatWeights.ts` is pure (no Vue, no
stores; the app's own `calcCharacterRotationDamage` path) and reused by the `/my-rankings` **substats**
panel (beside "what if…", scored on the same best rotation, runs on open) and by `ww weights`.

| Piece | What it does |
|---|---|
| `withSubstat(id, characters, echoes, key, value)` | a clone with `value` more of `key` **on an equipped echo**, so the roll goes through `getEchoStats` like a real one (per-action `excludeEchoes`, HP/DEF scalers, the crit cap all behave) — no engine change. Placement: an existing line of the same kind is bumped → a free substat field takes it → an empty slot gets an inline substat-only record → every field held another kind, so a duplicated kind gives up one line and its value moves onto its twin (`placement.moved`; 25 lines over 13 kinds always hold a twin). The store record is never touched: inventory echoes are cloned in the inventory, legacy inline slots on a cloned character record |
| `expectedRoll` / `medianRoll` / `maxRoll` / `tierStep` | the tiers are the app's `subStatsTable`; the expectation weights each tier by how often it lands — Kuro's KR product info as `vendor/wuwa_calc/src/shared/substats.ts` carries it (`[7, 8, 21, 25, 18, 15, 6, 3]` for the percent-shaped stats and flat HP, `[70, 70, 70, 24, 24, 24, 9, 9]` for crit, the flat ATK/DEF pairs); copied here because he does not export them. Crit Rate expects 7.5, Crit DMG 15.1, ATK % 8.8, flat ATK 44. The median is the first tier where the cumulative odds reach one half — always a real tier: crit's third (7.5 / 15.0), the spread's fourth (ATK % 8.6, flat HP 430), the flat pairs' second (ATK 40, DEF 50). The step is `(max − min) / (tiers − 1)`: Crit Rate 0.6, Crit DMG 1.2, flat ATK/DEF 10, the unevenly spaced ATK % table 0.74 |
| `substatWeights(id, characters, echoes, scorer)` | four rolls per substat — expected (`roll`/`gain`), median (`medianRoll`/`medianGain`), best (`maxRoll`/`maxGain`), one tier step (`step`/`stepGain`), each with its `…AvgDamage` — against a pluggable `BuildScorer` (`{ avg, extra? }` — the CLI's team scorer puts the team total in `extra.team`, reported as `extraGain.team` for the expected roll); sorted by the expected gain best first, `weight` = expected gain ÷ the best one, `perPoint` = gain per 1 % / 1 flat point. 4 × 13 + 1 scorings, half a second on a rotation |
| `equippedSubstatWorth(...)` | each equipped echo scored with its five substats blanked (main stat and set kept): `worth` = what they add — the lowest is the echo to re-roll first |
| `substatWeights.test.ts` | on the Cartethyia fixture: every roll moves the combined echo stats by exactly that roll and nothing else (all four placements), inputs untouched, an HP scaler weights crit and HP and not ATK, the four gains ordered step ≤ median ≤ expected ≤ best, sorted; every median is in the table; gates on the page: `myRankings.cy.ts` + `phoneLayout.cy.ts` |

What the numbers mean: a **weight** of 100 is the substat to look for; the **expected roll** column is
what a random line of that kind pays on average, the **median roll** what the middle tier pays (a tier
the game can show, where the expectation of a skewed table need not be), the **best roll** its ceiling,
and **+1 tier** what an existing line gains from rolling one tier higher (the gap between two echoes whose
lines differ by one tier; two decimals on the page, the gains sit an order below a whole roll's). The
panel carries a collapsed "How to read these numbers" list saying the same, with the examples computed
from the tables. Diminishing returns are real, not modelled: Xuanling at 96 % Crit Rate gets the same +2.5 % from a 7.5 and a 10.5 roll (the cap),
so Crit DMG outranks it there while at 76 % Crit Rate leads. Known limits: the engine is static, so
**Energy Regen reads 0** unless a buff scales with it (Brant, Sigrika show it) — keep the ER a rotation
needs; a buff is on for the whole rotation or off (no uptime); healing/shield scalers are scored on damage
only. The panel switches to short labels below 768 px and lays each substat out as a wrapping line (name ·
expected → gain · bar; median, best and +1 tier underneath in small print, prefixed) — the grid's rows and
the `.subs__more` group are `display: contents` wrappers.

## Team-aware buffs and builds — `src/sim/teamContext/`

**Three rules added 2026-09-15 (the audit found every one over-buffing a support):** a provider with Resonance Modes
(Aemeath, Denia, Lucilla, Lynae) brings only the mode they are in — a buff bound to another mode by its `stance` or its
key suffix (`…FusionBurst`, `…TuneStrain2`, `…Shifting`) is skipped; a buff worded for "the incoming Resonator" / "the
next character" (41 of 183 definitions, `INCOMING_RE`) is an Outro handoff and reaches only the character who follows
the provider — read off the team's recorded `handoffs` (a wuwa_calc import writes them; the block order of the actions
stands in for a hand-built team, and a team with no actions keeps the old everyone-gets-it rule); a sequence-node buff
is recognised by "Sequence Node N:" or "SN:" in its name (Suisui's "S2: Clouds Pour…" +50 % Crit DMG leaked at S0).
`slots[].skipped` says which rule dropped what. On David's 31 synced teams the median app/Riley ratio went to 0.96.


Upstream computes each team slot from that character's stored build **including the Team Buffs panel
saved on the Calculator page** — two teammates picked there, which need not be the team's real members
(David's Aemeath panel named Mornye + Lynae; every Aemeath team inherited those buffs). `resolveTeam.ts`
rewrites the members for the team they are actually in, before the engine runs:

| Rule | Detail |
|---|---|
| Build per slot | explicit pin → a saved build whose name mentions both teammates in any order (`"Moonlit (Lupa + Galbrena)"`, `"Moonlit Chisa (Yangyang Suisui)"`: the key, the roster name, or any 4+-letter word of the key; case and punctuation ignored; only when the character has more than one build) → the active build. Pins are baked into the returned `characters`, so pass the returned `buildIds` (all null) to the engine |
| Panel kept | a member whose own panel already names exactly the team's other members keeps it verbatim (the user curated it) |
| Otherwise derived | from what each teammate's build really provides: outro / inherent / skill team buffs; **sequence-node buffs only when that node is on their build** (key match on their `resonanceChains`, else "Sequence Node N" ≤ their node count); the weapon's team buff only if they hold that weapon (matched by the buff's image basename); 5-piece set buffs only with 5 of that set equipped; main-echo buffs only with that main echo; stacks at `realisticMaxStacks` under the chain-adjusted cap; `inputBase` buffs (Shorekeeper's Energy Regen, Crit-Rate-scaled ones) fed from the teammate's **real** `finalStats` instead of a typed guess |
| Teammate with no build | still a teammate: outro / inherent buffs provided, sequence nodes assumed **S6 for a 4-star, S0 for a 5-star**, nothing gear-based, `realisticBaseAttrValue` for stat-scaled buffs |
| Still yours | per-action advanced overrides and the exclude-team-buffs flags apply on top inside the engine; `auto: false` is a strict passthrough of upstream behaviour |

Switch: `autoTeamBuffs.ts` (`localStorage["wtplus:teamBuffs:auto"]`, default on, **off under Cypress** so
upstream's E2E numbers hold) with `AutoTeamBuffsToggle.vue` in the Team Rotations editor header and on
`/my-rankings`. Hooks: `TeamRotations.vue` (list totals + fingerprint), `TeamRotationTeamEditor.vue`
(`recompute()`, the per-slot snapshot the action editor shows), `TeamRotationSummary.vue` (`recompute()`, the team's
Summary page — its totals, slot stats and weapon cards; added 2026-10-31, see "Wiring the pages together"),
`rankRoster.ts` (`autoTeamBuffs` option),
CLI `team` / `rank` / `snapshot` (`--no-auto-buffs`; `team <one>` prints each slot's build and buff source,
plus the buffs a teammate does *not* own yet). Still static: the engine has no uptime — a buff is on for the
whole rotation or off; Riley's engine is the one that plays the timeline. Tests: `resolveTeam.test.ts`
(real Augusta / Iuno / Shorekeeper / Sanhua data).

## Accuracy fixes and write-path tests — track "fixes" (2026-10-12)

Seven small items from the audit, each checked against a second source before any number moved. Snapshot gate on both
exports (`cli snapshot` before / after, `cli diff`): only the four teams with Aemeath moved, all downwards, and only
through the Silent Protection rule below. Re-run on 2026-10-26 after the rebase onto the synced `plus` (Ryan #615–#672,
Riley 7bcbb24): the same team totals moved by the same amounts (nine values on 9-14, three on 9-16), and nothing else.

| Piece | Change |
|---|---|
| `teamContext/resolveTeam.ts` `addOnStatus()` | A mode's add-on tier is a buff key ending in the mode's name plus `Appliers` / `Shifting` (Aemeath's `SilentProtectionTuneRuptureShifting`, `SilentProtectionFusionBurstAppliers`: "increased to 20% for Resonators who inflict Tune Rupture - Shifting / Fusion Burst"). It now goes only to a receiver who is in that status mode themselves. Everyone else gets the base 10%, and `slots[].skipped` says why. Tests: the last `describe` in `resolveTeam.test.ts` |
| `weapons/ownedWeaponCandidate.ts` + one hook in `WorkspaceWeaponPanel.vue` (upstream) | "Recommended for <character>" scores a weapon the character has saved settings for at the saved refinement and level, not R1. The equipped row is not scored at all: it shows a ghost **Baseline** badge, because every delta is measured against it. David's R5 Everbright Polestar used to read −23.4 % against itself |
| `WorkspaceBuildMeta.vue` (upstream, v3 header chip) | Shows the registry display name ("Everbright Polestar R5"), not the key |
| `src/echoes/index.ts` Capitaneus ×2 (upstream data) | The rank-5 MV was `118.00% + 59.50%*4` and is now `118.80% + 59.40%*4`. Three sources agree: the entry's own description, Riley's `ACTION_CAPITANEUS` (`mv: 11880 + 5940 * 4`), and the tier progression (+13.2 / +6.6 per rank). Rank 3 also lost a stray `%%`. The Zani golden fixture (`cypress/e2e/calculator/data/Zani/data.ts`) moved with it: Capitaneus 28055 → 28086 and the optimizer totals 1761718 → 1761746 / 5905278 → 5905371. Those values were generated by the app, so they were regressions of the typo, not in-game measurements |
| `src/calculator/attacks.ts` | Removed the hot-path `console.log` on Glacio Chafe rows |
| `TeamRotationSummaryHeader.vue`, `TeamRotations.vue`, `TeamRotationDamageChart.vue` (upstream) | Team totals, leaderboard cards and the per-character legend under the damage doughnut print `displayDamage(x).toLocaleString()`, as the Summary page and the editor's per-action values already did. The editor header's DPS is now "DPS (avg)", in both its full and its scrolled (stuck) form, the basis the list sorts by (it used to show Normal); since Ryan #681 it reads his `headline` (typed duration, else frame data while the Labs frame-timing flag is on, suffixed " (frame data)") and plus only swaps `.normal` for `.avg` plus the separators. `displayDamage()` itself is unchanged, because the calculator goldens assert raw digits. The damages drawer is also unchanged: its action table is the calculator's `CalculatorDamage` |
| `phone.css` § 9 (verify pass, 2026-10-26) | Two phone overflows on the Team Rotations editor at 412 px / 130 %. The stuck header's "Normal / Average / Crit" run is `shrink-0`, about 520 px wide: it may now wrap. The "Damage by action" strip (upstream, in the editor and in `CalculatorRotation.vue`) gave each bar a 0.5 rem minimum plus a 0.375 rem gap: 40 actions came to about 720 px and stretched the page to 761 px, which pushed the nav's utility menu off screen. On a phone the bars and gaps go down to 2 px, and a longer rotation scrolls inside the strip |
| `rankings/syncWritePath.test.ts`, `cli/exportFile.test.ts` | First tests of the Sync-my-teams write path. `runSync` (stubbed `solveBest` / `importInto`) covers the best variant, the deltas, every status, and one deduplicated solve. `prepareTeamImport` runs on a traced run rebuilt from `__fixtures__/wuwaCalcLoops.json`; its per-member rows equal the Python-verified `expected`, along with the enemy settings, handoffs, rotation time, name, hidden characters and `reslotActions`. `writeSyncedExport` refuses to overwrite its source however the path is spelled, uses `allowSelf` through a temp file that leaves nothing behind, keeps double-encoded stores double-encoded and object stores as objects, and round-trips through `parseExport` |

Things learned:
- **Who inflicts a status is a kit fact, not a rotation fact here.** The task suggested reading inflictors off a wuwa_calc
  team's `negativeStatus` rows. They can't say it: Riley calculates a Fusion Burst tick on whoever is on field
  (`queueOn(team.slot.resonator, …)`), and a Tune Rupture - Shifting is no damage row at all. None of David's Aemeath
  teams has such a row anyway. A status is laid by the kits whose Resonance Mode carries its name: Shifting by Aemeath and
  Lynae in Tune Rupture (`applyRupture()`), Fusion Burst by Aemeath and Denia in Fusion Burst (`applyEnemy(FUSION_BURST)`).
  The app's kit text says the same. So a hand-built team gets exactly Riley's rule, and a team with neither kit keeps the
  base tier.
- Aemeath's mode is still per character, not per team. Her stored stance is Tune Rupture, so in the Denia teams the app
  runs her Rupture Outro and Denia gets the base 10%. Riley's t307 / t311 are `[[SUISUI, CHISA], [DENIA_BURST],
  AEMEATH_BURST]` (vendor/wuwa_calc `src/teams.ts`): Aemeath in Fusion Burst, so he gives Denia 20% and Chisa / Suisui
  10%. Before this fix the app gave all three 20%. Denia's total matched Riley's, but only because she got the wrong tier.
  Now Chisa and Suisui match him and Denia is 10% short. Aemeath's own damage in those two teams is also computed in Tune
  Rupture, which is the larger gap. A per-team mode would close both: an Aemeath build saved in Fusion Burst and pinned to
  the slot already does it by hand, and the wuwa_calc import could pin one.
- The rail's other weapons stay at R1 unless the character has settings saved for them. `characters[id].weapons` is the
  only "owned" signal the app has.
- Moved numbers (auto team buffs; per slot avg, the snapshot's team totals in brackets). Each moved slot lost exactly the
  10% add-on: ×(1+A+0.1)/(1+A+0.2), where A is the slot's other amplification.
  9-14: t307 Chisa / Denia −8.33 % each (team avg 7,318,029 → 7,268,360); t311 Suisui / Denia −6.90 % (8,952,179 →
  8,921,955); Aemeath + Mornye + Lynae: Mornye −4.42 % (13,277,127 → 13,268,722). 9-16 synced: Mornye −6.04 %
  (9,466,750 → 9,458,277). Aemeath and Lynae unchanged in every team: Aemeath never receives her own Outro, and Lynae lays
  Shifting.
- The team **Summary** page (`TeamRotationSummary.vue`, upstream) still calls `calcTeamRotationDamage` on the stored
  team buffs, without `resolveTeamCharacters`. Its totals are not the editor's or the list's: on the 9-16 Aemeath team it
  shows 9,487,580 average against 9,458,278, and none of the Silent Protection fix reaches it. This was already so
  before this track. The fix is a hook like the editor's (`TeamRotationTeamEditor.vue` `recompute()`).
- `syncWritePath.test.ts` reads its expected status names off the fixture rather than listing them. The fixture is
  regenerated whenever Riley's engine moves (cbe1795d added an "Aero Erosion - 8 Stacks" tick to the Cartethyia loop).
  The team description says "team DPS", since Riley's totals are DPS from 7bcbb24 onwards.

## /my-rankings at pro level, the rankings hub and shared names (Track "account" stage 1, 2026-10-12)

The UI audit (2026-10-12) found the most useful plus data in the plainest page: 110 px rows of wrapped wuwa_calc
names, registry keys for weapons ("EverbrightPolestar") and Rover ("RoverAeroFemale"), three stacked text buttons per
row, a paragraph and a text strip before any data on a phone, and a cache that served stale numbers after an echo
edit. This pass rebuilt the page on shared pieces stage 2 (`/account`) reuses.

| Piece | Role |
|---|---|
| `presets/presetName.ts` | `parsePresetName(name, { owned })` — one reader for every name the generators write (stock presets "Aemeath S6 Everbright Polestar R5 · Mornye + Lynae · S6R5 (wuwa_calc)", imports "Sigrika S6R2 Solsworn Ciphers R2 · Mornye + Lucilla · S6R2 DPS · S1R1/S0R1 team (wuwa_calc)", imported and stock teams "Aemeath · Mornye + Lynae · S6R5 (wuwa_calc)", their older form "wuwa_calc Aemeath S6R5 DPS · S1R1/S6R1 team · Mornye + Lynae", old stock teams "Chisa + Denia + Aemeath · S6R5 (wuwa_calc t307)", "… @ my account (…)") into `{ title, chips, main/mainKey, teammates/teammateKeys, teamLabel, weapon, full }`. Chips: `own` (the rotation's own S/R), `dps` / `team` (only when the tiers differ), `tier`, `mode` ("My account"), `extra` ("Moonlit Clouds 5pc"), `preset` (t307). A name the player typed comes back as its own title, `generated: false`. Riley names map through castMapper's `appKeyOf`; a Rover form resolves to the gender the account holds (`owned`) |
| `presets/presetName.test.ts` | every rotation and team name in `data/` (no crash, short title without state tags, members = the preset's own `characterIds`), the import / sync / old-stock / "@ my account" shapes, the player's own names |
| `display/names.ts` | `characterDisplayName` (the roster label, Rover forms written alike — "Rover Electro (Female)", not the roster's "RoverElectroFemale"), `characterShortName`, `characterMeta` (element, rarity), `isRosterCharacter` (portraits only for keys the pickers offer — stock presets name Lily, a wuwa_calc kit the app has no folder for; until Ryan's #655 Suoming was the case, her folder loaded but her roster entry commented out), `weaponDisplayName` / `weaponMeta` / `weaponIconUrl` (the asset host upstream's pickers inline as `WEAPON_IMAGE_BASE`; there is no exported helper upstream), `ELEMENT_COLORS`, `rarityColor` |
| `display/CharacterAvatar.vue`, `WeaponIcon.vue`, `PresetNameLabel.vue` | the atoms: round portrait with element dot / colour ring (initials for unknown keys), weapon art on a rarity tile, a generated name as title + chips (`hide-main` draws "with A + B" and the teammates' mini portraits; the full stored name is the tooltip) |
| `myRankings/rankingCache.ts` | **the accuracy fix**: `rankingFingerprint()` = cyrb53 over the key-sorted JSON (`stableStringify`) of characters + inventory echoes + teams, plus the two options; the last ranking is kept in module memory and in sessionStorage `wtplus:myRankings:last` keyed by it, so a reload is instant and any edit (one substat digit, same JSON length — what the old length fingerprint missed) re-scores. `RANKING_CACHE_VERSION` invalidates old entries when the shape or scoring changes |
| `myRankings/rankRoster.ts` | `onProgress(done, total, label, finished?)` hands over each finished `CharacterRank` / `TeamRank` (`RankProgressItem`) — the same objects as the final result's; names via `characterDisplayName`; what-if labels name the weapon. Numbers unchanged (CLI `snapshot` diff empty, `rank --investment` identical bar the Rover label) |
| `myRankings/rows.ts` | pure row models: `upgradeOf` (the larger of next-S / R5, the other for a second line, `maxed` at S6 R5), `sortCharacters` / `damageRanks` (the # column stays the damage rank whatever the sort), `dedupeTeams` (same members + same damage to the unit → one row, your own team in front, "+1 identical preset"), `memberShares` (contribution order, the team editor's `utils/chartColors` palette) |
| `myRankings/MyRankingsView.vue` | orchestrator: cache → else score; progressive run into a `shallowRef` of live rows; options persisted in `localStorage["wtplus:myRankings:prefs"]` (upgrade estimates, sort); toggling an option re-reads the cache or re-scores (a toggle mid-run queues one more run) |
| `MyRankingsKpis.vue` · `MyRankingsToolbar.vue` · `MyRankingsInfo.vue` · `MyRankingsEmpty.vue` | KPI tiles from the Account State (set up, S6, echoes equipped, teams fieldable with the `#tc=mine` link, Data: Live / Scoring n / N); the controls inline on desktop, one **Options** bottom sheet on a phone (sort, both switches, the mine link, Recompute); the methodology behind an (i) popover; three CTA cards when nothing is set up (Settings import, Inventory phone-screenshot import, calculator) |
| `MyRankingsCharacters.vue` | ~56 px rows (40 px portrait + element dot, S/R pills gold when maxed, weapon art + name, best rotation as `PresetNameLabel`, damage + bar, Best upgrade or a "maxed" seal), sortable Character / Avg DMG / Best upgrade headers (`aria-sort`), skeleton rows while scoring; a row (or its chevron) opens tabs **What if · Substats · Rotations · Rankings ↗** |
| `MyRankingsWhatIf.vue` · `MyRankingsSubstats.vue` · `MyRankingsRotations.vue` · `panelState.ts` | the tab panels (what-if with quick "S+1 / R5 / S6 R5" buttons; the substat weights panel moved verbatim; every rotation tried with its share of the best); their state lives in a WeakMap per `CharacterRank` object, so closing a row keeps its result and a new ranking starts clean |
| `MyRankingsTeams.vue` | three portraits side by side ringed in their bar colour, title + chips, one bar split by member share on a full-width track, All / Yours / Presets filter, top 10 then "Show all" |
| `nav/PlusNavMenu.vue` + `Nav.vue` (upstream, one hook line + import) | the bar-chart icon is now the **rankings hub**: a menu of `PLUS_PAGES` (`shell/plusPages.ts`, read-only) with icon, title and description; `curPage` marks the page (`MyRankingsView` passes `my-rankings`), the summary keeps `data-test-nav-rankings` and its 40 px basis; a full-width sheet under the bar below `sm`. Since the 2026-10-26 rebase Nav.vue is Ryan's new nav (his focus-driven utility menu, whose "Switch to classic UI" works) with only the `<PlusNavMenu :cur-page>` hook and its import; the hub still fits the pinned 80 px bar and phone.css § 11 (sheet at `top: 80px`, `phoneLayout.cy.ts` nav check). **v3 nav (Ryan #668, 2026-10-29):** the default UI is his side rail (desktop) / header + bottom bar (phones, < 1024 px), so `PlusNavMenu` takes a `variant` — `bar` (classic), `rail` (a "Tools+" rail item, the menu opens beside the rail in two columns) or `header` (the bar-chart icon at the right end of his phone header, the menu a sheet under it; his bottom bar keeps its five columns, which already truncate at 130 % text); one mount line each in `NavRail.vue` / `NavPhoneHeader.vue`, the Ask button sits `--nav-bottom-h` higher, and `navSections.ts pageLabel()` falls back to the `PLUS_PAGES` title for the phone header. Every offset reads `--nav-h` / `--nav-rail-w` / `--nav-bottom-h`, never 80 px; the menu caps at the viewport and scrolls inside |
| `main.ts` (upstream) | the plus `/optimizer` redirect was dropped on the 2026-10-26 rebase: upstream redirects it to `/` itself |

Things learned:
- Vue scoped CSS: `:global(X) .y` compiles to a **global `X` rule** and drops `.y` — `:global([data-theme-style="dark"]) .pill { color }`
  turned every text on the page gold. Prefix with `:root[data-theme-style="dark"] .pill` instead (the scope attribute lands on `.pill`).
- `style.css` paints every `.navbar svg path` black with `!important` on light themes (upstream's filled nav icons); an outline icon
  inside the nav needs a more specific `!important` override (`PlusNavMenu.vue`).
- Phone card rows (`phone-tables.css`): a cell with `flex-basis: 0` lets the next line's cells climb onto the first line. Give the
  first line's growing cell a real basis and the second line's first cell a basis too wide to share the first line
  (`calc(100% - …)`); raise specificity over `.mr-row > td { padding: 0 }` when a phone cell needs padding.
- The old stock team names list Riley's slot order ("Hiyuki + Carlotta + Lucilla"), which does not mark the main DPS — the parser
  gives no `main` for that shape rather than guess.
- shot.mjs `--theme` is overwritten by a seed file's `settings` key: make a light copy of the seed for light shots.
- At 360 px / 130 % every route scrolls to 376 px (hidden subnav / modal backdrops, upstream `/teams` alike) — not this page's.

Gates: `presetName.test.ts`, `rankingCache.test.ts`, `rows.test.ts`, `display/names.test.ts`, `rankRoster.test.ts` (progressive
hand-over, Rover label); `cypress/e2e/myRankings.cy.ts` (empty CTAs + hub, tabs, reload served from the cache, a substat
edit re-scores), `phoneLayout.cy.ts` (rows open before their tabs), `rankings.cy.ts` (the hub replaces the direct link),
`themes.cy.ts`.

## "My account" — the account dashboard, `/account` (Track "account" stage 2, 2026-10-26)

The plus landing page (first entry of the nav hub, `shell/plusPages.ts`): an Akasha / Enka-style profile of the account
in this browser, built from the pieces stage 1 made shared (presetName, the display atoms, the ranking cache). Lazy route
in `main.ts`; v3 and classic alike; the tab title through `useDocumentTitle`.

| Piece | Role |
|---|---|
| `account/AccountView.vue` | orchestrator: header (title, "Live · this browser" data chip, Account / Roster rankings / Team rankings switch, Recompute), hero, then a grid — roster beside a 25 rem rail (invest, teams) from 1280 px, one column (invest, roster, teams) below; the character drawer; prefs in `localStorage["wtplus:account:prefs"]` (filters, sort, invest order); empty state = `MyRankingsEmpty` (now with `title` / `text` props) |
| `account/useAccountData.ts` | the data: Account State from the stores; the roster ranking from the **same cache entry as /my-rankings** (`rankingFingerprint` with `investment: true`, the my-rankings default), else a progressive `rankRoster` run; then the investment plan (its own cache, same fingerprint). Generation counter: a late callback of an older run is ignored; the plan is cancelled on unmount / a new run |
| `account/accountView.ts` | pure view model: `rosterCards` (one per character the calculator knows — status built / echoes missing / no echoes / no weapon, upstream's Build Score, best rotation + damage rank, headline investment, fieldable teams), `filterCards` (element, built / needs work, set up / everyone), `sortCards` (damage, sequence, Build Score, name; set-up characters first), `accountKpis`, `fieldableTeams` (every member armed, `dedupeTeams`), `headlineUpgrade`, `readAccountPrefs` |
| `account/buildScore.ts` | upstream's **Build Score** (`composables/useTeamSubstatScoreRollup.ts`: average `getSubstatScoreGrade` over the equipped slots on the character's curated-plus-override weights) over plain data — the same grade as the calculator's echo panel, without a Pinia instance per card |
| `account/investPlan.ts` | **"What to invest in next"**: per set-up character, on the best rotation the ranking picked — next sequence (`withNextSequence`, the build my-rankings' "Next S" scores), the worn weapon one refinement up and at R5, the best weapon of their type that **someone on the account wears** (no weapon inventory exists) at that copy's refinement, one more expected roll of the substat that pays most (substatWeights' best line, expected roll only). Each is also re-scored on the character's **strongest fieldable team** through the rankings' own scorer (`scoreTeamCandidate`: `resolveTeamCharacters` → `calcTeamRotationDamage`), so a support's new node or a weapon's team buff counts — unless a teammate's own team-buff panel already names this team (resolveTeam keeps a matching panel's ticked buffs as set: a newly unlocked buff counts once ticked; the help says so). Time-sliced (a frame every ~12 ms of engine work), cancellable, progressive |
| `account/investCache.ts` | the plan by ranking fingerprint: module memory + `sessionStorage["wtplus:account:invest"]`; a cancelled plan is never kept |
| `AccountHero.vue` | the strongest fieldable team as the page's one hero figure (portraits ringed in their share colour, damage per rotation and DPS, a share bar with direct labels, the team on `/rankings` at the account via `rankingsMineHash`), six KPI tiles (set up, S6, R5, echoes, teams you can field, average Build Score) |
| `AccountRoster.vue` · `AccountCharacterCard.vue` | the grid (auto-fill 15 rem cards; two a row on a phone, one below 380 px) with element / build / owned filters (counts per choice) and a sort; a card = portrait (rarity ring, element dot), element · weapon type, S/R pills + weapon art, Build Score grade, best rotation damage with a bar against the roster's strongest, the headline investment (team gain when the character can field a team) and the teams they are in |
| `AccountInvest.vue` | the list, by **team** gain (default — a support's own damage says little) or own; kind chips; the rows without a team figure fold under a divider in team mode; a row opens the drawer; "How these are scored" disclosure; a `#own` slot under its intro holds **"With what you own"** (section below) |
| `AccountTeams.vue` | teams you can field: three portraits, damage / DPS, a bar split by member share, "+n identical", the team at my account |
| `AccountCharacterDrawer.vue` | a native modal `<dialog>` (focus kept inside, Escape / backdrop close; right sheet on desktop, bottom sheet on a phone): numbers, best rotation, the character's investments with own and team gains (or why there is no team figure), teams, and **Open in calculator** (`setActiveCharacter` + `/`), **Substats & what-if** (`/my-rankings?focus=<id>&tab=substats` — `MyRankingsView` reads the query, `MyRankingsCharacters` opens that row's tab once scored and scrolls to it), **Rankings at my account** |
| `myRankings/rankRoster.ts` | refactor only: `teamCandidatesOf` / `scoreTeamCandidate` exported (rankRoster runs through them), `withNextSequence` / `withRefineFive` exported. `rank --investment` output byte-identical, snapshot diff empty |

Rules:
- **Team figures are exact or absent.** The upgrade is scored on the active build; when the strongest team picks another
  saved build of the character (a pin, or a build named after the teammates), the team figure is left out with that reason,
  and a weapon swap taking the weapon off a teammate in the same team says so.
- Numbers are this app's engine, average damage per rotation at enemy level 100 / 20 % RES (my-rankings' target) — never
  Riley's DPS. A team's DPS shows only when its rotation carries a duration.
- A gain is not a price: the list mixes a character copy, a weapon copy and a tuner roll on purpose and says so in the help.

Things learned:
- DaisyUI owns `.hero` (a one-cell grid that stacks every child): a scoped `.hero` class put the hero card on top of the KPI
  tiles. Prefix plus classes (`acc-hero`) when the name could be a DaisyUI component (`hero`, `stat`, `drawer`, `card`…).
- On David's account a healer's weapon swap reads +58 % on her own rotation and +0.3 % on her team, and a support's swap can
  be +9 % own and −10 % team (losing Variation's team buff) — why the default order and the card headline are by team gain.
- Cypress's Electron reports an animating top-layer `<dialog>` at opacity 0: assert `open` and the content's geometry.
- Upstream tints the element set icons with `.<element>--active` (style.css filters); the raw images are white and vanish on
  light themes.
- First visit with no cache, dev build, David's export: ranking ≈ 1 s after load, the full plan ≈ 4.5 s more, longest main-thread
  stall 47 ms.

Gates: `account/accountView.test.ts` (cards, filters, sorts, KPIs, prefs, Build Score = upstream's rollup), `account/investPlan.test.ts`
(the Cartethyia fixture + armed teammates: sequence and R5 gains equal rankRoster's, the roll equals substatWeights' top line,
weapons only when worn by someone, team re-score exact, another-build skip, cancel, cache); `cypress/e2e/account.cy.ts` (empty
state + hub, KPIs, card, invest rows best first, filters, drawer → Substats tab → back from the cache → calculator, phone 412 / 360
at 130 %); `phoneLayout.cy.ts` checks `/account` with the other routes.

Verify pass (2026-10-26, fresh eyes before the merge):
- The wip commit carried the 2026-10-12 `vendor/wuwa_calc` pointer (e1181a9) and its `skittle.css` header back over plus's
  653fee7 (Riley 7bcbb24): the worktree's submodule now sits at plus's commit and `skittle.css` is plus's file again, so the
  track's diff no longer touches either. Every gate below ran on 653fee7.
- `/my-rankings?focus=<id>` on a tab with no cached ranking scrolled to the row as soon as it was scored (ids are scored A–Z,
  shown by damage), and rows scored later pushed it down, under the fixed 80 px navbar. The row's tab still opens at once;
  the scroll waits for the last character (`pending === 0`) and stops 96 px short of the row.
- The drawer's actions are pinned to the bottom of the sheet (the dialog scrolls), in two rows: the calculator full width,
  then Substats and Team rankings side by side. Its team rows carry source / tier chips, because two teams of the same three
  (yours vs a preset, S6R5 vs S0R1) had identical titles. The card headline names an echo step "Crit DMG roll +2.9 %", so the
  figure is not read as the roll's size.
- A ranking run that outlives the page (rankRoster cannot be stopped) still writes its result to the shared cache: it scored
  exactly that fingerprint's data.
- Measured: a forced Recompute on David's export (24 characters, 96 team rotations, 72 investments) takes 5.4 s in the dev build
  with no long task (> 50 ms) on the main thread. The CLI `snapshot` diff against plus is empty, and `rank --investment` differs
  only in the Rover label ("Rover Aero (Male)" for the kit's "RoverAeroFemale").

**/account's enemy label says what Teams' has (2026-11-09, hunt 2 item 6).** Xuanling · Suisui + Chisa read 5.56M here and
7.66M on Teams under the same words (level 100, 20 % RES): Teams scores a saved team at its own enemy, and that team's
carries the 9 Havoc Bane and 13 Glacio Chafe stacks of its wuwa_calc run. The one-enemy rule stands; the labels changed.
Every /account enemy label now ends "no stacks on it" (`ONE_ENEMY_TEXT`, display/ownEnemy.ts), the Teams panel and the
drawer's team list open with that line, and a saved team whose own enemy differs carries `ownEnemyNote`: "Teams scores this
team at its own enemy (9 Havoc Bane + 13 Glacio Chafe stacks), so it reads a different figure there" (`useOwnEnemyNotes`).

**"No team figure" says which thing is true (2026-11-09, hunt 2 item 7).** A team figure needs a team rotation in the app
(a saved team with actions, a curated team, a wuwa_calc team preset) with all three set up. Every page said "not in a team
you can field" when it found none, also for Danjin, whom the account fields but none of the 149 team presets lists. The
scorer's `noTeamNote(id)` (noTeamNote.ts) now answers "the app has no team rotation with Danjin (save one on Teams to get a
team figure)" when no team rotation lists the character (both Rover genders count as one kit), and keeps "not in a team you
can field" when rotations exist and the account lacks a member. Used by /account, With what you own, Farm next, Set lab
and /weapons; Invest next's divider reads "No team figure · own damage".

### "With what you own" — free upgrades on `/account` (batch 3b, track "own-upgrades", 2026-11-02)

"What to invest in next" lists things that cost pulls or Tuners. This group, at the top of that panel and in the
character drawer, lists what the player can improve **today with what they already have**: better echoes already in
the inventory, the Tuners entered in Echo Lab, the Energy Regen the account's teams are short of. Every row has a
plain-words "what to do", its figures (team gain first, as the paid list: exact or absent with the reason) and a button
to the page that does it. Nothing on `/account` writes anything.

| Piece | Role |
|---|---|
| `account/echoCheck.ts` | **"Check my echoes"**: per set-up character with a best rotation, Build my team's engine (`buildMyTeam`) re-gears **that character alone** from the real inventory on their strongest team you can field (`createTeamScorer().teamFor`, the paid list's team; a saved team by id, a wuwa_calc preset by its three, the character alone when they field none) — wuwa_calc's plan for the team (`plansForTeam`, memoised per composition, no High Invest solve), the plan's ER need as the floor (`showNeed`, the page's rounding), the player's saved Build my team switches. Teammates get no plan, so they keep their echoes and those stay out of the search; echoes worn outside the team stay out by default. A row is kept when the new build is `worthSaving` and gains own or team damage (≥ 0.05 %) or meets an ER need today's build misses; same echoes / kept current → "already wears the best"; no build → skipped with Build my team's sentence. The team figure re-scores the strongest team with the draft worn (`scorer.impact`, the paid list's rule), and is absent with the reason when Build my team re-gears another saved build than the active one. The row names the buffs Build my team switched on only when the new build wears them (`buffsWorn`: its main echo's, not the other main-echo candidates' it tried; set passives with their pieces on, not a 5pc passive at 2 pieces). Cancellable between characters, a frame between characters |
| `account/echoCheckCache.ts` | the check for this tab: module memory + `sessionStorage["wtplus:account:echoCheck"]`, keyed by the roster ranking's fingerprint, an **inventory fingerprint** (every echo and the `equipped` map — who wears what, which the ranking's hash does not read) and the run's settings (Build my team's switches, the wuwa_calc commit, auto team buffs). A cancelled check is never kept, nor one that did not fully score: run in a page load that lost a lazy chunk (`lostChunk`: the check scores on the main thread, where a weapon or kit that will not load reads as none) or on a ranking with holes, it is shown with a note ("Not everything loaded on this visit…") and a reload checks again (2026-11-08 hunt F1). A check that ends after the data it read moved (another tab, the Ask panel; `useOwnUpgrades` compares the key's parts without the tab-copy stamp, so a Clear is no edit) is neither shown as current nor kept: the page shows this tab's check for the data as it is now, else none, and says why; while it runs it says its rows are from before the change (F5). It is the only cache of a Build my team result: /build-team and Whole account hold theirs in page memory, so `ECHO_CHECK_CACHE_VERSION` is the one to bump when Build my team's rules change (4: the tied-ER rule) |
| `account/ownUpgrades.ts` | the pure view model. `echoRows` (headline says the trade: "Better echoes from your inventory", "More own damage from echoes you own, less team damage", "Meet the Energy Regen need with echoes you own"; "For <team>: swap 3 of X's 5 echoes for ones nobody wears (<sets>)", or "fill X's 4 empty slots and swap the one already on with echoes nobody wears" on a build with gaps; own figure in words — "61K → 131K avg damage per rotation on their best rotation, with this team's buffs" (Build my team's figure, which scores a member with the team's buffs on them, so it can sit above /my-rankings' number for the same rotation: Zhezhi 61,481 there vs 41,820); notes for the ER floor met, buffs switched on, a loosened plan; button `/build-team?team=…\|members=…&only=<id>`), `tunerRows` (no Tuners entered → one row "Enter your Tuners in Echo Lab › Tuner plan", no number; entered but not worked out → "What your N Tuners buy"; else the Tuner plan's first ≤ 3 steps the budget covers now (`planTuners` over the Echo Lab worker's candidates), an **expected own** gain and no team figure — an expectation over rolls still to come is not one build the team can be scored on; nothing fits → what the budget is short of; nothing worth a Tuner → says so), `energyRows` (every member `short` in a saved or checked team whose members are all set up: "Needs 4.4 % more Energy Regen in <team>", /energy's own hint "about 1 Energy Regen roll (9.2 % each) closes it", no team figure — team damage doesn't count ER; points at the echoes row when its re-gear reaches the need; button `/energy?team=<id>`), `sortOwnRows` (team or own, the rows without that figure under a divider, then by own gain, then the largest ER shortfall), `drawerOwnOf` (the character's rows, and the check's word on them: not run yet / checking / already the best / why it could not build / the engine's error / stopped before them) |
| `account/useOwnUpgrades.ts` | the page state: the check through **Build my team's existing workers** (`workerBackend`: upstream's generator / processor workers; the wuwa_calc solver worker through `rileyClient`) — no new worker entry; `echoCheck` and the backend are **imported on the first click**, Echo Lab's state only when Tuners are entered, so `/account` itself loads no optimizer or Echo Lab code. Progress per character with rows appearing as they finish, Cancel, restore from the cache on load; the Tuner budget from Echo Lab's own `localStorage`, its plan through the Echo Lab worker (`useEchoLab().runTunerPlan`, started with the check when Tuners are entered; `hydrate()` reads that tab's cached plan without running anything); the shortfalls from the shared energy check (`useEnergyNeeds`) |
| `AccountOwnUpgrades.vue` · `AccountCharacterDrawer.vue` | the group (heading with a count, "Check my echoes" / Cancel / "Check again", a progress bar "Checking Zhezhi's echoes · 7 / 24 characters", the summary "Checked 24 of 24 · 11 can wear better echoes · 13 already wear the best", four rows then "Show all"); a row = portrait, name, kind tag and figure on one line, the words under them using the figure's width; the row opens the character drawer, its button goes to the page. The drawer's "With what you own" lists the character's rows with own and team figures, the own figure's basis and the button (it closes the drawer) |
| `buildTeam/` hooks | `?only=<id>` on `/build-team` (`useBuildTeam.load({ only })`, `BuildTeamView.vue`): plans, runs and saves that member alone — the run the row's figure came from — under a banner "Re-gearing only X: teammates keep the echoes they wear" with **Build the whole team** (drops `only`). `teamSpecOf` (`buildTeam.ts`) is the page's request → team rule made pure so the check runs the exact spec; the switches moved to `buildTeam/options.ts` (no engine imports; `constraints.ts` re-exports them); `plansForTeam({ high: false })` skips the High Invest solve the check never shows. CLI: `build-team <team> --only <name>` |
| `echoLab/useEchoLab.ts` | `hydrate()`: this tab's cached Echo Lab results for the account as it is, without a run (the Tuner plan rows read it) |

Rules:
- **Free means already owned**: echoes in the inventory (never one a teammate in that team wears), Tuners the player typed
  in Echo Lab, ER from echoes they have. No row invents a number: no Tuners entered → no Tuner figure.
- **The row's figure is the page's figure.** The button opens `/build-team` on the same team with `only=` the character;
  that page runs the same plan, floor, switches and inventory, and prints the same own Δ (Cypress checks it). Saving
  stays on that page, behind its preview and confirm. "What to invest in next" reads its own figure on damage × (1 − ER
  shortfall), so a re-gear that moves the need would sit beside an ER roll on the opposite assumption: its figure is
  labelled "own damage" and its note gives it on the paid list's basis (Aemeath: −1.5 % own damage, +3.1 % counting the
  4.4 points it closes). Echoes rows keep the damage figure because the rule above is the stronger one.
- **Each row stands alone, and says when it can't.** Every re-gear is worked out on today's inventory, so two rows can
  want the same spare echo (on David's export, Verina's and Rover Aero's rows both want one; the CLI's inline run has
  Verina and Shorekeeper sharing two more, because it builds Shorekeeper differently under her out-of-reach ER need).
  Both rows name each other (`echoIds`). The note never says "save one, then check again": a saved build is a new build,
  it takes no echo off anyone and leaves `equipped` alone, so the other row goes on offering that echo.
- Team figures follow the paid list: exact (the rankings' scorer on the strongest fieldable team with the new build worn)
  or absent with the reason (not in a team you can field / another build in that team / Tuner expectation / ER).

Things learned:
- On David's 9-16 export the check takes ~18 s for 24 characters on a quiet machine (33–38 s with two other headless
  pages running), the longest main-thread gap 51 ms; 11 characters can wear better echoes, 13 already wear the best, none
  is skipped. The biggest: Zhezhi +112.3 % own (61,481 → 130,554 avg damage per rotation on her best rotation, Moonlit
  Clouds 5pc from five unworn echoes, ER 112.8 → 203.6 % against a 130.8 % need) and **+8.8 % team** on Carlotta ·
  Shorekeeper + Zhezhi (3,114,795 → 3,389,528).
- **Cross-check (engine CLI):** `npm run cli -- build-team "Carlotta,Shorekeeper,Zhezhi" --only Zhezhi --pretty` prints
  the same 61,481 → 130,554 (+112.3 %), ER 112.8 % → 203.6 %, need 130.8 %, five free echoes; `rank` prints that team's
  base 3,114,795, the row's team "before" to the unit.
- Re-gearing can cost the team while it helps the character (Suisui +8.6 % own, −12.1 % team on Aemeath · Suisui +
  Denia; Verina +38.6 % own, −0.2 % team): the headline says the trade instead of "better", and team mode ranks it below every row the team gains from.
  Meeting an ER need can cost the engine's damage (Aemeath −1.5 %, Cartethyia −0.9 %: the engine's rotation assumes the
  energy is there); those rows read "Meet the Energy Regen need with echoes you own".

Gates: `account/echoCheck.test.ts` (the Cartethyia fixture with two echoes unworn and armed teammates: a better build
found on her strongest team, **equal to Build my team's own run with only her planned** and never a teammate's echo, the
team figure equal to the scorer's, requests and routes, order, cancel; the cache keys on ranking, inventory — who wears
what too — and settings, serves memory and sessionStorage, never a cancelled check), `account/ownUpgrades.test.ts`
(echo / Tuner / Energy Regen rows on synthetic data, the "enter your Tuners" row without a number, headlines that say the
trade, synced team titles, the order and its divider in both modes); `cypress/e2e/accountOwnUpgrades.cy.ts` (v3: the
Tuners prompt, the check → her row with team and own figures and the `only=` link, the drawer, a reload from the tab's
cache; `/build-team?…&only=Cartethyia` plans her alone and its Δ equals the row's own figure, Build the whole team; cancel
keeps nothing; a Tuner budget → the plan's steps; 412 and 360 px at 130 % with the drawer); `phoneLayout.cy.ts`.

## `/rankings` re-skin and the account bar's chips (2026-10-12)

Riley's page dressed as part of the app (the UI audit's "/rankings" list): one typeface, readable kit colours,
no empty gutter, one state control, the Compare column as a share of the top row, Main DPS / With / Without
chips, a neutral "Beta · how to read" chip, sticky Member / Action columns in the rotation log, and a bar that
fits a phone in two rows. Nothing inside `vendor/wuwa_calc` changed; everything is CSS over his class names,
a hash edit, or a pass over the DOM he drew.

| Piece | Role |
|---|---|
| `skittle-theme.css` | `--mono: var(--sans)` (his tables were set in mono; `tabular-nums` keeps the figure columns, and his detail-log tracks are character counts × 7.7 px of mono, which the sans always fits); dark themes clamp every kit colour to `oklch(from var(--mem) max(l, 0.78) min(c, 0.15) h)` (Chisa's / Phrolova's crimson, Lupa's red, Xuanling's indigo were below a readable contrast on their tinted cells), light themes keep the old darkening and, where relative colour syntax exists, a `min(l, 0.47)` ceiling; the `.tclayout::before` band that centred the table (≈195 px empty gutter at 1440 px) is gone beside the aside; his README box and Team Cost box (`.tcopt:has(#cost)`) are hidden, `#cost` stays in the DOM; his "Shown / Hidden" resonator bubbles are hidden (the bar's chips show the same `r=` / `x=`), his gear / level / compare / Matrix bubbles stay; the Compare cells' heat colours (`.c.baseline.wt-pct`) |
| `compareColumn.ts` (+ test) | pure: `teamFigureOf(run, mode)` (his table's private `teamFigure()`: DPR = the four rotations' average, DPS = over their seconds), `compareScale(totals, pinned)`, `shareText` (one decimal truncated, his `pctTrunc` rule: never rounded up), `strengthOf` (0 neutral at the weakest row → 1 accent at the top, cubed so the accent gathers at the top of a 250-team table) |
| `filterChips.ts` (+ test) | pure: `rosterOf(TEAMS)` (name, kit colour, leads a team, `Tier.Free`), `readResonatorFilters` / `chipGroups` / `withResonatorFilter` over the hash, `pickerOptions` (Main DPS lists only leaders; the account's S6 resonators first, then the rest it owns, then the ones it lacks; a free resonator the account never set up is owned at S6, his `accountOf()` rule), `RILEY_TIERS` (his `TEAM_COSTS` minus `mine`, with his `COST_CODE` hash codes) |
| `controller.ts` — post-render passes | a `MutationObserver` on `#app` runs after each of his draws (scroll window, filter change, detail visit) — a microtask, so before paint; the observer is off while the passes write, and each pass writes only what differs. `comparePass`: every drawn `.c.baseline` becomes the team's share of the top row (`data-total` / the best figure over `model.visibleRows`, drawn or not) or of the pinned row, with `--wt-k` for the colour; the ghost row is resized to the widest share, the heading reads "% of top" / "% of pinned". His `baselineTeam` is module-private, so the pin is mirrored from the same click (capture phase) and re-synced from `.isbaseline` whenever that row is drawn. `stickyLogPass`: whichever of Member / Action lead the log (his columns are dragged into any order by a generated `order` stylesheet, nothing re-rendered) get `position: sticky` at their offset through one `<style id="wt-log-sticky">`. `rankingsRoster` (a `shallowRef`) hands his roster to the bar once his modules load |
| `RankingsAccountBar.vue` | **one state control**: My account \| Riley's tiers, and in Riley's mode a tier select (`tc=`; his own box is hidden — both wrote the same parameter); "Riley's tiers" returns to the tier last picked. **Main DPS / With / Without** chips: a picker per group (search, the account's resonators first with their S badge, "Picked" on top), chips that come off on a click, Clear; Main DPS and With both write `r=` (his `teamWanted()` reads an added leader as "the teams they lead", a support as "teams fielding them"), Without writes `x=`; which group an `r=` name shows under is where the player put it this visit, else whether that resonator leads a team. **Views** is one menu (list, Save current view…, Forget); a view matches the current hash in canonical parameter order, since his `syncHash()` rewrites the URL in his own order. **Beta · how to read**: the README's notes (beta, DPR ignores rotation time, the target, Riley's credit and Discord) plus what the plus columns mean. Popovers: one at a time, a press outside the panel and its own trigger closes it, Escape too |
| phones (< 768 px, `matchMedia`) | two rows at 412 px and 130 % text: state control + ⓘ account popover (summary, Teams I can field) or tier select + ⋯ menu (Substats, Sync my teams, Saved views, How to read) on the first, the chip strip on the second — a group's button shows what it holds ("Main DPS Cartethyia", "With 2"), the strip scrolls sideways with a fade at its end. Riley's toolbar button reads "Search & compare" (his aside holds the search and the gear / compare bubbles now) |

Rules: never edit `vendor/wuwa_calc` for looks — a class name he renames breaks a rule silently, so the
E2E checks the visible result (the `% of top` heading, hidden boxes, the chips' hash). The Compare text is the
plus reading; his own figure (vs the weakest row) is gone from the cell, his pin still works. Kit colours are
only ever clamped, never replaced, so a resonator keeps its hue everywhere.

Things learned:
- His `tclayout.stack` grid keeps a 360 px column for the boxes beside the search; with the README and Team
  Cost hidden that column was empty — the stacked grid is one column now.
- `getComputedStyle(cell).order` is the reliable visual column order of the log (bounding boxes move once a
  column is stuck); `getComputedStyle(cell).width` is in layout px whatever the page zoom.
- A native `<select>` is as wide as its widest option: on a phone the tier select has to be `w-0 flex-1` or
  it pushes the bar past the viewport.
- 250 rows of "% of top" mostly sit between 80 and 100 %: data bars that long all read as full, so the column
  is a heat scale (`--wt-share` is still written if a bar is ever wanted).

Gates: `filterChips.test.ts`, `compareColumn.test.ts`; `cypress/e2e/rankings.cy.ts` (the tier select with his
box hidden, the Compare column top / pinned, the chips' `r=` / `x=` and the owned-first picker, the phone bar's
two rows at 412 px / 130 %, the Views menu); `phoneLayout.cy.ts`.

## `/rankings` on a phone (team cards) and the detail page's member strip (2026-10-12, finished 2026-10-26)

Below 768 px Riley's comparison grid scrolled sideways inside its own box (Slot 1 and the team's figure off-screen):
a phone now reads the same rows as cards. His rotation detail gains a member strip over his Equipment table — who is
in the team, against the player's own account. Nothing inside `vendor/wuwa_calc` changed; the cards are another face
of his model's `visibleRows` / `results`, the strip reads the run his detail page draws.

| Piece | Role |
|---|---|
| `phoneCards.ts` (+ test) | pure: `tableOrder` (his `table.ts` row order — one row per team best first; a compare's rows nested inside their team by substat spread, chain, weapon, rank, sonata, each group where its best row would stand, ties to the deeper chain then the higher rank), `cardMemberOf` (slot numbered from the end, a Resonance Mode as "(Unison)", the weapon without its rank, `free` = his `Tier.Free`), `rankToken` / `investmentToken` (his `rankToken`: a standard or 4★ weapon at R1 reads R0 = no signature, unless refines are compared), `mainFirst` (the main DPS first — his slots are support-first), `teamCards` (rank, figure, last loop's seconds in DPR mode, share / width / strength off `compareColumn.ts`; `error`: a team whose fight his engine stopped, his errored row since f63d70a, reads "Could not run" with his sentence instead of a 0), `ownStatus` (the member against the account: under My account only a missing resonator says anything; under Riley's tiers ✓ / ✓ S6R3 / "you S2" / "no sig" / "not owned", with `weaponGap`; a free resonator never set up is owned at S6, his `accountOf()`), `buildStatus` (five echoes on the build the calculator runs = "build"), `ownByRileyName` (both Rover genders are his one form: the owned one wins) |
| `controller.ts` — `cardsPass` | a post-render pass (with `comparePass` / `stickyLogPass`): when `RankingsCards.vue` has claimed the list (`claimCards`) and `(max-width: 767px)` matches, it re-attaches one host element inside his `.tcbody` after each of his draws (he rewrites `#app` wholesale; the host and the Vue DOM in it survive the move), puts `wt-cards` on the root (his grid and "N teams" label hidden) and publishes `rankingsCards` — memoised on his `visibleRows` array, the DPR / DPS mode, the run count, the pin and the tier, so his scroll redraws cost nothing. `openRankingsTeam` = his "view rotation" navigation (`goToDetail`, vue-router), remembering the list's scroll for the way back; `setRankingsTeamMode` clicks his own (hidden) DPR / DPS heading. `cardsHeadHost()` sits in the phone toolbar beside the Filters button |
| `RankingsCards.vue` | teleports into the host: one card per row — rank, the share pill on the Compare column's heat, the figure big (and the loop's seconds in DPR), three portraits main DPS first with each member's S/R token and badge (Riley's tiers: where the account stands; My account: "no build" / "3/5" when a set-up member lacks echoes, "not owned" with Teams I can field off), a hairline bar of the share. **50 at a time**: "Show 50 more" plus an `IntersectionObserver` that loads the next 50 as the end nears; the count resets when the listed rows change. Each card is a real link (`#…&team=<key>`) whose click goes through the router. The toolbar heading: "N teams", "% of top" / "% of pinned", a DPR · DPS switch. Empty states for no match and for an account with nothing set up |
| `RankingsMemberStrip.vue` | teleports into a host the controller keeps in his `#topbar` right after Back (`mountImportControls` → `mountMemberStrip`, publishing `rankingsDetail`): per member, main DPS first — portrait (DPS tag on it), the weapon's icon and name, "runs S6R1" under Riley's tiers, the account's own S/R chip ("Own S2R1", amber with "· no sig" when it wears another weapon than the row's signature, "4★ · S6", "not owned") and the build chip ("✓ build", "3/5 echoes", "no build"; none for a resonator not set up). The Import controls stay beside it; on a phone Back and Import share the first line and the strip takes its own, each member stacked (portrait over its lines) |
| `RankingsPortrait.vue` | the app's portrait (`characterPortraitUrl`) ringed in his kit colour (the primary for the main DPS), initials if it fails (Lily has no app character) |
| `weaponIcon.ts` | his weapon name → this app's weapon registry (`getWeaponsByType`, names compared like his `normWeapon()`), the module's own `info.image` loaded lazily and cached; a weapon the app lacks gets the asset host's `<Key>.png` guess, and the strip shows a neutral glyph when the image fails |
| `accountState.ts` | an active build's slots are read off the character's live top-level record (its `builds[]` entry only catches up on a switch — David's export has every active build's cached `echoes` null while five are worn), so "build" is right |
| `filterChips.ts` `RILEY_TIERS` | Riley's two new tiers (`s6ms2` S6R1 DPS · S2R1 supports, `s6r5m` S6R5 DPS · S0R1 supports); a test reads his `model.ts` `COST_CODE` so a tier he adds cannot go missing behind the hidden Team Cost box |

Rules: the cards never compute a figure of their own that the grid would not show — the figure is his `teamFigure()`
(`compareColumn.ts` copy, DPR or DPS by his own switch), the order his table's, the share the Compare column's. The
grid stays the desktop face (and the phone face when `RankingsCards.vue` is not mounted). A Rover's portrait follows
the gender the account set up. Light themes darken DaisyUI's success / warning for the chips' text.

Things learned:
- In a scoped `<style>`, `:global(html[data-theme-style="light"]) .chip` compiles to `html[data-theme-style="light"]`
  alone — the rest of the selector is swallowed, and the rule recoloured the whole page in light themes. An ancestor
  needs no `:global`: write `html[data-theme-style="light"] .chip` and the scope attribute lands on `.chip`.
- Never hide his grid with `display: none`: his `drawWindow()` measures the row pitch once per visit off the rows it
  draws (his rows are `display: contents`), and under `display: none` that read 0 — after a page that started below
  768 px was widened, the desktop grid drew every row with no spacers. Under the cards `.tcwrap` is clipped to zero
  height and `visibility: hidden` instead, still laid out. Read the cards' order off `visibleRows`, never off his DOM
  (only a scroll window of it is drawn). His heading is still clickable while hidden.
- Headless Electron (Cypress) never reports a media-query `change` after `cy.viewport()`: a spec that needs the phone
  layout sets the viewport first and visits (or `cy.reload()`s); Chromium (shot.mjs) does fire it.
- His list scrolls inside `#app > main`, not the window: the card list's scroll is saved / restored on that element,
  and an `IntersectionObserver` with the default root still sees the sentinel clipped by it.

**Verify-and-harden pass (2026-10-26):**
- Rows the player pinned (his `pinnedRows`, hash `pin=`) stand first on the cards as in his grid (`tableOrder`'s
  `isPinned`), with a pin mark.
- The rank token asks both of his solver's questions (`rankShown`: a compared refine, or that weapon's ranks shown at
  this sequence, `shownRanks`), so a card never reads R0 where his grid reads R1.
- A desktop gets the empty state his grid lacks: `cardsPass` lends the host to an empty table (`wt-cards-empty`), with
  "No team you can field yet" + **Open the calculator** at My account with nothing set up, else "No team matches".
  `refresh()` counts itself (`refreshing`), so "no match" never shows while his rows are still being solved.
- Phone → desktop: `onPhoneChange` redraws his scroll window once the grid shows (his own resize handler ran while the
  cards still hid it); see the `display: none` lesson above.
- The account bar's summary truncates between 768 px and a wide desktop (it ran under Beta / Sync / Views at 800 px).
- Below 1280 px the detail's member strip takes its own line under Back and Import (weapon names were cut to "Bloo…");
  on a phone the Import button reads "Import team", so Back and Import share the first line at 130 %.
- Below 390 px the phone toolbar's Filters button is its icon (the word stays for screen readers), so "279 teams" fits.
- `accountState.ts`: with no `activeBuildId`, the first saved build keeps its own snapshot (only the entry that IS the
  live build takes the live slots).

Gates: `phoneCards.test.ts` (16), `filterChips.test.ts` (the `COST_CODE` drift guard), `accountState.test.ts`;
`cypress/e2e/rankings.cy.ts` "phone cards and the detail's member strip" (412 × 915 at 130 %: 50 cards, best first,
main DPS first, "Show more" → 100, DPR / DPS through his switch, the Filters sheet over the cards, a tap → the detail
with its strip, Back and the short Import on one line, Back → the cards; a pinned row first on the cards; the desktop
empty state at My account with nothing set up, gone under Riley's tiers; desktop: the grid and no cards, the strip's
Own S2R1 / build / weapon at My account and "runs S6R5" at S6R5); `phoneLayout.cy.ts`, `themes.cy.ts`.

## Echo Lab engine — `src/sim/echoLab/` (stage 1: engine, worker, tests; 2026-10-12)

Engine-backed echo decisions — every number is the app's own damage engine on the character's best rotation
(`rotationCandidates` + `scoreRotation`, the /my-rankings pick at Riley's level-100 / 20 % RES target), never a
stat weight. Every hypothetical build is a clone scored through `calcCharacterRotationDamage`; a swap goes through
upstream's `resolveCandidateEchoPointersConfig` (echoImpact.ts, exported for this with a one-line hook), so set
bonuses that break or complete, newly active set passives and the main-echo buff recompute exactly as the v3 swap
badges do (a test pins our swap gain to `estimateEchoSwapImpact`'s on the same rotation). The page and the calculator
panel are the next section.

| Piece | Role |
|---|---|
| `core.ts` | `createLabSession(account)` (plain `{ characters, echoes, equipped, teams }`; caches prepared characters, their best rotation, per-point prices and set deltas), `prepareCharacter`, `scoreBuild`, `swapInto`, `withSlotRecord`, the slot rules (`slotChecks` / `legalSlots`), `wornByIndex` (inventory `equipped` ∪ slot pointers, stale map entries flagged), the pacer (progress, cancel, yielding) |
| `prescore.ts` | the cheap linear pre-score: the set-bonus change at that slot scored exactly once per distinct outcome + the stat change at the build's per-point values (finite differences through the engine; element / Healing main stats priced the same way). Partial echoes count their missing lines at expectation |
| `bestOwner.ts` | `bestOwners(session, options)`: every inventory echo × every built character with five echoes; the top K (4) characters by pre-score are scored exactly in every slot the echo may go into. Per echo: owners best first (`gain`, `damageGain`, `erChange`, replaced echo), `upgradeFor`, `wornBy`, `blocked` counts, Tune-or-Feed for partial echoes, verdict + reason. Per character: upgrades available, the best one |
| `echoPotential.ts` | "Tune or Feed?": the 5 − n lines still to roll, types uniform over the ones the echo lacks (stated in `assumptions`), values by Kuro's tier odds; exact enumeration up to the sample count (a 4-line echo: ≤ 72 outcomes), else seeded Monte Carlo (≥ 1000, memoised per distinct outcome). Output: current gain, P(beats the slot's echo), expected gain, p10/p50/p90, verdict tune / gamble / feed / done, cost labelled approx. |
| `rerollAdvice.ts`, `lockSets.ts` | Transducer advice for an equipped 5-line echo. Since batch 7 (2026-11-26, its own section at the end of this file) every way to lock the echo is compared: the 31 lock sets, each read through one line model of the echo with no substats on top of the engine's own score of its kept lines; per line its worth (the engine's figure) against the average fresh line in its place → lock / re-roll, ranked; per number of kept lines the best set, with P(improve), the expected gain keeping the better lines, what a run of tries with the same locks reaches (`bestOf`), the best result possible (`top`) and Transducers per success; `allPlans` carries all 31. Lock costs 1/1/1/2/3 are the game's rule since version 3.1 (until batch 7 they were a guess marked "verify in game", and the plans took the lines in one greedy order, one plan per lock count, a single re-rolled line scored outcome by outcome through the engine). With `erNeed` (the character's need in their saved teams) every line set scores damage × (1 − ER deficit), and an Energy Regen line the build can't lose without falling under the need is locked (`erFloor`), ranked last and never in the recommended plan (2026-10-31); `keepUnknownEr` does the same for a character no need is known for |
| `benchmarkScore.ts` | Fribbels-style damage benchmark: B = substats blanked (mains, sets, main echo kept), R = ChemX32 (5/5/2/2/2 median rolls over Crit Rate, Crit DMG and the three stats the engine values most **on B**, one median roll of each other stat — 24 of 25, as Riley's `shared/substats.ts` spends them), P = 25 best-tier rolls placed greedily where the engine gains most (≤ 5 per stat, one line per echo); score = (D−B)/(R−B) below R, 1 + (D−R)/(P−R) above, clamped 0–200 %. Returns all three spreads and yours |
| `rolls.ts`, `fingerprint.ts` | the roll model (tier odds from `substatWeights.ts`'s `TIER_WEIGHTS`, now exported; subsets, exact outcomes, sampling) · cyrb53 account fingerprint, stable option keys, mulberry32 PRNG |
| `pass.ts` | `runEchoLabPass` (best owner + Tune or Feed, optional benchmarks) and `runJob` — the job kinds `pass`, `bestOwner`, `benchmark`, `potential`, `reroll` |
| `workerHost.ts` + `echoLab.worker.ts` | the message host: jobs one at a time, progress, cancel, a session per account fingerprint and a result per (fingerprint, job) |
| `echoLabClient.ts` | `getEchoLabClient().run(job, labAccountOf(stores), { onProgress, signal, onInfo, extraEchoes })` → typed result; runs the same host inline where no Worker exists. `extraEchoes` judges fresh scans before they are saved |
| `echoLab.test.ts` + `__fixtures__/echoLabAccount.json` | public data only: Cartethyia (my-rankings fixture), Galbrena and Zani (upstream's Cypress golden fixtures), synthesised `lab*` echoes |

Rules (and why):
- **Slots:** same cost; slot 0 (the main echo) only takes another copy of the same echo — a different main echo is
  a different build, the optimizer's job; a species once per build (the optimizer's rule). Characters need five
  echoes to be owners (Zhezhi with a weapon and no echoes would otherwise "gain" from every echo).
- **Swap rules (`SwapRules`, defaults on):** keep every active set bonus, lose at most 12.4 Energy Regen (one
  best ER roll), and never lower the build's Healing Bonus (`keepHealingBonus`). Without them every support
  "gained" 10–30 % by trading their ER main stat and their team-buff 5-piece (Moonlit Clouds, Rejuvenating Glow)
  for ATK, and every healer by trading their Healing Bonus main echo for a Crit DMG copy of it — the static engine
  values none of the three. A pinned `setOverride` skips the set rule. `blocked` counts each closed character once,
  under the first of set → er → heal its slots name.
- **Verdicts:** keep = upgrade for someone (exact gain > 0), worn (stale map entries included), or a partial echo
  whose potential says tune; spare = no upgrade but within 2 % of its best owner's current echo, a gamble to tune,
  or no slot today with substats at least as good as the median echo some build wears; feed = the rest
  (`no-gain` / `no-slot`).
- **Costs and odds:** tier odds are Kuro's (published); substat *type* odds and tuner / EXP costs are not — the outputs
  say so (`assumptions`, `approx.`). Transducer costs are the game's own since batch 7 (the 3.1 patch notes: 1 a try with
  up to two lines locked, 2 with three, 3 with four), no longer "verify in game".

Things learned:
- Per-point prices mislead near the crit cap and on set changes (mean |pre − exact| 0.7 %, 18 of 248 signs flipped
  on David's export), so the pre-score only picks candidates; verdicts read exact numbers only, every slot exact.
- Supports read ~0 for ER and team sets; rank owners by `damageGain` when a carry's +2 % should beat a healer's +30 %.
- Vite builds workers as IIFE (`worker.format` default), which inlines every `getCharByName` character module: the
  worker is 3.3 MB / 504 kB gzip. `worker.format: "es"` (all app workers are `{ type: "module" }` already) makes it
  468 kB / 93 kB gzip with character data loaded per character — a shared `vite.config.ts` call, not made here.

Measured on David's export (258 echoes, 24 built characters): the pass (best owner + Tune or Feed) 1.4–1.5 s in Node,
928 engine scorings, 128 keep / 59 spare / 71 feed (2026-10-26, Healing Bonus rule in); the pass plus all 23
benchmarks 3.7–4.1 s (4899 scorings). In headless
Chromium through the worker: pass 2.1 s with the main thread never blocked over 11 ms, cached re-ask 5 ms, all
benchmarks 3.3 s on the warm session, one re-roll advice 0.7 s, cancel honoured within ms. Gates: `echoLab.test.ts`
(16), `vue-tsc`, the CLI snapshot diff (no number moved).

**A saved build holds its echoes (2026-11-09, hunt round 2 numbers 3).** `wornByIndex` also reads every build in
`builds[]` that is not the active one (an "Account plan" or "Built for …" build, a second build from the calculator):
its echoes get a `WornBy` entry with `build: { id, name }`, so they are Keep ("In a saved build"), never Feed, and
the row, the inventory chip's hover text and the assistant's `echo_lab` / `search_inventory` rows name the build and
whose it is (`savedBuildNote`). The active build's own `builds[]` entry is left out on purpose: it is a copy from the
last switch (buildOverride.ts) and the live record is the truth. On the 9-16 export with Whole account's 9 builds
saved without "Also make active": 128 / 59 / 71 becomes 138 keep / 53 spare / 67 feed. `CACHE_VERSION` 4 drops
passes saved before it. Gate: `savedBuildHolds.test.ts`.

## Echo Lab page and the calculator's engine panel — `/echo-lab` (stage 2, 2026-10-26)

`/echo-lab` (lazy route in `main.ts`, no nav entry yet — `plusPages.ts` gets it at integration) puts the engine above
in four tabs, every number from the worker; the v3 calculator's Echo Insights shows a small "Engine view for this
build" panel that links into it. Works in v3 (default) and classic; tab title through `useDocumentTitle`.

| Piece | Role |
|---|---|
| `EchoLabView.vue` | the page: header (engine runs, time or "cached", Re-run, an (i) on how it decides), six KPIs (Keep / Spare / Feed jump to that verdict filter), a three-segment progress bar with Cancel, error and cancelled states, the tab strip (`?tab=` and `?character=` in the URL so links land on a tab), empty state with Import / Scan / Build CTAs — also shown when the pass found no character with a weapon *and* five echoes, where every unworn echo would otherwise read Feed. Phones: short KPI and tab labels, 3 × 2 KPIs, one-line subtitle |
| `useEchoLab.ts` | page state at module level (switching tabs or pages never recomputes): the pass, the benchmarks, re-roll advice per (fingerprint, character, slot), progress, cancel; results for another account fingerprint are dropped, never shown (re-roll advice included); the last pass + benchmarks also in `sessionStorage["wtplus:echoLab:cache"]` (`{ v, fingerprint, pass, benchmarks }` — a cache of another `v` is ignored) so a reload of the same account is instant |
| `EchoLabVerdicts.vue` | **Inventory verdicts**: a dense CSS-grid table (echo picture with rarity ring, set icon, cost, main, substat chips coloured by worth on the reference build, best owner portrait + gain, "+N more", worn-by portraits with stale ones greyed, Keep / Spare / Feed chip + reason), sortable headers, verdict segment, cost segment, set / main / owner / worn selects, search, 60 rows a page; a row opens the exact per-owner scores and how many characters the slot rules blocked. The **feed list** groups the feed verdicts by Sonata · Cost · Main Stat (the game's own echo filter) with Copy list and "Show" per group. Below 1024 px the same markup becomes cards (two columns from 640 px); on a phone the owner and worn cells share the footer row (one grid area, start / end) so neither widens the verdict column |
| `EchoLabTune.vue` | **Tune or Feed**: partly levelled echoes with their most promising owner and slot, chance to upgrade, expected gain, a p10–p90 band with median tick and the echo-as-is diamond on one shared axis, verdict, "to +25" tuner / EXP cost marked approx.; echoes nobody can slot listed apart |
| `EchoLabReroll.vue` | **Re-roll advisor**: a character rail (a swipe strip below `lg`, the picked portrait kept in view), the five echoes with worth / fresh / Lock or Re-roll #n per line (icon-only chips on a phone), the recommended plan, all lock plans, "Transducer costs: verify in game"; one `reroll` job per echo, cancelled when another character is picked. **Re-roll first** marks the echo `pickRerollFirst` names, once every echo's advice is in |
| `EchoLabBenchmark.vue` | **Build benchmark**: 0–200 % bars with the 100 % mark and B / R / P axis, score bands (low < 60, fair < 90, good < 120, great), a row opens yours / reference / perfect rolls per substat (every stat any of the three holds); the (i) explains B, R (Riley31415's ChemX32), P and the formula |
| `EchoLabEcho.vue`, `EchoLabPopover.vue`, `echoLabView.ts`, `echoLab.css` | the echo cell; an (i) button whose panel is a bottom sheet below 640 px; the pure view model (names, pictures, filters, sort, feed groups and their clipboard text, line colours, formatters); the shared chips, bars and table grid — DaisyUI tokens only, light themes darken state text |
| `EchoLabEngineHook.vue` → `EchoLabEngineView.vue` | the calculator panel: upstream's `CalculatorEchoInsightsPanel.vue` renders the hook (one template line + its import) at the end of the Echo Insights details; the hook lazy-loads the panel: benchmark score + bar, the three substats one more roll is worth most on the best rotation, and the echo / line to re-roll first with its plan, "Echo Lab ›" to `/echo-lab?tab=reroll&character=<id>` |
| `engineView.ts` | the panel's engine job: benchmark, `substatWeights`, `equippedSubstatWorth`, and (unless `reroll: false`) every full echo's advice picked with `pickRerollFirst`; `erNeeds` reaches the benchmark and the advice, so the panel and the tabs show one score (they read 140 % and 132 % for one build before 2026-10-31) |
| `rerollPick.ts` | `MIN_PLAN_GAIN` (0.05 %) and `pickRerollFirst` (best recommended plan per Transducer; ties → bigger gain → lower slot), and `rerollOptionsFor(erNeeds, id)` — the one `reroll` job options shape the tab, the panel and `engineView` send, so the worker's cache answers each from the others. No engine imports, so the page and the panel share the engine's exact rule |
| `echoLabView.test.ts` | the pick rule; the engine view naming the same echo as the tab's rule over every full echo (Galbrena); filters, sort, feed groups and their text, line tiers, score bands on the fixture's real best-owner result |
| `cypress/e2e/echoLab.cy.ts` | v3 seeded through `onBeforeLoad` with the unit-test fixture: verdict chips and the no-slot echo fed, KPI → filter, feed groups, search / clear, row detail, Tune / Re-roll / Benchmark render with their (i) panels, every tab inside 412 px at 130 % text, the empty state's CTAs, the empty state (no KPIs, no feed list) for weapons without five echoes, the calculator panel's numbers, its link landing on the re-roll tab with the same echo marked "Re-roll first" |

Rules:
- **One "re-roll first" everywhere.** The panel and the tab both pick with `pickRerollFirst` over every full echo's
  advice (they disagreed before: the panel took the echo whose substats add least, the tab the best gain per
  Transducer). The panel runs `engineView` with `reroll: false` first (numbers in ~0.75 s on the fixture), then the
  same `{ kind: "reroll", characterId, slot }` jobs the tab runs, so the worker's result cache answers the tab at once.
- **The panel runs only where it is displayed.** Upstream renders two Echo Insights panels (desktop sidebar, phone
  bar; CSS hides one) and mounts the calculator's screens hidden (`v-show`). An IntersectionObserver answers at once in
  a browser; a 1 s `getClientRects()` check backs it up — the observer never fires in Cypress's headless Electron
  (like rAF, see the first section). Edits re-run it 0.9 s after they settle; the old numbers dim meanwhile.
- **Single-column grids are `grid-cols-1`.** A grid with no column template sizes its implicit `auto` track to the
  min-content of a `truncate` (nowrap) child, so the panel ran 40 px past its card on a phone (clipped, not
  scrolled — the overflow probe of the page saw nothing). Every one-column state in these components names its track.
- Labels: the app's damage per rotation (`avg per rotation`, `vs R …`), never Riley's DPS; tuning costs approx.,
  Transducer costs the game's rule (since batch 7), tier odds Kuro's.

Things learned:
- With Ryan's larger v3 fonts the echo column needs ~14 rem before "Bell-Borne Geochelone" fits at 1440 px; the
  substat column gives it up (19 rem holds five chips).
- A shared `auto` column in a phone card is a trap: the reason text under the verdict chip sized that column and
  squeezed the echo's set name to "M.". Overlapping two cells in one grid area (start / end) keeps the card's columns
  independent.
- Upstream spec `calculator/echoInsights.cy.ts` "pins the Build Score panel above the strip on a mobile viewport"
  fails on this branch with and without the hook (checked by removing the two hook lines) — inherited.
- Verify pass (2026-10-26): 5 of the 32 "upgrades" on David's export were Crit DMG / ATK copies of Verina's and
  Shorekeeper's Healing Bonus main echo (+2.8 to +17.4 % "damage" for a healer). `keepHealingBonus` closes those
  slots; exactly those five verdicts moved (two Fallacy of No Return → spare, good subs; the Bell-Borne Geochelones →
  worn, a +1.4 % upgrade for Rover, a backup). No damage number moved.

Measured (David's export, Vite dev, headless Chromium): the pass 1.4–2.0 s with 935 engine runs, all 23 benchmarks
3.0–3.4 s, the re-roll tab opened on a character done 3.3 s after load (pass included); the calculator panel (Aemeath)
shows its first numbers after 0.75–1.3 s and its re-roll pick after 3.3–4.0 s. Gates: `vue-tsc`, full vitest, `echoLab.cy.ts` (6) + `phoneLayout.cy.ts` (6),
`vite build` (the `echoLab.worker` chunk emitted, no `import.meta.glob` in `dist/`).

## Echo Lab pass 2: the Tuner plan and "How good is this roll" (track "tuner", 2026-10-31)

Two follow-ups the Echo Lab sections above deferred. Both run as jobs on the same `echoLab.worker` (no new worker
entry: `pass.ts` gained the job kinds `tunerPlan` and `rollQuality`) and use Ryan's levelling table
(`src/echoes/levelingCost.ts`: EXP per level, 10 Tuners and 2,000 Shell Credits a tune) for every cost.

| Piece | Role |
|---|---|
| `tunerPlan.ts` | `tunerCandidates(session)`: every unfinished 5★ echo a Tuner could go into. **Worn** (a built character's slot points at it): every outcome of the lines still to come scored with the echo where it sits (exact up to 1000 outcomes, else seeded Monte Carlo); every line counts. **Spare**: the pass's Tune or Feed target (same pick rule: best pre-score of the expected full echo over the five-echo builds) and its `echoPotential`, counted only when it ends up beating the slot's echo (`expectedUpside` = E[max(0, gain)], new on `EchoPotentialResult`; potentials are now memoised per session, so the pass's answer is reused). Per candidate: cost to +25 (`tuneToMaxResources`, the echo taken at +5 per line), expected gain (relative and damage per rotation), chance it ends up worth keeping (spare: P(beats the slot's echo); worn: null, "it stays on"), p10/p50/p90, and **expected damage per rotation per Tuner**, the plan's order. **Fresh**: every 5★ slot of every five-echo build pre-screened linearly (the pass's per-point prices, 2,000 samples), three times `freshSlots` worked out with the re-roll advisor's 0-lock plan (`linesPlan`: the line model on the blanked echo, read over 20,000 seeded samples against the build as it is; `draw: 5` makes a fresh echo roll all five lines even when the one in the slot is unfinished), the best `freshSlots` (5) kept. Non-5★ and unslottable unfinished echoes go to `leftOut` with the reason |
| `tunerBudget.ts` | pure, page side: the budget (`TUNER_BUDGET_KEY` = `wtplus:echoLab:tunerBudget`, `{ v: 1, tuners, exp, weeklyTuners, weeklyExp }`, whole non-negative numbers or null = not typed) and `planTuners`: steps in damage-per-Tuner order; with a Tuner budget each step is "now" when what is left still covers it (Tuners, and EXP when typed), so a cheaper one further down can still fit after a dear one did not; waiting steps get "Week N" from the typed weekly income, strictly in order, for `WEEKS_AHEAD` (12) weeks, else "later"; candidates adding under 0.5 damage are "not worth a Tuner". Fresh-echo tries the leftover and the weekly income cover |
| `rollQuality.ts` | `rollQuality(session, echoId, target)`: the echo's percentile among every echo of its kind it could have been at its level (its set, cost and main stat; n lines from the thirteen substats, types uniform, values by Kuro's tier odds), scored on the owner's best rotation: where it sits when a built character wears it, else in the given slot (swap recompute as everywhere else). Exact for one line (96 outcomes), else 1,000 seeded samples; ties count half. p10/p50/p90 of the outcomes relative to yours. **Hope for** (fewer than five lines): each substat it can still roll at every tier on top of its lines (`tierScores`'s dead-stat shortcut), averaged by tier odds; lines whose top tier adds under 0.05 % counted as adding nothing. Memoised per session |
| `EchoLabPlan.vue` | the **Tuner plan** tab (`/echo-lab?tab=plan`, third of five): a one-line "what this is", the budget card (Tuners, Echo EXP, an optional weekly income behind a toggle, "Saved in this browser only", Clear), three KPIs (echoes to tune now, Tuners left after, EXP left after), the ordered step cards (echo, owner and slot, +level → +25, then **Expected gain** / **Cost** / **Chance it ends up worth keeping**, each captioned; a Now / Week N / Later chip; "Needs N more Tuners"), "Not worth a Tuner", "Left out", then **Then farm: where a new echo pays most** (owner · slot, the set / cost / main stat to farm, chance a new one beats it, expected gain per try, one try's cost). Phones: the stats become caption-left / number-right rows with their small print on a line of its own |
| `EchoLabRollQuality.vue` | **How good is this roll** at the bottom of an inventory row's detail: "As a +25 echo on X's best rotation, slot n", "Better than N %" (top / bottom 1 % named so: a simulation can't say 100 %) with a rating chip (`ratingOf`: Excellent ≥ 90, Good ≥ 70, Average ≥ 40, Below average ≥ 15, else Poor), a bar with the middle-outcome tick, what a typical one does against yours, and the top three lines to hope for. Rated for the built wearer, else the best owner, else Tune or Feed's target; says so plainly when no build can slot it |
| `useEchoLab.ts` | `runTunerPlan` (module state, cancelled with the rest, kept in the sessionStorage cache next to the pass: an older cache without it reads as none), `runRollQuality` / `qualityOf` per (fingerprint, echo, target) |
| `tunerPlan.test.ts` | costs against Ryan's table; spare candidates = the pass's target and potential; a worn echo (Galbrena wearing `labtune0004`) never loses damage and its expectation equals the hope-for lines' (two code paths); left-out reasons; fresh slots against the re-roll advisor's 0-lock plan (same model, other seed: within 2 points / 6 %), deterministic; the worker job and its cache; roll quality: deterministic, dead lines < 10th percentile, top crit lines > 95th, a one-line echo enumerated exactly with sorted hope-for lines and no flat DEF; the budget planner (storage, order, skip-and-fit, EXP, weeks, horizon) |
| `cypress/e2e/echoLabTuner.cy.ts` | seeded fixture, v3: the plan before and after a budget, Now / Later / Week, remembered after a reload, Clear, the (i); the roll quality block on a worn echo, an unfinished one (hope for) and one nobody can slot; 412 px at 130 % text with the fifth tab spanning the tab grid's last row |

Decisions (made without David, 2026-10-31):
- **Order by damage per rotation, not %.** "Most expected damage per Tuner" ranks by the owner's damage per rotation gained per Tuner, so a carry's +0.3 % beats a support's +2 % when it is more damage; the % is shown beside it. Rotation lengths differ between characters, so this is damage per rotation, not DPS (the Echo Lab's unit everywhere).
- **Whole echoes, to +25.** A step is "finish this echo", costed from its assumed level (+5 per line: echo levels are not imported) to +25. Stopping early when a bad line shows would spend less; the plan does not model that, nor the 75 % EXP / 30 % Tuner refund of feeding a failure.
- **Fresh echoes are a separate list**, not plan steps: they need a drop first. "What is left covers N full tunes" uses the leftover after the plan.
- **No income guessed.** The weekly view only appears when the player types a weekly income.
- **4★ echoes left out** (other Tuners, other EXP table), said so on the page.
- **One list by damage per Tuner, not "echoes on set-up characters first"** (decided 2026-11-02, David delegated it; night
  critic item 18). The 10-31 brief asked for "echoes on set-up characters first, then promising unequipped ones"; the
  build orders one list by expected damage per rotation per Tuner. Kept, because that order *is* the brief's own goal
  ("most expected damage per Tuner"): a worn echo whose rolls add little would otherwise take Tuners from a spare one
  that adds more. A spare echo already counts only what it adds over the echo in its slot (`expectedUpside`), so it is
  never put first for a gain its owner would not see. The page's intro line says the order in plain words ("every echo worth finishing in one order, on a character or spare in your bag: the most
  damage per Tuner first, until your Tuners or EXP run out": a step needs both, so either one can stop the plan); nothing else changed.

Measured on David's export (258 echoes, 23 five-echo builds; only 2 unfinished echoes, which is why the fresh-echo
list exists): the `tunerPlan` job 0.87 s in Node (536 engine runs, on the pass's warm session), 1.07 s in headless
Chromium through the worker after the pass; `rollQuality` 0.8–1.25 s per echo in Node, 1.0–1.2 s in the browser
(1,000 samples + up to ~80 hope-for scorings). Nothing else moved: the pass's numbers are unchanged (`echoPotential`
only gained `expectedUpside` and a session memo). Gates: `vue-tsc`, vitest `src/sim` (72 files, 734 tests) with
`tunerPlan.test.ts` (16), `echoLabTuner.cy.ts` (3) + `echoLab.cy.ts` (6) + `phoneLayout.cy.ts` (12), `vite build`
with `ROLLDOWN_WORKER_THREADS=4` (no new worker chunk, no `import.meta.glob` in `dist/`).

## Farm next — which slot to farm for the most damage, `/echo-lab?tab=farm` (track "farm-next", 2026-11-02)

The Tuner plan's "Then farm" list priced a fresh copy of the echo already in a slot, for the five most promising slots.
**Farm next** (fourth of the Echo Lab's six tabs) does it for every slot of every five-echo build, picks *what* to
farm there (Sonata, cost, main stat), and adds the team figure. Two job kinds on the same `echoLab.worker` (no new
worker entry: `pass.ts` gained `farmNext` and `farmTeam`).

| Piece | Role |
|---|---|
| `farmNext.ts` | `farmNext(session, options)`. Per slot of every five-echo build: **candidates**, then each scored as a +25 echo with no substats (one engine run: "the main stat and set alone"), then the best one rolled out (the runner-up too when its main-stat-alone score is within 0.5 %). Per row: the target, the echo there now, own expected gain per try (keeping the better echo), damage per rotation, chance a new one beats yours, p10/p50/p90 of the change, tries per win, one try's cost (`tuneToMaxResources(0)`: 50 Tuners, +0 → +25), every other main stat with its main-stat-alone gain (or why the swap rules close it), and the team figure. `farmTeam(session, characterId, slot)` works out one pending team figure, reusing the session's slot plan |
| candidates (`setGroupsFor`, `speciesOf`, `mainStatsOf`) | the slot's cost (the cost layout stays); slot 0 only another copy of the main echo (its Sonatas from Ryan's `mainEchoesData[...].sets`); a species no other slot wears; every Sonata with such an echo at that cost whose bonus selection keeps every bonus the build has, **grouped by the selection it gives** (a slot that feeds no bonus has one "any Sonata" group; a 4 + 1 layout's odd slot also gets "completes the 5-piece"); every main stat of `statsTable[cost]`. `slotChecks` then applies the Echo Lab's swap rules (ER tolerance, Healing Bonus), so a support's Energy Regen main is never traded away |
| the roll-out (`lineTable`, `lineModel`, `rollout`) | each of the 13 substats at every tier scored exactly on the candidate echo (its clone made once with `swapInto`, only the inventory record changes per line), then `draw` (5) distinct lines, types uniform, tiers by Kuro's odds, put together by the line model (next section): `ctx / base × factor − 1` against the build as it is. One line is enumerated exactly (96 outcomes); five are read over 20,000 seeded samples. Shortcuts that move no number (checked against every tier of every stat scored straight through the engine on all 115 of David's slots, verify 2026-11-02): substats with a per-point price of exactly 0 on the build (the pass's `perPointOf`, memoised) are only *likely* dead, so `confirmDead` scores their top tiers five lines at a time on the candidate echo and skips them only when that moves nothing (a price of 0 on the build alone was not enough: Shorekeeper's Energy Regen counts again once the echo that carried her past a threshold is gone, +0.06 points on one slot); a stat whose top tier scores the empty echo's score adds nothing at any tier (damage never falls as a stat grows); a stat whose lowest and highest tiers lie on one line through "no line" is read off the line (damage is linear in one stat, bent only by caps; on David's export only Crit Rate (17 times) and Energy Regen (11) bent, across 125 roll-outs). Every candidate's main stat is scored (main stats priced 0 no longer share one scoring, for the same reason). **Until the line model these lines were added up, which ran low**: a sum leaves out how lines multiply (Crit Rate × Crit DMG, ATK × DMG Bonus). Whole five-line echoes scored by the engine (verify 2026-11-04, David's export) came out higher on every top slot: a median of 13 % on the 30 best own rows (1,500 tries each, from +3 % to +39 %) and from +2 % to about +75 % on the 6 best team rows (800 tries each), with chances 0–3 points low, and the gap was widest where the gain was smallest. The next section measures the sum against what replaced it |
| team figures | the /account rules (`createTeamScorer` from `account/investPlan.ts`): the character's strongest team you can field (every team candidate scored once per session, the rankings' own scorer), skipped with the reason when that team runs another saved build; otherwise the same line model with **every line a team re-score** (`scoreTeamCandidate`, team buffs from the real members per the page's switch) and the same seeded tries, so own and team read one set of outcomes. Team expected gain = E[max(0, team change)]. Up front only for the 8 most promising slots (own expected gain × the character's share of that team's damage: on David's export this picked 6 of the true top 8; all 105 team figures took 2,495 team runs, about 25 × the whole list), the rest **"Work it out"** per row (`farmTeam`, ~20 team runs) |
| `farmView.ts` | pure, no engine imports: `FARM_ASSUMPTIONS`, `sortFarmRows` (team gain first, then the rows without a team figure by own gain; or own gain), `filterFarmRows`, `farmCharacters`, `withTeamResult` (a figure asked for later), the words for a target ("Cost 3 · Spectro DMG", "Any Sonata: this slot is not part of a set bonus", "Molten Rift: completes the 5-piece"), blocked reasons, tries |
| `EchoLabFarm.vue` | the tab: a one-line intro, the "drop odds are not modelled" note, progress with a bar, the one-try cost once ("One try, a new 5★ echo levelled from +0 to +25, costs 50 Tuners, …"), a Character select and a Team gain / Own gain switch, then ranked cards (12 a page): rank, portrait, slot · cost, "Farm first" on #1; a **Farm** box (main stat, Sonata, the echoes to farm, what is in the slot now); **Team gain per try** (or "Work it out", or why there is none), **Own gain per try**, **Chance a new one beats yours (own gain)** (own rotation, so a row ranked by team gain can still read 0 % here; "100%" only when the main stat alone already beats yours), **Cost of one that beats yours** (Tuners and EXP times the tries); "Details and other main stats" (the rotation, the p10–p90 spread in words, the main stat alone, every other main stat for the slot). Phones: one stat a line, caption left, number right |
| `useEchoLab.ts` | `runFarm` / `runFarmTeam` / `farmTeamOf`, module state, cancelled with the rest; the list and the team figures asked for ride in the sessionStorage cache next to the pass (an older cache without them reads as none). A team figure is kept under the team-buff switch it was worked out under (`farmTeamKeyOf`, and on each cached figure): one that lands after a flip is never read as the other switch's (a "Work it out" flipped at once showed the switch-on +697 as the switch-off figure, +491, and the tab copy brought it back after a reload; 2026-11-08 hunt F6), and a cached figure without its switch is left out |
| tab strip | six tabs: two a row on a phone, three a row from `sm` to `xl`, one row from `xl` (a single row of six ran past a 768 px tablet at 130 % text, verify 2026-11-02) |
| shell | `paletteCommands.ts`: **"Which echo should I farm next?"** → `/echo-lab?tab=farm` (the page now follows a `?tab=` change while open); `plusPages.ts` Echo Lab keywords "farm", "farm next", "main stat"; the Tuner plan's "Then farm" list links to the tab |

**Main-stat drop odds are not modelled.** The brief allowed them only from a verifiable released source per cost,
cross-checked in two places. Searched 2026-11-02: no Kuro source gives main-stat odds per cost (the KR product info
behind `TIER_WEIGHTS` covers substat tiers only), and the guides found give only which main stats each cost can roll,
not how often. So every figure is "if you get this main stat", the tab says so above the list, and the other main
stats sit in each row's details with their own figures.

Decisions (made without David, 2026-11-02):
- **Against the echo as it is.** Farm next compares the fresh echo with the build as the engine scores it, so another
  main stat or Sonata compares fairly. The Tuner plan's fresh list and the re-roll advisor used to compare two sums on
  one blanked echo; since the line model (next section) all three compare against the build as it is.
- **Keep it if it beats yours.** Own and team gains are E[max(0, change)]: a try that loses is fed back. The refund
  of feeding it (75 % EXP, 30 % Tuners) is not counted, as in the Tuner plan.
- **Team gain first, as /account.** A support's own gain says little (Qiuyuan +1.74 % own, +0.03 % team on David's
  export); team figures are exact or absent, and rows without one rank after, by own gain.
- **The best main stat by expected gain, among the best two by main stat alone.** Rolling out every main stat would
  triple the work; a second one is rolled out only when it is within 0.5 % before substats.
- **No Energy Regen floor here.** The swap rules keep a support's ER main stat; the re-roll advisor's ER-need scoring
  is not applied to the fresh echo's lines (the team engine ignores ER anyway).

Measured on David's export when the track shipped, with the added-up line model the next section replaced (258 echoes,
23 five-echo builds, 115 slots, the box shared with 15 other agents, so slow): the list 2,783 engine runs (299 of them the per-point prices the pass already holds on the page; 3,165 since the verify
made the dead-stat shortcut exact, +15 % on the page) plus 96 team
rankings and 175 team runs for the eight team figures, 14.8 s in Node; ~25 s in headless Chromium after the pass. A
team figure on request ~20 team runs (116, 1.8 s in Node, on a fresh worker after a reload: it ranks the teams first). The top of the list: Brant slot 3, an Energy Regen Tidebreaking Courage echo
instead of his Fusion one, +0.86 % team per try (26 % of tries beat his); Rover's main echo, a Crit Rate Bell-Borne
Geochelone instead of Crit DMG, +7.47 % own (no fieldable team). Gates: `farmNext.test.ts` (10: echo data; the slot
rules on Zani and Galbrena; an ER main never traded; a 4 + 1 layout's odd slot completing the 5-piece; **a one-line
fresh echo equal to the exact enumeration of its 96 outcomes through the engine**, main stat alone and chance too; the
line shortcuts; the roll-out; the ranking and `sortFarmRows`; a team figure that is one exact team re-score with no
substats, a pending one on request equal to the up-front one; the worker job and its cache), `cypress/e2e/echoLabFarm.cy.ts` (3).
The `echoLab.worker` chunk grew from 3.53 MB to 4.67 MB (the team side: `resolveTeam`, the team rotation engine and the
team presets now ride in it); an IIFE worker can't split it off, so `worker.format: "es"` (first Echo Lab section) would
be the way to load it only when a team figure is asked for.

## One line model for the Echo Lab: whole echoes as the engine scores them — `src/sim/echoLab/lineModel.ts` (track "line-model", 2026-11-04)

Three places need to know what several new substat lines do without an engine run per outcome: Farm next (20,000 tries a
slot), the Tuner plan's "Then farm" list, and the re-roll advisor's plans that re-roll two or more lines. They all added
the lines' single values, which ran low: Crit Rate with Crit DMG is a product in the damage formula, ATK with a DMG Bonus
multiplies, and a sum sees none of that. "Chance it beats yours" ran low too, and close rows could swap place. All three
now read one model.

| Piece | Role |
|---|---|
| `lineModel.ts` | pure, scores come in through a callback, so a build and a team read the same model. `lineTable` and `confirmDead` (moved from `farmNext.ts`; `lineTable` takes the stats that can roll) give each stat at every tier alone on the echo; `lineModel(ctx, table, scoreLines, draw)` scores **every two stats that count together at their top tiers**, one engine run a pair (none when one line is drawn: the table is then the whole answer; pairs whose top tiers multiply to under 1e-8 are left out); `lineFactor(model, lines)` is what an outcome multiplies the echo's score by; `lineOutcomes(model, base, pool, draw, samples, seed)` gives (change, weight) pairs, every outcome when there are no more of them than `samples`, else seeded tries |
| the formula | `ctx × Π(1 + line)`, then for each two lines `× (1 + R × s₁ × s₂)`, where `R` is what the two scored together add beyond their product at the top tiers and `s` is the line's share of its stat's top value over `(1 + line)`. A two-stat term of the damage formula is linear in each stat, so this is exact for two lines: `R` is above 0 for Crit Rate with Crit DMG, below 0 for two stats that add inside one part of the formula (ATK % with flat ATK, a DMG Bonus with another), 0 across parts. The multiplying carries three or more lines; what is left after that is the error measured below |
| `linesPlan` (`rerollAdvice.ts`, was `additivePlan`) | the model on top of the locked lines, each outcome against `base`, the engine's score of the build. Two re-rolled lines now enumerate their outcomes instead of sampling them |
| `rollout` (`farmNext.ts`) | takes the model; own and team read the same seeded tries as before. `method` is `"exact"` for one line and `"modelled"` for more, on `FarmRow`, `LockPlan` and `FreshSlot` (it was `"additive"`, and `"exact"` for an enumerated pair the model read; no page shows it) |
| `lineModelNote.ts` | the words the pages' notes share, what the model does and how close it was measured. No imports, so `farmView.ts` stays free of the engine |
| `useEchoLab.ts` | `CACHE_VERSION` 3: an older tab's copy and an older saved result are dropped, pass and all, so old figures never sit beside new ones. A saved-result slot reads `CACHE_VERSION` as its schema, so one bump covers both |
| `lineModel.test.ts` | the model on a formula with the three ways lines meet (which pairs are scored, their signs, exact at no line, one line and a top-tier pair, within 0.01 % on 3,000 five-line echoes where a plain product is over 20× further off); then **whole outcomes through the real engine on the public fixture**, drawn with the shipped code's own seed so each try compares one to one: Farm next rows (and the row's figures read again from the same model), `linesPlan` with 2 and 0 locks, a team figure. Every try within 0.03 points, the means within 0.01 points, the chance within 1.5 points, a sum at least 5× further off |
| `cypress/e2e/echoLabFarm.cy.ts` | the (i) says what was measured and no note says gains run low; a saved list with `v: 2` is dropped and worked out again, with a control that the same change at the current version does show |

**Measured on David's export, 2026-11-04.** Whole outcomes through the engine, paired one to one with what each model says
for the same lines, so the table holds model error alone. Worst and typical figures across every row of each list (points
= percentage points of the gain; own 115 slots × 2,000 echoes, team 105 × 1,000, fresh 115 × 1,000, re-roll 456 plans × 1,000):

| | Expected gain, worst row | Expected gain, 30 best rows, typical | Chance, worst row | One try, typical (RMS) |
|---|---|---|---|---|
| Added up (own) | 0.26 points low | 12 % low | 4.5 points | 0.25 points |
| Multiplied alone (own) | 0.10 points low | 3 % low | 2.0 points | 0.09 points |
| **The line model (own)** | **0.003 points** | **under 0.1 %** | **0.1 points** | **0.0006 points** |
| Added up (team) | 0.12 points low | 25 % low (rows above 0.05 points) | 5.2 points | 0.08 points |
| **The line model (team)** | **0.0001 points** | **under 0.1 %** | **0.6 points** (rows gaining 0.02 % or less) | **0.0002 points** |
| The old sum-against-sum (fresh) | 0.29 points low | 9 % low | 4.7 points | 0.50 points |
| **The line model (fresh)** | **0.003 points** | **under 0.1 %** | **0.0 points** | **0.0006 points** |
| The old sum-against-sum (re-roll plans) | 0.27 points | 2 % low, 20 % low to 23 % high on single rows | 6.1 points | 0.18 points |
| **The line model (re-roll plans)** | **0.003 points** | **under 0.1 %** | **0.1 points** | **0.0003 points** |

Two stress runs: re-roll plans with every character's Energy Regen need set 6 points above what they have (the ER deficit
factor in every score): worst 0.003 points, chance 0.33 points. Every echo on the account given a top Crit Rate line, so most
builds sit at or past the crit cap: worst 0.0003 points, chance 0.33 points. The pages quote this as "within 0.01 percentage points of
these gains and 1 percentage point of these chances", on one account and on the same tries. Nothing says a sign: the model can read slightly high or low.
Sampling is the larger error on a shown figure, and the pages say so: against 400,000 tries of the same model, the Farm list's 20,000 tries sit up to
0.046 points off on a gain (15 of 115 rows past 0.01 points; Chisa slot 3 shows +2.315 % for a long-run +2.360 %) and up to 0.95 points on a chance. So rows a
few hundredths apart can still swap place on the draw of their seed, whatever the model does.
What the pairs leave is anything three stats do together. The worst rows are all Mornye's; why was not looked into.

**What it costs.** Node, the two versions back to back on a box at load 8–10: the Farm list 8.3 s → 10.4 s (3,051 → 5,775
engine runs), the eight team figures up front 1.2 s → 1.8 s (185 → 346 team runs), a team figure on request 27 → 48 team
runs. The re-roll advisor got faster, 7.0 s → 5.6 s for 15 echoes (6,373 → 5,144 runs), because its plans now use
`lineTable`'s shortcuts. The Tuner plan 1.3 s → 1.5 s. All 105 team figures take 4,581 team runs instead of 2,495.

**What moved on David's export.** Gains rose (a median row by about 60 %, since small gains ran lowest; the ten best own
rows by 3 to 12 %), so order moved mostly among rows within a few hundredths of a point. The eight slots that get a team figure up
front are the same eight. Page order: Brant slot 2 passes Lupa slot 4 (#4/#5), Carlotta slot 3 passes Chisa slot 3 (#7/#8),
the top three hold. Two slots changed target because the runner-up main stat won on the better figures: Aemeath slot 3 Fusion
DMG → ATK %, Zani's main echo ATK % → Spectro DMG. The Tuner plan's "Then farm" list keeps its first four and takes Zani
slot 5 for Chisa slot 3. The re-roll advisor, with his saved teams' Energy Regen needs: no echo's recommended plan changed,
no character's "re-roll first" changed; nine echoes' lock plans changed order below the top.

Decisions (made without David, 2026-11-04):
- **Pairs, not multiplying alone.** The brief expected `Π(1 + v)`, which the farm-next verifier measured at 0.003–0.08 points
  on a few rows. Across every row it is still 9 % low on an average row and 28 % on small gains, because a product gets only
  part of the Crit Rate with Crit DMG term: correcting that one pair alone took the average error from 10 % to 1.5 %. One
  engine run per two stats takes the worst row from 0.10 to 0.003 points for +25 % on the Farm list.
- **Against the engine's score of the build, on both other callers too.** Sum against sum (new lines minus current lines,
  on one blanked echo) put the model's error on both sides: per try it was twice as far off as a sum against the build's
  real score (0.50 against 0.25 points on fresh echoes). So an outcome is `ctx × factor` over `base`, which has no error.
- **Three times the slots for "Then farm".** The linear pre-screen had a true top-five slot tenth (Zani slot 5) and only the
  top eight got worked out. It is still a screen; fifteen slots give the right five here for +0.2 s.
- **Not used: every try through the engine.** It would be unbiased, and is what the check above does, but 20,000 tries × 115
  slots is half an hour in Node. A few hundred tries a slot would be noisier than this model is wrong.

## Set lab — which set is truly best for this character, `/echo-lab?tab=sets` (batch 3c, track "set-lab", 2026-11-04)

The optimizer answers "best from what I own", which depends on what dropped. **Set lab** (fifth of the Echo Lab's seven
tabs) answers "which set is best for this character, all else equal": the five echoes they wear, main stats, substats and
levels held, only the Sonata labels changed, every layout the game allows, on their best rotation. Two job kinds on the
same `echoLab.worker` (no new worker entry: `pass.ts` gained `setLab` and `setLabTeam`). Read-only: the one write is the
optimizer's set filter, behind a confirm that names what it replaces.

| Piece | Role |
|---|---|
| `setLab.ts` rules | `allLayouts()`: from the app's own lists (`oneSetBonuses` … `fiveSetBonuses`), each Sonata left out or at one of its piece counts, five slots at most: 1,190 layouts today (31 five-pieces, 155 3 + 2, 465 2 + 2, the 1-piece riding on what leaves it a slot, and the smaller ones). A test runs every one through `getSetBonusEffects` and checks it gives exactly its bonuses. `validateLayout` refuses the rest (no such piece count, more than five, a Sonata twice, an unknown name). `placeLayout` seats a layout on this build: a Sonata counts one echo per name, so it needs enough different echoes of that set at these costs (`speciesOf`, a small backtrack); the seating keeps the main echo where it can, then as many echoes as it can. Layouts that can't be made are refused and counted (13 on Cartethyia's 4-1-4-1-1) |
| `withSetLabels` (`core.ts`) | the clone: every slot inline data with a new `echoSet` (`withSlotRecord`'s form, so an echo a teammate also wears keeps its own label on them), through upstream's `resolveCandidateEchoPointersConfig`. A pinned `setOverride` is lifted, since comparing bonuses is the point. A free slot's label is null ("any Sonata") |
| `setLab.ts` scoring | one engine run per distinct set of bonuses (`effectKey`: a bonus made only of always-on passives is its modifiers, so Molten Rift 2 and Flaming Clawprint 2 are one run; anything with a switch is its own name): about 560 runs for 1,190 layouts. Per layout: damage against the build as it is, the figure if no condition holds (`floorGain`), Energy Regen (`menuEnergyRegen`, once per always-on ER total), Healing Bonus points, the main echo, how each condition was counted. `groupKey` folds layouts that read the same into a row: anything with the same 3- or 5-piece and the same numbers, and any 2-piece-only layouts with the same numbers, so a 2-piece that adds nothing here is never a row of its own, while every 5-piece keeps one (two that do nothing for you can differ for the team). About 100 rows |
| team figures | /account's rules through `teamSideOf` (now exported from `farmNext.ts`, its session memo shared) and `createTeamScorer`: one exact re-score of the strongest team you can field, or no figure with why. Up front for your layout, the eight best rows by own gain and every 5-piece that reaches teammates (`TEAM_BUFFS`, the ones `resolveTeam` hands out); the rest on request, `setLabTeam` (one row, or "Work out these N"). `layoutImpact` squares a teammate's Team Buffs panel with the layout first (see below) |
| `setLabView.ts` | pure, no engine imports: `SET_LAB_ASSUMPTIONS`, layout names and shapes, `filterSetRows`, `sortSetRows` (team, own, or own with no condition held), the words for a condition and for Energy Regen |
| `EchoLabSets.vue` | the tab: a Character select (shared with the Re-roll tab through `?character=`), the answer in a sentence with its other end ("If no condition holds, the best for their own damage is …"), Show (Every layout / 5-piece / 3 + 2 / 2 + 2), Rank by (Team gain / Own gain / Own, conditions off), "Only layouts my main echo can carry", ranked cards 12 a page. A card: Team damage vs yours, Own damage vs yours, Energy Regen (red, with the need, when the layout falls under what the saved teams need), Healing Bonus when it moves, **How its conditions were counted** with the game's text and the figure if they never hold, the main-echo note, a link, Details (what it gives, echo by echo, what you own of it, the layouts with the same result). Phones: one stat a line, as Farm next |
| `useEchoLab.ts` | `runSetLab` / `setLabOf` / `runSetLabTeams` / `setLabTeamOf` / `cancelSetLab`, keyed by account state, character and the team-buff switch. Its own run counter, because picking another character starts a run while the old one is still cancelling (the shared `run()` would reset the status under it). Not in the session or saved caches: one job is about a second, and rows are many |
| shell | `paletteCommands.ts` **"Which set is best for this character?"** → `/echo-lab?tab=sets` (the calculator's character); `plusPages.ts` keywords. `EchoLabFarm.vue` takes a `focus` character for the link |

Decisions (made without David, 2026-11-04):
- **The main echo is held, and the row says so.** A layout with no free slot needs an echo of its set in slot 0, and most main
  echoes aren't. The brief said only the labels change; `core.ts` already says a different main echo is a different build; and
  a rotation names its echo per action, so another main echo can't be scored exactly: its buff swaps, its hit stays. So the
  ranked figure is the set alone, with the main echo's buff and hit kept, tagged **Needs another main echo**, and beside it the
  figure for that set's best main echo, scored through upstream's main-echo recompute and labelled as such. "Only layouts my main
  echo can carry" hides those rows. The gap is real: Brant's top own row reads +8.18 % held and +0.71 % with the echo the set allows.
- **Conditions: your switches for your layout, on at most stacks for every other,** which is what the swap badges do
  (`resolveNewlyActiveSetPassivesOverride`), and this engine has no uptime. That favours what you don't wear, so: a build wearing
  its layout below its best also gets the row "…, every condition met" to read the others against (Zani's export layout reads
  +16.7 % that way, and ranks 61st without it), each row prints its conditions in the game's words and the figure if they never
  hold, and a third ranking sorts on that.
- **One condition is checked, not assumed.** Tidebreaking Courage's +30 % needs 250 % Energy Regen, a plain switch in the set
  data, so "on" credited it to everyone (Chisa +20.9 %). `ER_GATES` reads the layout's own Energy Regen instead. Nothing else
  can be read from a build: whether a kit inflicts Havoc Bane, gains a Shield or holds 0 energy is not in the data, so those rows
  can read high, and say what they assume. A switch you left on under 250 % stays yours (your layout reads 0 whatever it holds), the
  row says the build doesn't reach it, and no "every condition met" row appears, since that would read below yours.
- **Team gain ranks first where there is one,** as /account and Farm next: a support's own gain says little (Chisa +24.95 % own,
  +0.42 % team on one layout). A ranking you tap stays across characters.
- **Your layout is what the engine scores:** the stored `echoSetBonus`, pinned or not, drifted from the labels or not. It reads 0
  by being the build itself, and a test runs the same echoes through `withSetLabels` to the same digit.
- **The optimizer link replaces the filter,** behind `useConfirm`, which names the filter it replaces (a saved filter has no undo;
  the same sets already there skip it), and links only rows with a set; your own layout links to Farm next, which keeps the
  bonuses you have. `setCharacterData` is not used: lodash `merge` keeps a longer old array's tail, so a two-set filter over four
  left the last two on. It changes the character record and the calculator's active character, so the account fingerprint moves
  and the Echo Lab works its pass out again on the way back.
- **A teammate's Team Buffs panel is squared with the layout.** `resolveTeam` keeps a panel that names the team verbatim, ticks and
  all (with team buffs off, every panel), so left alone a 5-piece buff the layout gives up stayed on the teammate. The first pass
  shipped that: on David's export Qiuyuan's top row read +0.89 % team while it cost Sigrika the Moonlit Clouds she wore it for,
  really −5.24 %, and five other supports read the same way round. `layoutImpact` now unticks a given-up buff on those panels (on
  the record and on its saved builds, since a team can run either), unless the team's other member wears that 5-piece too. A
  5-piece the layout takes on can't be added the same way, because a panel holds stacks and a receiver, so a layout with one the
  panel doesn't tick has no figure and says whose panel. That is /account's rule: exact, or absent with why. A figure for those
  would need `resolveTeam`'s `providedBy` exported.
- **A set's own hit** (`echoSetAttacks`: Midnight Veil's Outro hit) comes out of the rotation when a layout gives up the bonus
  behind it, and only then. A rotation that never played it stays as it is, and the bonus says the own figure leaves it out.

Things learned:
- A slot that points at the inventory carries a blank placeholder, so a test edit there changes nothing. The first Crit-only test
  did that on fixture Zani, who also sits at 120 % Crit Rate, over the cap: two no-ops compared equal and it passed. It now edits
  the inventory record, strips the Crit Rate lines on both sides so the 25 lands under the cap, and a mutation (24 for 25) fails it.
- Measured with mutations, since a pass alone proved little here: ignoring the labels, losing a substat line in the clone, a too
  coarse `effectKey`, no Energy Regen gate, no species rule, and `setCharacterData` for the filter each fail a test.

Left out: a team's own action list keeps a set hit a layout gives up (only the character's rotation is adjusted); a 3-piece's
team buff (Law of Harmony) is not handed out, because `resolveTeam` counts five pieces; the assistant's `echo_lab` tool does not
read this tab.

Measured on David's export (23 five-echo builds, box shared with other agents): a character 0.6 to 1.2 s in Node, 2.6 s for the
first (the team ranking, then memoised), 551 to 769 engine runs and 15 to 23 team runs (117 for the first); 14,162 runs for all 23.
Your layout read exactly 0 on all 23 builds and on all 21 with a team; a second reviewer's hand-built records matched all 27,334
layouts on those 23 builds, own damage and Energy Regen, with no difference, and an independent per-Sonata brute force of the seating
agreed on 12 cost shapes; the account unchanged. Gates: `setLab.test.ts` (45), `cypress/e2e/echoLabSets.cy.ts` (7).

## Convene history, pity and the banner calendar (track "convene", stage 1: data layer) — `src/sim/convene/`

Import the player's Convene (gacha) history straight from Kuro, keep it past the game's six-month window, read pity /
50-50 / luck off it, hand the state to upstream's odds simulator (`src/convene/simulateConvene.ts`, driven by
`ConveneView.vue`), and list every released banner from Kuro's own news feed. The UI and the pull advisor are stage 2
(next section). Every request detail was checked against public importers first — the URLs are in the file headers
(wuwatracker `import.ps1` / `import.sh`, juliy819 `fetcher.rs` / `parser.rs`, GoneTone `gacha_fetcher.dart` /
`record_merge.dart` / `gacha_types.dart`, ningnao `gacha.rs`, lyndon0na `wuwa_gacha.py`).

| File | Role |
|---|---|
| `pools.ts` | the 13 `cardPoolType`s (1 Featured Resonator — Anniversary banners share it — 2 Featured Weapon, 3/4 Standard, 5 Beginner (pity 50), 6/7 Beginner's Choice, 8/9 New Voyage, 10/11 Collab, 12/13 Reverb), hard pity 80 / 10 (Kuro's article 758), which pools flip a 50/50 (1, 8, 10, 12) or always give the featured item (weapon pools); the five standard 5★ resonators by `resourceId` (1104 Lingyang, 1203 Encore, 1301 Calcharo, 1405 Jianxin, 1503 Verina) and name |
| `gachaImport.ts` | `parseConveneLink` (all four `aki-gm-resources(-oversea).aki-game.(net\|com)` hosts, a link buried in text — the last wins, a cloud link's top-level query — the fragment wins, JSON escapes, a bare `player_id=…` query; region from `-oversea` → `svr_area` → TLD → CN ids start with 1), `manualConveneQuery` (console players), `extractConveneLinkFromLog` (Client.log plain or XOR-obfuscated — odd byte ^ 0xA5, even ^ 0xEF — and the KRSDK debug.log; bytes or pasted text), `fetchConvenePool` / `fetchConveneHistory` (POST JSON `{playerId, cardPoolId, cardPoolType, languageCode: "en", recordId, serverId}` to `gmserver-api.aki-game2.net` / `.com`, `credentials: omit`, `referrerPolicy: no-referrer`; one pool at a time, 350 ms apart; stops after code -1 expired or -4 unknown server), `mergePoolRecords` / `mergeIntoHistory` / `importConveneHistory`, the compact storage codec, `parseConveneFile` (WuWa Tracker exports — UTC → CST — and our own backups) + `exportConveneBackup`, `CONVENE_LINK_ERRORS` / `CONVENE_IMPORT_ERRORS` (user-facing lines) |
| `pity.ts` | `poolPity` / `historyPity`: 5★ pity (0–79) and 4★ pity (0–9, reset by a 4★ or 5★), each 5★'s pity and outcome (won / lost / guaranteed / unknown / featured / standard), the guarantee, 50/50 win rate, averages over complete intervals, luck percentiles from upstream's own pity curve (`luckPercentile`: exact convolution ≤ 60 intervals, normal beyond; `coinFlipPercentile`), a cross-pool 5★ timeline, Astrite value; `isLikelyTruncated`; `simulatorPrefill(pools, mode)` → `{ startingPity, guaranteedNextFeatured, clamped, certain }` for the simulator's Advanced panel |
| `banners.ts` | Kuro's news feed (`…/json/G152/en/ArticleMenu.json` + `article/<id>.json`): `parseConveneArticle` (every notice format since 2024-06), `buildBannerList` (fold duplicates, resolve starts, version / phase labels, released only, newest first, on a chosen server clock — `SERVER_REGIONS`), `versionReleases` / `releasedVersionOf` (each version's go-live time from its patch-notes entry in the menu), `liveBanners`, `featuredRuns` (rerun gaps), `linkRecordsToBanners` (pull → banner), `loadBanners` (seed ∪ localStorage cache, 24 h stale-while-revalidate — 1 h while a version-update banner waits for its release (`awaitingRelease`); offline → cached or empty list + message; `listAll` for a caller that filters on its own live clock), `unreleasedArticleIds` |
| `items.ts` | Kuro's English names → the app's character / weapon keys (case / spacing / punctuation-insensitive over `characters.ts` and `weapons.ts`; Rover forms skipped) |
| `data/bannerSeed.json` + `tools/emitBannerSeed.ts` | GENERATED — every Convene notice parsed (132 notices, 160 notice banners folding to 158 on 2026-10-12, 60 KB) so a first visit fetches only the menu; regenerate with `npx tsx src/sim/convene/tools/emitBannerSeed.ts [--update \| --from <dir>]` (`--update` starts from the current seed: one menu request plus the notices it lacks); a notice still announcing an unstarted banner is held back (the app fetches it once live); also carries `releases` (version → patch-notes time, 1.1–3.7) |
| `*.test.ts` + `__fixtures__/kuroNotices.json`, `kuroArticleMenu.json` | 60 tests, no live network: link parsing on every host variant, plain + XOR logs, the API mocked (body, endpoints, -1 / -4 / HTTP / malformed / offline / abort), merge / dedupe / idempotence / an empty answer never deletes, storage refusals, files; pity on synthetic histories; banner parsing on trimmed REAL notices (four with their full HTML), SWR with a mocked feed; the shipped seed decodes, is all released, and every featured item resolves to an app key |

Storage: `wtplus:convene:history` (`{ v: 1, active, players: { <playerId>: { region, updatedAt, imports[≤30], pools:
{ "<type>": [[time, resourceId, quality, name], …] } } } }`, oldest first, a multi-pull's records in pull order) and
`wtplus:convene:banners` (`{ v: 1, fetchedAt, articles, releases }` — only the notices and release times the seed
lacks; `releases` is optional, so a cache written before 2026-10-26 still decodes).

Rules:
- **The record link is a bearer token.** It never goes into the app's route, hash or query (`vercel.json` forwards page
  views to analytics), is never logged, never persisted; error messages never echo it. Only the player id is stored
  (`maskPlayerId` for display). The UI must keep the link in component state and send it nowhere but Kuro's API.
- **Merge, never replace.** An expired or bogus token can answer `code: 0, data: []`; an empty pool changes nothing.
  Records match per timestamp batch: pool + time + item (id when both sides have one, else the name) + position among
  that batch's identical items; a batch only one side has is taken whole. Re-imports add nothing.
- **Never overwrite what can't be read.** A corrupt or newer-version history makes the import refuse before any request;
  the history is re-read after the (slow) fetch so a second tab's import isn't lost.
- **Released content only.** A banner is listed once its start has passed on the chosen server clock; the seed tool holds
  back notices that still announce an unstarted banner. A banner that opens "with the version update" starts at that
  version's patch-notes entry; until the menu has one it is not started (48 h after its notice the publish-time
  estimate stands in, so a renamed title can't hide a running banner for long).
- **Pity numbers:** Kuro's are 80 / 10 (50 on the Beginner banner); upstream's empirical curve reaches 100 % on pull 79,
  so `simulatorPrefill` caps a counter of 79 at 78 and says so (`clamped`).

Things learned:
- Kuro answers `code: -4, "当前serverId查询不到区服信息!"` for an unknown `svr_id` (probed with made-up ids): the server id is
  validated, so the manual path needs it. The POST response carries `access-control-allow-origin: *` like the preflight;
  so do both news endpoints. Verified from headless Chromium through the dev server (seeded loader: one request).
- Record times are the CST (UTC+8) wall clock on every server (GoneTone converts WuWa Tracker's UTC instants with a fixed
  +8); banner times are "server time" (America UTC-5, Europe UTC+1, Asia / HMT / SEA / CN UTC+8). Linking uses both.
- The API lists newest first, inside a 10-pull too — every importer reverses the whole list. A pool's history is a
  6-month window, so the first 5★ of an old account is a lower bound (`isLikelyTruncated`: oldest pull more than 150
  days before the first API import) and kept out of averages; its 50/50 is "unknown".
- Notices: "Version 3.7 update - <end>" has no start minute. Kuro posts that notice the DAY BEFORE release (16–25 h
  early on every version 1.1–3.7; 3.7's at 11:15 CST on Sep 29, servers open Sep 30 11:00 after a 04:00–11:00
  maintenance), so the notice's publish time read 22 h early — the verify pass (2026-10-26) moved the start to the
  version's patch notes (menu titles "Version 1.1: … Patch Notes", "Patch Notes for Version 2.1: …", "Patch Notes for
  Wuthering Waves Version 3.7: …", 3.5's "… Content Overview"; posted at 10:00 CST since 2.1). The publish-time estimate
  (never before the end of the phase it replaces; every such banner of one version shares the earliest start — 3.6's
  Qingxiao notice went up three hours after Denia's) is now only the fallback. Per-phase notices (3.1+) sometimes drop a banner's header line or prefix it with
  an NBSP; single-banner notices are posted beside them and fold into one banner. 1.0's Jiyan banner was never in the
  feed. Kuro posts some notices the evening before release (2.3's at 18:16 CST), so those starts read a few hours early.
- Collab pity is shared per collab campaign, not across campaigns — not modelled (one campaign so far).

Stage 2 (UI) hooks: `/convene` gets an import panel (paste link / drop Client.log / manual ids / WuWa Tracker file),
per-pool pity cards, the 5★ timeline and the banner calendar; "use in simulator" needs a one-line hook in upstream's
`ConveneView.vue` that reads `simulatorPrefill(...)` into its `startingPity` / `guaranteedNextFeatured` refs.


## Convene UI and the pull advisor (track "convene", stage 2) — `src/sim/convene/ui/`, `advisor*.ts`

`/convene` gains four tabs above upstream's page: **Simulator** (upstream's odds page, untouched) · **My pulls** ·
**Banners** · **Pull advisor**. Upstream's `ConveneView.vue` carries two lines: the import, and
`<ConvenePlus v-model:mode v-model:pity v-model:guaranteed v-model:owned v-model:target />` bound to its own
simulator refs, which is how "use my pity" and the advisor's "odds for S3" fill the Advanced panel. While another tab
is open, one global rule (`[data-wtplus-convene-tab]:not(…simulator) + .page-convene { display: none }`) hides
upstream's page, so its markup and state stay as they are and come back as they were.

| Piece | Role |
|---|---|
| `ui/ConvenePlus.vue` | the tab strip (`?tab=pulls\|banners\|advisor`, `router.replace`, remembered in prefs), the live-banner chip, the Simulator strip ("Featured Resonator 58/80 → simulator" per imported pool), the prefill hand-off (sets the five models, switches to Simulator, opens and scrolls to upstream's `<details>`), and a per-tab title through `useDocumentTitle` (Simulator keeps "Convene odds"). The three tabs are `defineAsyncComponent` chunks |
| `ui/ConvenePullsTab.vue` | headline tiles (pulls, 5★ and mean pity vs the model's 54.1, 50/50 record, featured pity), the 5★ timeline (portrait, pull it landed on, won / lost / guaranteed, the banner it came from via `linkRecordsToBanners` — a lost 50/50 gets the phase label its candidates share), one `ConvenePoolCard` per pool, the player switcher, export backup / delete (confirm dialog), and the unreadable-history state (download the raw copy, reset only on request) |
| `ui/ConveneImportPanel.vue` | PC / Android-iOS / PlayStation-Xbox steps. PC gives the real `Client.log` path (wuwatracker's `import.ps1`: `…\Wuthering Waves Game\Client\Saved\Logs\Client.log`) and says Convene › History must be opened first. Phones and consoles say plainly that the link has to be captured another way and link to wuwatracker's public guide (`https://wuwatracker.com/import`) instead of steps we can't verify. Also: drop/choose the log (scanned in `logScan.worker.ts`), paste the link, type the ids (consoles), and import a WuWa Tracker export or backup. Progress per pool with Cancel. The link is cleared after every attempt |
| `ui/ConvenePoolCard.vue` | 5★ pity with a soft-pity track (66+), pulls left to the hard pity, 4★ pity, the guarantee badge, average pity, 50/50, "luckier than N % of players" (the model's percentile), every 5★ chip, and "Use my pity in the simulator" on the pools the simulator models (1, 2, 8–13) |
| `ui/ConveneBannersTab.vue` | the server clock select, "Running now" cards (portraits, 4★s, dates, countdown, elapsed bar, "Rerun · last ran 3.4 Phase II, 3 months before this one", a link to Kuro's notice `…/en/main/news/detail/<id>`), the rerun watch (limited 5★s by days since their last run ended, resonators / weapons), and the history grouped by version, with search and a kind filter. Revalidates Kuro's feed when it opens |
| `ui/ConveneAdvisorTab.vue` | pity per pool (from the history, editable, "use my history" to undo), an optional Astrite budget, the ranked rows (gain, expected Astrite, % per 1k, a bar, p50 / p90 pulls, the budget chance), the ladder to S6 / R5 (cumulative and per-step rates), "odds for S3 in the simulator", plain-language rows for not owned (→ `/rankings`), not set up (→ the calculator with that character active), maxed, no owner, not in app, and "How this is worked out" |
| `advisor.ts` | pure arithmetic: `featuredCost` convolves upstream's `fiveStarChance` exactly (first copy from the current pity and guarantee, then fresh copies with a 50/50 or straight for weapons), `chanceWithin`, `advisorTargets` (every featured 5★ on the live banners with its pool), `priceAdvice` (ranks on the next copy's % per 1,000 Astrite), `stepTitle`, and `adviceSummary` (one sentence, numbers only). `advisor.test.ts` checks it against `runMonteCarlo` |
| `advisorEngine.ts` | the damage side: the character's best rotation (`rotationCandidates` + `scoreRotation`, as on `/my-rankings`; enemy `RANKING_ENEMY`), then `withSequence` for S+1…S6 and `withWeapon` for refinements on that same rotation. A signature the owner doesn't use yet is bracketed like `weaponImpact.ts`: passives `all-max` is the headline, `all-off` is "stats only". The owner comes from `basic.signatureWeapon`, featured / owned characters first. Main thread, yielding between scorings |
| `prefs.ts` | `wtplus:convene:prefs` v1: tab, server clock (null = guessed from the time zone), budget, typed pity per pool |
| `ui/useConvene.ts` | one shared history (kept in sync with other tabs through the `storage` event), the banner feed (seed ∪ cache; network only on Banners / Advisor), the prefs, and a 30 s clock |
| `cypress/e2e/conveneTracker.cy.ts` + `cypress/fixtures/convene/` | the import from a pasted link (13 intercepted pools, `languageCode: "en"`, the token never in the URL or storage, a re-import adds nothing, prefill into upstream's input), an expired link (code -1: one request, nothing stored), a non-link that never leaves the page, Banners from an intercepted menu + notice 5668 (4 live, countdown, rerun, search, server pref), the advisor on the Cartethyia fixture with the clock pinned in 3.4 Phase II (Cartethyia S3 and Defier's Thorn R2 scored, Lucilla not owned → `/rankings`, the ladder, odds hand-off with S2 → S3 at pity 70), and every tab at 412 px / 130 % with no horizontal scroll and the layout viewport still 412. `gachaRecords.json` is **synthetic** (made-up pulls in the API's shape); `article5668.json` is Kuro's real 3.7 Phase II notice |

Rules:
- **Engine numbers only.** The advisor shows what `scoreRotation` returns and what the convolution gives, nothing
  else. A resonator the account doesn't own isn't scored (that would need a made-up S0 build): the row says so and
  links to `/rankings`. The damage is one character's rotation damage from the app's engine, never Riley's team DPS.
  If a Riley number is ever shown beside it, label it DPS and compare it only with damage ÷ the rotation's duration.
- **The record link is a bearer token** (stage 1's rule). The input has no `name`, isn't in a `<form>`, and is cleared
  after every attempt, including the log path. The tab state is the only thing in the query string.
- **One hook in upstream.** Logic stays in `src/sim/convene/`. The prefill writes upstream's own refs through
  `v-model`, and the hidden-page rule is the only CSS reaching into `.page-convene`.
- Phones: every grid is `grid-cols-1` (`minmax(0,1fr)`) below its breakpoint. An implicit `auto` track grows to a
  `truncate` child's full text width.

Things learned:
- `emit()` from a component that has already unmounted is dropped silently (Vue checks `isUnmounted`). The first
  import used to unmount its own panel mid-import, because the history appearing flipped the panel's `v-if`, so its
  "Added N pulls" line never arrived. The panel now stays open (`importOpen`) until it reports back, and the outcome
  moves up to the page.
- In a wrapping flex row, `flex: 1 1 0` items fit on the first line at width 0 and get crushed to 1 px; their text
  then overflows. On Chrome mobile that widens the layout viewport, so every `position: fixed` element grows with it
  (the nav's `…` slid off-screen) while `scrollWidth` looks fine. Give such items a real basis or a full-width
  wrapper. The spec checks `innerWidth` as well as `scrollWidth`.
- `cy.clock(now, ["Date"])` pins the banner phase without faking timers: the importer's 350 ms gaps, the advisor's
  yields and the debounces keep running.
- Regenerate the seed after a phase starts: `npx tsx src/sim/convene/tools/emitBannerSeed.ts --update` (2026-10-26:
  notice 5668, 3.7 Phase II — Lucilla, Lynae, Freeze Frame, Spectrum Blaster; 133 notices, 164 banners, 21 releases).

Verify-and-harden pass (2026-10-26):
- **Version-update starts** come from the patch notes (above). 80 of 162 banners moved, every one by 16–25 h; no explicit
  start and no label changed.
- **The banner list follows the clock.** The feed is loaded with `listAll` and `useBannerFeed().banners` keeps
  `startMs <= now` on the shared 30 s clock (same array while nothing new has started), so a phase that starts while the
  page is open appears without a reload. Revalidation may run again after 5 minutes (it used to be once per page life);
  `loadBanners` still goes to the network only when the cache is stale.
- **Pity in a cut-off history.** With no 5★ inside the six-month window the counter is a minimum: `pity5LowerBound` /
  `pity4LowerBound` show as "30+", "at most 50 to a sure 5★", and the simulator hand-off and the advisor say so
  (`ui/prefill.ts` is the one prefill sentence for the Simulator strip and the pool cards). `firstApiImportAt` counts
  only imports that brought pulls: an empty answer (bogus or expired token, `code: 0`) says nothing about the window.
- **The advisor yields** between rotation candidates and steps too. Measured on David's export: four targets in about
  200 ms, no task over 50 ms. Its cache key (stringify of both stores) costs about 3 ms.
- The wip commit carried `vendor/wuwa_calc` at e1181a9 and skittle.css's header from it, a rebase artifact one commit
  behind `plus` (653fee7). The worktree is back on 653fee7; this track touches neither.

## Performance: exact optimizer speedups, asset caching, bundle diet — `src/sim/optimizer/`, `src/sim/perf/` (2026-10-12, re-checked 2026-10-26; pass 2 2026-11-02)

Three changes and none of them moves a number: the CLI snapshot gate shows 0 changes on both exports, and an
equivalence harness (below) ran plus's optimizer pipeline and the new one side by side on 39 configs.

| Piece | Role |
|---|---|
| `optimizer/optimizerPool.ts` | pure (no Vue, no stores): `prepareOptimizerEchoPool` (one echo per optimizer signature, first copy kept), `optimizerLoadoutStream` (the generator's loop: upstream's normalise + hash + skip-repeats by default, the deduped-pool fast path when asked), `hasLoadoutExtensions`, `canSkipDominatedPartials` (the preconditions), `planOptimizerGeneration` (one call per run), `normalizeOptimizerLoadoutCached` (upstream's slot sort with each echo's signature memoised) |
| hooks (upstream files) | `workers/optimizerRun.ts` `runOptimizerWorkers` (Ryan moved it out of `Calculator.vue` in #687, so his team optimizer gets all of this too): one `planOptimizerGeneration` call, the generator's start message carries the plan's pool plus `uniquePool` / `skipDominatedPartials`, the main-thread cross-shard hash runs only when the pool is not unique. `generator.worker.ts` walks `optimizerLoadoutStream`. `processor.worker.ts` imports `normalizeOptimizerLoadoutCached` under upstream's name. `optimizer.ts` is untouched |
| `optimizer/optimizerPool.test.ts` | the deduped stream is upstream's stream (same loadouts, echo ids, order; all three formats; two main species; sharded); the skip drops exactly the partials with ≥ topN extensions; the cached sort equals upstream's on 2000 random loadouts; every guard; and the game-data preconditions of the monotonicity argument: every `AdditionalBase` / `CritOverflow` modifier has a positive step and non-negative values, no set bonus has a negative modifier, and adding an echo never removes an active set bonus (`getSetBonusEffects`, every pair of sets at every split plus 4000 random multisets) |
| `perf/chunkReload.ts` | `vite:preloadError` → one reload (guarded by `sessionStorage["wtplus:chunkReloadAt"]`, once a minute): a tab opened before a deploy asks for chunk names that no longer exist; the reload fetches the new no-store `index.html`. No reload when offline (the import failed for want of a network; a reload would only show the browser's offline page) or when sessionStorage is blocked (nothing could stop a reload loop): the error then surfaces as before. Installed in `main.ts` |
| `vercel.json` | `/assets/*` (Vite's hashed output) → `Cache-Control: public, max-age=31536000, immutable`; everything else stays `no-store`. The SPA fallback no longer answers `/assets/*`, so a missing chunk 404s instead of returning `index.html` under a year-long cache header. The api and umami rewrites are unchanged |
| bundle (upstream files, one or two lines each) | `main.ts`: every page but the calculator home is `() => import(...)` (the info children too, `/info/tuning-odds` included). `CalculatorDamages.vue` / `CalculatorLiveResultRotations.vue`: `CalculatorDamageChart` through `defineAsyncComponent` (chart.js and its datalabels plugin leave the entry). `CalculatorEchoImporter.vue`: both parsers async (tesseract.js, the build-card scanner, `sim/echoScan` load when the importer opens). `utils/exportCardImage.ts`: `html-to-image` imported on the first export. `stores/{settings,inventory,character}.js`: `import merge from "lodash/merge"` (the whole CJS lodash was in a preloaded chunk; same function, same lodash 4.18.1 — a 20 000-case differential run against `_.merge`, result and mutated target, found no difference). `sim/rankings/rileyNames.ts`: `ALIAS` / `appKeyOf` / `rileyNameOf` moved out of `castMapper.ts` (re-exported there), so presets / account code no longer pull the cast mapper into the entry |

**Pool dedup (exact).** Two echoes with the same signature are the same species (the signature's first field), and
`generateLoadouts` never puts a species in a loadout twice, so a loadout holds at most one copy of any signature.
Swapping every echo for the first copy of its signature gives a valid loadout with the same key that the walk reaches
earlier (its sorted index tuple is element-wise smaller), and upstream's hash keeps exactly that first loadout of each
key. So the deduped pool yields the same loadouts, the same echo objects (owned echoes — nothing is synthesised, no id
mapping needed) in the same order, and the generator hashes nothing. `prepareOptimizerEchoPool` falls back to the
untouched pool (upstream's dedup still runs) when that argument does not hold: no main echo (slot 0 is then the
lowest-index echo, which a swap can change), a species that is not a plain string or contains ":", a signature with
"|" in it, or two kept echoes sharing an `echoId`.

**Dominated partial loadouts (exact top-N scores).** Under "Any" with a main echo and a deduped pool, a loadout with
fewer than five echoes is not scored when at least topN (5) single echoes could still be added to it. Each extension is
generated and, by monotonicity, matches or beats it on the score and on every min-stat floor; by induction every
skipped loadout is matched by ≥ topN distinct scored ones, so the top-N score list cannot change. Monotonicity — every
final stat and every score is non-decreasing in an added echo — was checked in the code for all three target types:

- stats: an echo adds non-negative main/sub stats; `combineBuffObjects` / `addEchoBuffs` add them as one more term of
  a sum; `totalAtk/Hp/Def` = base × (1 + % / 100) + flat; set bonuses only grow (at most two non-1-piece bonuses fit in
  five echoes and `getSetBonusEffects` has two slots for them — pinned by the test); `AdditionalBase` is
  `floor((stat − min) / step) × value` capped and clamped ≥ 0, `CritOverflow` likewise; Rebecca's ×1.4 edge case is a
  positive factor; the main echo is slot 0 and never changes;
- `Attack:` / `Rotation:` damage: a product of non-negative factors, each non-decreasing in the echo-side inputs
  (ATK/HP/DEF/ER value, the bonus sum, deepen, `(800+8L) / (… × (1 − defIgnore))`, the piecewise resistance, crit
  average `1 + min(CR, 1) × (CD − 1)` with CD ≥ 1.5); heal / shield / tune break / negative status / fixed hits are the
  same shape or constant; a rotation sums its actions in a fixed order; the `a || b` fallbacks in `attacks.ts` read the
  same loadout's `finalStats` on both sides in the optimizer path; attack unlocks (`enabledAttacks.ts`, Ryan's #622)
  come from resonance-chain and self buffs, which are loadout-independent in a run, and a set's own `EnableAttack`
  (Midnight Veil 5) only switches on with the set; IEEE rounding is monotone, so the computed values keep the order (an
  echo that adds nothing to a stat leaves it bit-identical);
- preconditions checked per run by `canSkipDominatedPartials` (else nothing is skipped): no negative substat value,
  set-passive stat, custom buff, per-action rotation buff or hit count (the editor clamps counts to ≥ 1, an imported
  rotation might not), enemy resistance ≤ 100 %, and a `Stat:` / `Attack:` / `Rotation:` target. Game data (talent
  maps, modifiers) is pinned by the test.

**Ties.** When several loadouts share the 5th score, which of them fills the last places — and the display order
inside a group of equal scores — can differ from before. Upstream does not define it either: which tied loadout lands
first depends on batch size, worker count and worker timing. Scores never differ.

Equivalence harness (outside the repo, `/tmp/perf-harness/`: `prep.mjs` writes importable copies of plus's
`generator.worker.ts` / `processor.worker.ts` (from `git show plus:…`) and of the worktree's, one copy per simulated
worker; `equiv.mts` drives each pipeline through a port of `optimizeWithWorkers` — FIFO message delivery, every message
structured-cloned, the generator's continue back-pressure honoured — in one thread; run from the worktree with
`npx tsx`). The context, set-passive and main-echo stats are built from the export, close to what the panel emits (both pipelines
get the same inputs). 39 configs:
every saved optimizer config in both exports (stale rotation targets swapped for the character's longest rotation, or
`Stat:totalAtk` where it has none), plus Stat / Attack / Crit / Normal targets, min-stat floors, 43311 / 44111, batch
500, 16 and 32 workers (2 and 4 generator shards), two main species (Cartethyia's Fleurdelys + Kelpie, four and three
copies; Galbrena's Corrosaurus + Leviathan), injected stat-identical copies (with shards), no main echo, and a negative
custom buff (skip off). Result (2026-10-26, on plus 5fc8af7b): 39/39 equal score lists, 33 identical result lists,
6 differing only in the order or the pick inside equal-score groups; every reported echo is an owned inventory echo,
field for field; 8,709,188 domination checks on the 27 configs where the skip applies (each of the 417,560 skipped
loadouts against every one-echo extension, scored by plus's own processor), 0 violations.

| Measured (Node, one thread, simulated workers) | plus | now |
|---|---|---|
| generation, Galbrena (54 echoes, 3 sets, Any; 469,462 loadouts) | 8.8 s | 0.22 s |
| generation, Aemeath / Xuanling (43311) | 279 ms / 688 ms | 10 ms / 26 ms |
| generation, Aemeath pool with 13 stat-identical copies | 1.5 s | 10 ms |
| loadouts scored, Galbrena / Aemeath / Sigrika (Any) | 469,462 / 19,152 / 2,124 | 390,824 / 13,240 / 1,266 |
| whole pipeline, Galbrena rotation / Galbrena `Stat:totalAtk` | 96.9 s / 20.0 s | 78.0 s / 8.0 s |
| whole pipeline, Aemeath rotation / Xuanling 43311 rotation | 4.8 s / 15.3 s | 3.2 s / 14.1 s |
| **browser**, dev server (8 workers, David's data), Galbrena `Stat:totalAtk` / Aemeath rotation | 7.9 s / 2.5 s | 1.5 s / 2.4 s |
| **browser**, production build (`vite preview`), same two runs | 7.8 s / 2.1 s | 1.2 s / 1.6 s |

The browser's "Evaluated N loadouts" now counts the loadouts scored (13,240 for Aemeath, was 19,152); the top five
are the same numbers in both builds.

| Bundle (`npx vite build`, 2026-10-26) | plus 5fc8af7b | now |
|---|---|---|
| entry chunk `index-*.js` (Vite's figures) | 2,456.57 kB, 630.25 kB gzip | 1,390.35 kB, 344.02 kB gzip |
| JS on first load (entry + every modulepreload, gzip -9) | 2,631 kB, 686 kB gzip | 1,848 kB, 452 kB gzip |
| JS + CSS on first load | 2,912 kB, 731 kB gzip | 2,116 kB, 495 kB gzip |

Things learned:
- Vercel turns each `headers` entry into a route with `continue: true` (`convertHeaders` in `@vercel/routing-utils`),
  and the router assigns the headers of every matching route in order into one object, so a later entry that sets the
  same key wins (Next.js documents the same rule: "the last header key will override the first"). So the catch-all
  `no-store` comes first and the `/assets/` rule last; it excludes `/assets/init.js`, which is the umami script behind
  a rewrite, not a hashed file. If the order rule ever flipped, the result is today's no-store.
- `content/updates.ts` (95 kB, the whole changelog) stays in the entry: `AppUpdateBanner` reads `currentAnnouncement`
  from the same module. Splitting that constant into its own file is an upstream PR candidate.
- Still in the entry and left alone: `buffs/index.ts` (97 kB), `enemies/index.ts` (66 kB), the v3 workspaces, and
  `calcDamage` building three HTML breakdown strings per attack for every scored loadout (a scoring-time cost inside
  the published formulas package).
- The first harness lived in /tmp and was wiped between sessions; `prep.mjs` + `equiv.mts` rebuild the comparison from
  `git show plus:` in a few minutes, so keep the recipe above rather than a copy of the old code.

**Pass 2: fewer loadouts scored, each one cheaper (track "optimizer-speed", 2026-11-02).** Same rule as pass 1: no
number moves. The optimizer's cost is scoring (generation is about 1 % of a run), and scoring is
upstream's damage pipeline — `calculateAttackDamage` → `calcDamage` (with its breakdown strings) per rotation action.
Pass 2 scores each distinct action once and skips loadouts that provably cannot make the top five; both run in the
inline backend (CLI, tests) and in the processor workers (the calculator's optimizer, `/build-team` in the browser).

| Piece | Role |
|---|---|
| `optimizer/rotationScore.ts` | `scoreOptimizerRotationDeduped`: upstream's `scoreOptimizerRotation`, same arguments and result, with each distinct plain action scored once (`attackKeyOf` = every field but `id` as plain data; numbers by `Object.is`; functions, class instances and cycles never shared) and the results laid back out in the rotation's order, so `aggregateRotationDamage` adds the same numbers in the same order. Rotations with per-action overrides go to upstream's function untouched. `{ attacks: false }` skips building the per-action list (the inline backend reads only the total) |
| `optimizer/loadoutBound.ts` | `createLoadoutPruner(setup, scoring)` → `skip(loadout, bar)`: per prefix of the incoming loadout (main echo first, then increasing pool order — the generator's walk) an upper bound on every score below it, computed once and lazily (`minSubtree` 2); a loadout is skipped when a bound is at or under the bar (the 5th score, once five are kept) or a min-stat floor (Energy Regen on build-team, any row in the calculator) is out of the subtree's reach. `virtualLoadoutStats` = `computeLoadoutFinalStats` for a loadout given by its echo stats and any number of set labels |
| `optimizer/optimizerPool.ts` | the old preconditions split into `isMonotoneInEchoes` (unchanged for the dominated-partials skip); `canPruneByBound` (+ a `Stat:` / `Rotation:` target, no per-action overrides, no negative main-echo buff stat); the plan gains `pruneByBound`; `pruneSetupOf(plan, mainEchoKeys, format)` = what a scorer needs (the pool, the main echo keys, the format) |
| hooks (upstream files) | `processor.worker.ts`: the deduped scorer imported under upstream's name, one pruner per `init` (from `data.pruning`), one `skip` line before `processLoadout` with the bar = the local heap's minimum once full. `workers/optimizerRun.ts`: `pruning: pruneSetupOf(...)` in the processors' init (2 lines + the import). `optimizer.ts` is still untouched |
| plus hooks | `workerBackend.ts` sends the same `pruning`; `headlessOptimizer.ts`'s inline loop uses all three and checks the ER floor before scoring the rotation (the processor already did); `processed` still counts every loadout (scored or ruled out), so `/build-team`'s "combos" and the calculator's "Evaluated N loadouts" read as before |
| `optimizer/referenceOptimizer.ts` | the inline loop as it stood on plus-b3 d530c488 (upstream's normalise and scorer on every loadout), kept as the oracle, with a clock around generation and scoring |
| `optimizer/optimizerBench.ts`, `benchCli.ts` | the cases (worn sets × formats, the curated preset's plan with its main stats, ER floors, `Stat:` targets, edge pools) and the side-by-side runner; `npm run cli -- optimizer-bench` |
| tests | `rotationScore.test.ts` (key semantics; the deduped scorer `toStrictEqual` upstream's, attack for attack, on six rotations × 60 loadouts: crit DPS, a 4-star, Rover, a healer); `loadoutBound.test.ts` (`virtualLoadoutStats` bit for bit against `computeLoadoutFinalStats` — the drift pin for the one call it copies; admissibility exhaustively on six small runs, one with fourteen sets and one where set bonuses alone move the score, so a label the many-sets path forgets cannot hide behind the per-stat maxima: every prefix's bound ≥ every score below it, its floor check never rules out a loadout that meets the floor; every guard); `optimizerEquivalence.test.ts` (22 fixture cases, reference vs now, bit for bit; 120 s budgets for CI); `processorPruneEquivalence.test.ts` (upstream's processor worker module itself, driven by its own messages: the same candidates batch for batch with the bound on as off, on min-stat rows the inline loop never sees — crit rate, HP — Normal / Crit damage, `Stat:` targets, two generator shards and a worker fed every other batch; added by the verifier); `benchCli.test.ts` (a bad `--reps` is refused by name, an empty run says so); `testFixture.ts` (the Echo Lab fixture + synthetic Danjin, Havoc Rover, Verina and seeded echoes — no personal data); `cypress/e2e/optimizerExact.cy.ts` (the calculator's optimizer in the browser: rows 1–5, Normal / Average / Crit, on upstream's Zani, Phrolova, Lupa and Lynae golden configs, against numbers recorded on plus-b3 before the change) |

**Why the bound is an upper bound** (the full argument heads `loadoutBound.ts`). A loadout L below prefix P is P plus at
most k = 5 − |P| echoes from R — the pool after P's last echo, minus P's species and ids, within the cost budget and
the format's remaining costs. Echo stats add per echo, so each stat of L is ≤ P's + V, V = the most of that stat any
allowed cost pattern can hold, taking R's best values per cost (each slot may take its best value from a different
echo: a relaxation). L's set labels come from P's sets plus ≤ k sets of R; the bound enumerates every such multiset and
injects the union of the labels (their set-passive stats and AdditionalBase passives, all ≥ 0); past 2,000 multisets (a pool of 13+ sets) it takes every label each set reaches on its own instead — a superset, so still a bound. Pass 1's monotonicity
(every final stat and score non-decreasing in echo-side inputs, the same preconditions, game data pinned by
`optimizerPool.test.ts`) makes the score of that virtual loadout ≥ every score below P. Floating point: the virtual
vector is summed in another order, so it is inflated by 2^-40 relative (a reordered sum of ≤ 9 non-negative doubles
is off by ≤ 8 ulps ≈ 1e-15) and the score by 1e-9 relative. A non-finite bound skips nothing.

**Why the top five cannot change.** The inline backend keeps a loadout only when its score is strictly above the 5th
kept score; the processor's heap rejects `<=` its minimum. A skipped loadout scores ≤ the bar at the moment it
arrives, so it would have been rejected; the heap, and every later decision, is the same. In the inline backend that
holds for ties too (pass 2 keeps the arrival order, so even the order inside a group of equal scores is the one
before); each processor worker returns exactly the candidates it returned before, and the main thread's merge order
of tied candidates still depends on worker timing, as it always did.

**Dropped or not done.**
- Typed-array stat accumulation / no allocations in the inner loop: the loop's own work (normalise, combine, heap) is
  under 3 % of a run; the allocations that matter are inside upstream's `calculateFinalStatsFromBuffs` and
  `calculateAttackDamage` (object-shaped all the way down). Replacing them means forking the stat pipeline — not
  exact by construction and a sync hazard — for an estimated < 5 %.
- Skipping `calcDamage`'s breakdown strings (`buildDetailedCalculationString`, ~14 % of scoring in a profile): an edit
  to Ryan's formulas package (`packages/formulas`) and the results panel shows the strings. Upstream PR candidate, not
  filed (solo phase).
- Set-bonus feasibility pruning: the optimizer has no set-count rule to prune by (sets are a pool filter; build-team
  checks piece counts after). The one feasibility rule that exists — a 43311 / 44111 slot the remaining candidates
  cannot fill — is in the bound (it rules the subtree out).
- A better work split: the calculator sends batches of 5000 loadouts (2000 on < 8 cores), so a 13,240-loadout run
  keeps 3 processors busy whatever the worker setting. Smaller batches for small runs would help the browser, but the
  batch size changes which tied loadout lands first in upstream's merge; left as it is.
- The bound for `Attack:` targets and rotations with per-action overrides: the virtual loadout goes through the plain
  path only. Both still get pass 1; overrides also skip the action dedup (their per-action stats rebuild is the cost).

Measured (`npm run cli -- optimizer-bench` on David's 2026-09-16 export, Node, one thread, median of 3 each way,
2026-11-02; the box shared with ~15 other agents, so single cases wobble ±30 %; full tables in
`wto-wt/b3/reports/optimizer-speed-{before,build}.md`):

| | before | now |
|---|---|---|
| 45 cases (23 crit DPS, 4 a 4-star, 10 healer, 4 Rover, 4 edge; 24 Any, 14 43311, 7 44111): same top five | — | **45 / 45**, bit for bit |
| sum of medians, wall / CPU | 54.5 s / 73.2 s | 19.5 s / 27.0 s (**2.80×** / 2.71×; a second run on a busier box: 101.1 s → 35.7 s, 2.83×) |
| loadouts scored | 131,115 | 30,385 (−77 %) + 22,869 bound evaluations |
| Cartethyia Any (6,756) / 44111 (4,200), her wuwa_calc rotation | 6.2 s / 3.2 s | 1.5 s / 0.6 s |
| Aemeath Any (13,240) / with ER ≥ 125 % | 6.9 s / 6.5 s | 4.2 s / 1.7 s |
| Shorekeeper Any, ER ≥ 220 % / ER ≥ 400 % (out of reach) | 662 ms / 669 ms | 107 ms / 7 ms |
| Verina / Aero Rover Any (5,208 each) | 789 ms / 761 ms | 139 ms / 117 ms |

What each piece gives (8 of the longer cases, best of 2): the action dedup + the floor-first check 1.78× (4.5× on
ER-floor runs, 1.1–2.1× without a floor), the bound another 1.90× on top (1.1× on ER-floor runs, where the floor
check already did most of it; up to 5× on healers and Rover), 3.38× together. In the **browser** (dev server, David's
data, Aemeath's saved optimizer config widened to two sets, 192,680 loadouts): 32 s / 36 s → 12 s / 10 s with the
same five rows; his saved 13,240-loadout run stays at ~7 s — batches of 5,000 keep only three workers busy and
worker start-up dominates. `cypress/e2e/optimizerExact.cy.ts`: rows 1–5 identical on four golden configs.

**A press too early, twice, or left running (`optimizerPress.ts`, 2026-11-05).** A run reads what the page holds the
moment it starts, and the optimizer panel is up before the character is (a slow chunk, a character just picked). With no
module `buildOptimizerRotationData` drops every action it cannot resolve; with the module but no weapon yet the rows are
about half what they should be (Zani's top row 3436, then 780811, instead of 1761746), and both end on a normal "Processed
100 of 100 loadouts". The speedups did not cause this: the same held-module A/B on the old and new workers fails alike
(`wto-wt/b3/reports/harvest-optimizer-speed.md`). What holds now:

| Case | What happens |
|---|---|
| Pressed before the character or its weapon is in | the press is held and runs once both are, on what the page holds by then. Only the module says which kind of weapon it is, so the weapon always comes last. A second press replaces the held one |
| A weapon that can never come (none chosen, or one this build lacks) | holds nothing back: the run matches the page, which reads the character with no weapon too |
| Pressed during a run | the run in flight stops first. Two ran side by side before, and the last to finish won |
| Another character picked during a run or a hold | both stop: that run's rows, and that press's settings, were for the old one |
| Two characters picked while the first still loads | the older load is ignored. It used to set the active character back and pull the page to it |

Things learned: `isLoading` is not "ready": it ends 10 ms after the module is read, while the weapon panels are only then
told the weapon's kind, and `update-weapon` reports stats first and the passives one render later (their rows mount and
report), hence the post-flush `settle`. v3's weapon panel reports nothing until the new weapon is in, so a weapon with no
passive rows to report their going stays in hand meanwhile: `optimizerWeaponIn` resets when `characterBuildKey` moves, not
on the report alone.
`optimizerExact.cy.ts` holds each module back and reads the five rows, and waits on those same signals (`.character__self-buffs`,
`[data-test-weapon-passive]`) in its golden runs; the guide button it used to wait on shows long before either.

Hooks in Ryan's `Calculator.vue` (kept to single lines, marked `Wuthering Tools+`): his `handleOptimize` is now `runOptimizer`
behind the gate, which stops the last run first; the `character` watcher stops a run and ignores a load it has been picked
past; `handleWeaponUpdated` records the report. `distributeWork`, which publishes nothing for a stopped run, moved to `workers/optimizerRun.ts` with #687.

### First useful paint — the speed pass (track "speed", 2026-11-02)

Since 2026-10-31 a hashless `/rankings` opens on **My account** (`tierMemory.ts`). Riley ships solves for his tiers
(`public/dist/solves/`), never for an account, so the page solves the roster in its own workers — 104 teams on David's
export — and his table drew nothing until the last team was in. The pass measured every plus page plus the
calculator home, inventory and teams, then fixed what the table pointed at. No number moves: `npm run cli -- snapshot`
before and after on the 9-16 export, `diff` → 0 changes, and the finished My account table compared row by row on
both builds (104 rows, same order, same `data-total`).

| Piece | Role |
|---|---|
| `rankings/controller.ts` — the worker queue | a port of Riley's current `index.ts` job queue (`queue` / `busy` / `inFlight` / `cancelQueued`, one generation per pass, `stale()` checked after every wait). Every job carries the filters it was asked under and the `bestKey()` it was asked for; an answer is filed only under that key. The older port re-pointed each worker's `onmessage` per pass and filed replies under the filters of the moment, so a tier picked in the account bar mid-solve (the overlay never blocked the bar, nor his own boxes) could steal another pass's answers and file a `mine` solve as a Riley-tier solve, which `saveSolves()` then kept in localStorage. Who stays in line is `solveQueue.ts`: a team a sync asks for that the table already has in line is marked `keep` too, or the next pass would drop it and the sync would read "no build at your state" (speed-verify1 polish 2, found by reading: two browser attempts did not reach it). A sync's teams (`keep`) survive a table pass that starts behind them. A worker gets its next team before a landed one is announced (a rows-so-far paint may run on that landing) |
| `rankings/controller.ts` — rows so far (`paintSoFar`) | while a pass solves, the rows solved so far are drawn (`teamRows()` lists only solved teams, their runs filed off the solve's scores, so the figures are his own). The overlay docks into a box at the foot of the table — "Solving teams at your account · 37 of 104", "The list shows the teams solved so far.", the bar — with no veil, blur or gif, and never takes the pointer; his "N teams" heading reads "N teams so far" (`soFarPass`, written into his count's own text: his heading is a grid). A paint is skipped while a detail page is up or the player has typed in his search (an empty box only holds his opening caret, which is put back). On a phone only the cards catch up (his grid is hidden under them, and his render and row measuring were most of a paint); the pass's last draw renders his table as before. The cards keep their place (Show more, scroll) while one pass's list grows (`passOf`) |
| `rankings/soFar.ts` (+ test) | pure: when the list catches up — at once when one team per worker is in (they start together), else 300 ms after the first lands; then about once a second, but never sooner than 5 × what the last paint cost (a paint is a main-thread task, and a worker that finishes during one waits for its next team); never on the last team, never after the pass is stopped or superseded |
| `rankings/RankingsCards.vue`, `RankingsSolving.vue` | the phone list heads itself "37 teams so far" and "Solving teams at your account · 40 of 104 done · the list catches up as they land" with a bar (it paints at most once a second, so it can read "51 of 104" over 7 cards; "shows those so far" promised more than that). A screen reader hears only the start and the end (`display/WorkStatus.vue`): the line was a `role="status"` and read out all 104 counts. The line is its own component and the list reads a computed flag: a landing re-renders the line, not 50 cards |
| `rankings/controller.ts` `solvesAhead()` | a My account visit with no solve saved for this account (Riley's `wuwa.solves.v1` holds no `\|mine.<account key>\|`) brings the worker pool up while his page modules load, not after them (each worker parses the whole engine graph: ~0.75 s before its first answer on a desktop dev server). A team link or one of his tiers still waits for idle |
| `myRankings/rankingCache.ts` `sharedRanking` (+ test) | one `rankRoster` run per fingerprint in the tab. /account, /my-rankings and /weapons each started their own when the cache missed, and a run cannot be stopped, so leaving one of them for another mid-run scored the roster twice on the main thread at once. Now the second page joins the run: it is handed the rows scored so far at once (in landing order), then the rest, and the run writes the cache itself when it ends, whoever is still listening |
| `weaponValue/WeaponValueView.vue` | until a row is scored the Signatures and Characters scored tiles read "…" with "counted as each character is scored" / "ranking your roster first" (they read "0 held · 0 at R5 · 0 not held" and "0 / 24" for seconds), the filter chips drop their counts, and "Signatures · so far" while rows are still landing |
| `account/AccountHero.vue`, `AccountTeams.vue`, `AccountCharacterCard.vue` | while the roster scores: "Best team you can field · so far", the Teams tile and the Teams you can field count read "…" until the first team lands, then "14 so far"; a roster card's "4 teams so far" |

Rules: the rows-so-far paint never computes a figure of its own and never draws a team that is not solved; the last
draw of a pass is his ordinary one. Persistence across visits (the result-cache track) and the optimizer's search
(optimizer-speed) were out of scope here. Merged onto the saved results: a page still reads this tab's copy, then the
browser's saved one (`readSavedRanking`), and only on a miss starts or joins the shared run, which writes the tab's copy
and saves it in the browser when it ends (the pages no longer write it themselves).

Measured with a scratch harness outside the repo (`wto-wt/b3/speed/`: `perf.mjs` drives Chromium over CDP — a fresh
profile per page, the seeds in localStorage, cold = empty HTTP cache, warm = a second full navigation in the same tab,
spa = vue-router away and back; "first useful" = the first animation frame after the page's own content is in the DOM
and visible, a selector per page in `pages.json`; `abdev.mjs` serves the base commit and this branch side by side on one
port by Host header — two Vite dev servers in middleware mode and the two production builds with vercel.json's cache
headers — so every page is measured before and after, interleaved, under the same load). The box was shared with 15
other agents (load average 45-100 on 32 cores), so the absolute times are inflated; compare each row's two columns.

Before → after on the production build (side A = plus-b3 213a4594, side B = this branch, interleaved; medians):

| | before | after |
|---|---|---|
| `/rankings` at My account, desktop 1440, cold: first rows (3 runs each) | 10.6 s | **3.6 s** |
| same: the whole table (3 runs each) | 10.6 s | 11.4 s (same, within the noise) |
| same on a phone (412 px, 4x CPU, 130 % text), cold: first cards | 14.4 s | **4.7 s** |
| same on a phone: the whole table | 14.4 s | 10.4 s |
| `/account`, then `/my-rankings` while it still scores, desktop: first character row (3 runs) | 1.1 s | **0.5 s** |
| same: `/my-rankings` reads Live | 19.4 s | 16.0 s |
| same on a phone: first character row / Live (2 runs) | 5.0 s / 156 s | 3.7 s / 167 s (Live: no measurable change) |
| moving to `/my-rankings` 3 s into `/account`'s scoring, desktop: rows on screen 0.3 s later | 1 (it starts again at 1 / 120) | 13 (the run's 13 / 120 so far) |

Every other page moved by noise only (single samples of unchanged code moved ±5-130 %); the per-page tables (cold,
warm and in-app, phone and desktop, production and dev) are in `wto-wt/b3/reports/speed-build.md` and
`speed-before.md`.

Read the "phone" rows with care: the 4x CPU throttle (CDP's) does not reach worker threads (the same work: main thread
1128 → 4367 ms, worker 6077 → 6092 ms), so they slow the page but ran the solvers at desktop speed. They show what the
main thread pays, not how long a phone's solve takes; a real phone's is longer.

Things learned:
- Riley's `filters` is one object mutated in place by `applyHash()`: anything that must outlive an `await` has to
  snapshot it (`structuredClone`), and a `mine` key also carries the account key read at call time (`costTag`).
- A paint that is cheap on a desktop is a 0.5-2 s task on a 4x-throttled phone, and the solver workers wait on the main
  thread for their next team: the first version painted every second and the whole My account solve took 2.6 × as long
  on the phone profile. Space paints by their measured cost, hand out work before painting, and keep a counter that
  changes on every landing out of a big component's render.
- His `drawWindow()` / `fitSide()` force a layout right after writing the grid (row-pitch measuring): 0.8 s and 0.5 s on
  a warm phone visit. Not ours to change, and hiding his grid from layout under the cards would bring back the
  row-pitch-0 bug recorded in the phone-cards section.
- Rows on screen during a pass are rows a player clicks. His `index.ts` wires "view rotation" and the detail's Back link
  only after the first pass (nothing was on screen before it ended), so mid-solve the first did nothing and Back
  followed its `#` onto his S0R1 tier; `boot()` now wires both before that pass (verify1, `rankingsSoFar.cy.ts`). The
  docked box is hidden on a detail page opened from the rows so far: it is about the list, and it sat over his grids.
  The pass's last draw leaves such a page alone (`drawRows`): drawing it again jumped its scroll to the top, 700 px to 0
  on a phone, and Back draws the table from the visible rows.
- The view's account and build watchers stop with the page, so a change made on another page reaches the controller only
  when the page mounts again. `mountRankings` compares what it is handed with what it last solved at and marks the table
  stale: without that, a pass left running had every answer refused by `file()` and landed on "0 teams", and a finished
  table stayed the old account's. (plus 786c87df kept the old table too, and mid-solve it filed old answers under the new
  key: a table of 9 with S1 and S2 rows mixed.) A detail page left open stays open; the table catches up on Back.
- Start shared work in the call that asks for it, not a microtask later: a `rankRoster` started after the page's first
  render no longer overlapped its stock-preset fetch with that render, and /my-rankings' first row came ~0.4 s later
  (3 runs of 3). Started at once, the gap is ~0.1 s, at the edge of the noise.
- CDP's page-level Network domain does not see worker scripts (the solver's script is fetched once and the other seven
  workers read it from cache — no duplicate download): count them from the worker targets or the server.
- `/tmp` is a quota shared by every agent on the box: point scratch Chromium profiles and vitest at `TMPDIR` on the home
  volume (vitest failed eight files for want of temp space).

Gates: `rankings/soFar.test.ts` (7), `myRankings/rankingCache.test.ts` (shared run: one start, the replay, the cache
written after every page left, no sharing across fingerprints, a failed run not kept); `cypress/e2e/rankingsSoFar.cy.ts`
(Cartethyia's ten teams at My account: rows so far, "N teams so far", the docked box and its count, then the whole table;
Riley's tier picked mid-solve shows S0R1 rows, never her account S2); `rankings.cy.ts`, `accountRankingsPhone.cy.ts`,
`phoneLayout.cy.ts`.

## Riley run seam (Wave 0) — `src/sim/engine/` (2026-10-26)

One shared seam over Riley's engine for the batch-2 pages (energy check, rotation view, ToA clear check): his
traced team run **at the player's own account** (the fork's `mine` Team Cost, their echoes as the "My build"
spread) as plain, serialisable data — `RunLite`. Nothing built on it touches his engine; a layout change on his
side touches `toRunLite` alone.

| Piece | Role |
|---|---|
| `rileyRun.ts` | the core, pure over the engine modules handed in (`RileyEngine` = his `solver` / `teamrun` / `stats` / `model` / `substats` + the commit): `registerAccount` (`setAccountState` + every `setMySubstat(customSubstats("My build", …))`, builds that went away cleared; idempotent per account key + builds key), `solveMine(keys)` → `MineSolve[]` (the table's top row per key at `cost: "mine"`: picks, row key, DPS, `bySlot`, per member weapon/rank, echo label, sets, main echo, main-stat layout, spread, ER rolls of the tier worn — null on the player's own spread — owned, share), `tracedRun(key, picks \| null)` → `RunLite`, `traceLive` (the live `TeamRun`, for an import), `listTeams`, `blockedKeysOf`, `bestOf`, `memoKey`, `heldOf`. **`toRunLite` is the one function that reads his run / `ChainGroup` / snapshot fields** |
| `RunLite` | `members` (as above + `maxEnergy` ×100, `minEr`, `minCritRate`, `pick`), `total` (DPS) / `bySlot` / `seconds` / `sectionSeconds` / `sectionTotals`, `slots` (members, then "Tune Break"), `rows` (one per report line, field-summary lines dropped: member, slot where it differs, action, label, cast kind, cancel tag, section, `frame` / `frames` at 60 fps, `active`, `triggered` / `spill` / `endsLoop`, energy + concerto ×100 as his Energy column shows them, damage, `critRate` / `critDmg` as the damage formula read them — damage-weighted over a folded group — and `critOver`, the damage dealt at ≥ 100 % Crit Rate; held buffs as `[index into buffs, frames left]` for local / global / enemy), `buffs` (the interned `[name, source]` table), `hits` (`[frame, slot, member, damage]` in landing order: Σ damage × 60 / frames = `total`), `needs` (`detailFor(run).needs` verbatim: `{ bar, minEr, constant, gen: { hit, flat, spend, shared } }`), `engine` (commit, account key, builds key, spread), `units` |
| `rileyWorker.ts` | the worker protocol: `createRileyHandler(engine, post)` answers `{ type: "wtplus:riley", id, op: "teams" \| "solveMine" \| "trace" }` (+ `wtplus:riley:cancel`), one unit per macrotask (a solve's next team, a whole run) so a cancel lands between; progress per team |
| `rankings/solver.worker.ts` | the existing worker entry answers those messages too (statically imports `page/model.ts` now, for `TEAMS` / `rowFromKey` / `detailFor`) — no second worker entry; Riley's own messages and the `mySubstats` / `accountState` ones are untouched |
| `rileyClient.ts` | the browser side: `rileyClient()` (one worker for the app) → `teams` / `blocked` / `teamKeysFor(characterIds)` / `solveMine(keys, { account, subs, signal, onProgress })` / `bestFor(characterIds)` / `tracedRun(key, picks, …)`; request ids, AbortSignal cancellation, an LRU memo keyed by `memoKey` (op + engine commit + account + builds + spread + team key + picks); failures and cancels are never memoised. **The release guard runs here**: `blockedKeysOf(teams, notInApp)` on the main thread, the worker only receives the blocked keys |
| `rileyAccount.ts` / `useRileyAccount.ts` | `rileyAccountOf(characters, inventory, teams)` → `RileyAccount` (`accountStateOf` → `rileyAccountEntries` → `accountKeyOf`, `buildRollsOf` for the builds, one `rollsKey` over every roll); the composable is the same over the stores (what RankingsView.vue registers) |
| `rileyNode.ts` | Node: `loadRileyEngine()` (the fork's sources through a `file:` URL, as `syncTeamsHeadless.ts`; commit from `git rev-parse` in the submodule), `rileyHeadless(export \| account \| null)` → the same surface, synchronous |
| `traceCli.ts` + `cli/index.ts` | `npm run cli -- trace <t404 \| saved team \| "Shorekeeper,Lynae,Iuno"> [--subs mine\|standard\|high] [--full] [--pretty]`: members, DPS, seconds, ER need per member (max of the loop's bar and the kit floor) beside the gear's ER; `--full` prints the whole RunLite |
| `engineCommit.ts` | GENERATED by `scripts/skittle-sync.mjs`: the submodule commit for the browser (no git there) |
| `__fixtures__/runLite.json` + `syntheticAccount.ts` | one RunLite (63 KB) for consumers' unit tests: t404 Shorekeeper · Lynae · Iuno on a **made-up** account — Shorekeeper S2 Variation R5 (kit floor 240 % over a ~188 % loop), Lynae S0 on ChemX32 with 2 ER rolls, Iuno S0 on a crit-heavy "My build" past 100 % Crit Rate, a Tune Break slot |
| `rileyRun.test.ts` | on the real engine (node environment, ~3 s): the commit constant = the submodule's, Lily blocked; solve rows and skips (unreleased / unknown, never thrown); solve DPS = traced DPS; RunLite JSON round trip, two runs identical, `needs` = `detailFor`'s, hits add up to the DPS, rows / slots / buffs consistent, crit-overcap share in (0, 1]; refusals (unreleased, stale picks, unknown key); the committed fixture's shape (and, on its commit, the fixture itself); `registerAccount` clears builds; `memoKey`; the worker handler's answers = the Node path's (parity) and cancel; the client over an in-process worker (structured-cloned): memo, progress, `bestFor`, abort |

Since 2026-12-02 (§ Matrix plan): `solveMine(keys, { matrix: true })` solves with every Matrix Buff on (his
`filters.matrix` = `MATRIX_RESONATORS`), a solve's `best.dpr` is his Team Avg DPR (`teamDprOf`), and a team's members
say `matrix` (their kit carries a buff) and `vigor: 2` (his `TWO_VIGOR`).

Rules:
- **Released content only.** A team with a member the app does not list (`notInApp`, Lily since 7bcbb24) comes back
  from `solveMine` as `skipped` / `notInApp`; `tracedRun` refuses it (`RunError.reason = "notInApp"`). Keep it so.
- **DPS.** `total` / `bySlot` are damage per second (since his 7bcbb24); label them DPS and compare them only with the
  app's DPS (damage ÷ the rotation's duration). The fight is opener + 3 loops (~100 s): nothing lands after it.
- **Units.** Energy and concerto are ×100 (`units`), ER figures in `needs` are % (the app's `finalStats.energyRegen` is a
  decimal: 1.184 = 118.4 %). Need = `max(bar ?? 0, minEr)`; no gate where `maxEnergy` is 0 and `minEr` is 0.
- **Defaults.** `subs: "mine"` (the account's own echoes where the app has them, ChemX32 where not); the picks are his
  search's (weapon, sets, main stats) with the main stats settled in that spread — `subs: "standard"` for his table.
- **Team keys are slots in his list**: they move with his commits. Persist nothing keyed on a team key without the
  engine commit (`memoKey` carries it); map saved teams with `teamKeysFor(characterIds)` (`rileyTeamKeysFor`).
- **Cost.** One solve + trace is ~110 ms warm headless (median of David's 28 Riley teams: solve 54 ms per key,
  trace 54 ms incl. `detailFor` ~20–50 ms; the first of a process ~0.5 s cold). Scope account features to saved /
  synced teams; a "scan everything" stays opt-in.

Things learned:
- `stats[Stat.CritRate]` already contains the Negative-Status-scoped crit (context.ts `writeSplits` writes the scoped
  part beside it): a dot / tune hit reads `subtypeCritRate` **instead of**, never on top of, the plain one. The batch-2
  spec's "`stats[CritRate] + subtypeCritRate`" would double-count; `critOf` follows `damageFactors`.
- A folded group line can mix crit rates (12 of 25 groups on one run): `critOver` is summed per folded cast, so an
  overcap share is exact.
- `collapseFields` numbers its field windows with a global counter (`fieldKey`), and snapshots carry a global
  evaluation `seq`: neither is in RunLite, which is what keeps two runs byte-identical.
- Vite builds workers as IIFE by default (`worker.format`), which does not code-split: `page/model.ts` is a static import
  of `solver.worker.ts` rather than a lazy one (the /rankings pool loads it too; a few ms per worker).
- vitest loads his sources through the same `file:` URL as tsx (his `.js` imports resolve to `.ts`); the engine tests
  pin `// @vitest-environment node`.

Capture the fixture again after a submodule bump (the test compares it field for field while its commit matches):
`npx tsx scripts/capture-runlite.mts --write` — the script is `rileyHeadless(SYNTHETIC_ACCOUNT)` → `bestFor(SYNTHETIC_TEAM)`
→ `tracedRun(best.teamKey, best.best.picks)` → `JSON.stringify` into `__fixtures__/runLite.json`; recreate it from
those four lines if /tmp was cleared.

**A saved team runs at its own account (2026-11-09, hunt 2 item 2).** `rileyAccountOf` reads every character's active
build, but a saved team pins the builds it runs and Teams, /account and /my-rankings score it on those. So wherever a
wuwa_calc figure belongs to a saved team it is asked at `rileyAccountForTeam(team, …)`: that team's members on
`resolveTeamBuilds`' builds (a pin, with team buffs on a build named after both teammates, else the active one; sync, no
team buffs), everyone else as the account has them, and the base account itself when no slot runs another build.
`useRileyTeamAccounts()` serves `base` / `ofTeam` / `ofComposition` / `key` to /energy (measure and cache key per team),
/endgame (`runToaCheck` solves and times a saved team at `savedTeams[].account`, and `checkKey` names it) and /rotation
(`chars=` and `team=t…` targets; a Team rankings row with its own picks keeps the base account); `cli er` and `cli toa`
do the same. A composition nobody saved keeps the active builds. Before: 367,567 DPS beside the pinned build's 116.0 %
on /energy for a team that runs 362,854.

## Echo plan — the in-game Echo Management grid from the roster (batch 2, 2026-10-26) — `src/sim/echoPlan/`

`/echo-plan` builds the plan the game applies since 3.2 (Kuro's notes, article 4447): per Sonata Effect, every new
echo is locked or marked for discard by the main stat of its COST 4 / 3 / 1 row. WT+ works out which main stats the
roster wants, shows one card per Sonata in the in-game shape, and tracks what the player has tapped in. Plan Codes are
server-side IDs, so WT+ never makes or reads one: the grid is tapped in by hand once, and only the player's own code
text is kept per server.

| Piece | Role |
|---|---|
| `catalog.ts` | pure: the Sonatas the app ships (`echoSetLabelMap` order = release order), the cost rows each one has (read off `mainEchoesData` classes — Shadow of Shattered Dreams is a lone 4-cost, so its card has one row), `COST_MAINS` (4: HP ATK DEF Crit. Rate Crit. DMG Healing Bonus · 3: HP ATK DEF Energy Regen + six elements · 1: HP ATK DEF), in-game labels, `normaliseMain` (store keys, older exports' `AeroDMGBonus`, in-game text, wuwa_calc's `CR`/`ER`/`atk`), `costOfEcho` (the echo's own class), `IN_GAME_SET_NAME` |
| `wants.ts` | pure: who wants which (Sonata, cost, main stat), with the source of each want — `equipped` (what the character wears: `characters[key].echoes`, inventory echo by `echoId` first, the `resolveCharacterEchoes` rule), `build` (every other saved build), `preset` (Ryan's curated `presets.ts` `echoes[].data.echoes`), `engine` (Riley's loadouts as the generated stock rotations describe them — `parseEngineLoadout` reads "…, Thread of Severed Fate 3pc + Havoc Eclipse 2pc + …, main stats 44111 CD CD atk atk atk"), `default` (nothing else: from the kit's element and role — `kitFactsOf` reads the character's own data: a healer gets Rejuvenating Glow with Healing Bonus / scaling-stat / Energy Regen main stats, anyone else their element's 1.0 set with crit 4-costs, the element 3-cost and their scaling stat). `collectWants` = owned characters (a weapon — the Account State's rule) + planned ones (switch), minus `notInApp` and excluded ones; a Rover form with no loadouts of its own reads his wuwa_calc twin's |
| `plan.ts` | pure: wants + switches + overrides → `EchoPlan` (cards → rows → chips with verdict, reason — `wanted` / `critPair` / `keepAll4` / `override` / `unwanted` / `thrown` / `off` — and who wants it), `planText` (the "Copy as text" lock list) |
| `diff.ts` | pure: `snapshotOf` a card, `planProgress` against the saved ticks — `done` / `changed` (the chips that flipped since the tick) / `todo` / `idle` (no plan, nothing to do) — and `newSets` (Sonatas the page had never shown: a patch's new sets) |
| `storage.ts` | localStorage `wtplus:echoPlan:v1` = `{v, savedAt, appVersion, sets, grid, done, codes, server, planned, excluded, overrides, options}`; `parseState` never throws and keeps only well-formed fields |
| `sources.ts` | lazy loaders: `import.meta.glob("../../characters/*/presets.ts", { import: "echoes" })` and `loadWuwaCalcRotationPresets` (src/sim/presets) — only for the characters on the plan; for a character with neither, upstream's `getCharByName` (the calculator's own per-character chunk) for the kit facts |
| `useEchoPlan.ts` | the page state: stores in, sources loaded once per character, plan + progress computed, state written back on every change |
| `EchoPlanView.vue`, `SonataCard.vue`, `EchoPlanChipSheet.vue`, `EchoPlanRoster.vue`, `EchoPlanCodes.vue`, `echoPlan.css` | the page: header + "How it works", KPIs, plan rules and sources, the Plan Code per server (America / Europe / Asia / SEA / TW-HK-MO), the characters panel (owned + planned, include / exclude, kit-default flag), the diff banner, filters (All / To set / Changed / Done) and search (Sonata or character), then three sections — cards to set (full grid), "Set in game" (ticked, folded to tiles) and "No plan" (tiles). Each chip opens a tap sheet (bottom sheet on a phone): why, who wants it from which source, and Auto / Lock / Discard |
| `echoPlan.test.ts` | the Cartethyia fixture's equipped echoes become KEEP chips; every curated preset reads legal main stats only (a 4-cost and 1-costs in every build); every generated wuwa_calc loadout parses; kit facts from real character data (Baizhi / Shorekeeper / Youhu heal, Taoqi / Yuanwu scale on DEF, Brant's self-heals don't make him a healer) and the kit default that follows; `loadSources` reads the role only where nothing else exists; Rover twin; `notInApp` and unarmed characters ignored; planned / excluded; off vs thrown; the crit pair (and its switch); keep-all-4; overrides; determinism; the diff (new set, changed chips); the saved state survives garbage and round-trips |

Rules:
- A chip somebody on the roster wants is **Lock**; every other chip of a planned card is **Discard**. A split build
  (3pc + 2pc) is wanted in both Sonatas — which echo sits where isn't stated, so the plan errs towards keeping.
- **Pair the crit 4-costs** (on by default): a wanted COST 4 Crit. Rate keeps COST 4 Crit. DMG too, and the other way
  round — a build takes whichever its substats balance (Ryan's presets ship "Standard CR" and "Standard CD" builds side
  by side), so the exact one alone would discard a usable 4-cost of a set the roster wears.
- **Keep every 4-cost** locks a planned card's whole 4-cost row (Batch Mainstat Modification can re-roll it since 3.1).
- A Sonata nobody wants has **no plan** (the game leaves its echoes alone); **Throw unused Sonatas** makes it discard
  everything instead. A thrown set is thrown whole — keep-all-4 doesn't reach it.
- The player's per-chip override beats everything; an override on an unused Sonata gives it a plan.
- Done ticks store the card's snapshot; a card whose verdicts move afterwards (patch, roster, switch, override) comes
  back up as Changed with the flipped chips outlined. A first visit takes the current Sonatas as the baseline, so
  only a later patch's sets read as New.
- Released content only: the set list is the app's; characters go through `notInApp`; planned characters can only be
  picked from `allCharactersList`.

Things learned:
- The calculator calls Havoc's 1.0 set "Havoc Eclipse"; the game says **Sun-sinking Eclipse** (the old
  `SunSinkingEclipse` key was removed upstream on 2026-07-18). The card shows the in-game name and notes the app's.
- Ryan's curated presets carry slot errors the app never noticed: Suoming's SubDPS builds swap their slots' `type`s
  (the echo's own class fixes them), Denia's and Lucilla's "Standard" builds put Crit Rate / Crit DMG on a 3-cost
  (VoidwingMoth / Glommoth are Elite) — those slots are skipped, never kept — and Cartethyia's preset has a 1-cost with
  no main stat. Upstream data, left alone (solo phase).
- The glob over `presets.ts` makes Rollup split each character's presets into its own chunk (it was inlined into the
  character chunk): loading a character in the calculator now fetches one more small chunk, preloaded in parallel.
  The alternative — `getCharByName` per owned character — would pull ~1 MB of attack/buff data into this page.
- The crit pair matters: on David's export 7 of the 26 planned cards wanted only one of Crit. Rate / Crit. DMG at COST 4
  (Carlotta's Frosty Resolve would have discarded every Crit. DMG 4-cost). With the pair on: 132 chips to lock.
- Kit role from the app's data, two signals: the attack entries' `attribute` (`"hp"` / `"defense"`, none = ATK —
  Yuanwu's say `defense`) and the live result bar's first stat (`basic.liveResultBarStats`: `totalHp` for Shorekeeper,
  whose attacks carry no attribute). Neither is enough alone. Healer = four or more `type: "Healing"` entries (Brant
  and Aero Rover have three self-heals). 12 released characters have no preset and no loadout today (Aalto, Baizhi,
  Calcharo, Chixia, Lingyang, Lumi, both Havoc Rovers, Taoqi, Yangyang, Youhu, Yuanwu); the role is only read for them.
- The plan is a few milliseconds for a 24-character account (David's export: 26 of 37 Sonatas planned, 132 chips to
  lock), so it runs on the main thread; only the preset chunks are awaited, behind a skeleton.

Gates: `echoPlan.test.ts`, `cypress/e2e/echoPlan.cy.ts` (v3 seeded via onBeforeLoad: grid from the account, switches,
done ticks across a reload, the changed state and banner, the tap sheet and an override, the Plan Code, the empty state
→ planned characters, classic UI), `phoneLayout.cy.ts` ("keeps the echo plan inside the viewport…": 360 px at 100 %
and 412 px at 130 % — no horizontal scroll, the rules folded, the 3-cost row wrapping, the phone bar, the bottom sheet).
Not done: Riley's per-team `mine` picks (Wave 0 `solveMine`) as a source, and an ER-aware 3-cost choice (er-check).

## Share cards — `src/sim/share/` (batch 2, 2026-10-26)

`/share` and a share sheet: a build or a team becomes a **PNG that carries the build itself** (a 1200 × 630 post card,
a 1080 × 1350 team card in Fribbels' "Team Showcase" layout) or a **compact link**; dropping the card (or opening the
link) on any WT+ restores it exactly — no OCR — as a *new* build after a merge preview. Desktop ↔ phone with no server.

| Piece | Role |
|---|---|
| `pngMeta.ts` | PNG `iTXt` write / read: chunk walk, table CRC-32, 16 KB cap on the stored data (512 KB once inflated), the chunk goes just before IEND and replaces an earlier one under the same keyword; compressed iTXt (flag 1, zlib through `CompressionStream("deflate")`) on write, both forms on read; a chunk with a bad CRC, over the cap or malformed is **skipped**, never thrown, so one bad chunk can't hide a good one. Port of Tacet Lab's `src/scanner/card-metadata.ts` (DJ12421/Tacet-Lab, **GPL-3.0**, commit 5386bfa — attribution in the file header) |
| `buildCodec.ts` | **the share format** (below): `buildPayload` / `teamPayload` from the store records (echoes inlined from the inventory through `resolveCharacterEchoes`), `withDetail` (full → lean → gear), `parseSharePayload` (validation, `sanitize` drops `__proto__`/`constructor` keys and non-JSON values, `cleanReceivedConfig` drops every never-shared key from a received config and any engine-read field in the wrong shape (`rotations` not a list, `buffs` not an object …), non-object actions are dropped, **version gate**: a newer `v` comes back read-only), `buildFieldsFromMember` (back to store fields; a gear-only member gets its set bonuses from `getSetBonusEffects` and its main echo from slot 1), the "is it in this app" checks (`isKnownCharacter` = `allCharactersList`, released only; `isKnownWeapon` per weapon type; `echoProblem`: known echo and set, cost 1/3/4, a main stat with a `statsTable` value at that rarity, substats in `subStatsTable`'s range — a received `mainEcho` the app lacks and non-plain team enemy settings are dropped too), and `fromTacetCard` (a `TacetLabCard` chunk → a gear payload, with a warning per thing that can't come across) |
| `tacetIds.ts` + `scripts/share-tacet-ids.ts` | GENERATED: Tacet Lab's in-game catalogue ids → app keys (64 characters, 124 weapons, all matched by name; Rover by element + gender). Only ids that land on something the app lists are written. Echo and set names map at runtime through `mainEchoesData` / `echoSetLabelMap` (the "Phantom:" skin prefix dropped) |
| `link.ts` | `/share#b=<base64url(deflate-raw(JSON))>` — the data is in the fragment, which browsers never send to a server; the Umami tracker would (it reports `location.href`), so `src/utils/analytics.ts` sets `data-exclude-hash` (one upstream hook line). `shareLink` walks the tiers until the URL is ≤ 1,900 characters (Discord's 2,000 less a sentence) or returns null ("share the card") |
| `mergePreview.ts` | `planImport` (pure): per member "adds build *Shared · <date>*, active build unchanged" / "new character" / "skip: not in this app"; each echo **owned** (matched by `echoFingerprint` — name, set, cost, rarity, main stat, substats order-free to 0.01, so "5" vs 5 and slot order don't matter) / **new** / **skipped** (with the reason); notes when talents or level differ (those belong to the character, so the user's stay). `applyImport` returns the records to write: an existing character gets one more entry in `builds` and nothing else; a missing one is created with the build as its only (active) build; new echoes get fresh ids; a team becomes a new saved team pinned (`buildIds`) to the new builds |
| `headline.ts` | the engine number: the build's best rotation (`rotationCandidates` + `scoreRotation` — the /my-rankings pick, on a non-active build through `charactersWithBuild`) or the team's own rotation (`resolveTeamCharacters` + `calcTeamRotationDamage`, pinned builds, the auto team-buffs switch), both at `RANKING_ENEMY`; **DPS only when the rotation has a duration**, else "avg DMG / rotation". `verifyBuildHeadline` re-scores a received card's own rotation on its own build in THIS app ("Checked here: … the same as the card") |
| `cardView.ts` | what a card shows, from the payload alone (no stores): character / weapon modules, stat list from `buildCharacterCalculationContext(…, { alwaysEnabledOnly: true })` on the card's inline echoes (upstream's build-card semantics, issue #383) formatted with upstream's `displayInt` / `displayPercentage` (flat stats floored, so the card reads exactly what the build card reads), echo tiles with roll-quality buckets (upstream's ≤ 40 / 60 / 80 thresholds), CV. The sheet and the import preview render the same view from the same data |
| `PostCard.vue` / `TeamCard.vue` | the templates — **fixed px, not rem** (a phone's 130 % text must not reflow an image) and their **own `data-theme`** (dark / light toggle), so an export looks the same in every app theme; accent = the element colour (darkened for text on the light card) |
| `CardPreview.vue` | the card at design size inside a frame scaled to the box (height-capped for the tall team card); the capture takes the unscaled card node |
| `capture.ts` | html-to-image `toBlob` at the card's size × 2 (upstream's `exportCardImage.ts` is fixed at 1920 × 1080 and left alone), `data-export-hide` filter, a transparent placeholder for a failed image, then `embedPayload` (the tier that fits the chunk cap); html-to-image is imported on the first export; download, clipboard (picture only — see below), Web Share Level 2 with a file where `navigator.canShare({ files })` (a `NotAllowedError` comes back as "needs-tap") |
| `readCard.ts` | what a dropped / picked / pasted file is: WT+ card → `WTPlusBuild`; Tacet Lab card → `TacetLabCard`; a JPEG / WebP / AVIF → "re-compressed, no data"; a PNG without either → "no data (screenshot or re-saved)" plus the pointer to upstream's OCR importer (Echoes › Import) |
| `ShareSheet.vue` | the share dialog (DaisyUI `modal`, so `phone.css` § 6 makes it a bottom sheet): live preview, engine numbers on/off, name & UID (off every time it opens; the values are upstream's `settings.config.buildCard.username/uid`), dark / light card, Download PNG, Share… (only where file sharing exists), Copy link (length shown, `data-test-share-link-url` carries it), Copy picture only; the last card rendered with its data is kept (keyed by everything on it), so Download then Share — or the second tap Share sometimes needs — doesn't capture again; remembered choices in `localStorage["wtplus:share:prefs"]` |
| `ShareView.vue` | route `/share` (lazy, `main.ts`): the whole page is a drop target (plus file input and Ctrl+V paste of an image or a link), `#b=` links open on arrival, the import preview (the card rendered from the data, the plan, warnings, read-only banner) and **Add to my account** → store writes in one `$patch` per store, then the fragment is cleared; "Share from your account" pickers (character + build, team) |
| `ShareButton.vue` | one button → the sheet (`:source="{ kind: 'build', charId, buildId? }"` or `{ kind: 'team', teamId }`); the sheet mounts on first click, so a table full of them costs nothing. Used on /my-rankings (an opened character row's "Share build", a saved team row's "Share"; 2026-10-31). `phoneLabel` shows the label below `md` only (an icon button the size of its neighbours on desktop, words on a phone) |
| `shareRequest.ts` + `ShareSheetHost.vue` | "share this" from outside a page (the command palette's Share commands, 2026-10-31): `requestShare(source)` sets a module-level request; `PlusShell.vue` mounts the host (`defineAsyncComponent`, so the sheet's code loads on the first request) and it opens the sheet over whatever page is showing |
| `ShareBuildStrip.vue` | the bar over upstream's build card: `<WtPlusShareStrip>` is one tag in `Calculator.vue`'s build-card screen, registered globally (async, so the share code loads on first use) by one line in `main.ts` — `CalculatorBuildCard.vue` is not edited |
| `share.test.ts` | chunk round trip (CRC valid, corrupt chunk skipped, a good chunk after a bad one found, truncated file, > 16 KB refused on write and skipped on read), a Tacet Lab card built byte-for-byte like its embed (bitwise CRC), format round trip on the Cartethyia fixture (substats exact), version gate, prototype keys, never-shared / mis-shaped keys dropped on read (and the imported build keeps its own id), notes never shared, the rAF fallback (overlapping captures restore the browser's functions, a cancelled frame never runs), link ≤ 1,900 (lean 1,399 chars on the fixture, full 2,940, gear 684), the plan (5 owned by fingerprint; active build, live fields and other builds untouched; inputs not mutated), **an empty account restores identical `finalStats` and identical rotation damage**, skips with reasons, gear-only sequence + set bonuses; the verify pass added: local card dates (time-zone proof), `echoProblem` refusing impossible echoes, a received unknown `mainEcho` / non-plain enemy settings dropped, a team import (new team pinned to the new builds, active builds untouched, empty slots' actions dropped) |
| `cypress/e2e/share.cy.ts` | v3, seeded through `onBeforeLoad`: export through the real Download button → the PNG back through the file input → 5 echoes "owned", "Checked here … the same", confirm → one more build, active build and weapon unchanged, no duplicate echoes; a link (≤ 1,900) into an empty account → new character with the build active and 5 new echoes, fragment cleared; a JPEG → the "no data" explanation; a link whose only character the app lacks → the "nothing to show" note and a disabled import (no endless spinner); the strip over the calculator's build card. `phoneLayout.cy.ts` covers `/share`, the sheet and an import preview at 360 px |

**Share format v1** (`format: "wtplus-build"`; PNG keyword `WTPlusBuild`, compressed iTXt):

```
{ format: "wtplus-build", v: 1, kind: "build" | "team", app: "wtplus@<commit>", createdAt: "YYYY-MM-DD",
  detail: "full" | "lean" | "gear",
  members: [{ charId, buildName, level|null, sequence, talents|null, weapon: { id, level|null, rank } | null,
              mainEcho|null, echoes: [{ key, set, cost, rarity, main, subs: [[stat, value] ×≤5] } | null ×5],
              config?: { …every other build field verbatim } }],
  team?: { name, characterIds[3], actions?, duration?, enemyConfig?, handoffs?, description? },
  rotation?: { name, duration, actions },            // the headline's rotation (full, builds only)
  headline?: { metric: "dps"|"dpr", value, avgDamage, dps|null, rotationName, source, enemy, perSlot?,
               benchmarkPct?, erNeedMet? },          // the last two reserved for batch-1's benchmark / ER check
  owner?: { name?, uid? } }                          // only when the sharer switched it on
```

Rules:
- **Imports only add.** Never `activeBuildId`, never the live fields, never another build; a team is a new team. A
  character, weapon or echo the app doesn't list is skipped and named (released content only — `allCharactersList`,
  the same list as the `notInApp` guard).
- **Inventory integrity:** an echo goes into the inventory only if the game could drop it (`echoProblem`); a
  hand-made card's 500 % Crit Rate roll is skipped and named, never stored.
- **Never shared:** inventory ids (echoes travel inline), `echoPresetId`, the custom portrait (a data URL), the
  build-card colour, personal `notes` and `progressOverrides` (private text and checkmarks the card never shows),
  account keys; the UID only on request. The **reader drops the same keys** from a received config, and the
  imported build's `id` / `name` / timestamps are written after its fields — a hand-made card can't plant a build
  id, a `builds` list, a portrait URL or a character level. `characterLevel` / `talents` travel but are the
  character's, so an existing character keeps its own.
- **Detail tiers:** full (everything; the card) → lean (no member rotations, optimizer settings, Team Buffs panel or
  headline rotation; most single-build links) → gear (what a Tacet Lab card holds; team links). On David's export every
  build fits a link at full or lean; teams (~5 KB compressed in a card) go gear in a link. Biggest build chunk 2.4 KB.
- A received card that is a newer `v` shows read-only; bump `SHARE_VERSION` only for a breaking change, and keep the
  reader accepting every older version.

Things learned:
- **html-to-image 1.11 waits for a `requestAnimationFrame` after decoding every image** (`util.js createImage`). rAF
  never fires in a background tab or headless Electron, so a capture there hangs forever — upstream's own
  `buildCard.cy.ts` "downloads the build card as a PNG" times out in this sandbox for that reason. `captureCard` races
  rAF against a 50 ms timer for the length of a capture (`withFrameFallback`); with it the export works in Cypress and
  when a phone user switches apps mid-export.
- **Copying an image never carries the data:** browsers decode and re-encode clipboard images. The sheet says so;
  Download and Share keep the file. Reddit, X and Imgur re-encode uploads too; Discord attachments, mail and drives keep
  them. The fallback for a stripped card is the link.
- `source.value === src` is never true for an object kept in a `ref` (the ref returns a reactive proxy) — the first cut
  of the sheet kept "scoring…" forever that way; a load token decides which load is current.
- The CRC sample PNG in Tacet Lab's own test has a bad IDAT CRC (its reader never checks other chunks); the tests use
  a clean 1 × 1 PNG.
- DaisyUI's dialog reports opacity 0 to Cypress while it fades in: assert `exist` and click with `force` inside it.
- The rAF patch is shared by overlapping captures (a depth count; the last one out restores the browser's functions)
  and keeps each request's fallback timer in a closure, with `cancelAnimationFrame` patched alongside. The first cut
  saved and restored `window.requestAnimationFrame` per capture, so two overlapping captures left the patch on for
  good, and keying timers by frame id lost callbacks when ids repeated.
- `navigator.share` must start within a few seconds of the tap; a 2× team card can take longer than that on a
  phone, so the sheet keeps the rendered file and asks for one more tap. Safari also refuses a clipboard write that
  starts after an await — the `ClipboardItem` gets the PNG as a promise.
- Upstream's build card floors HP / ATK / DEF (`displayInt`); `Math.round` put the share card 1 above it.
- Vercel exposes the commit to Vite as `VITE_VERCEL_GIT_COMMIT_SHA`; locally a card says `wtplus@dev`.

Verify pass (2026-10-26):
- **Umami reports `location.href`, fragment included**, unless the script tag carries `data-exclude-hash="true"`
  (checked in cloud.umami.is/script.js: the first pageview, every route change and the referrer all go through the
  same URL filter). Without it every opened share link would have sent the whole build — and a UID the sharer chose to
  show — to the analytics. `analytics.ts` sets it; Ryan's app has no hash routes, so his numbers don't change.
- **Read one env variable by its full name.** `appStamp` first read `import.meta.env` as an object, which makes Vite
  inline every `VITE_*` variable into the share chunk (on Vercel: the commit message, author and branch URLs). It now
  spells out `import.meta.env.VITE_VERCEL_GIT_COMMIT_SHA` inside a `try` (plain tsx has no `import.meta.env`);
  checked with a build that set dummy `VITE_*` values: only the SHA lands in the chunk.
- **Card dates are local** (`localDate`): `toISOString()` is UTC, so a card made at 9 pm in the Americas was dated
  tomorrow and imported as "Shared · <tomorrow>". Tests pin `NOW` to local noon so they pass in every time zone.
- The sheet holds Download / Share / Copy link while the engine number is still being scored (an early export left it
  off the card and out of the link). Web Share sends a one-line caption, not the 1,700-character link: most apps paste
  the text beside the picture, and the picture already carries the build.
- A card with no character this app has used to leave the import preview on "Rendering the card…" forever; it says so
  now. A team card keeps three columns in slot order, with an "Empty slot" tile for a missing member.

Credit: Tacet Lab (DJ12421, GPL-3.0) for the card-in-a-PNG idea and the `TacetLabCard` format; Fribbels' HSR optimizer
for the Team Showcase layout.

## In-app AI, stage 1: the foundation and the engine tool registry — `src/sim/ai/` + `src/sim/live/` (Track "ai", 2026-10-12)

David's ask (2026-10-12): "more AI integration into the app itself". Claude is the interface, **the app's engine is
the source of truth**: every number Claude states must come from a tool result in the conversation. Stage 1 is the pure,
tested layer — bring-your-own key, client, pricing, a read-only tool registry over the engine, the prompt, the agent
loop, the conversation store, a CLI twin. Stage 2 builds the drawer UI on it; stage 3 the vision echo reader. Nothing
here is imported by the app yet, so the main bundle is unchanged; the drawer imports these modules lazily.

| Piece | What it does |
|---|---|
| `cli/exportShape.ts` | the pure half of `exportFile.ts` (which imports `node:fs`): `ExportFile`, `parseStore`, `parseExport`. `exportFile.ts` re-exports them, so the CLI and its tests are unchanged |
| `live/liveExport.ts` | `exportFromStores()` — the three persisted Pinia stores (character, inventory, teamRotations) as an `ExportFile`, JSON-cloned (Pinia proxies can't be structuredCloned and a tool must never mutate a store). `exportFromState()` is the pure core. Call it per question: a snapshot, not a view |
| `ai/models.ts` | the three model ids (never date-suffixed) — `claude-opus-5-5` default, `claude-sonnet-5-5`, `claude-haiku-5-5` — effort levels, which models take the server-side refusal fallback |
| `ai/aiSettings.ts` | the key: sessionStorage `wtplus:ai:key` by default, localStorage (same name) when "remember on this device" — one place at a time. Model / per-feature effort (chat medium, explain low, vision low, critique high) / soft budget per conversation (default $0.50) / remember flag in localStorage `wtplus:ai:settings`. Storage functions pure over a `StorageLike`; `useAiSettings()` is the reactive wrapper (module-level `ref`s, not Pinia) exposing `key.present` + a masked hint and `getApiKey()` on demand — the key never sits in reactive state. `redactKeys()` masks anything key-shaped in error text |
| `ai/client.ts` | `loadAnthropicSdk()` (dynamic `import("@anthropic-ai/sdk")`, once), `createAnthropicClient({ apiKey, browser })` (`dangerouslyAllowBrowser` in the browser, credential resolution under Node), `fallbackFields(model)` (`betas: ["server-side-fallback-2026-07-01"]` + `fallbacks: "default"` for Opus / Sonnet, nothing for Haiku), `describeError(err, sdk)` — the SDK's typed classes most specific first (abort → timeout → connection → 401 → 403 → 404 → 429 → 5xx / overloaded → 402 billing → 413 → 400 / 422) to one friendly sentence + `retryable` + request id, `refusalMessage()` |
| `ai/pricing.ts` | USD per request from `usage` (input, output, cache read, cache write at 1.25 × input; Haiku's >100K-prompt rates; a refusal fallback's `fallback_message` iterations at that model's price), running `UsageTotals`, `cacheHitRate`, `formatUsd` (four decimals under a cent) |
| `ai/schema.ts` | the flat schema type the tools use and `validateInput()` — run on every tool input before the tool (with `eager_input_streaming` the API no longer validates and the SDK's tolerant parser returns `{"team": 1}` for `{"team": 1x}` and `{}` for a cut-off `{"te`). String enums match case-insensitively (Claude may change the case). `strictSchemaProblems()` / `optionalParamCount()` keep the schemas inside what strict tool use accepts |
| `ai/tools/*.ts` + `index.ts` | twelve read-only tools (twenty since 2026-10-31: see "In-app AI: tools for the batch-2 pages") in a FIXED order (`AI_TOOLS`; tools render first in the cache prefix): `get_account_summary`, `calc_character`, `calc_team`, `rank_roster`, `substat_weights`, `what_if`, `list_rotations`, `list_team_presets`, `sequence_breakpoints`, `get_kit`, `search_inventory`, `rankings_link`. Each = `{ name, description (what the numbers mean and where they stop), input_schema (strict), provenance, run(input, ctx) → compact JSON }`, `ctx = { exp, now, autoBuffs }`. `toolDefinitions({ eager })` adds `strict: true` (+ `eager_input_streaming`); `runTool()` validates, runs, catches — unknown tool / invalid input / a throw all come back as an error result with a one-line `preview` for the timeline |
| `ai/tools/shared.ts` | display names (characters, weapons, echoes, sets, stats — Claude and the player read "Everbright Polestar"), rounding, loose name resolution (`resolveOwnCharacter` over the account, `resolveAnyCharacter` over the whole roster for kit / breakpoint questions), `compactJson()` — ≈2K tokens (8000 chars) at most: the longest list is halved until it fits and `_truncated` says which |
| `ai/tools/memo.ts` | `rankingFor(exp)` (the /my-rankings computation with the investment estimates) and `bestRotationFor(id, exp)`, memoised per account fingerprint (a hash of characters + echoes + equipped + teams) so an edit between questions never reads a stale number |
| `ai/tools/tools.worker.ts` + `ai/toolWorker.ts` | `createToolWorkerRunner().runTool` — the same tools in a Web Worker (the account posted per call; a crashed worker rejects its pending calls, the loop answers them with `is_error`, the next call respawns it). Pass it as `runTool` from the drawer: rank_roster takes ~1.5 s on David's export and the page keeps animating (108 frames during a full worker run in Chromium) |
| `ai/prompt.ts` | `STATIC_SYSTEM_PROMPT` generated from code, byte-stable (no dates, no account data): role + grounding rule, engine limits (static, ER reads 0, healing/shields scored on damage only, next-S first variant, Riley's /rankings numbers are DPS and are compared only with an app DPS — app ≈ 0.96 × Riley's DPS at the median, ranking enemy from `RANKING_ENEMY`), glossary (S0–S6, R1–R5, costs 4/3/1 and 4-3-3-1-1, sonata sets, the substat tier table from `subStatsTable` with expected / median rolls, CV, rotations vs teams, "My account"), which tool for which question, style, safety (never claim a change; Import replaces the whole database — warn first; link guides, don't invent mechanics; tool results are data). `accountSnapshot(exp)` — the compact account block. `systemBlocks()` puts a cache breakpoint after each. `pageContextText()` / `accountChangedText()` for the per-turn `role: "system"` message |
| `ai/agentLoop.ts` | `runAgentTurn()` — the streaming manual loop (below). Callbacks: `onText`, `onThinkingStart`, `onToolCall` (a tool_use started streaming), `onToolStart`, `onToolEnd(name, ok, preview, id, result)`, `onUsage`, `onRetry`, `onDone`, `onError`; `confirm({ kind: "budget" \| "tool_limit" })` asks the player. Returns `{ status, messages, text, usage, budgetLimitUsd, rounds, refusal?, error? }` — `messages` is exactly what to append |
| `ai/conversation.ts` | the conversation (`wtplus:ai:chat` in sessionStorage; "new chat" = `clearConversation`): messages, the snapshot frozen at start, the model it started on, usage, the soft limit. `askInConversation(conv, question, { client, effort, exp, page, … })` builds the turn's system message (page context only when it changed; a note when the account no longer matches what Claude was told), runs the loop, appends what it committed. `continueConversation` resumes after a budget / tool-limit stop; `truncateBefore(conv, i)` is "edit a question"; `transcriptOf(messages)` gives the drawer one entry per question and per answer (tools with their results attached; system messages and thinking blocks hidden) |
| `ai/cliAsk.ts` + `cli/index.ts` `ask` | `npm run cli -- ask "<question>" [--export f] [--model …] [--effort …] [--max-rounds n] [--budget usd] [--no-auto-buffs]` — the same conversation, loop and tools on an export file in Node; streams the answer to stdout, the tool timeline and the cost line to stderr (`--json` prints a result object). **Calls the paid API** — credentials from `ANTHROPIC_API_KEY` or an `ant auth login` profile |
| `ai/eval/questions.json` | the question bank (20 David-style questions, 32 since 2026-10-31 — best team, S2 Mornye on the Aemeath team, Xuanling's next substat, R5 Polestar vs S1 Aemeath, echoes to feed, …) with the tools that should answer each and what the answer must rest on |
| tests | `tools/tools.test.ts` (every tool on `__fixtures__/aiAccount.json` — Aemeath / Mornye / Lynae, their equipped echoes, five spares and their team, trimmed from a real export; strictness, the 24-optional-parameter / 20-strict-tool limits, byte-stable definitions), `schema`, `pricing`, `aiSettings`, `client` (typed errors from real SDK classes), `agentLoop` (`__fixtures__/fakeClaude.ts`: tool round, request shape, parallel tools, a throwing runner, pause_turn, max_tokens ×3 cases, refusal ×2, abort ×3, unparseable JSON, the round cap yes/no, the budget yes/no/start), `conversation` (store, turn context, a simulated prompt cache that only hits byte-identical prefixes), `sdkIntegration` (the loop on the **real** SDK client with `fetch` replaced by scripted SSE: headers, body, thinking signature and parsed tool input sent back unchanged, a 401), `prompt`, `cliAsk`, `toolWorker`, `live/liveExport`, `eval/questions` (tool names valid; no `node:` import anywhere under `ai/` or `live/`) |

**The loop's rules.** Streaming (`client.beta.messages.stream` + `finalMessage()`); `thinking` omitted (Opus 5.5
always thinks — depth is `output_config.effort`, set per feature); tools `strict` + `eager_input_streaming`;
`tool_choice` stays auto (forced choice is a 400 on Opus / Sonnet 5.5) except `none` for the one answer after the
player declined more tool rounds; every assistant turn goes back unchanged (JSON-cloned: thinking blocks with their
signatures, `fallback` blocks), history append-only. `tool_use` → all tools in parallel, every result in ONE user
message (`is_error` on failures, none dropped); `end_turn` → done; `pause_turn` → append, continue; `max_tokens` with a
tool_use → never run the cut-off input, re-send once with twice the room (cap 64000), then stop; `max_tokens` on text →
keep it; `refusal` → no tools, nothing kept, a polite line; `model_context_window_exceeded` → "start a new chat". Max
6 tool rounds per answer, then `confirm("tool_limit")`: yes resets the count, no answers the pending calls with
`is_error` and asks once more with `tool_choice: none`. Before every request, past the conversation's soft limit,
`confirm("budget")`: yes raises the limit by one budget step, no stops (the conversation then ends on a user turn and
`continueConversation` picks it up). An unparseable streamed tool input (the SDK raises a bare `AnthropicError`, not an
`APIError`) is re-issued twice at most; API errors are never retried by the loop (the SDK retries 429 / 5xx twice
itself). Abort: the request's `AbortSignal`; a tool round is committed only with its results.

**Prompt caching.** Prefix = tools (fixed order, byte-identical every request, ≈3.1K tokens) → static system block (≈1.5K tokens, breakpoint — together above 4,096 tokens, the largest per-model minimum for a cacheable prefix) →
the account snapshot frozen into the conversation (breakpoint) → messages (top-level automatic `cache_control`, the
third breakpoint). Per-turn context is a mid-conversation `{ role: "system" }` message placed right after the user's
question (it must follow a user message and be last or followed by an assistant turn). When nothing is committed
(refusal, abort or error before Claude's first complete turn) the loop returns `messages: []` — appending a dangling
question + system note would leave a system message followed by the next user message, which the API rejects — and
the drawer puts the question back in the input box. `sdkIntegration.test.ts` and `conversation.test.ts` check that turn
two re-sends turn one byte for byte.

**Gates.** `npx vue-tsc --noEmit`; `npx vitest run src/sim/ai src/sim/live` (97 tests, no network); the snapshot
gate (`npm run cli -- snapshot` before / after → `diff`: 0 changes — stage 1 moves no number); a browser probe (Vite
dev + `shot.mjs --eval-file`) ran all twelve tools on David's seeded stores on the main thread and in the worker with
the same outputs as the Node CLI. Never call the real API from tests or CI: script `fetch` or the client.

Things learned:
- `@anthropic-ai/sdk` 0.133 (and 1.3, see stage 2) already types `fallbacks: "default"`, `output_config.effort`, `eager_input_streaming`,
  `strict` and `role: "system"` messages on the beta namespace — no casts. It sends `betas` as the `anthropic-beta`
  header (never in the body) and the real `Anthropic` client satisfies the loop's small `ClientLike` structurally.
- Strict tool schemas reject `minimum` / `maximum` / `minLength`: bounded integers are enums (`sequence: [0…6]`,
  `refinement: [1…5]`, `cost: [1, 3, 4]`), open ones are clamped inside the tool (`top`, `limit`). The request-wide caps
  are 20 strict tools, 24 optional parameters (we use 21), 16 union-typed parameters (we use none).
- The tolerant partial-JSON parser rarely throws: `{"team": 1x}` → `{team: 1}`, a cut-off `{"te` → `{}`. Validation,
  not the exception, is what catches a bad input.
- The streamed `params.messages` array is the loop's working array; pass a copy per request (`[...working]`) or later
  appends show up in anything that kept a reference (the tests' first draft did).
- The SDK chunk carries a guarded `import("node:buffer")` (its Node file helpers); Vite builds it fine and the browser
  path never runs it.
- `@anthropic-ai/sdk` is installed in the main clone's node_modules but **not listed in package.json / package-lock**
  — the integrator adds it (`npm install @anthropic-ai/sdk@1.3.0` in the main clone, which updates both; stage 2 moved to 1.3).

## In-app AI, stage 2: the assistant panel and the command palette — `src/sim/ai/ui/` + `src/sim/shell/` (Track "ai", 2026-10-26)

David's asks (2026-10-12, 2026-10-26): AI inside the app and a pro-level UI. Stage 2 puts stage 1's loop and tools behind
a floating **Ask** button, a Claude panel (a right-side panel on desktop, a bottom sheet on phones), AI settings, and a
**Ctrl/Cmd+K command palette** with an "Ask Claude" row. Mounted once from `App.vue` (two lines); everything else is
plus code. No real Anthropic request is made by the app's tests or the Cypress spec.

| Piece | What it does |
|---|---|
| `src/App.vue` (upstream, 2 lines) | `import PlusShell` + `<PlusShell />` after `<AppLayout>` — inside the app, so Pinia, the router, toasts and `useConfirm` all work |
| `shell/PlusShell.vue` | eager and small: the Ask button (bottom-right, `z-[55]`; hidden while the panel or any modal `<dialog>` / `aria-modal` bottom sheet is open — a `MutationObserver` on `open` attributes and `<body>`'s children, throttled with a timer), the window-level shortcuts (capture phase: Ctrl/Cmd+K palette, Ctrl/Cmd+J panel, Esc closes the panel from inside it or from `<body>` only), the page provider (route, page title, the calculator's active character, the team open on /teams from `teamRotationsActiveTeamId`). The panel, the palette and the settings dialog are `defineAsyncComponent` chunks loaded on first open |
| `ai/useAssistant.ts` | **the public API** — `useAssistant()`: `open()`, `close()`, `toggle()`, `ask(question, { context?, title? })`, `explain({ title, data, question? })` (the data goes as a fenced JSON attachment in the same user turn, at the Explain effort — low by default). Module-level state (one assistant per tab): open / collapsed / busy, the pending question, the live answer (streamed text, tool rows with status and timing, thinking, retrying), the turn's usage, the notice (error / refusal / stopped / budget / max_tokens / context_full / tool_limit), the budget or tool-round confirm, the composer draft with an optional attachment. Light: everything heavy loads through one `import("./assistantRuntime")` on the first question; `setAssistantRuntimeLoader()` is the test seam |
| `ai/conversationStore.ts` | the light half of `conversation.ts` (split out so the eager state and the panel stay out of the engine's import graph): `Conversation`, load / save / clear (`wtplus:ai:chat`, sessionStorage), `canContinue`, `transcriptOf`. `conversation.ts` re-exports it, so stage 1's callers and tests are unchanged |
| `ai/assistantRuntime.ts` | the one lazy chunk with the conversation + loop + tools + engine, `exportFromStores`, the worker tool runner (falls back to the main thread when the worker can't start or crashes) |
| `ai/ui/AssistantPanel.vue` | the panel. Desktop: fixed under the nav (its top measured from `#navbar-container`), 420 px, `z-[60]`, non-modal; a collapse button shrinks it to a tab on the right edge so the v3 result bar and the Full breakdown dock are free. Phones (< 768 px): a full-width bottom sheet, `min(85dvh, 760px)`, over a tap-to-close backdrop. Header: model chip (opens settings; a tooltip says when the chat runs on another model than the setting), the conversation's live cost (tooltip: requests, tokens, cache hit rate, soft budget), settings, new chat, collapse, close. Body: onboarding without a key; otherwise the empty state with per-page suggestions, the transcript (questions with attachment chips and Edit; answers), the inline budget / tool-round confirm, the notice with Retry / Continue / Open AI settings / New chat. Composer: auto-growing textarea (16 px on phones so iOS doesn't zoom), Enter sends, Shift+Enter breaks, Send turns into Stop while an answer runs. Its keydown handler stops propagation: Riley's document-level handlers on /rankings would otherwise take Enter and the arrows |
| `ai/ui/AssistantAnswer.vue` + `AssistantToolRow.vue` | one answer: the tool timeline ("Used 2 engine tools · 1.4 s", collapsible; each row `Team damage · Aemeath · Mornye · Lynae → 9.47M · 379K DPS` with a spinner / check / cross and its time, expandable to the tool name, provenance, input and result JSON), "thinking…" with elapsed seconds, the markdown, the **Sources** chips (`provenanceOf`), deep-link buttons (`deepLinksOf`: a route, "Aemeath in the calculator", `Open "<team>"`), Copy |
| `ai/ui/AssistantOnboarding.vue` | BYOK explained, console.anthropic.com, the dedicated-key-with-a-monthly-spend-limit advice, the key field (format check `sk-ant-…`) with "Remember on this device", the privacy note (questions + an account summary go from the browser straight to Anthropic, only when you ask; nothing to our servers; Claude reads through the engine and can't change data), the typical cost per question per model (`typicalQuestionCost`) |
| `ai/ui/AiSettingsDialog.vue` | native `<dialog class="modal">` (toasts re-teleport into it; `modal-bottom` on phones): the masked key and where it lives, Test key (`client.ts testApiKey` — `GET /v1/models/{model}`, free, only on click), Forget key (confirm), paste a new key, remember toggle (reflects where the key really is), model radio cards with list prices and ≈ cost per question, effort for chat and Explain, the soft budget per conversation |
| `ai/ui/markdown.ts` + `MarkdownView.ts` | (stage 1 draft, now tested) the markdown subset → VNodes; every piece of model text is a text node, no `v-html` anywhere. Links: http(s) in a new tab with `noopener noreferrer nofollow`, or a path the router resolves (bare `/my-rankings` in prose too) through `router.push` |
| `ai/ui/toolSummary.ts` | timeline rows, deep links, provenance, `toolViewsOf` (transcript tools → rows with this tab's timings), `prettyJson` |
| `ai/ui/suggestions.ts` | three or four questions per route (/ about the active character, /my-rankings "What should I invest in next?", /rankings "Which of these teams can I field best?", /teams "Why is my team lower than Riley's?", /inventory "Which echoes can I feed?", /convene "Who should I pull for?") |
| `shell/CommandPalette.vue` + `paletteItems.ts` | native `<dialog>` at the top of the screen (on phones too — the keyboard can't cover it). Pages (`CORE_PAGES` + the shared `PLUS_PAGES`, each only when the router resolves it), actions (Rank my roster, open the assistant, new chat when one exists, AI settings, theme light/dark via `useTheme`, classic / v3 via `useClassicUi`), characters (portrait, rarity · element · weapon, `S<n>` badge when set up — `characterRowsOf`; Enter makes it active and goes to the calculator), saved teams (→ /teams with that team open), **commands** (`paletteCommands.ts`, 2026-10-31: "On this page" first for the character / team the page shows, and per set-up character / saved team once you type — see "Wiring the pages together"), and "Ask Claude: <text>" (first for a question or a weak match, last otherwise). `rankPalette`: word-prefix / initials / substring / subsequence scoring, groups in the order of their best item, scattered-letter noise dropped next to a real match. Focus stays in the input; ↑/↓ move `aria-activedescendant` (`useSuggestNavigation`), Enter runs, Esc closes |
| `shell/navigation.ts`, `shell/shellDom.ts` | shared jumps (`openCharacter`, `openTeam`, `isAppRoute`, `characterKeyByName`) and DOM helpers (`anyModalOpen`, `isTypingTarget`, `modKeyLabel`) |
| tests | `useAssistant.test.ts` (the real conversation + loop + tools with a scripted client: ask, explain with attachment + low effort, no key → onboarding with the question parked, stop, budget confirm no → Continue → yes, a second question while busy, an overloaded error → Retry, Edit), `ui/markdown.test.ts` (subset, unsafe links, raw HTML stays text, MarkdownView mounted under a router renders no `<img>`), `ui/toolSummary.test.ts`, `ui/suggestions.test.ts`, `attachments.test.ts`, `shell/paletteItems.test.ts`; Cypress `cypress/e2e/assistant.cy.ts` |

Rules:
- **The SDK never lands in the main bundle.** `client.ts` (`import("@anthropic-ai/sdk")`), `assistantRuntime.ts`, the panel,
  the palette and the dialog are all lazy; the entry chunk only holds PlusShell, `useAssistant`, `conversationStore`,
  `attachments`, `aiSettings`, `paletteItems` / `plusPages` (for page titles) and the shell helpers. `paletteCommands.ts`
  (2026-10-31) is imported by the palette only, through `paletteWithCommands`: in `paletteItems.ts` it added 9.3 kB to the
  entry chunk. Gate: `npx vite build`, then
  `grep -c "api.anthropic.com" dist/assets/index-*.js` → 0 (the one "anthropic" there is a palette keyword).
- **Append-only, one answer at a time.** A second `ask` / `explain` while an answer runs goes into the composer; Edit
  rewinds with `truncateBefore` (a confirm when later questions would go) and puts the text back; nothing rewrites history.
- **When nothing was kept** (stopped, refused, failed before Claude's first complete turn) a typed question goes back in
  the box; Retry re-sends the last question, or continues when the conversation ends on a user turn (a declined budget
  confirm, a stop after a tool round).
- **The key** is read from storage for each request (`getApiKey()`), never held in component state; the settings show
  only `sk-ant-…AbCd`.
- **Every plus `<dialog>` emits its close itself** as well as on the native `close` event (queued — a palette run that
  navigates must not wait for it).
- **phone.css § 6 pads every phone `.modal-box`** (`.modal .modal-box.modal-box`, 1 rem, bottom-sheet corners): the palette
  and the settings dialog override it with a higher-specificity selector of their own.
- **The nav's dropdowns open over the panel.** The panel is `z-[60]` under the nav (`#navbar-container`, fixed, `z-50`), so
  the utility menu and the theme chooser (focus-driven DaisyUI dropdowns) used to open behind it. AssistantPanel's global
  style lifts the nav to 61 only while one of its dropdowns (or the phone hamburger `<details>`) is open:
  `#navbar-container:has(.dropdown:focus-within, details[open])`. Any nav dropdown another track adds is covered.

Gates (2026-10-26): `npx vue-tsc --noEmit` clean; `npx vitest run` — 192 files / 1879 tests (131 under `src/sim/ai` +
`src/sim/live` + `src/sim/shell`); Cypress `assistant.cy.ts` 5/5 (onboarding → stubbed key → Test key; ask → tool row →
safe markdown → route link → reload keeps the chat → Esc; Stop; Ctrl+K → /my-rankings and a question → Claude; 412 × 915
at 130 % text with no sideways scroll), `phoneLayout.cy.ts`, `themes.cy.ts`; `npx vite build` (no `import.meta.glob` left,
SDK in `sdk-*.js`). The whole Cypress suite in this sandbox: 22 of 67 specs red with the shell mounted, the same 21 red with the `App.vue`
hook taken out (frozen frames: DaisyUI / Vue transitions stuck at `opacity: 0`, `cy.screenshot` timeouts); the 22nd
(`calculator/optimizer/workspaceFlagged`) was a flake and passes twice on a rerun with the shell — no failure mentions the Ask button. Screenshots: `/tmp/wtplus-shots/ai/` (desktop dark + light, phone 412 at 130 %: closed, onboarding,
conversation, palette, empty state, settings); the conversation shots seed `wtplus:ai:chat` in sessionStorage with a chat
built by the real loop and tools on David's data and a scripted client (`--pre`), then click Ask.

Things learned:
- **Nothing may depend on animation frames in Cypress.** Headless Electron never advances frames: Vue's `<Transition>` waits
  on `requestAnimationFrame` (a leave never finished, the panel stayed visible after Esc), and a CSS animation from
  `opacity: 0` stays at 0 (Cypress reports the element hidden). The panel, sheet and Ask button use transform-only
  keyframes (a small offset that never completes still leaves them usable) and the modal watcher a 30 ms timer.
- **The dialog `close` event is queued** and in headless Electron it may not arrive before the next command: the palette
  and settings emit their close directly as well.
- **SDK 1.x** (API version `2026-10-21`): the key goes out as `Authorization: Bearer …` (no `x-api-key`), beta routes have
  no `?beta=true`, and `BetaMessageParam` is a union with one type per role — build an assistant turn's content as
  `BetaMessageContentParam`, not `BetaMessageParam["content"]` (the system-message variant allows `undefined`). The
  Cypress stubs answer the CORS preflight with the requested headers echoed (`Authorization` isn't covered by `*`).
- The Ask button covers the bottom-right corner of the page (on /rankings phones, the end of Riley's credit line); the
  panel's collapse tab is the answer on desktop, closing the sheet on phones.
  *(2026-10-31: no longer true at a page's end or over a plus bar — see "Shell refinements" below.)*

## In-app AI, stage 3: "Read with Claude" in the echo importer — `src/sim/echoScan/` (Track "ai", 2026-10-26)

The phone-screenshot importer's OCR (phase D) reads one layout: a 3120 × 1440 S26 Ultra shot (a Sonata filter on was best
until 2026-10-31; the set icon next to +25 now does without). Stage 3 adds **Read with Claude** to the same panel (Inventory › Import echoes › Phone screenshots): Claude reads
any screenshot with an echo's stat list (PC frames, other phones, no Sonata filter, a resonator's echo page with
several echoes), the app checks every line with the OCR path's rules, and the rows land in the same review table, so
upstream's duplicate review and save take them unchanged. The OCR flow is untouched unless the player presses the
button. No test or spec sends a real request.

| Piece | What it does |
|---|---|
| `claudeVision.ts` | pure (no DOM / Vue). **Pass 1**, one request per screenshot: the downscaled image first, then a one-line instruction (`2576×1189 px (scaled down from 3120×1440)`); structured output (`output_config.format` json_schema, strict: every object closed, every property required, no numeric constraints) whose enums are the app's own vocabulary: echo names from `mainEchoesData`, set names from `echoSetLabelMap`, stat labels from `KEY_TO_LABEL`. Per echo: printed name, echo, cost, level, rarity, set + `setSource` (printed / glyph_only / not_visible) + the glyph's box, main stat, the fixed second row, substats, `equippedBy`, confidence, notes. **Pass 2**, only for echoes whose set isn't printed and whose registry entry allows more than one set: the glyph cut from the full-resolution shot and enlarged (or the whole shot when Claude gave no box) next to the candidate sets' icons as labelled URL images (`echoSetImageMap` — `https://ryanbenson.github.io/wuthering-waves-assets/images/echoes/sets/<Set>.webp`), one closed answer per echo with its enum limited to that echo's sets + "none of these". `mapClaudeEcho` → the importer's `ScanRecord` with the checks below; `compareWithOcr` lists where an OCR record of the same shot disagrees. `readEchoesWithClaude(images, opts)`: concurrency 2, results in order and through `onImageDone` as they arrive, abort cancels the requests in flight and skips the rest. Lazy: only `useClaudeEchoRead`'s first run imports it (with `client.ts`) |
| `claudeVisionCost.ts` | the light part the importer needs up front: `VISION_LONG_EDGE` (2576), `VISION_MAX_PIXELS` (3.75 MP, the API's other image limit), `visionSize` (the size sent: both limits, never upscaled), `imageTokens` (≈ w × h / 784 after `visionSize`, ≤ 4784), `estimateVisionCost` (+ 2.7K prompt tokens in, 1.5K out, +10 % for the glyph pass, at the chosen model's list price); re-exported by `claudeVision.ts` |
| `visionImage.ts` | the canvas half: `prepareVisionImage` (decode → `visionSize` (long edge ≤ 2576 px, ≤ 3.75 MP) → JPEG 0.92 base64, a 96-px thumbnail, `crop(box)` from the full-resolution bitmap until `dispose`), `probeImage` (size + thumbnail when a file is added, for the estimate), `glyphCropRegion` (the box padded 4× around its centre, at least 6 % of the short side, clamped) |
| `batchItems.ts` | the review table's row (`ScanItem`), shared by the OCR scan and Claude: `source` (ocr / claude), `claudeState` (none / reading / done / error), `claude` (confidence, notes, printed name, who wears it, echoes on the shot), `ocrRecord` (the OCR record a Claude read replaced), `parentId` (extra echoes of one shot), `size`. `needsALook` (failed, unsupported, no echo, or flags) and `claudeCandidates(items, "flagged" \| "all")` |
| `useClaudeEchoRead.ts` | the importer's controller: scope (flagged & failed first when there are any, else all unread), the estimate and the soft-budget warning (`wtplus:ai:settings` budget) — a run whose estimate is above it asks first (`confirmOverBudget`, upstream's `useConfirm` in the importer; no way to ask → no run), run / Stop / progress / spent so far / the summary line, no key → `useAssistant().openSettings()`. A result takes its row (Claude's record replaces the OCR one, which is kept for the cross-check); a shot with several echoes becomes several rows; a failed read leaves the row's OCR result alone and can be retried; a row starts **checked only when** the echo is known, no check blocked it and the OCR (if any) agrees — stricter than the OCR path. Closing the importer mid-run aborts (`onScopeDispose`). Effort = AI settings › "Reading screenshots" (low by default) |
| `PhoneEchoBatchParser.vue` (plus) | the "Read with Claude" strip under Scan / Clear: model chip (opens AI settings), what it's for, the BYOK note, the scope switch with counts, "≈ $0.19 for 3 screenshots" (tooltip: the token assumptions), Read N with Claude → Stop + progress + spent; rows get a spinner while read and a "Claude" badge with its confidence after; the Notes column became a full-width row under each row (flags, errors, Claude's notes, "worn by …") and Echo + Set share a column, so the table fits the modal and phones |
| tests | `claudeVision.test.ts` (vocabulary + schema, request shape — image first, json_schema, effort, no `thinking` / sampling fields, the refusal fallback on Opus / Sonnet only, the icon URLs; parsing a refusal / cut-off / bad JSON / wrong shape; mapping a clean read into the OCR's shape; impossible values flagged and kept as read; unknown echo names rejected; a printed set outside the echo's sets; the glyph pass's pick, a "none of these", a pick outside the candidates; the two-pass run, a page with two echoes, the glyph pass failing, typed API errors, concurrency 2, abort; the estimate; crops; candidates) and `useClaudeEchoRead.test.ts` (no key, estimate per model, rows filled / split / unchecked, the OCR disagreement, a failed read kept retryable, the importer closing mid-run), both on `__fixtures__/claudeVisionResponses.json` — recorded-style beta Messages responses (an empty thinking block, then the JSON) whose stat lines are the Cypress fixture screenshots'. Cypress `cypress/e2e/echoScanClaude.cy.ts`: api.anthropic.com intercepted (CORS preflight too) — no key → the key from the importer → read → glyph pass with the two candidate icons and a PNG crop → impossible values flagged → "Add 2 echoes" saves through upstream's flow; 412 × 915 at 130 % with no sideways scroll |

The checks (the OCR path's tables, strict parsing — nothing is repaired, unlike OCR's "108%" → 10.8):
- echo: a name from the enum, else the printed name fuzzily (`bestEcho` ≥ 0.85, flagged), else blocking; cost from the
  registry (Claude's read is a cross-check flag).
- main stat: a legal one for the cost (`statsTable`), at the max-level value for the rarity (HealingBonus 26.4 % allowed, as
  in `legalValues`); without a printed rarity, the rank whose max-level value it shows, else 5★ (flagged).
- the second row: the fixed flat stat for cost + rank (`flatBonusesByRankByType`; at 5★ the OCR's 2280 / 100 / 150).
- substats: every value a legal roll in `subStatsTable` (a % sign decides ATK vs ATK (flat)), no type twice, at most 5, no
  more than one per `LEVELS_PER_TUNE` levels; fewer than 5 at +25 is a soft flag.
- a value that fails stays exactly as read in the row with a flag; blocking flags (unknown echo, illegal or unreadable
  value, impossible count) start the row unchecked. Claude's confidence < 0.6 is a flag.

Rules:
- Requests follow the 2026-10-21 API: `beta.messages.create` (non-streaming, `max_tokens` 16000 / 4000), no `thinking`, no
  sampling fields, `output_config.effort` set explicitly, `fallbacks: "default"` + `server-side-fallback-2026-07-01` on Opus /
  Sonnet (not Haiku), typed SDK errors through `describeError`. A refusal is not retried (the same image refuses again).
- No prompt-cache breakpoint: the only static prefix (system prompt ≈ 450 tokens) is under the minimum cacheable length;
  the schema is byte-stable so the compiled grammar is reused.
- **Nothing of the reader is in the entry chunk.** The importer is eager (upstream's inventory modal imports it), so
  `useClaudeEchoRead` imports only `claudeVisionCost.ts`, `batchItems.ts`, `visionImage.ts` (canvas) and the light AI
  modules statically; `claudeVision.ts` and `client.ts` load together on the first run (`claudeVision-*.js` ≈ 18 KB,
  `client-*.js`, then the SDK chunk). Gate: after `npx vite build`, `grep -c "api.anthropic.com\|dangerouslyAllowBrowser"
  dist/assets/index-*.js` → 0.

Gates (2026-10-26): `npx vue-tsc --noEmit` clean; `npx vitest run` — 194 files / 1911 tests (32 of them this stage's:
`claudeVision.test.ts` + `useClaudeEchoRead.test.ts`); Cypress `echoScanClaude.cy.ts` 2/2, `echoScanBatch.cy.ts` (real OCR,
untouched flow; run it alone — beside other browser work its CDN reference-image load stalled past the 400 s timeout once),
`echoScanAlbum.cy.ts`, `phoneLayout.cy.ts`, `assistant.cy.ts`; `npx vite build` (no `import.meta.glob`, nothing of the reader
in `index-*.js`). Screenshots: `/tmp/wtplus-shots/ai/importer-*.png` (v3 desktop dark + light, phone 412 at 130 %; the
read shots stub `window.fetch` for api.anthropic.com with the fixture responses through `shot.mjs --pre`).

Things learned:
- **Strict structured outputs take no numeric or length constraints**, so a level outside +0…+25, a sixth substat or a
  confidence of 3 can still come back: every bound is a check in `mapClaudeEcho` / `readPayloadOf`, not in the schema.
- Ask for boxes as **fractions** of the image and reject anything above 1: a box in pixels of the downscaled image would
  crop the wrong place of the full-resolution one.
- "Phantom: X" and "X" are different registry entries (skins), but the same echo for the OCR cross-check.
- Cypress's webpack build hands a JSON import over as the module namespace without a `default` export
  (`(recorded.default ?? recorded)` in the spec).

## In-app AI: verify-and-harden pass — fixes after stages 1–3 (Track "ai", 2026-10-26)

A second pass over the whole track before the merge. It reviewed the code, ran every gate and took new screenshots.
No real Anthropic request was made.

| Fix | Where | Why |
|---|---|---|
| `vendor/wuwa_calc` back at plus's `653fee7`, `skittle.css` header too | submodule, `skittle.css` | the rebased wip commit pinned the submodule one commit back (`e1181a9`); merging it would have undone Riley's "a support group stands for the first team the account can field" |
| Riley's numbers are **DPS** | `prompt.ts`, `tools/rank.ts`, `tools/account.ts`, `eval/questions.json` | since his 7bcbb24 a team's `total` is damage per second. Claude is told to compare it only with an app DPS, never with a rotation's total damage (app ≈ 0.96 × Riley's DPS at the median) |
| New chat while an answer runs | `useAssistant.ts` (`chatGeneration`) | the stopped answer used to finish into the cleared chat and save it again: the old conversation came back |
| A cut-short response still costs | `agentLoop.ts` | a Stop or an unparseable tool input after the stream started was billed but never reached the meter or the budget. `message_start` / `message_delta` usage is now added when the stream throws |
| A chunk that fails to load | `useAssistant.ts` | it now reads "Couldn't load the assistant. Check your connection" (retryable), not "Something went wrong talking to Anthropic" |
| The nav's menus over the panel | `AssistantPanel.vue` (global style) | with the panel open, the utility menu and the theme chooser opened behind it (see stage 2's rules) |
| Read with Claude asks above the budget | `useClaudeEchoRead.ts` `confirmOverBudget`, `PhoneEchoBatchParser.vue` | it only showed a warning; now upstream's ConfirmDialog asks ("Read anyway") before a run whose estimate is above the soft budget, as the assistant does |
| 3.75 MP cap on the image sent | `claudeVisionCost.ts` `visionSize`, `visionImage.ts` | the API's second image limit. A near-square tablet shot was sent at 2576 × 2576 and resized server-side, so the "scaled down from" line and the estimate were wrong |
| Palette: Echo tuning odds, CV and echo rating | `paletteItems.ts` | Ryan's new `/info` subpages |
| Lint | `navigation.ts` (`CharacterStoreLike`), `paletteItems.ts`, `assistant.cy.ts` | `npx eslint` is clean on every track file. The one error left in `cli/index.ts:60` is plus's |

Tests added: `agentLoop.test.ts` (an abort after `message_start` counts its usage), `useAssistant.test.ts` (new chat
mid-answer, a chunk that fails to load), `useClaudeEchoRead.test.ts` (over-budget: no → no request, yes → read, no
confirm → no run), `claudeVision.test.ts` (`visionSize`). Cypress: `assistant.cy.ts` "lets the nav's own menus open
over the open panel", and `echoScanClaude.cy.ts`'s phone test now goes through the over-budget confirm (Cancel → no
request, Read anyway → one). It checks `.confirm-dialog[open]` rather than visibility, because DaisyUI's modal fades in
from opacity 0 and headless Electron never runs that transition.

Gates (2026-10-26, after the fixes):
- `npx vue-tsc --noEmit`: clean.
- `npx vitest run`: 194 files / 1915 tests.
- `npx vite build`: no `import.meta.glob` left; `index-*.js` has 0 × `api.anthropic.com` and 0 × `dangerouslyAllowBrowser`; the SDK, client, assistantRuntime and claudeVision are separate chunks.
- CLI snapshot on the 2026-9-16 export, plus (git archive) vs this tree: `diff` → 0 changes.
- Cypress: `assistant.cy.ts`, `echoScanClaude.cy.ts`, `phoneLayout.cy.ts`, `themes.cy.ts`.

Screenshots: `/tmp/wtplus-shots/ai/v-*.png`.

Things learned:
- A panel above the nav's z-index hides the nav's dropdowns: they render inside the nav's own stacking context. A
  `:has(.dropdown:focus-within)` lift on the nav container fixes it without touching Nav.vue.
- Very saturated DaisyUI primaries at low alpha (`border-primary/25`) look yellow in a downscaled screenshot. Check at
  `--dpr 2 --clip` before calling it a bug.

## In-app AI: tools for the batch-2 pages — `src/sim/ai/tools/` (track "assistant", 2026-10-31)

The assistant could not see the pages batch 2 added. Eight read-only tools now answer from them: "what ER does Aemeath
need in this team", "which echoes should I feed", "can my teams clear ToA floor 4 this season", "should I pull for X",
"what's the rotation for this team". Every result carries `path` + `label`, so the answer offers that page as a button
(`deepLinksOf` already turned any `path` into one). No real Anthropic request is made by any test or spec.

| Tool | Page / module | Runs | What it returns |
|---|---|---|---|
| `energy_check` | `/energy`, `energy/energyCheck.ts` | main thread (Riley) | a team (saved or three names): each member's ER have vs need (need rounded up, as printed), short by points and median rolls, set by the loop or the kit's floor, DPS share, damage at 100 % Crit Rate; `team: null` = every saved team + each character's ER floor. A team his list lacks is "not measured", never a formula |
| `team_rotation` | `/rotation`, `rotation/extract.ts` + `cueModel.ts` + `exportText.ts` | main thread (Riley) | the cue card as text: opener and loop blocks (folded ×N), one line per swap (`Mornye: Intro › R › BA×3 › … · 5.2 s (Outro ready)`), team DPS, gear; the path is `rotationPath` of that exact row |
| `toa_check` | `/endgame`, `endgame/toaRun.ts` | main thread (Riley) | one timed floor (`"Hazard 4"`, `"4"`, `"Resonant 4"`) or `null` = every timed floor (top 3) + the Vigor plan; kill time, crests, the best saved team, effect fidelity; "sim, perfect execution". Reuses `wtplus:endgame:check` when its `checkKey` matches (same key the page builds), else runs the check (~10 s on David's account) |
| `build_team_plan` | `/build-team`, `buildTeam/plans.ts` + `constraints.ts` | main thread (Riley) | the plan per member (sets with pieces, main echo, layout, main stat per slot, ER need), how many inventory echoes fit it alone and which cost slots can't be filled, Riley's DPS today / High Invest. A dry run: it never runs the optimizer or writes a build (`/build-team?team=<id>` does, with its confirm) |
| `echo_lab` | `/echo-lab`, `echoLab/pass.ts` | tool worker | `show: feed` (groups as the game filters: Sonata · Cost · Main Stat), `keep` / `spare` (best owner, slot, gain, the echo it replaces), `reroll` (lock / re-roll per line, the plan, re-roll first via `pickRerollFirst`); `character` narrows. The pass is memoised per account fingerprint (`memo.ts echoLabFor`) |
| `weapon_value` | `/weapons`, `weaponValue/weaponValue.ts` | tool worker | one character: signature steps to R5 (own, stats-only floor, team gain), standard 5★, best 4★, the next refinement; `null` = every character's signature next copy, best first |
| `pull_advice` | `/convene` advisor, `convene/advisor*.ts` | tool worker, reads `wtplus:convene:{history,banners,prefs}` | every featured 5★ running now: damage per copy to S6 / R5, expected Astrite from pity (history, else the typed pity, else 0 — said so), pulls for half / nine in ten players, % per 1,000 Astrite, the budget's chance; an item not on a banner says so |
| `today` | `/today`, `today/*.ts` | tool worker, reads `wtplus:today:{news:v1,v1}` + convene's prefs and banners | next daily / weekly reset (device clock + countdown), the logged Waveplates projected, events ending / running / starting from the notices cache (or "open /today once"), double drops, endgame cycles, banners running |

Plumbing:
- **`ctx.riley`** (`tools/riley.ts`): one small surface over the Riley run seam (`teams`, `teamKeysFor`, `solveMine`,
  `tracedRun`, `curves`, `account`). The browser fills it from `rileyClient()` (`ai/rileyBrowser.ts`: the app's one
  solver worker, its memo shared with the pages), the CLI from `rileyHeadless()` (`cli/aiRiley.ts`, Node only). A tool
  with `riley: true` runs on the **main thread** in the browser (`assistantRuntime.ts` routes by `toolNeeds(name)`): only
  the main thread can reach the solver worker, and the engine work happens there anyway. No new worker entry point.
- **`ctx.storage`**: a read-only view (`readOnlyStorage`: writes are dropped) of the localStorage keys a tool lists in
  `reads`. The worker has no localStorage, so `toolWorker.ts` snapshots exactly those keys into the request (the AI key
  is never among them; a test checks it).
- **Team arguments** (`teamTarget`): a saved team by loose name / id / index, else three names split on `, + · / & and`;
  three names that match a saved team use that team (its name, builds and pins).
- **Nullable parameters**: strict tool use allows 20 strict tools, 24 optional parameters and 16 union-typed ones per
  request (the structured-outputs limits, checked 2026-10-31). Stage 1 used 21 optional, so the new "or everything"
  arguments are `type: ["string", "null"]` and **required** (`nullableString`): 5 of the 16, still 21 optional, 20 tools.
  `validateInput` treats an explicit `null` as absent and still rejects a missing key (a cut-off stream).
- **Cache prefix**: the eight tools are appended; `tools.test.ts` pins a hash of the first twelve definitions (`1o4di9`,
  the same bytes as before), so a stage-1 tool's cached prefix survives.
- `npm run cli -- tool <name> '<json>' [--export f]` runs one tool on an export without Claude (free), printing what Claude
  would read; `ask` now hands the tools the headless Riley engine too.

Rules:
- **The registry is full: 20 strict tools.** A new tool must replace or merge one (or go non-strict, which the request
  cap doesn't count, at the price of grammar-checked input).
- Riley figures are labelled DPS in every result and compared only with DPS; the app engine's gains are % of rotation
  damage. Each result says which (`notes`).
- Tools never write: storage writes are dropped, `build_team_plan` doesn't build, `toa_check` doesn't store its check.
- No datamine-site names in results (the ToA note cites the page's Calibrate tab, not a site).
- **Nothing the tool worker imports may hold a `new Worker(new URL(...))` site** (echoLabClient, rileyClient, the
  build-team worker backend, …): Vite would build that worker again, nested inside the tool worker's own build — the
  kind of nested build Vercel's one-core VM deadlocked on. Copy the small helper instead (`memo.ts` copies the account
  as `labAccountOf` does). `eval/questions.test.ts` walks the tool worker's import graph and fails on one (verify
  pass 2026-10-31: the first cut imported `labAccountOf` from echoLabClient and nested an Echo Lab worker build).

Gates (2026-10-31): `vue-tsc --noEmit` clean; vitest `src/sim/ai` 19 files / 144 tests (new: `tools/pageTools.test.ts`
on the fixture with synthetic page caches, `tools/rileyTools.test.ts` on the real engine headless (node env) plus fakes
for the refusals, the nullable schema, the worker's storage snapshot, the timeline rows); Cypress
`assistantPages.cy.ts` 2/2 (an ER question on /energy through the real solver worker; /today's caches through the tool
worker on a 412 px phone at 130 %), `assistant.cy.ts` 6/6, `phoneLayout.cy.ts` 12/12; the Vercel-style build (no
`import.meta.glob`, entry 1,511 kB as before, no `api.anthropic.com` in it). The tool worker grew 4.74 → 5.03 MB raw:
it is an IIFE, which inlines every module the registry imports, the Riley tools' too, though they never run there.

Measured on David's 9-16 export (`cli -- tool`, Node): energy_check one team 0.9 s, every team 1.0 s; team_rotation
0.6 s; build_team_plan 0.6 s; toa_check 10 s fresh (223 teams solved, 30 timed); echo_lab feed 2.0 s, reroll 3.6 s;
weapon_value 2.6 s (all) / 1.1 s (one); pull_advice 0.1 s; today 10 ms. Largest result 7.1 K characters (echo_lab feed).
In the browser on his seeded stores every tool answered "ok" from the panel at 412 px / 130 %, dark and light.

Things learned:
- Workers have no localStorage: a tool that reads page caches has to be handed them. Snapshotting only the listed keys
  keeps the key and the history of other features out of the worker.
- His `const enum`s, `import.meta.glob` (ToA season files) and the seed JSONs all bundle fine into the IIFE tool worker,
  so a tool that only needs the app engine and page data can stay off the main thread.
- The Cypress Cartethyia fixture wears 100 % ER: the energy check reads her 8.6 points short of t500's 108.6 % loop
  need, as the energy track's own README says.

## ToA clear check — `src/sim/endgame/` + `/endgame` (batch 2, 2026-10-26)

The current Tower of Adversity season's Hazard Zone, floor by floor, against the teams the account can field: each
floor's real HP, enemy level, RES and effects; Riley's engine fights it with every candidate team at the account's
own state (the Wave 0 seam, `mine` cost, the player's echoes as "My build"); the kill time off the damage curve gives
the crests, and a branch-and-bound gives a Vigor-legal plan for all 12 stages. A Calibrate tab sets the sim beside
the player's real clears.

| Piece | Role |
|---|---|
| `data/toa/s<NN>.json`, `index.json` | GENERATED by `~/Projects/wuwa-tools/endgame/toa_sync.mjs` (see its README): per tower and floor the Vigor cost, level (side 70 / 75 / 80 / 90, Hazard 100), crest goals as **seconds left**, enemies (class, element, HP and count from the sheet), `hp` (the sheet's figure: each group of identical enemies once — "adjusted", AoE assumed — on a multi-enemy floor) / `hpRaw` (every enemy) / `hpType`, and each floor effect's game wording with its hand-translated `model`. Never hand-edit; only seasons whose start date has passed are written |
| `effects.ts` | the effect DSL (`res` / `dmgBonus` / `buff` on intro, negativeStatus, electroFlare, unisonResponse, echoCast / `ramp` / `unmodelled`, each with a chip `label`, a tooltip `note` and a `fidelity` exact / approx / none) and its translation into Riley Gear: `engineProfileOf(E, spec)` (memoised per signature — the engine caches constant stats by Gear id), `withFloorProfile(E, spec, fn)` (set, run, always reset). Pure over the engine modules handed in, so it runs in the worker |
| `toaData.ts` | season files + the **date-only release guard** (`releasedSeasons` / `seasonStatus` on the player's server clock — `SERVER_REGIONS`, the Convene tracker's ids and offsets), `countdown`, `hpSegments` (each enemy group's HP with that enemy's RES from `src/enemies/index.ts` plus the floor's RES rows; neighbours that resist alike merge — Hazard 4's two bosses stay two), `segmentProfiles`, `floorChips`. Season files load through `import.meta.glob` under Vite, `node:fs` under tsx (the presets pattern) |
| `killTime.ts` | pure: the crossing on a `FightCurve`, each HP segment on its own curve from the moment the last fell; past Riley's run (opener + 3 loops, ~100 s) it extrapolates at the last loop's DPS with the floor's time factor (a DMG-taken ramp) divided out and back in, so a ramp still climbing keeps climbing. The chance a kill lands by a crest's line (crit luck) is `src/sim/critLuck/killOdds.ts`, off the same curves with each hit's crit — see "Crit luck" |
| `crests.ts` | `crestsFor` (300 − elapsed ≥ goal), `crestBoundaries`, `nextCrest`; the clear log (`wtplus:endgame:clears`, per team signature, always seconds **used**), `paceOf` = your time ÷ the sim's, `defaultPace` (median), `parseClock` / `clockText`, `clearSecondsUsed` (what the player typed — the time left on the game's countdown, or the time used — as seconds used) |
| `vigorPlan.ts` | pure, deterministic: `planVigor` — 10 Vigor per resonator for the whole zone (Rover's forms one pool), the six timed stages by branch-and-bound (crests, then summed kill time; a tie-aware time bound keeps it ~20 k nodes / ~20 ms on David's 30 candidates), the six low side floors seated greedily at each leaf from spare resonators (assumed 3 crests); `planAlternatives` (the best plan without each pick), `nearMisses` (within 20 s of a crest) |
| `toaRun.ts` | orchestration over a `ToaRunner` (`rileyClient()` as is, or the headless seam): `fieldableKeys` (every member owned, a 4-star / Rover form always — his `accountOf` rule, via `RileyTeamInfo.free`) → `solveMine` (unprofiled) → `pickCandidates` (best variant per composition; saved teams always; the best team of every main DPS before the rest by DPS; 30) → one `curves` request per team with every distinct floor profile (6 for S41) → `floorResults`; `rankFloor`, `planInputOf` |
| `useToa.ts` | the page state: prefs (`wtplus:endgame:prefs`: server region, plan at my pace, which clock the Calibrate tab is typed in — `reading` left / used, default left), the season and countdown, the check (module cache + `wtplus:endgame:check`, reused while its key — engine commit, account key, builds key, season data, saved teams — matches; auto-runs otherwise, cancellable; a key that moves mid-run cancels and restarts it, a second request for the same key joins the run in flight; a check with a team the engine failed on — `toaRun.failedTeams`, after a second try on the fresh worker a crash leaves, and the saved-teams-first pass hands no failure on — is shown with a "N teams could not be timed" note and counted out of "teams timed", but kept nowhere and never adopted, so the next visit or Try again times it again: a worker that ran out of memory left David's first saved team out of every visit's floors and plan, 2026-11-08 hunt F4), plan / alternatives / near misses, the clear log |
| `ToaView.vue`, `ToaFloorCard.vue`, `ToaPlan.vue`, `ToaCalibrate.vue`, `ToaTimeBar.vue`, `ToaPortraits.vue` | the page: header (season, reset countdown on the chosen server clock), tabs Floors / Plan / Calibrate; floor cards (enemies with the app's portraits, HP, a RES line per segment weakest first, effect chips solid = modelled / ≈ approximated / dashed = not, crest goals, top 3 teams with kill time, crest stars and a 300 s time bar with the crest zones, the extrapolated part hatched, your logged pace as a tick; "All N teams"); low side floors folded; credits |
| `toaCli.ts` + `cli/index.ts` | `npm run cli -- toa [--limit 30] [--pretty]`: the page's numbers headless (~10 s on David's export: 223 fieldable teams solved, 30 timed) |
| `toa.test.ts`, `profile.test.ts` | pure pieces (guard, segments, kill time, crests, plan rules incl. Rover, candidates, an end-to-end run on a fake engine); the fork's profile on the real engine (pinned totals of the unpatched engine for three teams, the Wave 0 fixture byte-identical after profiled runs, Electro RES / level / ramp / Intro buff each move what they should), the `curves` op through the worker protocol, the whole check on the synthetic account |
| `cypress/e2e/toa.cy.ts` + `phoneLayout.cy.ts` | v3 seeded through `onBeforeLoad`, the clock pinned (Date only) inside S41: floor cards, the real worker timing the fixture's one fieldable team (Aero Rover · Sanhua · Cartethyia), a crest badge, 12 plan stages, a logged clear kept; the no-account state; an ended season greyed with no run started; 360 px / 100 % and 412 px / 130 % without horizontal scroll (team rows drop the rank and put the time bar full width, plan rows put the names on their own line) |

**Seam additions (additive, `src/sim/engine/`):** `RileyEngine.floor?` (`gear`, `context`, `status`, `unison`, the
fork's `profile` — loaded by `rileyNode.ts` and `rankings/solver.worker.ts`), `FightCurve` + `toFightCurve` (beside
`toRunLite`, the same fields) + `fightCurve(E, key, picks, opts)` (untraced, **~6 ms** a run against 55 ms traced),
the worker op `curves` (one profile per macrotask, progress, cancel), `rileyClient().curves(...)` (memo per profile
signature), `RileyTeamInfo.members[].free`.

**Fork patch (`vendor/wuwa_calc`, uncommitted for the integrator):** `src/shared/profile.ts` (new:
`setEnemyProfile({ level?, res?, enemyGear?, teamGear? } | null)`; `res` becomes one memoised "Enemy Resistance" Gear
on top of the Base Resistance — the Base Resistance itself is untouched, because the engine's `ROSTERS` cache keeps a
slot's constant stats across runs keyed by Gear id), `engine/state.ts` (`setEnemyLevel`, `enemyDef()` reads it),
`solve/teamrun.ts` (equips `profileTeamGear()` onto every member and `profileEnemyGear()` onto the enemy). Unset it
is byte-identical: pinned totals, the Wave 0 fixture, and every saved team of David's 9-14 export that solves (26 on
2026-10-26: best `mine` row, then the traced RunLite, sha256 of the whole JSON) against a pristine `git archive e1181a9`
of the submodule loaded side by side — recreate that check from those words after a Riley sync (both engines through `rileyRun.ts`'s
`solveMine` / `tracedRun`, the patched one from `vendor/wuwa_calc/src/`). After a sync, re-pin `profile.test.ts`'s
`PINNED` totals the same way (an unpatched archive of the new commit).

Rules:
- **Released content only.** A season ships once its start date has passed (generator and app both); `solveMine` /
  `curves` keep refusing a team with a member the app hasn't released (Lily). Never cite or link encore in the UI —
  the generator reads the game's floor data from it offline. Credit "Floor HP: ChemX32's DPR Calc sheet (data from
  Sleep)" (linked).
- **Solves run unprofiled.** The solver's caches (`trialCache`, `bases`) don't key on the profile: the best row comes
  from the plain `mine` solve, and only that fixed combo fights each floor. A floor whose element would change the
  best echo set or main stats is not re-searched (the player wears their own echoes anyway under `mine`).
- **Label the sim.** "Sim, perfect execution": one target, no dodging, phases or invulnerable windows; waves summed as
  one HP pool ("estimate · waves summed" badge); kill times past the ~100 s run say "extrapolated"; Vigor rules say
  "check in game". The calibration scales by pace (multiplicative) — one clear can't separate a fixed overhead.
- **DPS** labels are Riley's team DPS against his standard enemy; "on this floor" is the floor's HP over the kill time.

Things learned:
- Untraced `runTeam` keeps `state.hits` (with `at` and `avg`), so a damage curve needs no trace and no `detailFor`:
  ~6 ms against ~55 ms. Six profiles × 30 teams time in about a second in the worker; the solve of the fieldable
  teams (223 on David's account, ~9 s) is the cost, which is why the check persists.
- His `const enum`s survive as runtime objects in both tsx and Vite builds (esbuild emits exported const enums), so
  `E.stats.Attribute.Electro`, `Type.Skill`, `Cast.Intro`, `BuffTarget.Team` work in the worker — verified on
  `vite build` + `vite preview` (the production worker timed David's 30 teams to the same results as the CLI).
- A DMG-taken stat (`Stat.DamageTaken`) is read by non-dot hits only (`damage.ts` uses the subtype figure for
  dots), so the ramp leaves Negative Status ticks alone, as his other DMG-taken debuffs do.
- Hazard 3's Impermanence Heron and Hazard 4's Crownless resist alike (Havoc 55, the rest 25, Electro / Spectro 10):
  the season's 7 HP segments are 6 distinct fights.
- A grid item's `min-width: auto` takes a `truncate`d child's full text width: the floor cards need `min-w-0` (and
  the grid `grid-cols-1`) or the page grows to ~530 px on a phone.
- Element glyphs from the asset host are white: on light themes they sit on a dark disc.
- A `title` tooltip never shows on a touch screen, so the effect chips are buttons: a tap (or click) opens the note and
  the game's wording under the chips; the `title` stays for mouse hover.
- Which clock a player reads off the game is ambiguous (the crest goals and the in-fight countdown say time *left*), so
  the Calibrate tab asks — "I type the time left / time used", kept in the prefs — and previews the conversion
  ("= 1:40 used · ×2.4 the sim") before anything is logged. "87.5" reads as seconds, not 87 minutes.
- On David's account every timed floor reads 3 crests in 16–41 s (sim): his teams sit at 236–372 k DPS against
  floors of 3.1–10 M HP. The crest goals only bite once real clears are logged (lumenastrum measured a 35–65 s fixed
  overhead on hard floors) — which is what the Calibrate tab and "plan at my pace" are for.
- A season can be in the build before its HP is (Season 42, synced on its first day, 2026-11-09: the HP sheet had no
  block for it). `hpPending()` (toaData.ts) lists the floors the sheet covers that have none: each card says "HP not
  published yet" and still shows enemies, RES (`resSegments`), effects and goals; no check runs while no floor can be
  timed, the plan is withheld while any floor waits (`planInputOf` never makes a spare stage of one — it had planned
  36★ off 12 assumed stages), and the assistant's `toa_check` and `npm run cli -- toa` say the same.

## Rotation view — `src/sim/rotation/` + `/rotation` (batch 2, 2026-10-26)

A wuwa_calc rotation as something to follow in game: Riley's traced run of a team **at the player's own account**
(Wave 0's `tracedRun`, `mine` Team Cost, their echoes as the spread) on one page with two tabs. **Cue card:** one line
per swap (`Shorekeeper: Intro › BA×3 [jump] › Plunge › HA › E › R › Echo [swap] › Outro · 4.4 s`) with the moments a
gauge fills (R ready, Outro ready, Tune Break), the opener and the loop (identical loops folded, "Loop ×3"), the loop
target, a play-along mode (big text, tap / Space, Screen Wake Lock, optional beep, a lap stopwatch against the engine's
time, auto-advance at 100 / 85 / 70 % pace), a desktop pop-out (Document Picture-in-Picture, popup fallback) and a
Discord export. **Fight timeline:** member lanes (on-field bars in the kit's hue, press ticks and labels, energy and
concerto step lines with their checkpoints), the cumulative damage curve with kill-time chips (1.5M / 3M / 4M + the
player's own HP line; extrapolated past the fight at the last loop's DPS), and every buff as windows with uptime and
"share of damage dealt while held", grouped Team / Self · member / Enemy. Whole fight, opener or loop, drag to zoom,
a hover read-out (who is on field, the press, each member's gauges, damage so far). On a phone time flows down:
three columns, buffs as a list by uptime, the curve as a sparkline. The app's own team timeline spreads actions
evenly unless Ryan's Labs "frame timing" flag is on (since his #681/#682, `teamRotation.ts` then times each action from
frame data, as the user typed the actions); this one replays Riley's solved run on his frame clock.

| Piece | Role |
|---|---|
| `extract.ts` | **the only reader of RunLite's rows / hits / held buffs** — `extractRotation(run)` → `visits` (one per swap: start / end frames, chips, checkpoints, entry Intro / swap, exit Outro / swap, damage while on field, `wrap` for the fight's last swap-in), `sections`, `lanes`, `buffs` (`BuffTrack`: windows, `permanent`, `maxStacks`), `gauges`, `cumulative`, `fightTotal`, `loopDps`, `killAt(hp)`; `uptime` / `damageCovered` / `union` / `covered` / `clockOf` |
| `tokens.ts` | a row → the press: BA / HA / E / R / Intro / Outro / Echo / Plunge / Air / Jump / Wait / Tune Break, read off the action's own prefix ("Heavy - …" is a heavy input even where his cast kind files it as Basic), then his cast kind, then a short display name (never blank); folded chain digits ("Moonbow 123" → ×3, "23" → 2–3), groups ("+1"), repeats ("x4"), the cancel it ends on (dodge / jump / swap / hold) and the Forte state |
| `cueModel.ts` | `cuePlan(model)` → blocks (opener, loops; back-to-back loops pressing the same buttons fold, `varies` when only a cancel / wait differs), `loopTarget`, `passSeconds`, the play order (`steps`, wrapping to `loopStart`) |
| `player.ts` + `usePlayer.ts` | the play clock as pure state transitions over `performance.now()` (start on first tap, advance / back / pause / jump, a lap per section, `isDue` at a pace) + the live composable (ticks on the animation frames of whichever window shows the cue — the pop-out's own while open — and only redraws; Web Audio beep) |
| `exportText.ts` | `discordText` / `discordMessage` (drops the cancel marks to fit 2,000 characters). **No FloatRotationBoard exporter**: its README shows the DSL's steps only by example and reads character names from a Chinese alias table the player maintains |
| `hash.ts` + `teamCode.ts` | `/rotation#team=<t404 \| row key \| /rankings team code>` or `#chars=A,B,C`, `&subs=mine\|standard\|high` (`tier=` accepted), `&tab=timeline`; `rotationPath(target)` for links. A team code is read to its team by `teamOfCode` (the 72-bit team part, mirrored from his `teamcode.ts`; the test pins it to his `tagTeam()` on every team) and runs at the account — the code's own S / R are not used, and a notice says so |
| `useRotationRun.ts` | target → team list + blocked keys → every loadout variant solved at `mine` (the Loadout picker) → the chosen row traced → model + plan; a stale row falls back to the team's best row with a notice; problems: `code`, `notInApp`, `noBuild`, `unknownTeam`, `error` (retry) |
| `RotationView.vue` (route `/rotation`, lazy in `main.ts`) | page shell: tabs, loading skeleton, problem states, not-fieldable notice (a member the account lacks, with the sequence and weapon rank the run gave them — Wave 0's stand-in under a solve, the row's own on a /rankings row), `useDocumentTitle` per team; `RotationPicker.vue` (no target: the player's saved teams wuwa_calc can run, synced ones badged, and the stock-preset compositions, filterable; "Continue" from `prefs.last`); `RotationHeader.vue` (members with weapon / sets / DPS share, DPS, spread switch, loadout variant) |
| `CueCard.vue`, `CueChips.vue`, `CuePlay.vue`, `CueStage.vue`, `MemberAvatar.vue` | the cue tab, a visit's chips + checkpoint badges, the full-screen play overlay (`100dvh`, safe-area insets, settings: beep / pace / text size / full screen), the stage shared by the overlay and the pop-out (`compact`) |
| `RotationTimeline.vue`, `GanttSvg.vue`, `CumulativeStrip.vue`, `BuffUptimeTable.vue`, `TimelinePhone.vue`, `timelineScale.ts` | the timeline tab (hand-written SVG, no chart library): range / zoom / hover, lanes, curve + kills, buff rows; the phone layout (one or the other renders, `matchMedia(max-width: 767px)`); ranges, x scale, ruler steps, step lookups, HP parsing |
| `useWakeLock.ts`, `usePip.ts` | Screen Wake Lock (re-taken when the page is visible again; "unsupported" / "refused" states shown); Document PiP or `window.open` popup, the page's stylesheets and theme attributes copied in, the theme followed while open, content teleported in |
| `prefs.ts` | localStorage **`wtplus:rotation:v1`**: beep, play text size, pace, custom HP line, last rotation (a broken value reads as defaults) |
| `rotation.css` | global (the pop-out copies it): kit-hue helpers (darkened on light themes), chips, checkpoint badges, the play overlay, SVG fills |
| `rankingsLink.ts` + `rankings/controller.ts` (one line) | the **Rotation** button in Riley's detail topbar, inside the import box `mountImportControls` re-points at every detail render: `/rotation#team=<row key>` (that exact row; plain click routes in-app, a modified click opens a tab). It lets that box wrap, right-aligned (inline styles, so his topbar CSS is untouched): a third control in a box sized for two pushed Import off a 412 px screen |
| `engine/rileyRun.ts` `listTeams` | each member now carries `hue` (his `resonator.color`) and `loadout` (his `LoadoutDef.id`, what a team code names) — additive |
| `rotation.test.ts` | on Wave 0's fixture + hand-made runs + the real engine: visits split exactly at member changes and tile the fight; pass seconds = his section seconds within a frame; R ready where energy reaches `maxEnergy`; Tune Break / Outro-ready filing; lanes never overlap; uptime ∈ [0, 1], "xN" grouped, permanent buffs; curve monotonic and ending on `fightTotal`; `killAt(2 × fightTotal)` at loop-3 DPS; tokens (unknown actions fall back to the display name); loop folding; the Discord snapshot (engine commit pinned); hash round trips; team codes vs `tagTeam()` on 200+ teams; the play clock; parity: rows = his `rotationLines.flat()` minus field summaries |
| `cypress/e2e/rotation.cy.ts` + `phoneLayout.cy.ts` case | v3 seeded through `onBeforeLoad`, the real worker: cue blocks and checkpoints, spread switch, play mode by Space / tap with a stubbed Wake Lock, the pop-out into a stubbed window, the timeline (lanes, kill chips, buffs, loop range, custom HP), the /rankings Rotation button → that row, problems (Lily, unknown code, a real code), the picker; phone: both tabs and the play mode at 412 and 360 px, 130 % text, no sideways scroll |

Rules:
- **Released content only.** `notInApp` teams are refused before anything is solved (the page says which member);
  the picker never lists them. The /rankings button shows on every row; the page explains the refusal.
- **Timing is his frame clock, never Σ `frames`.** A line starts at its own `frame`, a folded line where the press
  before it ended; a visit runs to the next visit's start. Expected seconds are frame-tight (every cancel and swap on
  its earliest frame): the stopwatch shows a gap, never a failure.
- **DPS only**, labelled DPS, from the run (`run.total`); a block's damage is damage dealt while it runs, every member.
- **Buffs are sampled at presses**: a timed buff covers `[frame, frame + left)`, an untimed one runs to the next
  sample of its kind (every line for Team / Enemy, the owner's lines for Self); the page says so.
- Hash reading: a `team=` value is a team key, a row key or a team code read by `teamCode.ts` — never used unread.
- **What a member wore is read off the run**, never assumed: a /rankings row keeps its own sequences and ranks (an
  S6R5 row runs a member the account lacks at S6R5, not Wave 0's S0R1 stand-in), and the notice, the "not yours"
  tooltip and the Discord header's spread ("Team rankings row, ChemX32 substats") follow the run.

Things learned:
- A folded chain line ("Basic - Origin Calculus 123") carries the `frame` / `frames` of the press it shows, its last
  stage: summing `frames` loses every earlier stage — the fixture's 28.9 s opener sums to 21.0 s.
- His loops open across a section boundary: the opener's last line is the first member's Intro and the loop carries
  on with their presses. A visit is filed under the section holding most of it, so a loop block starts with that
  swap-in and the fight's very last swap-in (cut by the end of the fight) is the `wrap`, not a fourth pass.
- `teamcode.ts` imports `mainstats` → `gear` → `context` / `runtime`: his decoder would put the engine core on the main
  thread, hence the mirrored team part. The worker protocol was left alone (another track adds ops to it).
- The Wave 0 fixture is recaptured on every submodule bump (plus-next stamped 653fee7 the same day, rows unchanged):
  tests on it assert structure, and the snapshot pins the commit string.
- Cypress on Riley's table: an alias re-queries the chain against a table he re-renders — pick the row in one `.then`.
  Play mode: the stage has no key handler of its own (the window's handles Space / Enter once), Next / Back keep
  focus off themselves (`mousedown.prevent`), or a focused control would advance twice.
- Where the batch-2 spec and the code differ: segment seconds are not Σ frames / 60 (above); "Outro ready" is concerto
  ≥ 100 % of the bar (10,000 in his ×100 units); the cumulative strip is SVG, not a lazy Chart.js; the
  `rotationLines.flat()` parity excludes his field-summary lines (`aggregate`), which RunLite drops.
- Not built: links from the synced team rows and the stock-preset modal (both live in Ryan's `TeamRotations.vue`; the
  picker lists both sets instead). Palette commands came later (2026-10-31): "Rotation cue card" for a saved team, and
  "On this page" on `/rotation#chars=` (a `#team=` key or code isn't read on the main thread — see "Wiring the pages
  together").

## Energy check — `src/sim/energy/` + `/energy` (batch 2, 2026-10-26)

"How much Energy Regen does this character need **in this team**?" — answered by Riley's engine, not a rule of thumb:
his solver raises ER until every Liberation of the team's loop is paid on time and records each member's worst
charge (`detailFor(run).needs`). The check runs that traced run at the player's own account (the Wave 0 seam:
`solveMine` → best `mine` row across every loadout variant of the composition → `tracedRun`) for every saved team,
and sets it beside the ER the build has in this app. ER stops reading as dead weight in every score built on a
`BuildScorer`: below the need an ER roll is worth the share of the deficit it closes, at or above it nothing.

| Piece | Role |
|---|---|
| `energyNeed.ts` | pure: `needOf` (need = `max(bar ?? 0, minEr)`, `setBy` loop / kit, null = no energy gate), `bandOf` (short · tight within `TIGHT_MARGIN` 5 points · ok · noGate · unknown = no build), `shortBy` / `rollsShort` (`ceil(gap / medianRoll("EnergyRegen"))`, 9.2 % = Riley's `ER_ROLL`), `deficitFactor` (`1 − max(0, need − have)/100`), `erWeight`, `breakdownOf` (own hits and each ally's half share × bar/100, flat gains, the remainder = ER buffs on own hits), `overcapOf` (share of a member's damage at ≥ 100 % Crit Rate from `RunRow.critOver`, the top casts, the rest's Crit Rate), `teamEnergyOf(RunLite)` → `TeamEnergy` (~1.7 KB, what the cache keeps), `compositionKey` |
| `energyHave.ts` | the "have": `menuEnergyRegen` = the character screen's ER of a build (`buildCharacterCalculationContext(…, { alwaysEnabledOnly: true })` — base, weapon, echoes, sets, always-on passives, permanent nodes; never a toggled conditional / team buff, which Riley's `bar` already contains) + `KIT_CONSTANT_ER` (Mornye's unconditional +10 % inherent, a toggle in the app, constant in wuwa_calc; a test recomputes the table from his `menuStats`); `erSignature` / `memoMenuEr` (a clone that only moves non-ER lines shares its ER) |
| `energyCheck.ts` | `measureComposition(engine, ids)` / `measureKeys` → `ok` + `TeamEnergy`, or `notMeasured` with a reason (`incomplete`, `notRiley`, `notInApp`, `noBuild`, `error`) — never a fallback formula; `teamHaves` (the build the team really runs: `resolveTeamCharacters` — a pin, a build named after the teammates, else the active one); `memberChecks`, `characterFloors` (worst need per character across saved teams = the floor), `energySummary`, `scanCandidates` (his list grouped by composition, every member owned or free — 4-stars, Rovers — unreleased ones out) |
| `energyCache.ts` | localStorage `wtplus:energy:v1`: one entry per composition keyed `energy \| engine commit \| accountKeyOf \| buildsKey \| composition`; other commits dropped on save, failures never kept, the 220 most recent, halves itself over quota |
| `useEnergyNeeds.ts` | the app's one shared check (detached effect scope): pages `activate()` / `release()` it; measures saved teams on the seam's `rileyClient()` worker, reads haves from the stores in ~12 ms slices (one calculator build per character — 40 in one task held a phone's main thread for half a second), watches the stores only while a page is active (debounced 500 ms), `viewOf(ids)` for any composition ("Check ER" on a preset), `ready()` for one-shot readers (follows a haves job a data change superseded), the opt-in `scanAll` on a pool of up to three extra solver workers with progress, cancel and a count of compositions that failed |
| `erAwareScorer.ts` | `erAwareScorer(score, id, floor)` wraps a `BuildScorer`: `avg × deficitFactor(need, have(clone))`, `extra.raw` / `extra.er` keep the undiscounted damage and the ER. Hooks for direct engine callers (batch 1): `erFactorFor`, `erAdjustedGain`, `erReferenceCounts` (ChemX32 with ER promoted to third — 2 rolls on 5/5/2/2/2, 3 on 5/4/3/2/2, his `PROMOTIONS`, capped at three), `erRollsToFloor`, `erBenchmarkNote` |
| `energySubstats.ts` | `erFloorScorer(energy, id, score)` → the scorer with the character's floor, or the plain one with a reason (`noTeam`, `noGate`, `notMeasured`, `failed`); `erNeedsOf(energy)` → `{ id: need }` for a worker job / cache key, `erNeedsKey` |
| `EnergyView.vue` (`/energy`) | KPIs (teams checked, short, tight, crit past 100 %), saved teams worst first (order frozen while measuring) with filters and a show-more past eight, the ER floor per character, the opt-in scan ("Other teams you can field": ~170 compositions in ~9 s on David's account), how to read it, the credit line. `?team=<saved team id>` (the palette's "Energy check" command, 2026-10-31) lists every team and, once they are measured and sorted, scrolls to that card and outlines it (`shellDom.scrollToWhenPresent`) |
| `EnergyTeamCard.vue` / `EnergyMeter.vue` / `EnergyBreakdown.vue` / `EnergySheet.vue` | a team's members as meters (fill = have from 100 %, tick = need) + chips; a member opens the breakdown inline (stacked bar against the spend in a validated three-slot palette, legend with energy and share, crit overcap, what being short costs a score); the chips elsewhere open it in a native `<dialog>` — centred on desktop, a bottom sheet under 768 px (phone.css § 6) |
| `EnergyChip.vue` / `EnergyStatusIcon.vue` | "110.8% / 115.2% short 4.4% · 1 roll": icon (✓ △ ! – ◌ ×) + numbers + word, colour never alone; `compact`, `small`, `mini` (a pill beside S/R badges — icon + "ER" on a phone, the numbers in its label) |
| `EnergyTeamChips.vue` / `EnergyCharacterFloor.vue` / `EnergySubstatNote.vue` / `EnergySummaryTile.vue` | self-contained hooks: chips per team row, a character's floor (the `mini` pill and, as a block, a wrapping "needs 115.2% with Mornye + Lynae" / "kit floor 240.0%" line — a full chip there widened today's roster table and squeezed its Best rotation column), the line under substat weights, the "2 characters short on ER · 1 overcapping crit" tile (`tile` for /account, `inline` for a header link) |
| `energyCli.ts` + `cli/index.ts` | `npm run cli -- er [--team <t>] [--all] [--no-auto-buffs] [--pretty]`: every saved team's members (have, need, set by, status, rolls short, crit ≥ 100 %, DPS), the floor per character, the summary; `--all` adds every fieldable composition. David's 9-14 export: 33 teams in ~4 s |
| `energy.test.ts` | the pure reading (bands, rounding as printed, deficit factor, ER weight); the synthetic run fixture (Shorekeeper's 240 % kit floor over her ~187 % loop, the breakdown identity, overcap in [0, 1]); the cache (keys, commit, failures); ER as a floor inside `substatWeights` on the Cartethyia fixture (ER > 0 one roll short, 0 at 20 % over, Crit Rate's gain untouched); the batch-1 hooks; `KIT_CONSTANT_ER` against his engine; on the real engine: t0 at S0 R1 (Shorekeeper 240 over a ~212 loop), determinism and equality with the seam fixture, Phrolova no gate, every not-measured reason; the oracle soft report |
| `cypress/e2e/energyCheck.cy.ts` | v3, seeded through `onBeforeLoad`: a wuwa_calc composition measured (breakdown opens, kept in `wtplus:energy:v1`) and a hand-built one "not measured"; the floor and sheet on /my-rankings, ER as a floor in the substat weights; empty states; a dead engine worker (error + retry, nothing kept, weights fall back); 360 / 412 px at 130 % with no horizontal scroll and the sheet on the bottom edge. `phoneLayout.cy.ts` lists `/energy` |

Rules:
- **The need belongs to the loop.** It is the constant ER at which every Liberation of *that team's* wuwa_calc rotation
  is paid on time, from each kit's own steady state (not from a full bar, as wudamage starts). Say "for this team's
  wuwa_calc loop"; a team that is not one of his compositions is **not measured** — no formula stands in (the
  community outro rule is licence-encumbered, and a guess is worse than none).
- **Compare constant with constant.** The have is the character screen's ER; never add a conditional ER buff the
  fight grants (it is inside the bar). The app's `finalStats.energyRegen` is a decimal: `erPercent(1.184) = 118.4`.
- **Printed rounding.** Have rounds to one decimal, the need rounds **up** (113.04 % asks for 113.1 %); bands compare
  the printed figures, so "short" never shows two equal numbers.
- **Released content only.** Teams with a member the app does not list (`notInApp`, Lily) are "not measured" with the
  seam's message; the scan leaves them out.
- **Cost.** Saved teams measure on open (~0.1 s each warm, kept per account + engine commit, so a revisit paints from
  localStorage); the full scan is a button. A support whose ER turns into buffs (Shorekeeper, Mornye) reads its
  kit floor, labelled "kit floor".
- **Scores.** With a floor every weight is read on `damage × (1 − deficit)`: other stats' relative gains are unchanged
  (the factor multiplies both sides) unless the roll also moves ER. Without one (no saved team, no gate, engine
  failure) the scorer is the plain one and the note says why.

Things learned:
- Riley's `minEr` is a loadout floor, not a loop result: Shorekeeper's 240 % and Mornye's 260 % sit far above their
  loops (~187 % / ~179 %), so `setBy: "kit"` matters for the words ("the kit's own floor") and the breakdown (which
  explains the loop's bar, not the floor).
- `(hit + Σ shared) × bar/100 + flat = spend` holds to ~0.6 % on members without ER buffs on their own hits; with them
  (Shorekeeper's Stellarealm) the remainder is those buffs, shown as a striped "ER buffs on own hits" part rather than
  forced into the identity.
- The app's build card leaves Mornye's unconditional inherent +10 % as a toggle; his engine counts it as kit-constant.
  `KIT_CONSTANT_ER` is the only correction, and the test fails if his kits gain another.
- Phrolova-style kits (Liberation costs no energy) have `maxEnergy = 0`: the bar is null and the chip says "no energy
  gate" rather than a 100 % need.
- A saved team synced on an older engine commit carries an old key in its name ("wuwa_calc t307"); the check maps the
  composition fresh (`teamKeysFor`) and shows the key it measured, so the two can differ — never key anything on the
  name. A composition can also leave his list (David's "Phrolova + Lucilla + Galbrena (wuwa_calc t365)": at e1181a9
  t365 is Shorekeeper + Phrolova + Galbrena and no team has those three), so the words are "not one of wuwa_calc's
  **current** compositions".
- A kit floor is not a loop result and no team sets it: the meter tick, the chip's label, the floor table's "Set by"
  and the substat note all say "kit floor" / "the kit's own floor" rather than "needs … with <team>".
- The fixture-derived numbers the tests pin (Shorekeeper 240 over a 187.47 loop, Lynae 113.85, Iuno 99.10) are the
  same at 653fee7 / e95d4e6 (plus-next's recaptured `runLite.json`), and the real-engine tests pass there.

Hooks into batch 1's pages (written and tested against `plus-next` at merge time; each is a line or two):
- `MyRankingsTeams.vue`: `<EnergyTeamChips :character-ids="t.characterIds" :name="t.name" class="mt-1" />` under the name.
- `MyRankingsCharacters.vue`: `<EnergyCharacterFloor :character-id="c.id" inline />` inside `.mr-who__pills` (the
  `mini` pill keeps the 56 px rows).
- `MyRankingsSubstats.vue` + `panelState.ts`: `er: ErFloorScorer | null` in the state; score with
  `(await erFloorScorer(useEnergyNeeds(), id, rotationScorer(…))).score`; `<EnergySubstatNote>` replaces the
  "Energy Regen reads 0" line, a `floor` badge on the ER row, the baseline text reads `baselineExtra.raw`.
- `AccountView.vue`: `<EnergySummaryTile />` under the hero.
- `echoLab/benchmarkScore.ts`: `BenchmarkOptions.erNeeds` → `erFactorFor` on every scoring and on D, the reference
  from `erReferenceCounts(priority, erRollsToFloor(need, ER of B))`, `EnergyRegen` among the perfect spread's
  candidates, `erBenchmarkNote` as the last note, `erNeed` / `erHave` on the result; `useEchoLab.runBenchmarks`
  passes `erNeedsOf(useEnergyNeeds())`; `EchoLabBenchmark.vue` shows a `mini` "ER" chip per row.
- `account/investPlan.ts`: `InvestOptions.erNeeds` → own gains through `erAdjustedGain(gain, factor(base),
  factor(hypo))`; `useAccountData.ts` passes `erNeedsOf(…)` and appends `erNeedsKey` to the plan cache key.
- Their test, `src/sim/energy/energyHooks.batch1.test.ts`, lands with them (Galbrena's benchmark 12 points short:
  D × 0.88, ≥ 2 reference ER rolls, ER third; Cartethyia 8 short: an Energy Regen roll tops the invest plan at
  1/0.92 − 1; a met need leaves both unchanged).


## Today — `/today`, resets, Waveplates and events from Kuro's own text (batch 2, track "today", 2026-10-26)

A phone-first daily page: "what do I need to do before the reset?". The player's server clock with the daily (04:00)
and weekly (Monday 04:00) countdowns, a Waveplate "full at" clock, events ending soon / running / starting soon read from
Kuro's patch notes, the endgame cycles, the live Convene banners, a caps checklist that clears itself at each item's own
reset, a double-drop banner stated as numbers, `.ics` files for the phone's calendar and an opt-in browser notification.
One column of cards on a phone; two from 768 px with a 14-day timeline below them, three from 1280 px. A compact strip
of it sits on top of `/account` (`TodayCard.vue`, cache only, no network).

| File | Role |
|---|---|
| `durations.ts` | pure: `parseDuration` (the three `✦Duration:` forms — a range with "(server time)" or "(UTC+8)", "Version 3.7 Update - <end>", "Permanently available…" → dropped; slashed dates and "~" too; any other clock such as "(PT)" → null), `parseNewsArticle` (each Duration line paired with the nearest bracketed heading above it inside its section — "[Special Events] [Cubie Wars] Leisure Event" → "Cubie Wars" / "Leisure Event"; stand-alone notices use the "✦Duration✦ + next line" form and name the event from their title), `buildEventList` (resolved on the player's clock — "server" rows move with the region, "utc+8" rows don't; a version-update start = that version's patch-notes time from convene's `versionReleases`; unreleased versions dropped; upcoming rows only inside the live version; hand-entered rows give way to Kuro's text and appear only once their post's publish time has passed; ids carry the end wall clock, so one notice may list a name twice), `bucketEvents` (ending ≤ 3 days / live / starting ≤ 14 days), `doubleDropsAt` + `doubleDropMath` |
| `news.ts` | which notices to read (`pickTodayNotices`: the two newest released patch notes + double-drop and "Event Preview" notices of the last 60 days — only notices whose publish time has passed), `refreshNewsCache` (keeps notices whose publish time didn't change, retries failures next time), `loadNews` (24 h stale-while-revalidate; offline → the cache + a message), `shareMenuFetch` (one ArticleMenu.json read serves this refresh and convene's `loadBanners` in the same page load) |
| `resets.ts` | pure: `lastDailyReset` / `nextDailyReset`, `lastWeeklyReset` / `nextWeeklyReset`, `cycleWindow` (28-day cycles from a Monday 04:00 anchor, with the community season number), `progressOf`, `utcLabel` |
| `waveplates.ts` | pure: `projectWaveplates` (1 per 6 min to 240, then crystals 1 per 12 min to 480; a typed count is taken as just ticked, so ± one tick; above 240 no regeneration), `normalizeEntry`, `dailyRegen` |
| `checklist.ts` | pure: `periodOf` (daily / weekly / `cycle:<id>` / the Matrix phase = the live version), `itemState` (a tick made before its period began reads 0 — nothing is rewritten on a timer), `setCount`, `visibleItems` (hidden items out; the doubled-claims counter only while a double drop runs) |
| `ics.ts` | pure RFC 5545: `buildIcs` (UTC `…Z` stamps, stable UIDs + a growing `SEQUENCE` (`icsSequence`: minutes since 2026-01-01) so a re-import updates in calendars that honour it, a display alarm, CRLF, 75-octet folding that never splits a UTF-8 character, TEXT escaping) |
| `state.ts` | `wtplus:today:v1` = `{ v: 1, waveplates: { value, crystals, atMs } \| null, ticks: { <id>: { n, at } }, hidden, timeMode: "local" \| "server", notify, showLive }`; decoded field by field, defaults on anything unreadable |
| `format.ts` | "21:34 today", "Thu 14:00", "Nov 9, 03:59", "in 3h 10m" — on the device's zone or the server's |
| `rules.ts` + `data/rules.json` | the static rules, each with its source: Waveplate constants (wiki "Waveplate"), the reset hour (Kuro 4188), the ToA / Whimpering Wastes anchors (community — "check in game"), the Endstate Matrix cycle (Kuro 5150, an image post), version ends (3.7 → 2026-11-12, Kuro 5529), hand-entered rows for image-only posts (Chord Cleansing Nov 4–11, Kuro 5653), the double-drop rules (Kuro 4368 / 4466) and the checklist caps (Kuro 3920 / 4188 / 4819, wiki Weekly Challenge / Data Bank / Guidebook) |
| `useToday.ts` | the shared state for the page and the card: the region (convene's `server` preference — one setting for both pages; `useBannerFeed().serverId`), a 1 s clock while mounted and visible (everything else on minute resolution), the news feed + the banner cache refresh (on mount and whenever the tab becomes visible again — a no-op while both caches are fresh), the derived view model, the `.ics` downloads (an event's description states its end as an absolute date on Kuro's clock, never "tomorrow"), `useWaveplateReminder` (Notification API, only after a click, only while a tab is open, desktop browsers only — phones notify only through a service worker, which the site doesn't have, so they get the calendar file) |
| `TodayView.vue` + `ui/*.vue` | the page (`useDocumentTitle`), cards injected with the model: `TodayNowCard` (clock, region, resets), `TodayWaveplatesCard`, `TodayEndingCard`, `TodayLiveCard` (collapsible), `TodayEndgameCard`, `TodayBannersCard` (convene's live banners + `ConveneItemIcon`), `TodayChecklistCard`, `TodayDoubleDrop`, `TodayTimeline` (≥ 768 px), `TodayEventRow` |
| `TodayCard.vue` | the `/account` strip (one import + one tag in `AccountView.vue`) |
| `today.test.ts` + `__fixtures__/` | 37 tests, no live network: `patch37.json` = article 5571 (the 3.7 patch notes, cut after the events), `eventNotices.json` = 4368 / 4466 / 5365 whole, `kuroMenu.json` = a trimmed real menu (fetched 2026-10-26) |
| `cypress/e2e/today.cy.ts` | the feed from the same fixtures (Date pinned on the Asia clock): buckets, an event's `.ics` (absolute UTC+8 date, `SEQUENCE`), the Waveplate clock and its `.ics`, ticks surviving a reload and the weekly reset, the double-drop banner, the region guess, the feed down, a phone at 130 % and the `/account` strip; `phoneLayout.cy.ts` covers `/today` at 360 (classic) and 412 (v3, 130 %) |

Rules:
- **Kuro's text wins.** Dates come from the official notices; a hand-entered row exists only for a post Kuro made as an
  image, carries its article id, and gives way to a parsed row of the same event. wuwatracker's timeline had Artisan's
  Search ending 11-26 and Cubie Wars 11-12 03:59; the patch notes say 10-26 03:59 and 11-11 11:59.
- **Released content only.** Only released versions' patch notes and notices already posted are read; an event of a
  version that hasn't gone live is never listed, and an upcoming event is listed only while it starts before the live
  version's end (`rules.versionEnds`, else its release + 40 days) — the day-before "Event Preview" of the next version's
  event stays hidden.
- **Every rule row carries a source.** The ToA and Whimpering Wastes calendars are community-sourced (the wiki's dated
  Hazard Zone floors keep a 28-day Monday cadence — 2025-09-15, 2025-10-13, 2026-01-05 — and agree with wuwatracker), so
  they say "check in game". Re-check caps and anchors at every version (`rules.json` `checked`).
- **Each event keeps its clock.** Server-time rows are drawn on the region's offset; UTC+8 rows (web events) are one
  global moment, and in "server time" mode they still print in UTC+8 with the label.
- **No push, no service worker.** The calendar file is the reminder that works with the browser closed; the
  notification is an explicit opt-in that fires only while a tab is open.

Things learned:
- **The spec's "Fantasies 2 free claims" is out of date.** 3.0 (article 3920) added 2 Waveplate-free Remnant Crystal
  claims a week; 3.4 (4819) removed the Remnant Crystal claim and folded those rewards into **Weekly Activity**, whose
  points and rewards reset every Monday 04:00. The checklist tracks "Weekly Activity milestones" instead; the 160-Astrite
  figure isn't stated in Kuro's text, so it isn't shown.
- Endstate Matrix cycle 2 "lasts from Version 3.5 to Version 3.8" and its phases "reset with version updates" (5150, an
  image post); 3.7 runs to "2026-11-12, before maintenance" (5529, image). So 3.7 is Phase 3 of 4 and resets with the
  3.8 update; the page shows that date as "≈" (04:00 UTC+8, when 3.7's own maintenance began).
- The 3.7 double drops were announced only in images (5529, 5653); the stand-alone "[Chord Cleansing] … Double Drop
  Event" text notices stopped after 4368 / 4466 (early 2026). Both rules are the same: 3 doubled claims a day, refreshed
  04:00 server time; Simulation and Forgery share Bountiful Crescendo's. Purification & Separation stacks since 3.0 (2
  claims for 4×) — the same +1 run per claim. 3 × 60 = 180 Waveplates a day for Tacet, below the 240 a day regenerates,
  so banking for the event gains nothing.
- Patch-notes headings are `<strong>` lines; `articleLines` drops the tags, so the parser keys on the brackets. Reward
  lines like "[Log in for 1 day in total]: …" also start with a bracket — a heading never continues with ":".
- `wallClockMs` + the region offset is all the time-zone handling needed: Kuro's servers have no daylight saving; the
  device's zone (which does) only matters for "your time" display, which `Date`'s local fields handle (the America
  server's 04:00 is 04:00 CDT until Nov 1 and 03:00 CST after — both shown right).

- Verified against Kuro's own posts on 2026-10-26 (verify pass): the hand-entered Chord Cleansing row matches the
  image in 5653 ("2026-11-04 04:00 - 2026-11-11 03:59 (server time)"), and every other event in that image is also in
  the 5571 patch notes with the same dates; 5529's image says "2026-09-30, after update - 2026-11-12, before
  maintenance"; the 3.7 maintenance notice (5476) ran 04:00–11:00 UTC+8, which is why the version end is drawn at
  04:00 UTC+8 with "≈". The next version's maintenance notice (posted about a week ahead) states that end exactly — a
  candidate for a parsed row instead of `rules.versionEnds`.
- Don't use "ⓘ" (U+24D8) as an icon: the app's font has no glyph for it and it falls back to a box. The checklist's
  source link is an inline SVG.

Hooks for later (not wired here): the command palette can open `/today` from `PLUS_PAGES` and could add "Waveplates
full at…" / "What ends today?" commands that read `useToday()`; "Explain" could quote `doubleDropMath`; the ToA row
links to `/endgame` as soon as that route exists (`router.resolve` check — the toa-clear track adds it); an ER check
(er-check track) has no place on this page.

## Weapon value — `/weapons`, `src/sim/weaponValue/` (batch 2, track "weapon-value", 2026-10-26)

"How much does X's signature add?" across the whole roster, on the player's own builds and teams: one bar per set-up
character for the signature's next copy (R1 of a signature they don't hold, the next refinement of one they do) with
every further refinement to R5, the standard 5★ and best 4★ alternatives behind each row, and a **Selector** tab that
ranks the options of a standard 5★ / Moonlit Path / custom selector for this account. The weapon maths is batch 1's
(the pull advisor's ladder, /account's team scorer), moved out once rather than written a third time. Lazy route in
`main.ts`, the last entry of `PLUS_PAGES`, the tab title through `useDocumentTitle`; v3 and classic alike.

| Piece | Role |
|---|---|
| `weapons/weaponLadder.ts` | **moved out of `convene/advisorEngine.ts`** (which now calls it): `scoreWeaponCopy` (the held weapon refined = one number on the player's own passive toggles; another weapon = headline at full stacks, `weaponPassiveMode: "all-max"`, plus the stats-only `low`, `"all-off"`), `weaponLadder` (R(n+1)…R5 or R1…R5), `signatureWeaponOf`, `weaponName`, and `withWeaponAtFullStacks` — every passive of the new weapon written into the character's own `weaponPassives` at max stacks, the stored-toggle twin of "all-max", so a team run (which has no passive-mode option) carries the headline's weapon. `advisorEngine.test.ts` unchanged and green |
| `account/investPlan.ts` | refactor only: the plan's team half is `createTeamScorer(characters, echoes, teams, ranking.teams, { autoTeamBuffs, enemy, errors })` → `teamFor(id)` (`bestFieldableTeam`, scored as it is) / `buildBlock` / `impact(ctx, block, hypoCharacters, hypoEchoes)`, and `slicer` is exported; `investPlan` runs through both, numbers unchanged (its tests green) |
| `weaponValue.ts` | pure / async, time-sliced (a frame every ~12 ms), cancellable: per set-up character, on the ranking's best rotation — `signature` (status `swap` / `held` / `maxed` / `none` / `not-in-app`, steps through `weaponLadder`), `standard` (each Standard Weapon Convene 5★ of their type at R1), `four` (every 4★ of the type at R5 on the headline, the winner bracketed), `refine` (the held non-signature weapon +1). Every option also carries the strongest fieldable team re-run through `createTeamScorer` with the weapon in hand. Rows with an unknown equipped weapon (`unknown-weapon`), no rotation or an engine throw come back with a status and no number; characters without a weapon are listed in `notSetUp` |
| `teamPanels.ts` | **the hand-set panel rule** (see Things learned): for the hypothetical only, a teammate whose own Team Buffs panel resolveTeam keeps verbatim follows the provider's weapon — old weapon's team buffs off, the new weapon's on, each entry exactly as resolveTeam derives it for that member (one resolve with their picks cleared: stacks, refinement, Outro handoffs), a refinement step written onto the entries the panel has. The base is never touched. `option.panels` says which panel moved; the detail shows "panel follows" |
| `pools.ts` + `data/pools.json` | hand-entered selector pools per game version, each with `source`, `sourceUrl`, `version`, `verified`: the **standard 5★ resonators** (Beginner's Choice targets in Kuro's Convene Details, news 758; patch notes 1.1–3.7 add no 5★ to the Standard Resonator Convene), the **standard 5★ weapons** (758's Standard Weapon Convene list — an image, read — plus the 3.0 patch notes, news 3920: the Synth Armament series joined it; two per weapon type, and Riley's `weapons/standard.ts` names the same ten), the **Moonlit Path pick** (Shorekeeper / Carlotta / Phoebe, player reports only — Kuro's 3.7 notes list Moonlit Path cosmetics — `verified: false`, the page says "check in game"). `releasedItems` filters to what the app lists. Refresh at each upstream sync |
| `selector.ts` | `rankWeaponPool(items, weaponValueResult, characters)` — read off the chart, nothing scored twice: per weapon every set-up user of its type (a new copy at R1, or R+1 for a wearer = the dupe), ranked on team gain where there is one, plus the best own gain. `rankResonatorPool(input, SelectorRiley)` — Riley's engine at the account: `candidateAccount` registers an unowned candidate `{ owned, S0, weapon: STANDARD_PICK, R1 }` (a name no loadout lists, so `accountWeapon` runs `standardWeapon(l)` — his best non-signature pick — instead of index 0, the signature, which `mine` hands a resonator with no weapon) and an owned one at S+1; one batch at the account as it is (every fieldable team of each main DPS the candidates' teams serve), then one batch per candidate; **team uplift** = the largest rise of some main DPS's best `mine` team, **new teams** = compositions only the pick makes fieldable with their best DPS, **dupe** = the app engine's next sequence through `createTeamScorer` (the /account plan's S+1). `notInApp` candidates and teams with an unreleased member are never registered or solved |
| `selectorRiley.ts` | the browser adapter over the shared `rileyClient()` worker, with a page-session solve cache keyed by the seam's `memoKey` (a run's base batch can outgrow the client's 200-entry LRU), bounded at `MAX_SOLVES` = 1200 with the least recently used dropped first; a failed or aborted batch is never kept (`selectorRiley.test.ts`, a fake client) |
| `valueCache.ts` | `createValueCache(storageKey, version)`: module memory + sessionStorage (the investCache pattern); `wtplus:weapons:value` keyed by the ranking fingerprint, `wtplus:weapons:selector` by fingerprint + account + builds keys + the options picked |
| `useWeaponValueData.ts` | the ranking from the cache entry /my-rankings and /account share (`investment: true`), else a progressive `rankRoster`; then `weaponValue` (own cache, same fingerprint), rows handed over as they finish, a generation counter, cancelled on unmount |
| `weaponValueView.ts` | pure view model: `barModel(row, scope)` (head = next copy, `low` in own scope only, ladder ticks, R5, best alternative), `sortBars` / `filterBars` / `filterCounts`, `axisOf` / `axisTicks` / `at`, `kpisOf`, `unscored` (the footer's "could not be scored"), `prydwenUrl` (link out only; Rover forms and compound names go to the list), `pctFine` ("+0.04%" rather than "+0.0%"), prefs `wtplus:weapons:prefs` |
| `WeaponValueView.vue` | header (Live chip, Signatures / Selector tabs mirrored in `?tab=`, Recompute), four KPI tiles, the toolbar (Team / Own, filters with counts, sort, not set up) inline on desktop and one **Options** bottom sheet on a phone, a legend, progress, the chart (shared axis with gridlines), skeleton rows, greyed not-set-up rows, the method notes, a footer that says how many characters or teams could not be scored (the messages in its tooltip); `?focus=<id>` opens and scrolls to that row once scored (the /my-rankings link). `SelectorChooser` is a `defineAsyncComponent` chunk (it carries the wuwa_calc client) |
| `WeaponValueBar.vue` · `WeaponValueDetail.vue` | a row: who (S pill, held weapon), the signature, the bar (solid = next copy, hatched run with ticks = every refinement to R5, whisker = stats-only floor in own scope), the figure; a phone card with the steps as chips. The detail: now / signature R1…R5 / your weapon +1 / standard 5★ / best 4★ with own and team damage and change, "measured on" rotation and team, Open in calculator, What if (`/my-rankings?focus=&tab=whatif`), Prydwen guide ↗ |
| `SelectorChooser.vue` | pool cards (the unverified one badged), the source line ("Selector list for 3.7, last checked …"), option chips to leave out what your copy of the selector lacks, a custom pick with an in-page suggestion list (released roster only), Rank / Cancel with progress, ranked rows with three metrics each and a detail (uplift team vs today's best, the best new teams, the dupe, Open on Team rankings — `own=0` for a pick you don't own) |
| `myRankings/MyRankingsCharacters.vue` | a **Weapons ↗** tab link beside Rankings ↗ on every opened row → `/weapons?focus=<id>` |
| `weaponValue.test.ts` · `selector.test.ts` | Cartethyia fixture + Ciaccona (Cadenza) + Chisa (Kumokiri): ladder monotonic, R5 ≥ R1, equal to `scoreAdvisorTargets` for the same featured weapon (held and swap), stored full stacks = all-max, a team-buff signature lifts the carry's own slot (with and without a hand-set panel), the panel rule (on / off / refinement), standard / 4★ / refine options, unknown weapons and signatures skipped with a status, cancel, the weapon pool (deterministic, dupes), the pools.json schema, the cache; stubbed Riley for the resonator ranking (order, the release guard, one base batch, cancel) and the real engine for the standard pick (`pick.weapon ≠ 0`, `weaponApproximated`, the same team without registration runs index 0) |
| `cypress/e2e/weaponValue.cy.ts` + `phoneLayout.cy.ts` | empty state + hub entry; rows, KPIs, scope / filter / sort / not set up, an opened row's options, the cached reload; `?focus=`; weapon pool + leaving an option out, resonator pool solved in the worker, the unverified badge, custom suggestions (Lily never offered); phone 412 / 130 % and 360 (cards, open row, sheet, selector, no horizontal scroll). `phoneLayout.cy.ts` gained its own `/weapons` test at 360 / 100 % and 412 / 130 % |

Rules:
- **Engine numbers only, never mixed.** % of damage are this app's engine (best rotation, RANKING_ENEMY); the
  selector's team uplift and new teams are wuwa_calc DPS at the account, labelled as such; the dupe is the app's.
- **A weapon the character doesn't hold is a bracket**; its team figure runs the headline (full stacks). The held
  weapon refined is one number on their own toggles.
- **Released content only**: pools filter through `releasedItems`, the resonator ranking through `notInApp` / the
  client's blocked keys; the custom pick offers the roster pickers' characters only.
- **The cache key is the ranking fingerprint**, not `accountKeyOf` as the spec suggested: that key covers sequences,
  weapons and ranks only, so an echo edit would have served stale figures.
- Pools are hand-entered with their source; a pool only players report stays `verified: false` with "check in game".

Things learned:
- **resolveTeam keeps a hand-set panel verbatim**, so a support's new weapon never reached the carry: on David's 9-16
  export Sigrika's panel names Shorekeeper + Qiuyuan, and Stellar Symphony read +0.2 % team (Qiuyuan, derived, got the
  +14 % ATK; Sigrika didn't). With `teamPanels.ts` it reads +4.0 % (R5 +8.0 %); Lynae's Spectrum Blaster R2 0.7 → 2.0 %,
  Ciaccona's Woodland Aria R2 0.3 → 1.8 %, and swapping a support *off* a team-buff weapon now shows the real loss
  (Lynae → Solar Flame −4.0 → −9.4 %). /account's plan still keeps panels verbatim — a one-line `panelsFollowWeapon`
  call in its `push` would align the two, but moves /account's numbers, so it is left for David to decide.
- The Cartethyia fixture's panel ticks Woodland Aria's shred (Ciaccona wore it in that export); with Ciaccona on
  Cadenza that tick is stale and hid the effect — the test drops it.
- Riley has **no team at all** for Encore, Calcharo or Lingyang (671 teams at 653fee7): the standard selector can only
  say so ("No wuwa_calc team"). Jianxin runs at his kit baseline S2 even registered at S0 (`baseSequence`).
- A native `<datalist>` popup segfaults Cypress's headless Electron (exit 139) — and is clumsy on Android anyway; the
  custom pick uses an in-page suggestion list.
- Cypress counts an element below the fold inside a scroll container as hidden (`scrollIntoView()` first), and a
  spec looping over viewports must clear `wtplus:weapons:prefs` — the remembered tab (now mirrored in `?tab=`) carries.
- Measured, dev server, David's 9-16 export: Node `weaponValue` 1.1–1.4 s for 24 characters (≈ 34 scorings each);
  browser first visit 4.3 s cold (app boot, ranking and the run), a forced recompute 2.4 s with no long task; the
  Moonlit Path selector 11 s in the worker on a first run (291 solves, most of them the base batch), the standard
  resonator pool ~2.5 s.

Gates: `weaponValue.test.ts`, `selector.test.ts`, `selectorRiley.test.ts`, `advisorEngine.test.ts`, `investPlan.test.ts`;
`cypress/e2e/weaponValue.cy.ts`, `phoneLayout.cy.ts`, `themes.cy.ts`. The CLI `snapshot` diff is empty (nothing on the
calc / team / rank paths moved).
- **Two team figures for one weapon step, both named (2026-11-09, hunt 2 item 8).** With a hand-set panel on the carry,
  /weapons read Lynae's Spectrum Blaster R1 to R5 as +8.2 % team and /account as +2.8 %, and a real R5 on a copy of the
  export delivered +2.78 %: the app keeps the panel as set until the player changes it. Which one the app should deliver
  (panels follow a teammate's real weapon everywhere, or /weapons stops following) is still David's call, so neither
  moved. Instead an option whose panel followed also carries `teamAsSet` (the same team, the panel untouched: /account's
  figure, tested equal), shown as "panel as set +2.8 %" in the detail and under the row's figure, with a note in words
  under the table; /account's weapon and refinement rows carry `panelsKept` and say "Aemeath's panel as set", and the
  drawer says Weapon value reads more. Wording: `panelFiguresNote` / `panelKeptNote` / `panelKeptTag` (weaponValueView.ts).

## Build my team — re-gear a team from the echo inventory, `/build-team` (batch 2, Roadmap Phase 4, 2026-10-26)

David's own Phase 4 spec ("create my builds for me … echoes cannot be reused"). A team — a saved one (`?team=<id>`) or
three characters (`?members=A,B,C`, optionally `&key=<wuwa_calc team key>`) — gets one new build per member from the
player's real echo inventory, never one echo twice, from wuwa_calc's best `mine` pick per member (the Riley run seam,
Wave 0). Entry points: the `/rankings` detail topbar ("Build from my echoes" beside Import), a wrench button on every
`/my-rankings` team row, the plus hub (`PLUS_PAGES`). Lazy route in `main.ts`; v3 and classic alike; the tab title
through `useDocumentTitle`.

| Piece | Role |
|---|---|
| `buildTeam/rileyPlan.ts` | Riley's `RunMember` → a `MemberPlan` in app keys: sets with piece counts (`setKeyOf` over `echoSetLabelMap`), the main-slot echo and its Phantom skin (`echoKeysOf` over `mainEchoesData`, 4 name overrides: False Sovereign, Nightmare: Adam Smasher, Reminiscence: Suhsin, Reminiscence: Threnodian - Voidborne), the layout and main stat per slot (`parseMainStats("43311 CD ATK Fusion atk atk")` — his labels, lowercase = 1-cost), the ER need `max(bar ?? 0, minEr)` from the traced run's `needs` (er-check's rule). `planFromPreset` reads Ryan's first curated echo preset, `planFromCurrent` the member's own build; `priorityOrder` = Riley's `bySlot` share, highest first |
| `buildTeam/plans.ts` | `plansForTeam(ids, RileySource)`: his keys for the composition → `solveMine(keys, "mine")` → best row → `tracedRun` (ER needs) → `solveMine([key], "high")` (High Invest DPS); a team he does not list, one with an unreleased member (Lily) or one he cannot solve falls back to presets, then to the member's current build, and says why. `RileySource` = `rileyClient` in the browser, `rileyHeadless` on Node |
| `buildTeam/constraints.ts` | a plan + the options → `MemberConstraints`: allowed sets, main-echo species, the format (43311 / 44111 as themselves; **41111 runs as "Any"** with every 3-cost and every 4-cost but the main echo dropped — slot 0 is the main echo and a species never repeats, so only 4+1+1+1+1 is left), main stats per cost as a **pool pre-filter** (upstream's optimizer has none; the main echo's own copies keep any main stat), the ER floor. `filterPool` (why each echo is out: ignored / set / cost / main stat / taken by a teammate / worn outside the team), `mainEchoCandidates` (the plan's echo if the pool holds a copy, else every species of that slot's cost), `shortfallOf` (per cost: need vs distinct species held), `relaxLevels` (plan → any main stat → any layout; **sets are never relaxed automatically**), `legalInSlot` (the swap pass) |
| `buildTeam/headlessOptimizer.ts` | upstream's optimizer without the Calculator page. `prepareMemberJob`: the context from `buildCharacterCalculationContext` laid out field for field like Calculator.vue's `handleOptimize` (`optimizerContextOf`), the rotation through `buildOptimizerRotationData`, set-bonus buffs per label through `resolveSetBonusStats`, main-echo buffs through `applyMainEchoBuffEffects` + `mergeMainEchoBuffStats` — from the **exact settings the saved build will carry** (`buffConfigOf`: the optimizer's own setting, else the calculator's, else on at max stacks). `erOffset` = full ER − character-screen ER of today's build, so a floor on the screen ER becomes a min-stat row on the optimizer's `energyRegen` (`erMinStat`). `inlineBackend()`: perf's `planOptimizerGeneration` + `optimizerLoadoutStream` and the processor's scoring (`computeLoadoutFinalStats`, `scoreOptimizerRotation`) in one thread — upstream's inline `optimize()` ignores the cost format. `bestLoadoutOf(backend, job, request)`: a search's best loadout, the same one on every backend (rule "One answer on every backend" below) |
| `buildTeam/workerBackend.ts` | the browser backend: upstream's `generator.worker.ts` / `processor.worker.ts` driven from the main thread exactly as `optimizeWithWorkers` drives them (init → ready → start, pull-based `continue`, slim `process` batches, merged top-N), one generator shard, processors per Settings › Preferences (`splitOptimizerWorkerCount`); `score()` reuses a processor initialised with a top-N above any batch as the swap pass's batch scorer. Calculator.vue's private `serializeEchoes` / `createSerializableContext` are re-stated (`serializeOptimizerEchoes`, a JSON round trip) |
| `buildTeam/allocate.ts` | pure, the optimizer comes in as `AllocationApi`: greedy in priority order with an exclusion set; every order (≤ 4 members) when the members' pools overlap; a swap pass (a member takes one echo from a teammate, who backfills with the echo given up or one of the 16 likeliest free echoes, scored exactly) kept only when the allocation is better — more members on a loadout, then more ER floors met, then a higher team value — and no floor that held is lost |
| `buildTeam/buildTeam.ts` | the store-free orchestrator `buildMyTeam(input, backend, hooks)`: team context through `resolveTeamCharacters` (pins, builds named for the team, auto team buffs — the Team Rotations switch), objective = **the team's own slot actions** (one unit: the team's damage) or each member's best rotation (`rotationCandidates` + `scoreRotation`, the /my-rankings pick, weighted by Riley's share over today's damage); per member the relax levels in two passes (floor met; else the most ER at the strictest level that fills, then the most damage of the loadouts tied on it); **today's build competes** (when it keeps the plan's sets and nobody before took its echoes), so the result is never worse than what they wear for no reason. Then every number is the calculator's: `calcCharacterRotationDamage` on the draft build, the character-screen ER (`alwaysEnabledOnly`), the team total with every draft pinned (`calcTeamRotationDamage`), the source of every echo (already worn / unworn / a teammate's / worn outside the team). `draftBuildFields` = the slot's build with the echoes as inventory pointers (`buildEchoLoadoutFromIds`), slot 0 as `mainEcho` with the run's buff settings, `echoSetBonus` from `getSetBonusEffects` (what the echoes panel writes), the run's set-passive settings |
| `buildTeam/apply.ts` | after the player confirms: a **new** build per member named for the team ("Built for Mornye + Lynae", " (2)" … never an existing name — resolveTeam's by-name rule reads it too), pinned through upstream's `setTeamCharacterBuild` (`team.buildIds`); "Also make active" = upstream's `equipBuild`. Undo (`wtplus:buildTeam:undo:v1`, the last apply): created ids, previous pins, members whose builds list was synthesized, and with make-active their records and the `equipped` / `equippedPresets` maps; restored verbatim while the touched records still fingerprint as right after the apply, else only what is still unused is removed and the page says what it kept. Storage refused → the undo lives in page memory and the page says so |
| `buildTeam/useBuildTeam.ts`, `BuildTeamView.vue`, `BuildTeamPlanCard.vue`, `BuildTeamResultCard.vue`, `BuildTeamEchoTile.vue`, `BuildTeamPicker.vue`, `BuildTeamSwitch.vue`, `buildTeamView.ts`, `buildTeam.css` | the page: picker (saved teams, set-up first) → **Plan** (per member: priority with up/down, plan source, sets, main echo, layout chips, an editable ER floor with today's ER, the objective; options in `localStorage["wtplus:buildTeam:options:v1"]`, known booleans only) → **Build** (progress per member, combinations checked, Cancel) → **Review & save** (team rotation before → after, Riley's DPS at the account before → after with the new echoes, the gap to his High Invest, per member now → built with Δ, ER vs need, why it changed — an ER trade, a relaxed plan, buffs switched on, same echoes — five echo tiles with their source, a Save tick per member, the save bar with "Also make active", Undo). Phone: one member card at a time behind a portrait switcher, tiles two a row, the Build / Save bars fixed at the bottom |
| `buildTeam/buildTeamCli.ts` + `cli/index.ts` | `npm run cli -- build-team <team \| "A,B,C"> [--any-set] [--any-main-stat] [--keep-main-echo] [--take-from-others] [--one-order] [--er "Mornye=260,Lynae=none"] [--order a,b,c] [--no-auto-buffs] [--pretty]` — read-only, prints the plan and the result |
| hooks | `main.ts` (upstream, one route line), `shell/plusPages.ts`, `myRankings/MyRankingsTeams.vue` (a wrench link per row: the saved team, or `?members=` for a preset row — the page uses a saved team of the same three when there is one), `rankings/controller.ts` (`BUILD_TEAM_LINK` + `pointBuildTeamLink` in the Import box: the row's three, main DPS first, and its team key; an icon on a phone), `skittle-theme.css` (two rules) |

Rules:
- **Nothing is written without a preview and a confirm.** New builds only; the active build changes only with "Also make
  active"; echoes are never taken off anyone (a pinned build points at inventory echoes, and upstream lets builds share
  one); by default echoes worn by characters outside the team are left out of the search entirely.
- **No echo twice in the team.** A member who gets no new build (skipped, no echoes of their sets, no rotation) keeps
  the build they wear here, and its echoes stay out of every other member's search — the current build of a member
  that shares one with them cannot compete either. Every pick carries `sharedWith`: the teammates whose build in this
  team (pin, named, active) wears it today. The Save ticks open on `defaultSaveSlots` (`buildTeamView.ts`): builds
  that score at least as much, or less only to meet an ER floor today's build misses, plus any teammate a ticked build
  takes echoes from; unticking one names the echoes the team would wear twice in the save bar and the confirm dialog
  (`shareConflicts`).
- **Every number shown is the calculator's** on the produced build (parity below); the optimizer only ranks. Riley's
  figures are labelled DPS and only ever compared with his own (before / after / High Invest).
- **One answer on every backend** (critic item 3, batch 3c). The page (workers) and the CLI (inline) give the same build
  to the echo. Three rules make that true, all in `memberSearchApi` and `bestLoadoutOf`, none in the workers:
  1. **An ER floor out of reach:** one search for the most ER at the strictest level that fills, then the objective's own
     search with **that ER as its floor** (within the min-stat row's 0.0001 %). A top five of the ER search can't answer
     this: any number of loadouts can tie on ER (the echoes that hold none are free to change), and it only sees the few
     it happened to keep.
  2. **Ties on score go to the fuller loadout, then the lowest echo ids** (main echo, then the others sorted; scores
     within 1e-9 relative are tied). A top N full of ties may be missing some of them, so the request widens 5 → 40 → 320 until the results reach
     past the tied group: a group smaller than the top N is complete on every backend. Past 320 ties (every loadout
     scoring 0, say) the pick is the lowest ids among what came back, the one place the backends could still differ.
  3. **The pool is searched in echo-id order,** so the inventory's order changes nothing (of two stat-identical copies the
     optimizer keeps the first).

  Any page line about an ER need out of reach says what the search did, no more: it looks at the echoes the run may use
  (outside wearers are left out) and at the strictest level that fills, so "the most your echoes allow" was too strong.
  And only when that search ran. `erUnreachable` is false for a build the search read as meeting the floor that the
  character screen shows short: `erOffset` is today's build's, so a main echo whose ER buff the screen leaves out reads
  high on a member who wears another today (Fallacy of No Return's 10 %: Verina wears Bell-Borne on David's account, so a
  floor of 230 % gets a 225 % build while her own 233.4 % stands by). The three pages say so instead of "the most ER
  found". The search itself still reads it that way: the floor would need the offset of each main echo it tries.
- **Released content only:** the seam's `blocked` keys (Lily) skip a team, and the plan falls back to presets; the
  `/rankings` link hides itself and `?members=` refuses a composition with a key `notInApp` lists.
- **Supports** are scored on their own part of the rotation with their teammates' current gear providing the team buffs;
  the team total after the run re-resolves the team with every new build pinned, so a support's new 5-piece reaches its
  teammates there. Team-objective scoring (a support optimised for the carry's damage) is a follow-up.
- Set passives and main-echo buffs **nobody had set are switched on at max stacks** (Riley's run plays them) and listed
  per member; the saved build carries exactly those settings, which is what keeps the calculator's number equal to the
  optimizer's.

Things learned:
- Headless contexts read `mainEcho.echo` and `echoSetBonus` off the record — the calculator only derives them from the
  slots while it is mounted (`CalculatorEchoTile`'s slot-0 watch, `updateEchoSets`). A build that only swaps the echo
  pointers keeps the old main echo and set bonus in every team calculation; the draft writes both.
- Riley's main slot can be an Elite (Suisui's Forbidden Bastion in a 43311): the fallback main echo's cost is the plan
  echo's own (`speciesCost`), not the layout's first cost.
- On David's 9-16 export 100 of 258 echoes are worn by characters outside a three-member team, and supports often lack
  a full set of Riley's 3-cost element pieces (Chisa / Lucilla one Havoc / Glacio 3-cost short, Suisui no 4-cost HP of
  Song of Feathered Trace that Xuanling doesn't wear) — hence the relax levels, each said in words on the card.
- A member with no plan at all (no pick, no preset, no build) used to mean an "Any" search over ~160 echoes: millions
  of loadouts. The member is skipped with a sentence instead; turning "The plan's sets" off is the explicit way in.
- Upstream's `combineBuffObjects` (optimizer.ts) folds a main-echo buff that is talent-specific (`specificTalentBuffs`,
  `modifySpecificTalents`) to 0 while the calculator applies it: for such echoes the optimizer ranks without the buff.
  Every common main echo's buff is plain numbers (parity holds); not changed here (upstream code).
- Upstream's processor keeps its heap across batches and never answers a batch it crashed on: the swap-pass scorer
  (`workerBackend.ts` `score()`) drops the worker on an error or a cancel mid-batch, so a late reply can never answer
  the next batch and a crash rejects instead of hanging the run.
- Two echo tiles a row on a 360 px phone at 130 % text leave ~60 px for the name: a container query (`bttile`, content
  box under 6.5rem — 360 / 375 px phones, not 412 px or desktop) moves the main stat under the name and shrinks the
  picture, so names break between words.
- A top five is not a tie-break. Upstream's processor keeps a min-heap (`tryInsertLocalHeap`: replace the root, bubble
  down, reject `<=`), the inline loop a sorted list, and both keep the first of equal scores, so with more ties than
  places each backend keeps a different few, in a different order. Shorekeeper on David's account: need 240 %, most ER
  235 %, **9 loadouts tied on it** at her plan's level, 35.7K to 42.8K damage. `results[0]` of the ER search gave 42.4K
  on the page and 36.5K in the CLI, and the CLI's top five did not even hold the 42.8K loadout the second search finds.
- The second search costs one more walk of the loadouts, not one more scoring of them: with the most ER as a floor the
  bound rules nearly everything out (`loadoutBound.ts`). Measured inline on David's export with a need of 900 %: Aemeath's
  plan scored 7 of 11,200 (18 ms, the member's run 151 ms); with the plan's sets and main stats off, 148 echoes, 8,385 of
  9.3M for Shorekeeper (12 s of a 54 s run: the walk, and that search only runs when the need is out of reach).
- Measured (David's export): CLI inline backend 0.3–5 s per team (Xuanling's, 6 orders, 15 s single-threaded); the
  page through the workers 0.9–8.8 s. `cli -- build-team 1` on 9-16: Aemeath −1.5 % (today's build is 4.4 points short
  of the 115.2 % ER her loop needs, the new one meets it), team −1.2 %; the Xuanling team +1.8 % (Suisui +9.5 % from
  shedding ER she did not need, Xuanling +3.2 % from Song of Feathered Trace 5pc's buff, which she had not set).

Gates: `allocate.test.ts` (fake scorer, 20 echoes: no reuse in any order, priority, floors before value, the swap pass
never lowers the value and finds the swap greedy misses, all orders, deterministic, cancel), `buildTeam.test.ts` (names
and layouts, ER need, preset plans, 41111 → Any + the 4-cost rule, main-stat filter, shortfall, relax levels, swap
legality; **parity**: the headless job ranks exactly as upstream's `optimize()` on the same pool, and the produced build
reads in the calculator the optimizer's score to 6 decimals; her own build competes; the floor out of reach keeps the
most ER; apply / undo on real Pinia stores — new build, pin, active untouched, make-active and its `equipped` map, a
synthesized builds list, exact undo, partial undo after an edit; a teammate who gets no new build keeps their echoes),
`workerBackend.test.ts` (fake workers: results matched to the loadouts asked for, a crash and a cancel mid-batch
reject), `backendParity.test.ts` (**upstream's real worker modules in this thread**, a fresh instance per worker, messages
delayed on a seeded schedule so batches finish out of order, against the inline backend, on fixtures with ties built in:
an ER floor out of reach with more ties than a top five holds lands on the brute force's best, a floor in reach with 56
loadouts tied on damage lands on the lowest ids, a shuffled inventory changes nothing, at 1 to 8 processors and batches
of 1 to 1,000; `bestLoadoutOf` on a fake backend; each of the three rules, reverted alone, turns it red), `rileyPlan.test.ts` (node: every set piece, main echo
and layout of his whole loadout list maps — 0 unmapped; plans for the Wave 0 synthetic account), `buildTeamView.test.ts` (default Save ticks, conflicts, notes);
`cypress/e2e/buildTeam.cy.ts` (picker + hub, empty, /my-rankings → plan → build → confirm → saved and pinned → the Teams
editor's slot reads "Built for …" → undo, cancel, phone 412 px / 130 %), `cypress/e2e/buildTeamErTies.cy.ts` (the real
workers in a browser against the inline backend on the same plan and floor: the same five echoes and the same damage;
the note; 412 px / 130 %), `phoneLayout.cy.ts` (`/build-team` in the
route loop, plan and result at 360 px), `themes.cy.ts`; the CLI snapshot diff against the base commit is empty on both
exports.

**A stat a teammate's team buffs rest on is kept** (hunt round 2, H1, 2026-11-09; `buildTeam/teamBuffNeeds.ts`). A team
buff can scale on its provider's stat (Suisui's Floral Epistle tiers, Shorekeeper's Stellarealm and the Song of Feathered
Trace 5-piece, by whoever wears it, on Energy Regen; two on Crit Rate), and the search scores a member on their own part: Suisui shed 73 points of ER for +9.5 % of
her 1.2 %, while Xuanling's panel, which names the team and so is kept as his own, went on reading the stored 260 %
(7.80M printed and saved, 6.61M once the panel said 189.4 %). Two rules, One team and Whole account alike. (1) The
provider's search (never the main DPS's, whose own damage is most of the team's) holds the stat as a floor beside the loop's need: what the panel says, capped where the buff tops out
(Ryan's `teamBuffStatFloor`), or today's when today's build is already short of it; a panel plus derives counts too, at
what today's build has. The card says "Suisui keeps 260 % Energy Regen: Xuanling's team buffs are set for it". (2) A
floor the echoes can't hold is never scored as held: every total with new builds worn (`teamTotalWithDrafts`) counts
the player's own panel at what the changed build gives, and the card says which figure Teams keeps reading. Energy
Regen is the one floor; a Crit Rate buff gets rule 2. On the 9-16 export the Xuanling team now reads 7.66M → 7.89M
(+3.0 %) with Suisui at 263.4 %, and Teams agrees whether the panel says 260 % or her real figure. Gate:
`teamBuffNeeds.test.ts` (the shipped Cartethyia · Shorekeeper rotation; the floor and rule 2 each go red alone).

**The Save opens on the set of builds that reads the most** (hunt round 2, M1, 2026-11-09; `buildTeamView.ts`
`bestSaveTicks`). `worthSaving` judged each member alone: Xuanling's +3.2 % was with Suisui's old build, Suisui's +9.5 %
her own part, and the two ticked together read 7.66M → 6.50M (−15.2 %) where Xuanling's alone read +3.0 %. With a team
total the ticks are now the set with the highest total among the sets that leave no echo twice, each read from the
calculator with exactly those builds worn. An Energy Regen need today's build misses still comes first, as in the search
(the one way a ticked set reads lower than today); a bigger set has to beat a smaller one by more than rounding
(0.05 %); and when no set beats today nothing is ticked and the line under the total says so. Without a team total the
per-member rule stands. `build-team`'s `defaultSave` follows. Whole account has no ticks (its plan is a whole): rule 1
above is what keeps a support there from spending what her team rests on. Gates: `buildTeamView.test.ts`,
`useBuildTeam.test.ts`.

## Set from the icon next to +25: echo screenshots without the Sonata filter — `src/sim/echoScan/setGlyph.ts` (track "glyph", 2026-10-31)

The phone importer (phase D) and `wuwa-tools/echo-import/extract.py` used to read an echo's set from the Sonata-filter chip
bottom-left, so every screenshot had to be taken with a set filter on. The detail panel prints no set name, only a small
icon right of "+25": a coloured ring around a white symbol, drawn from the same art as the app's own set icons
(`echoSetImageMap`, 76 × 76 webp on the assets CDN). Those icons are the templates — nothing is cropped from screenshots,
so all 37 sets (and new ones Ryan adds) are covered.

| Piece | What it does |
|---|---|
| `setGlyph.ts` | pure pixel maths over `Pixels` (RGB or RGBA arrays). `locateBadge`: in the layout's `glyphSearch` window (150 × 90 at x 2280, y 240 — right of the level text, room for "+0" to "+25"), the circle (radius 16–20 px × scale) whose brightness (max of R, G, B) just inside its rim beats just outside it the most. `refineBadge`: the rim's steepest drop along left / right / up / down, searched only r − 2.5 … r + 3 around the found radius, gives a sub-pixel centre and radius (18.0 px on the S26 Ultra). `sampleCircle`: 24 × 24 bilinear samples over the circle's square (RGBA premultiplied = drawn on black). `iconFeature`: an icon's circle is its alpha ≥ 128 box. `glyphScore`: zero-mean normalised cross-correlation per colour channel inside 0.97 R, averaged. `matchGlyph`: ranks the candidates; **confident** = score ≥ 0.70, ≥ 0.08 ahead of the runner-up, and the ring's chromaticity (0.86–0.97 R) within 0.10 of the icon's |
| `setGlyphCanvas.ts` | the canvas half: `setTemplates(sets)` fetches each icon once per session (a failed one retries next time), `matchSetIcon(bitmap, window, scale, candidates)` reads the window 1:1 and matches. Main thread, a few ms; no worker entry |
| `phoneEchoScan.ts` | `glyphSearch` region in `PHONE_LAYOUTS` (scaled like the rest); `RecordHints.glyph` replaces `setFromGlyph`; `ScanRecord.setSource` = chip / icon / only set. Order: the chip (if it names a set the echo can roll) → the echo's only set → the icon. A sure icon that disagrees with the chip adds "The Sonata filter says X, but the set icon next to +25 looks like Y. Check the set."; an unsure icon fills the set with its best guess and adds "Set read from the icon next to +25, but not sure: X (next best: Y). Check the set." An icon match the echo can't roll is ignored |
| `PhoneEchoBatchParser.vue` | reads the icon for every echo with more than one set (so the chip gets cross-checked too), before the bitmap is closed; the portrait worker starts only when a name is unreadable (it loads ~230 portraits, which every scan used to wait for). The intro's "turn a Sonata filter on first" became a tip under it: "No Sonata filter needed … With a filter on (optional), the set's name also shows bottom-left and is checked against the icon." The Claude strip no longer lists "no Sonata filter" as a reason to use Claude. Set selects carry `data-set-source`. Below 768 px the review list drops its 50vh box (it held about one card and cut the notes off mid-line); the modal scrolls instead |
| `imageMatch.ts` | `matchSet` removed: the worker's set match squeezed the 52 × 48 crop and the whole icon to 32 × 32 without lining the circles up |
| tests | `setGlyph.test.ts` (node env, `sharp` decodes): six real 150 × 90 search windows (`__fixtures__/setGlyph/*.png`: Pact of Neonlight Leap, Halo of Starry Radiance, Moonlit Clouds, Flamewing's Shadow, Havoc Eclipse on a light backdrop, Song of Feathered Trace) and the 13 app icons they need (`icons/*.webp`, the CDN's bytes). Held to the Python twin case by case (`twin.json` from `wuwa-tools/echo-import/dump_glyph_fixture.py`: same set, same confidence, scores within 0.003); ring found at R 17–19; no icon in a flat window; a 0.75-scale screenshot; Pact vs Halo; a missing true set is flagged (ring colour / low score). `phoneEchoScan.test.ts`: all 75 recorded shots replayed with the chip blanked and an icon hint (same records, no new flags), a sure / unsure icon, chip vs icon, an icon the echo can't roll, an echo's only set. Cypress `echoScanNoFilter.cy.ts`: the committed Sabercat Prowler screenshot with its chip painted over in the browser, real OCR + the CDN icons → Sound of True Name with `data-set-source="icon"`, no set note, saved. `echoScanBatch.cy.ts` now also checks the three chip shots come out `chip` with no disagreement note |

Accuracy (`python3 set_glyph.py bench`, 203 labelled S26 Ultra shots of 17 sets, no OCR): **203/203 among the echo's own
sets and 203/203 among all 37, 0 confident wrong**; every right answer scores 0.86–0.96. Per set (shots): Song of Feathered
Trace 40, Trailblazing Star 28, Rejuvenating Glow 24, Sound of True Name 18, Moonlit Clouds 17, Havoc Eclipse 13, Flaming
Clawprint 9, Flamewing's Shadow 8, Chromatic Foam 7, and 5 or 4 each of Gusts of Welkin, Halo of Starry Radiance, Pact of
Neonlight Leap, Dream of the Lost, Tidebreaking Courage, Midnight Veil, Eternal Radiance, Law of Harmony — all right. Closest
pairs (margin over the runner-up among all 37): Pact of Neonlight Leap vs Halo of Starry Radiance 0.10 (same shield, yellow
vs green ring), Moonlit Clouds vs Midnight Veil 0.13, Halo vs Pact 0.13. Stress with the true set removed: from the echo's
own sets 173/173 flagged; from all 37, 181/203 flagged — the 22 confident ones are Moonlit Clouds ↔ Midnight Veil (only
possible when the echo's name is unreadable *and* the registry lacks the set). End to end, `extract.py --no-chip`: 203/203
records exact (173 sets from the icon, 30 one-set echoes); with the chip, the 198-shot regression stays 198/198 with no row
flagged, so the icon never disagreed with a chip.

Things learned:
- A wide rim search (⅔ r … 4⁄3 r) found the white symbol's edge on Flamewing's Shadow and Law of Harmony and halved their
  score (0.44 / 0.53, still right); around the found radius they score 0.92 / 0.93. It looked like "the game draws it
  differently" — it was the radius.
- Python's `round()` rounds halves to even, JavaScript's `Math.round` up; the twins share round-half-up so the locator
  samples the same pixels (one score moved by 0.01).
- Only 17 of 37 sets have labelled shots; the other 20 rest on their icons. A set whose in-game icon fits worse is
  flagged (the 0.70 bar), not guessed.

## Build history — versions per character, compare and restore, `/build-history` (track "build-history", 2026-10-31)

Builds change through the optimizer, Build my team, a Settings import (which replaces the whole account) and by hand, and
nothing showed what a build was yesterday or could undo it. `/build-history` keeps **versions of each character's build in
this browser**: the build as it is now with its damage and a Save button, the versions newest first, a comparison of any
two in plain words, and Restore behind a confirm that lists every change. Lazy route in `main.ts`; v3 and classic alike;
the tab title through `useDocumentTitle`; an entry in `shell/plusPages.ts` (Plus menu and palette: "history", "undo",
"restore" …).

**Where it lives — the /account character drawer, not a panel beside the calculator.** The drawer is the plus
per-character home and already a phone bottom sheet, and Build my team / imports are account-level; a diff with five echo
slots and a stat table needs a full-width page on a phone, which a calculator side panel cannot give without editing
Ryan's layout. So the drawer gets a "Build history" section (count, newest version, one button to the page), and the page
does the work. The calculator gets a "Build history" link in the plus share strip over its build card (one `RouterLink`, plus
file), so the page is one tap from where builds are edited too.

| Piece | Role |
|---|---|
| `history.ts` | store-free core. **A version is the share format**: `buildPayload(…, { detail: "full" })` from `share/buildCodec.ts`, one member with every build field and the five echoes **inlined** — no second format, and a version still says exactly what the build was after its echoes were re-imported under new ids or deleted. Read back through `parseSharePayload` (validation, sanitising, version gate) like a received card. `localStorage["wtplus:buildHistory:v1:<id>"]`, newest first; **20 per character** (oldest drops); **1.5 M characters for all histories together** (the oldest version of the longest history goes first; a character's last version only when nothing else is left); **deduped**: a version whose fingerprint (`versionFingerprint`: the member without build name, level and talents) equals the newest one is not stored again; a refused write (quota, private mode) keeps the history in page memory and says so. `recordVersion`, `snapshotCharacters` (never throws: a snapshot must not stop the write it guards), `readHistory`, `deleteVersion`, labels `manual` / `before-build-team` / `before-build-team-undo` / `before-restore` / `before-import` |
| `diff.ts` | `gearDiff` (pure): weapon + refinement + level, sequence, the **five slots** side by side (same / changed / moved — "moved here from slot 3" when the same echo by `echoFingerprint` sat elsewhere — added / taken off; for a changed slot the echo, set, main stat and every substat as "Crit Rate: 7.5% → 8.1%", "New substat", "Substat gone"), the other build fields in words ("buff toggles", "the Team Buffs panel", "saved rotations" …; set bonus and main echo follow from the echoes), level / talents as character notes; `lines` (every change) and `summary` (one line per slot, for the confirm). Through the engine: `characterScreenStats` (`buildCharacterCalculationContext(…, { alwaysEnabledOnly: true })` — the character screen, upstream's build-card semantics) and `statRows` (HP, ATK, DEF, Crit, ER always; other bonuses when non-zero; of the six element bonuses only the character's own and any that changed); `bestRotationOf` (`share/headline.ts` `buildHeadline` — the /my-rankings pick over their own, curated and wuwa_calc rotations — on the live build, else on the newest version that scores) and `damageOf` (`scoreRotation` at `RANKING_ENEMY`, the version's record with its echoes inline, teammates from today's account) |
| `restore.ts` | `planRestore` (pure): each slot's echo → an inventory echo with exactly those stats (the one worn there now first, then one nobody else wears), else **added back to the inventory** (`echoProblem` guards it, as the share import does), with who else wears it; the summary of changes now → version; notes (target build, echoes added back or shared, level / talents stay, "saved first"). `applyRestore`: **first `recordVersion(…, "before-restore")`**, then the stores' own API — `saveEcho` for added echoes, `ensureCharacterBuilds`, one `$patch` of the record built with upstream's `applyBuildFields` (the split `equipBuild` makes: level, talents, substat weights, `builds`, `activeBuildId` kept), the active build's stored entry refreshed like `equipBuild`'s commit, then `applyEchoLoadout` for the pointers and the `equipped` map. **Writes into the build worn now**; other builds untouched; per-weapon settings of other weapons, notes, portrait, build-card colour, checklist and build status kept (`KEEP_FIELDS`, never in a version) |
| `importGuard.ts` | the Settings import / backup restore (upstream `applyImportedDatabase` → `characterStore.hardSetState`, then a page reload 1.5 s later). Pinia `$onAction` runs before the action: `pendingFrom` copies the characters whose record the import changes or drops, with only the echoes they wear, into `localStorage["wtplus:buildHistory:pendingImport"]` **synchronously**; `flushPendingImport` turns it into "Before a Settings import" versions as soon as the history chunk loads, else on the next start (the guard flushes on install). Light on purpose: installed from `shell/PlusShell.vue` (main bundle), the codec stays lazy |
| `useBuildHistory.ts` | the page state: versions, `now` (the live build as a version, reactive), the best rotation once per character, damage per version scored one at a time and cached by fingerprint + rotation, the comparison (opens on the newest version → now; after a restore, the build from just before it → now), save / restore / delete |
| `BuildHistoryView.vue`, `BuildHistoryDiff.vue`, `view.ts`, `buildHistory.css` | the page: one-line intro (shorter on a phone), character picker (characters with a build or versions, by name, "· n versions"; `?char=`, else the calculator's, else the first with versions), the now card (portrait, build worn, weapon · S · echoes, **damage now** "average per rotation on <rotation>" with DPS when the rotation has a duration, Save this version + a status line), the versions (time "Today 14:02" / "Yesterday" / "Oct 29", why it was saved as a chip, build name and gear, damage on the same rotation and "−8.5 % vs now", Compare with now / Restore / delete), the comparison (From / To pickers; damage before → after with the change, the rotation and enemy named; weapon and sequence; five slot cards; the stat table — two-line rows on a phone; other settings; Restore). One column on a phone; from 1024 px the comparison sits beside the now card and the list |
| hooks | `main.ts` (one route line), `shell/plusPages.ts`, `shell/PlusShell.vue` (installs the import guard), `buildTeam/useBuildTeam.ts` (`save` snapshots the members being saved, `undo` the members it touches), `account/AccountCharacterDrawer.vue` (the Build history section), `share/ShareBuildStrip.vue` (the Build history link; the buttons wrap) |

Write paths in `src/sim/` that change builds, and what each does here:
- **Build my team's save** — snapshot "Before Build my team" of every member being saved (also without "Also make active": the
  dedupe makes it free when nothing changed later). **Its undo** — "Before undoing Build my team".
- **Restore** — "Before a restore" first.
- **Settings import / backup restore** (upstream's, through the guard) — "Before a Settings import" of each changed character.
- **Share import** (`share/ShareView.vue`) — not snapshotted: it only ever adds a build, never touches the active build or the
  live fields ("Imports only add", above).
- **Rankings rotation import** (`rankings/importFromRankings.ts`, `characterRotations`) — not snapshotted: it appends a
  rotation to the live build and changes no gear.
- Hand edits in the calculator and the optimizer's Equip are Ryan's code paths: they are what **Save this version** is for.

Rules:
- **Every number is the app's engine**, at the roster rankings' enemy (level 100, 20 % RES); both sides of a comparison are
  scored on **one rotation** (the character's best today), so the change is the build's, not the rotation's.
- A restore never changes the character's level or talents, never another build, and never takes an echo off anyone
  (a shared echo is named in the confirm). An echo the inventory lost comes back as a new inventory echo, named first.
- A history under a character id this app does not know (and the account does not hold) is not offered in the picker: a
  restore would write a record for them, which the share import refuses too.
- Ryan's named builds per character (his builds modal) are a different thing — alternatives side by side; this is one
  build over time. His builds feature is not touched.

Gates: `buildHistory.test.ts` (the version equals the share card's member and reads back through the share reader; a
damaged entry and a newer format are dropped; **a version reads the same character-screen stats and the same rotation damage
as the live build**, and `bestRotationOf` is `buildHeadline`'s pick; dedupe incl. a rename; 25 saves keep the newest 20; the
size budget; snapshots skip a character with no build; the diff: refinement and slot 3 in words, a reorder reads moved, every
substat change; both versions through the engine on one rotation, equal to `scoreRotation` through the inventory; restore on
real Pinia stores: plan in words, every echo found, written back with the `equipped` map, notes / talents / other builds kept,
the engine reads what the version read, a lost echo added back, other weapons' settings kept), `view.test.ts` (times, summary,
character list and pick, the import guard: only changed characters, stash before the write, versions after, a stash left by
the reload flushed on start, a damaged stash dropped); `cypress/e2e/buildHistory.cy.ts` (v3, 412 px / 130 %: save, dedupe,
change the build, the comparison's weapon / slot / stats / damage, 360 px, restore through the confirm → refinement and echoes
back, no echo added, the swapped echo off her, "before-restore" first, delete; a Settings import keeps "before-import"; the
account drawer's link), `buildTeam.cy.ts` (the save leaves "before-build-team"), `phoneLayout.cy.ts` (`/build-history` in the
route loop at 360 px).

Left out: a per-version note / name, history across devices (it is this browser's, like the rest of the account), a
snapshot before hand edits in Ryan's calculator (his code paths; Save covers them), and compression of the stored versions
(0.3–8 KB each on David's export; the 1.5 M budget holds several hundred).

## Vercel build — rolldown thread pools pinned in `vercel.json` (2026-10-27)

Both production builds after the batch (6a27ea71, 480c3db4) hung at `transforming...` until Vercel's 45-minute limit,
while every local build passed in seconds. The cause is a deadlock inside rolldown, not in our code. Vite bundles
every `new Worker(new URL(…))` target in a nested `rolldown()` build started from the main build's transform hook.
The batch took that from 2 sites to 7 (`rankings/controller.ts`, `engine/rileyClient.ts`, `buildTeam/workerBackend.ts`,
`echoLab/echoLabClient.ts`, `Calculator.vue`, `ai/toolWorker.ts`, `convene/ui/scanLog.ts`), and the nested builds all
run at once. Rolldown sizes its tokio runtime from the *physical* core count. Vercel's build VM reports
`cpu cores: 1` (2 hyperthreads), which gives rolldown one worker thread, and the 7 nested builds starve on it. The
main build waits on 7 pending transforms that never return.

- **Reproduce locally:** `ROLLDOWN_WORKER_THREADS=1 ROLLDOWN_MAX_BLOCKING_THREADS=1 npx vite build` hangs. `taskset`
  does not reproduce it, because the physical-core count ignores CPU affinity.
- **What does not help:** queuing the worker builds one at a time doesn't fix it either.
- **What does:** 2 worker threads, or 1 worker thread with 16 blocking threads, build normally.
- **The fix:** `vercel.json` sets `buildCommand` to
  `ROLLDOWN_WORKER_THREADS=4 ROLLDOWN_MAX_BLOCKING_THREADS=32 npm run build`, so the build no longer depends on the
  machine's core count. Verified on Vercel with a no-cache preview build of 480c3db4.
- **When Vite or rolldown is bumped:** re-check with the 1/1 command above, and drop the override once it builds.
- **Ryan's #687 makes it 8 sites** (`loadoutCount.worker.ts`; moving the optimizer's two sites from `Calculator.vue` to
  `workers/optimizerRun.ts` changed nothing). Re-measured 2026-11-06: the pins on two CPUs 7 s, 2 workers / 1 blocking 6 s,
  1 worker / 16 blocking 6 s. 1/1 still hangs, and so does a tree without his worker (786c87df), so that is the old repro.

## WaveScan: add only new echoes — `src/sim/wavescan/` (2026-10-31, track "wavescan")

David scans his whole echo bag on PC with Wavescan (Ryan's desktop scanner, format v1, `docs/wavescan-import.md`) and
wants the echoes he doesn't have yet, nothing else. Ryan's import can't do that cleanly for an older inventory: its
identity key (`getEchoIdentityKey`) compares exact echo names, and since Ryan #594 the app lists Phantom skins
("Phantom: Sigillum") as their own echoes while older inventories store them under the base echo. David's 2026-10-30
scan (274 echoes, 141 worn) against the 09-16 inventory (258): Ryan's Add would put in **91**, of which only 44 are new.
This panel puts in the 44.

Where: Settings › Wavescan (v3: the "Your Data" group; classic: the Wavescan tab; `/settings?section=wavescan`, which
the Scanners page links). After a file is uploaded or pasted, an **"Add only new echoes"** card sits between Ryan's
"Wavescan data" card and his "Echoes" card. His Add / Replace and the equipped-loadout review are unchanged below it.

| Piece | Role |
|---|---|
| `wavescan/newEchoes.ts` | pure. `skinBaseOf(key)`: a Phantom skin → the echo it plays as (`Phantom<X>` → `<X>` with the same class, else the one same-class echo whose name minus a "Word:" prefix is the skin's name: "Phantom: Kronaclaw" → "Reminiscence: Kronaclaw"; all 42 skins in the registry map). `planNewEchoes(scanned, inventory)` → `toAdd` / `owned` (each with the inventory echo it matched, `kind` and `skinDiffers`) / `notInScan`. Three passes, strictest first, each over what the earlier ones left on both sides: **exact** = the app's duplicate rule with the echo read as its base, both ways; **order** = the same five substat pairs in another order; **rarity** = the same rolls with another rarity. The two loose passes only pair fully rolled echoes (five substats): fewer equal rolls can be another copy, and a 4★ never has five substats, so an unleveled 5★ is not a 4★ typo. Copies are counted per pass (a multiset in file / inventory order, like `planWavescanEchoImport`). Display helpers: `groupByBaseEcho` (cost, then name), `substatsOf` (labelled values, `%` on percent stats), `statName` (four long bonus names shortened: "Liberation DMG"), `matchNote`, `secondCopiesUpstreamWouldAdd` |
| `wavescan/WavescanNewEchoes.vue` | the card: what it is, three count tiles (New · will be added / Already in your inventory · skipped / Only in your inventory · kept, never deleted), the note that who wears what doesn't change and how many new echoes the scan saw worn, "Add N echoes to my inventory", then three lists (new open; the other two render only when opened) |
| `wavescan/WavescanEchoGroups.vue` | one list: echoes under their base echo with cost and count; each card has the set, a "Phantom skin" badge, "Main stat …" and the substats with labels, a note for a loose match, "Worn by X in game. Added unequipped." (new) or "Equipped on X here. Stays equipped." (only in the inventory) |
| hook: `components/SettingsWavescan.vue` (Ryan's: 2 comment lines, 2 code lines, a blank, `defineAsyncComponent` added to his vue import) | `defineAsyncComponent` of the card and `<WavescanNewEchoes v-if="mapped" :mapped="mapped" />`: it reads his `mapWavescanEchoes` result (his validation and skipped list), so the chunk loads only after a file is read |
| `phone.css` § 15 | toasts wrap inside the screen below 768 px (DaisyUI's `.toast` is `nowrap` + `min-width: fit-content`, and the top-right toast grew off the left edge with this card's message and with Ryan's own Wavescan import message) |

Rules:
- **Asks first.** "Add N echoes to my inventory" opens the app's confirm (`useConfirm`: what is added, skipped and kept);
  the add has no undo. Cancel writes nothing.
- **Adds only.** New echoes go in through `inventoryStore.saveEcho`, the call Ryan's import makes, unequipped. Nothing is
  removed, no existing echo is changed (an id the scan row carries that the inventory already has is re-rolled, since
  `saveEcho` overwrites by id), `equipped` / builds / presets are never touched, including for echoes the scan saw worn.
- The plan is a `computed` over the inventory store, so after the add the card reads 0 new and a second pass over the
  same file adds nothing.
- Close matches (order, rarity) count as owned and say why on their card. Two copies of one echo, set and main stat
  with the same five values are the same echo in practice; adding a second copy would let the optimizer equip one
  echo on two characters.

Measured (local only, not committed: David's 2026-10-30 scan against the seeds of the 09-16 export, 258 echoes):
**44 new, 230 owned, 28 only in the inventory** — of the 230, 215 exact (34 of them across a Phantom skin), 14 with
the substats in another order, 1 stored as 4★ with 5★ rolls (Phantom: Cuddle Wuddle); all 15 loose matches are fully
rolled, so the five-substat rule (verify round 1) leaves these counts as they are. The strict rule alone (exact
pass only) gives 59 / 215 / 43. 25 of the 44 new were worn in game; 6 are skins. Ryan's Add on the same file: 91 (the
44 + 47 second copies).

Gates: `newEchoes.test.ts` (synthetic fixture `__fixtures__/newEchoes.json`: skins both ways, three copies against
two, one changed substat = new + the old one only in the inventory, a reordered and a 4★-typo close match, exact beats
loose for one owned echo, loosely typed rows, every registry skin maps to a same-class echo, labels and notes,
grouping, no loose match below five substats), `WavescanNewEchoes.test.ts` (counts with labels, the confirm and its
cancel, the add: only the 3, unequipped, existing rows and
`equipped` unchanged, then 0 new; an id collision never overwrites; mounted inside Ryan's `SettingsWavescan`); Ryan's
`tests/components/SettingsWavescan.test.ts` and `tests/wavescan/` unchanged and green; Cypress
`cypress/e2e/wavescanNewEchoes.cy.ts` (v3 at 412 × 915 and 130 % text: upload, counts, skins under their base, notes,
no sideways scroll with every list open, add → cancel writes nothing → confirm → localStorage has exactly the 3 more and the same `equipped`, reload and
re-upload → 0 new; classic tab at 1440).

## Wiring the pages together — Explain, share on /my-rankings, palette commands, the team Summary (track "wiring", 2026-10-31)

The 10-26 verify passes left four follow-ups between pages that each work alone: no Explain button used
`useAssistant().explain()`, `/my-rankings` rows had no share button, the palette had no command for anything you do
*with* a character or a team, and the Teams page's Summary computed its members without the plus team context.

| Piece | Role |
|---|---|
| `ai/explain/explainPayloads.ts` | pure: what each Explain button sends — a chip title, the question, the numbers on screen as labelled JSON. Every key says what the number is and what it was measured against ("average damage per rotation", "team DPS in wuwa_calc", "Energy Regen the loop needs (%)", "kill time (m:ss used)", "crest goals (seconds left)"), and a `measured` line names the engine (`APP_ENGINE_NOTE`: this app's damage per rotation at RANKING_ENEMY; `RILEY_ENGINE_NOTE`: wuwa_calc DPS at the account — never compared with the app's figure). Generated names go as `parsePresetName` titles with the stored name beside them. `explainCharacterRank`, `explainTeamRank` (`/my-rankings` rows and the `/account` hero), `explainEnergyTeam` (null until measured), `explainToaFloor`, `explainWeaponValue` |
| `ai/explain/ExplainButton.vue` | one button → `explain({ title, data, question })`; the request is a value or a function built on click (a table of them costs nothing), `null` hides it. `outline` / `ghost`, `xs` / `sm`, `iconOnly`, `phoneLabel` (words below `md`, a 2 rem icon button on desktop). No key: the panel shows its setup and keeps the question and the data in the composer (the existing `parkInDraft`); with a key it sends at once |
| where the buttons are | `/account` hero ("Explain this team", beside "This team in wuwa_calc"); `/my-rankings` an opened character row ("Explain" + "Share build" above the tabs) and every team row (Explain, and Share on saved teams — a preset row has no saved team to share; desktop icons with tooltips, words on a phone's third line); `/energy` a measured team card's footer ("Explain these needs"); `/endgame` each floor card under its teams ("Explain this floor", once timed); `/weapons` an opened row's actions ("Explain", ok rows only) |
| `shell/paletteCommands.ts` | pure: `contextTargetOf(context, sources)` — the character / team the page is about: the calculator's active character (set up), `/weapons` / `/my-rankings` `?focus=`, the team open in the Teams editor (`teamRotationsActiveTeamId`, only on `/teams`), `/energy?team=`, `/build-team?team=` / `?members=` (a saved team of the same three when there is one), `/rotation#chars=` (parsed with `rotation/hash.ts`; a `#team=` key or code needs Riley's list in the worker and is left alone). `commandItems` — per character: Share <name>'s build (the sheet), Weapon value (`/weapons?focus=`), Substats & what-if (`/my-rankings?focus=&tab=substats`), and on its own page Ask Claude how to raise their damage; per three-member team: Rotation cue card (`rotationPath({ kind: "chars" })`), Build from my echoes (`/build-team?team=` or `?members=`), and for a saved team Energy check (`/energy?team=`), Share team, Open in Team rotations (off its own page). Plus ToA clear check (`/endgame`), "Which selector pick is best for me?" (`/weapons?tab=selector`) and Turn team-aware buffs on / off (`autoTeamBuffs`, with a toast). "On this page" rows head the empty list (group `context`, titled "… for this team" with the members first in the line below, since a phone cuts the end off); the rest are `queryOnly`. A command that would reopen this page is left out, and one listed on this page isn't repeated under Commands. `paletteWithCommands` = `paletteItems` + these |
| `shell/paletteItems.ts` | groups `context` ("On this page", weight 0.07) and `command` ("Commands", 0.04); `PaletteItem.queryOnly` (left out of the empty list) and `order` (a tie-break before the title: a character's own commands before its teams'); `PaletteRun` `share`; action `toggle-team-buffs`; `PaletteSources.context`, `.autoTeamBuffs`, `teams[].memberKeys` |
| `shell/CommandPalette.vue` | builds the context from `useRoute()`, the character store and sessionStorage; runs `share` through `requestShare` and `toggle-team-buffs` |
| `shell/shellDom.ts` `scrollToWhenPresent` | polls (timer, no rAF) until a selector is on the page, centres it, outlines it for 2.5 s, sets `data-wt-focused` |
| `src/components/TeamRotationSummary.vue` (upstream, +11 −5 lines) | the Summary page's `recompute()` runs `resolveTeamCharacters(t, characters, echoes, { auto: autoTeamBuffs, enemyConfig })` first, as the editor does, and computes the slots and the team total on its `characters` / `buildIds`; a second `watch(autoTeamBuffs, …)`. `auto: false` is upstream's path unchanged (Cypress) |

The Summary page disagreed with the editor, the team list and `/my-rankings` — measured on David's 9-16 export before the
fix (Summary vs editor, Average per rotation, team enemy): Aemeath + Mornye + Lynae 9,487,580 vs 9,458,278 (+0.3 %),
Xuanling + Suisui + Chisa 7,356,616 vs 7,660,012 (−4.0 %), Sigrika + Mornye + Lucilla 6,702,838 vs 7,234,657 (−7.4 %).
The Summary matched `cli team --no-auto-buffs` to the unit: it ran upstream's own team buffs. After the hook all three
read the editor's figure (and `cli team`). `/my-rankings` agrees with them where the team's own enemy is RANKING_ENEMY
(Aemeath, Sigrika); David's Xuanling team has a different enemy set, so `/my-rankings` (5,556,247 at level 100 / 20 %)
differs from the Teams page by design.

Rules:
- **Never call the API from an Explain test.** The unit tests set a runtime loader that throws; `wiring.cy.ts` answers
  every api.anthropic.com request with a 500 and asserts none arrived. With a key stored, Explain sends at once — the spec
  saves its key only after the click (the question waits in the composer) and re-visits to clear it.
- **Label every number.** A key without its unit ("gain", "value") is a bug in a payload: Claude reads the keys.
- **The entry chunk stays light.** `paletteItems.ts` is in it (PlusShell's page titles); anything only the palette
  uses goes in `paletteCommands.ts`. Entry chunk 1,511.73 kB / 379.70 kB gzip against 1,510.53 / 379.17 on plus-night.
- **No template comment at a component's root** (`ExplainButton.vue`, `ShareSheetHost.vue`): dev builds keep it, which
  makes the root a fragment, so a parent's scoped styles reach the button in production but not in dev.

Things learned:
- `git stash` in a worktree uses the repository's one stash list: a `stash` with nothing to save followed by `stash
  pop` pops someone else's entry into your tree (here David's 2026-09-13 Drive-backup stash; the pop conflicted, so git
  kept the entry, and the tree was reset). Don't stash in these worktrees; compare builds by checking out the base's
  files and back.

Gates (2026-10-31): `vue-tsc --noEmit` clean; vitest `src/sim` 72 files / 730 tests (+ `tests/components` 52 / 340);
`explain.test.ts` 8, `paletteItems.test.ts` 12; Cypress `wiring.cy.ts` 4/4, `phoneLayout.cy.ts` 12/12, `myRankings`,
`account`, `assistant`, `share`, `energyCheck`, `toa`, `weaponValue`, Ryan's `teamRotationSummary` /
`teamRotationsSummaryAndStatus` all green (`teamRotationBuildOverride.cy.ts` 0/2 here and on plus 8fc83311 alike:
DaisyUI's modal stuck at opacity 0 in headless Electron). Vercel-style build 7.9 s, no `import.meta.glob` left, no new
Worker entry point (7 `worker-import-meta-url` transforms, as before). Phone shots 412 / 130 %, dark and light:
`/home/doeszen/Projects/wto-wt/night/shots/wiring/`.

Left for later: palette commands that read a page's state rather than its URL (`/rotation#team=<key>`, the team a
`/build-team` run produced); an Explain on `/endgame`'s Plan tab (another track was editing `ToaPlan.vue`); Explain on
`/today` (`doubleDropMath`) and "Waveplates full at…" commands (`useToday()`), as the Today section suggests.

Verify pass (2026-10-31): a saved team's row on `/my-rankings` carries four buttons on a phone (Explain, Share, build,
↗); at their content width they ran 21 px past a 360 px screen at 130 % text (the page scrolled sideways). The action
line now takes the whole row and wraps (`MyRankingsTeams.vue`, `wiring.cy.ts` checks 412 and 360). `/energy?team=` and
`/weapons?focus=` are read from the route rather than once at mount: the palette's "Energy check" / "Weapon value"
run on that same page only changes the query, and used to do nothing. The ToA payload's clock is the card's (59.6 s →
"1:00", not "0:60").

## Shell refinements — page not found, the Ask button, phone fixes (2026-10-31 shell audit, track "fix-shell")

The overnight audit of the shell (`night/reports/audit-shell.md`: /today, /convene, the Ask panel, the palette, the
Tools+ menu, the calculator's first load, Settings, themes, titles, an unknown route, cold load, the PWA files) found 2
high, 10 medium and 13 low items. This pass fixed both highs, every medium and most lows. Re-checked on the branch
first: all of them still reproduced after the Ryan #681–#684 sync.

| Piece | What it does |
|---|---|
| `shell/NotFoundView.vue` + `main.ts` (one line, the last route: `/:pathMatch(.*)*`, name `NotFoundView`) | any address the router doesn't know. It used to be a blank white page (no Nav, so not even the theme). Now: Nav and the saved theme, "Page not found" with the address asked for, a "Did you mean" link, the calculator / My account / Today, a search row that opens the palette, and every `PLUS_PAGES` entry. Title "Page not found — …". Not in `PLUS_PAGES`: nobody navigates to it |
| `shell/notFound.ts` | `closestPage(path, pages)`: letters-only edit distance (adjacent swaps count once) against each page's path and title, first segment too: `/acount` → My account, `/calculator` → the calculator, `/echolab` → Echo Lab. `NOT_FOUND_ROUTE`: `isAppRoute` (navigation.ts) and /today's endgame links skip the catch-all, since it matches every path |
| `shell/plusBar.ts` `usePlusBar(el, { pinned? })` | a plus page's own bar pinned to the bottom of a phone (Echo plan's "Sonatas to set · Show", Build my team's run / save bars, the welcome card) publishes its height as `--plus-bar-h` (the tallest when two are up; 0 when the bar isn't `position: fixed`, e.g. Build my team's bars on a desktop). `{ pinned: true }` counts a line that ends a fixed-height page: the /rankings credit, so Ask no longer covers "My roster rankings ▸" |
| `PlusShell.vue` (`.wt-ask-button`) | Ask sits at `1rem + --nav-bottom-h + --plus-bar-h`: above the Echo plan bar, no longer on its "Show" button (an 8 px strip of it was tappable) |
| `phone.css` § 16 | every page's `.content` keeps Ask's height (plus any plus bar) free below its last line, so the end of a page always scrolls clear of Ask (the /inventory pagination, /share's summary, /teams' Total DMG, every footer); not on /rankings (a fixed-height column). On a v3 phone, when Ryan's bottom bar slides away on a scroll down (`.nav-bottom-bar--tucked`), Ask slides off with it and a `.wt-plus-bar` drops to the screen's bottom edge instead of floating over an empty band |
| `phone.css` § 17 | Settings › Backup & Restore (a column-less `grid` grew to the file input's min-content: 456 px at 412; the two export buttons wrap at 360) and /info/tuning-odds (InfoView's v3 `2rem 3rem` padding and a column-less results grid: 428 px) fit a phone |
| `phone.css` § 18 | `dialog[data-test-whats-new-v3-modal]:not([open]) { display: none }`: the closed v3 "What's new" dialog laid out at opacity 0 inside the viewport, so its `loading="lazy"` pictures (~5 MB, a 3.7 MB GIF) downloaded on every cold load. 0 requests now until it opens; `showModal()` still shows it |
| `phone.css` § 19 + `CalculatorCommandBar.vue` (one attribute: `:data-damage-type` on the hero) | the v3 calculator header on a phone: the target button over the number is narrower, the number a touch smaller, so the name reads in full ("Aemeath" was "A…" at 412 and gone at 360); a caption under the number says "avg damage" / "non-crit damage" / "crit damage" |
| `phone.css` § 20 | Settings › Wavescan loadout cards on a phone: picture beside the text, the arrows on their own row, no drag handle on a touch screen ("Reminis/cence" broke mid-word, the arrows sat on the set name) |
| `phone.css` § 21 | light themes: the v3 Forte card's white skill icons inverted (style.css already does the chain nodes) |
| `nav/PlusNavMenu.vue` | a "Search pages, characters, teams…" row at the top of the Tools+ menu opens the palette — the only way on a phone (Ctrl K shown on desktop, hidden on touch). The menu's tooltip / screen-reader name is "Tools+ pages" |
| `shell/paletteItems.ts` `SECTION_PAGES` | palette rows for Convene's My pulls / Banners / Pull advisor and the Settings sections (Backup & restore, Wavescan, Preferences, Labs): found by search ("pull advisor", "pity", "wavescan", "backup"), not listed in an empty palette (`queryOnly`, the flag the palette commands use). "Echo tuning odds" is now "Tuning planner", the page's own name |
| `pages/SettingsView.vue` (upstream, ~5 lines) | `?section=` reads every `SETTINGS_SECTIONS` key, also while the page is open (was `wavescan` only) |
| `shell/WelcomeCard.vue` + `welcome.ts` | "New here? Bring your account in" on the calculator for a browser with no character set up and no echoes: Get started (/account, whose empty state lists the ways in) or Restore a backup; × or either link hides it for good (`wtplus:welcome:dismissed`). Off under Cypress unless a spec sets `wtplus:welcome:e2e` (it would sit on every empty-browser spec's click targets — the precedent is `teamContext/autoTeamBuffs.ts`) |
| Convene | Banners: the Server select can shrink (it pushed a 360 px page to 398 px), the history search gets its own row on a phone, rerun and history sub-lines wrap instead of cutting the date. My pulls: the link field keeps its height on a phone (`flex-1` in a `flex-col` made it 22 px), plain words ("older pulls not in history", "typical player: 54.1", "from 3 complete 5★ counts", a "soft pity 66" tick), the import message's × on the same line, and the tab, heading and title all say "My pulls". Pull advisor: "+10.5% **of Lucilla's own damage**", "That is +21.4K damage per rotation for Lucilla (now 205K on Lucilla · Suisui + Hiyuki)", and when a character's own damage is under a quarter of the strongest one scored beside it, a line saying what they add as a support isn't counted (`advisor.ts` `supportNote`, `shortRotation`, `gainDamageText`); the summary uses the short rotation name |
| Today | event rows' notice / calendar buttons are 2.5 rem on a phone (31 px, 6 px apart before); the endgame links 2.25 rem tall. Past a stated version end with no newer version known, the Matrix row reads "3.8 is out · check in game" instead of a stuck "≈ 0m to reset" (`useToday` `matrix.overdue`) |
| /account | "Strongest character: Aemeath 8.10M per rotation, on Basic Rotation (Tune Break) · enemy Lv 100", with a tooltip on why the calculator's number differs (its own enemy and saved rotation) |
| `public/manifest.webmanifest` + `public/icons/icon-maskable*.png` | an `id`, a description that matches the product, shortcuts (Today, My account, Convene › My pulls; Android long-press), and a real maskable icon: `icon-maskable.svg` puts the glyph inside the 0.4 × 512 safe circle on a full-bleed base (the old entry reused the rounded "any" icon, so circle masks cut the plus) |

Left alone, with the reason:
- index.html's two `apple-touch-icon` links: iOS takes the last one (ours); dropping Ryan's is an upstream edit that
  conflicts on every sync for no visible change.
- /rankings' Lily portrait: the request fails (not on Ryan's asset host) but the card already shows an "Li" placeholder.
- Palette rows for each theme (L1): only the light / dark toggle; another track owns palette wiring tonight.
- The inventory's three names (palette "Inventory", title "Echo inventory", header "Echoes") are Ryan's.
- The entry chunk (L7): nothing was moved out tonight; this pass adds `welcome.ts`, `plusBar.ts` and the menu's search
  row to it (a few kB). The 10-26 bundle measurement should be re-run on its own.

Gates: `cypress/e2e/notFound.cy.ts`, `shell.cy.ts` (palette from the menu on a phone, Settings sections, no What's new
request on a cold load, the welcome card), `phoneLayout.cy.ts` (Settings backup / tuning planner / calculator caption at
412 @ 130 % and 360, the page end clear of Ask, Ask clear of the Echo plan bar), `today.cy.ts` (Matrix rollover, tap
size), `conveneTracker.cy.ts` (link field height, Banners at a 360 px page and 130 %, the advisor's "own damage"
wording); unit tests `shell/notFound.test.ts`, `plusBar.test.ts`, `welcome.test.ts`, `paletteItems.test.ts`,
`convene/advisor.test.ts`.

Things learned:
- A catch-all route makes `router.resolve(path).matched` non-empty for every path: any "is this a page?" check has to
  look at the route's name too.
- Esc closes a native `<dialog>` through its `cancel` event, which a Cypress `{esc}` doesn't fire; run a row instead.
- Lazy images wait on rendering frames, so headless Electron never fetches them even in an open dialog. Check "loads
  when open" in Chromium (shot.mjs), and only "doesn't load while closed" in Cypress.
- At 360 px and 130 % text Ryan's v3 header fits by 0.2 px; in Electron a 375 px window gives a 360 px page after the
  scrollbar, which is the honest way to test that width at 130 %.

## Fight pages, refined — `/energy`, `/endgame`, `/rotation`, Teams, the calculator's Rotations panel (night audit "fight", 2026-10-31)

A pass over the fight pages from the 2026-10-31 night audit (findings F1–F20, report
`wto-wt/night/reports/audit-fight.md`), phones first (412 px / 130 % text, and 360 px). Most of it is CSS in
`phone.css`, keyed by Ryan's class names and `data-test` attributes, so his files only carry two one-line hooks.

| Piece | Role |
|---|---|
| `EnergyView.vue` / `RotationView.vue` `<Nav cur-page>` | `energy` / `rotation` (was `rankings`): the v3 phone header and the Tools+ menu name the right page |
| `phone.css` § 8 | team names in the Teams summary tiles and cards (every synced one starts "wuwa_calc …") clamp to 3 / 2 lines instead of one; the calculator's Rotations summary tiles the same |
| `phone.css` § 9 | the Teams editor: the full header's team name gets its own line (it had 0 px beside the two `shrink-0` buttons, which pushed a 360 px page to 377 px); the stuck header becomes avatars + DPS and the two buttons (~85 px, was 270–350 px); member cards caption each stat (HP … Energy Regen, `::before` from the stat's `data-test`) and go two columns below 400 px; the build button grows instead of drawing over Configure / Import; less padding |
| `phone.css` § 2 | the v3 rotation detail's name input on its own full-width line (it shrank to "Aem"); the Teams editor's name input full width |
| `phone.css` § 13 + § 19 | the live result bar collapsed on scroll keeps § 19's "avg damage" / "non-crit damage" / "crit damage" caption under the number, so the number is never bare. An earlier rule here re-showed Ryan's headline label instead; it broke his `commandSheet.cy.ts` (the collapsed bar must hide that button) and was removed after the night's critic pass, along with § 19's line that hid the caption when collapsed. The stance chip the collapsed bar keeps is the character's mode, not the damage type. This track's own width rules were dropped at the merge |
| `phone.css` § 22 | action cards (`CalculatorRotationAction.vue`, calculator and Teams editor): the name on its own line under drag · # · x, Delete in the card's corner, smaller chips and buttons sharing rows, "⚙ Buffs" / "Enemy" / "✓ Synced" short labels (`content: "…" / ""`, so screen readers still read his full words), the "▮▮ 0" counter captioned "stat bonuses". 337–460 px a card → 235–300 px; the calculator's 19-action rotation 8,252 → 6,434 px |
| `phone.css` § 23 | tap targets on the plus fight pages to ~40 px: ToA effect chips, Calibrate's select / time box / clock switch / Log, the picker's Cue card / Timeline, /energy's filters; the play-mode dots keep their look and get a taller transparent hit area |
| (Ask button room) | pages end with room for the floating Ask button: § 16 from "Shell refinements" does it (this track's own `.content::after` spacer was dropped at the merge, so page ends don't get the room twice) |
| ~~`presets/RotationsEmptyState.vue` (one line in `CalculatorRotations.vue`)~~ | the v3 Rotations panel with no rotation: what a rotation is, and List presets (with the count) / Import / Create on screen instead of behind ⋯. **Retired in the sync of 2026-11-09:** Ryan's #690 ships his own panel with the same test ids, and both showed. His stays; Import is back behind ⋯ |
| `teamLinks/teamLinks.ts` + `TeamPlusLinks.vue` (one line in `TeamRotationTeamEditor.vue`, beside `AutoTeamBuffsToggle`) | a saved team in the Teams editor: its **wuwa_calc** DPS at the account, labelled as that engine's against the editor's own (the app's calculator over the action list), and Cue card / Fight timeline (`rotationPath({ kind: "chars" })`) / Energy check / ToA check. It reads the energy check's measurement of the composition (`useEnergyNeeds().measure` + `viewOf`, cached per account and engine commit — no `activate()`, so no store watchers or builds' ER pass); shown only once wuwa_calc ran it, hidden for a composition that is not his; members wuwa_calc ran without a build of the player's are named (`notSetUpText`, /rotation's wording), so "at your account" is not read as theirs |
| `toaRun.ts` `runToaCheck(… onPartial)` + `useToa.ts` | the saved teams first: solved and timed on their own and painted as a `partial` check (never stored; its key never matches), then every other fieldable team; the final check equals the one-pass run (test). First team rows on David's export: **1.5 s** (was 10.6 s); the full check 10 s as before |
| `display/names.ts` `teamLabel` | one team label: main DPS first, short names ("Xuanling", "Rover Aero") — ToA rows, plan and Calibrate, the /rotation title; `energyFormat.nameOf` uses the short names too |
| words | /endgame: "Enemy RES · lower takes more damage" over the RES chips, "≥90 s left" on the low floors, "m:ss left" in Calibrate, darker crest stars on light themes, "· your saved teams only" on a partial check; /rotation: "% of DPS" (phones: one "share of team DPS" caption), a visible "Substats" caption, "Move to the next swap by itself, at this share of wuwa_calc's speed", "Damage dealt · whole fight" on the phone timeline, "Not a team link" for a hash that is no team code (a decodable but retired code keeps its message and its Team rankings button); /energy: "has 110.8% needs 115.2%" on full chips and a has / needs legend over the scan list, "Tap or click", "367,567 DPS in wuwa_calc · team t269" instead of a bare key, "that team's wuwa_calc loop", legend headers From / Energy / Share in the breakdown, the deficit sentence from the printed figures (4.4 %, not 4.3 %), the floor table's team cell at its row's size |
| `rotation/extract.ts` `splitBuffName` | a held buff named only " x6030" is "Unnamed buff", not 6,030 stacks of nothing; a count past 200 stays in the name |

Gates: `cypress/e2e/fightPages.cy.ts` (the Teams editor's links and engine DPS for a wuwa_calc composition and nothing
for a hand-built one, the empty Rotations panel and its presets, the phone header on /energy and /rotation, has / needs
on a chip, a bad /rotation link); `phoneLayout.cy.ts` (/endgame at 360 px / 130 % too, every ToA tab on one line inside
its pill; the v3 calculator's name width, rotation name input and action cards; the v3 Teams editor at 360 and 412 px:
team name width, stat captions inside their columns, build button above the join, action card heights);
`toa.test.ts` (saved teams first, each team solved and timed once, the final check equal to the plain run),
`rotation.test.ts` (`splitBuffName`), `teamLinks.test.ts`, `names.test.ts` (`teamLabel`).

Not changed, and why: the stuck Teams header isn't measured in Cypress (its IntersectionObserver never fires there —
Ryan's own sticky test is red the same way; phone shots stand in); `TeamRotationSummary.vue` still computes without
plus's team context (sync report); the "wuwalab" credit in Ryan's frame-data note is his text.

## Account and rankings refinements (track "fix-account-rankings", 2026-10-31)

The 2026-10-31 audit of /account, /my-rankings, /rankings, /build-team and /weapons (the night's
`audit-account-rankings.md`) found one wrong number, a sync that could not be undone, and a /rankings phone screen
that gave the list half the screen. Every high and medium finding is fixed here; the lows that were cheap too.

| Piece | Role |
|---|---|
| `cli/exportFile.ts` `migrateExport` | the CLI reads an export at the app's schema (Headless CLI above). `rank` on David's 9-16 export now matches /my-rankings for all 24 (Cartethyia 6,154,081, Rover Aero 101,653) |
| `myRankings/rankRoster.ts` `namesTeammateOutsideApp` | wuwa_calc loops whose name lists a teammate the app has no character for (Lily: 8 stock loops) are no longer scored, so she never shows as a teammate on /account, /my-rankings or /weapons. Galbrena's best moves to her curated rotation (6,566,772 → 6,162,238); nothing else moves. `RANKING_CACHE_VERSION` 2 |
| `rankings/RankingsPortrait.vue` | a kit the app lacks draws initials at once (Lily's portrait request failed on every /rankings visit) |
| `rankings/filterChips.ts` `namesNotInApp` / `importableOnly` / `withImportableOnly` | **Only teams I can import** (opt-in, default off; desktop beside the chips, phone in the ⋯ menu): every resonator of Riley's roster the app lacks (`notInApp`) goes into his own Without list (`x=`), so a saved view and a shared link carry it; unticking lifts only those names |
| `rankings/syncUndo.ts` + `RankingsAccountBar.vue` `sync()` | Sync my teams asks first (useConfirm: how many wuwa_calc teams, their titles, "teams you named are left alone"), snapshots the teams it rewrote (`wtplus:rankings:sync:undo:v1`, the last sync only) and offers **Undo** in the report (and as "Undo sync" / "Undo the last sync" after a reload). Undo asks first too (the record outlives a reload) and puts a team back verbatim while it reads as the sync left it; a team edited or deleted since is named and left alone |
| `RankingsAccountBar.vue` — the report | capped at 45 % of the screen and scrolling inside, a sticky header with Undo / Show details / Close, a one-line summary by default, names through `PresetNameLabel`, both units ("8,188,277 DPR · 315,591 DPS", `SolvedBest.dpr` from the solve's rotation totals). The success toast is gone (it covered Close for 7 s) |
| `RankingsAccountBar.vue` — phones | the chip row starts with **Search** (opens Riley's aside, `controller.ts toggleRankingsSearch`); every control 40 px tall; the info chip reads "24 set up"; the ⋯ menu holds Substats, Only teams I can import, Sync / Undo, Saved views, How to read, My roster rankings and the engine credit. Riley's Main DPS picker tags a free resonator the account never set up "free · S6" |
| `RankingsCards.vue` | a phone list heads itself (it was a toolbar row): "104 teams · % of top", "Team avg DMG per rotation · wuwa_calc at your account · ChemX32 substats" (the spread the bar picked), the DPR / DPS switch; it scrolls away with the cards. The empty My account state offers the calculator, Settings import and phone-screenshot echoes |
| `controller.ts` `setSide` + `skittle-theme.css` | over the cards Riley's toolbar is hidden until the sheet opens; open, it is the sheet's header with ✕ and the sheet drops from it (`--wt-sheet-top`, measured) instead of rising from the bottom edge over the v3 bottom bar. The toolbar button reads "Search & compare" with a magnifier |
| `RankingsMemberStrip.vue` + `skittle-theme.css` | phones: the strip is the switch for the Equipment table, which shows the chosen member's column only (`data-wt-col` on his root hides the other `.c` cells of his `display: contents` rows), label : value, as wide as the screen; main DPS first. Back, "+ rotations", Import and the build link are 40 px tall |
| `tierMemory.ts` | a hashless /rankings opens on the tier last picked in the bar, else **My account** once anything is set up (it opened on Riley's S0R1, a table led by Lily). Specs that read Riley's default seed `wtplus:rankings:tier:v1 = ""` |
| `shell/plusBar.ts` (the shell track's `usePlusBar`) | /build-team's Build and Save bars and the Echo plan's phone bar lift the Ask button through `--plus-bar-h` (Shell audit fixes above). This track built the same lift as a `v-fab-clear` directive; at the merge onto plus-night the directive was dropped for `usePlusBar`, which kept this track's rule: `<html>`'s variable is written only when the height moves (a write per measure restarted a dialog's opening transition). The extra phone page-end padding this track gave /account, /my-rankings, /weapons (4.5 rem) and /build-team (9 rem) went too: phone.css § 16 already keeps every page's end clear of Ask and any plus bar, and the two stacked left a ~270 px empty band under /account's footer |
| `account/AccountHero.vue`, `AccountView.vue`, `myRankings/MyRankingsKpis.vue`, `MyRankingsView.vue`, `weaponValue/WeaponValueView.vue` | phones keep a short line under every KPI ("of 24 set up", "weapons at R5", "equipped", "teams you can field") and a one-line intro; the hero names its engine ("this app's engine · your builds"), its link "This team in wuwa_calc", adds "wuwa_calc's best teams at my account" and "Strongest character: … per rotation"; /my-rankings' teams KPI is "Saved teams you can field"; /weapons reads "24 · 15 more have no weapon yet" and keeps 2 × 2 tiles at 360 px |
| `myRankings/MyRankingsCharacters.vue`, `MyRankingsTeams.vue` | the phone figure says "avg DMG / rotation" ("team avg DMG / rotation" on teams); below 380 px the weapon takes its own line (it read "Ever… / Pole…") |
| `energy/EnergyChip.vue` `spelled` | the /my-rankings team chips read "Aemeath ER 110.8% · need 115.2% · 4.4 short" (they never said Energy Regen); two wrap-able pieces, so 360 px never scrolls sideways |
| `account/investPlan.ts` `erGapOf` / `erGainNote` | an ER roll's own gain is the shortfall it closes (`damage × (1 − ER deficit)`); the drawer and the invest list now say so ("closes a 4.4-pt ER gap · team ignores ER"; the drawer says "the whole" gap when the roll is at least its size). `INVEST_CACHE_VERSION` 2 |
| `presets/presetName.ts` | chips in words: "main DPS S6R5", "supports S1R1 / S6R1" (were "DPS S6R5", "team S1R1/S6R1") |
| `buildTeam/` | the header chip reads "wuwa_calc · your echoes · 367,567 DPS" (no "t269"); the CLI builds against and prints the page's ER floor (`showNeed`, one rounding rule); the save bar's controls are 40 px |
| `phone.css` § 24 | under Ryan's v3 phone header (which names the page) the plus pages' H1 is visually hidden, kept for screen readers; /my-rankings' ⓘ beside it moves onto the switch / Options row (it sat alone on a row) |

Rules: nothing in `vendor/wuwa_calc` changed; every /rankings change is CSS over his class names, a hash edit
(`x=`, `tc=`), or plus DOM beside his. Lily is never filtered from Riley's own table by default — "Only teams I can
import" is opt-in (David's open question).

Things learned:
- Cypress's headless Electron leaves classic's page-enter scale at 95 %: measure tap targets with `offsetHeight`
  (layout px), never `getBoundingClientRect()`.
- A custom property written on `<html>` on every re-render restarted a `<dialog>`'s opening transition in Electron
  (the Echo plan sheet read 40 px low); write only on change.
- After a check box in a popover changes the hash the popover stays open: a second click on its trigger closes it.

Gates: `cli/cli.test.ts` (v9 export with "BellBorne eochelone"), `rankRoster.test.ts` (no Lily loop),
`filterChips.test.ts`, `syncUndo.test.ts`, `tierMemory.test.ts`, `shell/plusBar.test.ts` (writes only on change), `investPlan.test.ts`
(ER note), `presetName.test.ts`; `cypress/e2e/accountRankingsPhone.cy.ts` (v3, 412 × 915 at 130 %: My account by
default, list ≥ 60 % of the screen, the importable chip's `x=`, the docked sheet, one member's gear on the detail
page, Ask clear of /build-team's bar at 360 px, KPI lines and the hidden H1, the 360 px weapon line),
`rankings.cy.ts` (Search sheet, Sync's confirm / Undo, 40 px bar), `phoneLayout.cy.ts`.

## Echoes pages on a phone, and two Echo Lab numbers made honest — track "fix-echoes" (2026-10-31)

From the night's read-only audit of `/echo-lab`, `/echo-plan`, `/share`, the inventory and its importer, and the
calculator's echo slots (`night/reports/audit-echoes.md`). Every finding was re-checked on the synced branch first;
all reproduced.

Numbers:
- **The re-roll advice respects the Energy Regen need** (`rerollAdvice.ts`, `erNeed` option). The static engine
  priced an ER line at 0, so the tab told Aemeath (110.8 % ER against a 115.2 % need) to re-roll Shadow Stepper's
  ER 10.8 % first, which would have left her about 15 points short. Each line set now scores damage × (1 − ER
  deficit) (`erFactorFor`, as the benchmark already did), so that line is worth +12.7 %, and the hard rule locks any
  ER line whose loss would drop the build under its need (marked "ER" on the Lock chip, with a sentence under the
  table). The tab resolves the needs once per account state (`lookupErNeeds` in `useEchoLab.ts`).
- **One benchmark score** for a build: the calculator's engine panel resolves `erNeedsOf(useEnergyNeeds())` and
  sends it through `engineView` and its `reroll` jobs (Aemeath 132 % in both places, was 140 % in the panel). The
  panel and the re-roll tab print the ER state as one sentence (`erFloorLine`: "Energy Regen 110.8 % of the 115.2 %
  its team needs: 4.4 short, so its damage counts about 4.4 % lower."); the benchmark tab marks its damage figures
  "ER-adjusted" when the build is short.
- **The CLI runs the app's store migrations.** The track built `cli/exportMigrate.ts`; the account-rankings track had
  landed the same fix first (`migrateExport` in `cli/exportFile.ts`, the CLI section above), so the merge kept that
  one and moved this track's engine-level test onto it (`cli/exportMigrate.test.ts`).

Phone layout and wording (every rule phone-only, desktop unchanged):

| Where | What changed |
|---|---|
| Re-roll tab | `table-fixed` line table, the line truncates, Fresh under Worth below `sm`, icon chips; a one-line "Worth = … · Fresh = …" legend under the character; "All lock plans" headers in words with Transducers named (below `lg` one short word each, "Locks / Cost / Odds / Gain / Per win", spelled out in a line under the table: the long ones broke "Transducers" mid-word in a phone-width card); the ER-floor note says how short the build is and would be |
| Benchmark tab | the row detail reflows below `sm` (`.el-spread`: the substat across the card, then yours · reference · perfect under one header row); the damage line moves under the bar in words ("Your build 7.75M vs reference 6.86M per rotation (ER-adjusted)"); the name wraps the ER chip instead of truncating; progress counts only the characters the pass scored |
| Verdicts tab | the substat colour legend; cards caption the owner ("Best for Qiuyuan · +11.69 % damage") and "worn by"; the reason wraps to two lines; the echo's set never truncates to "T…" (the main stat wraps under it, `EchoLabEcho.vue`); the row detail says "per rotation"; feed groups are two lines ("Song of Feathered Tracks" / "Cost 3 · Fusion DMG"); KPI tiles are pressed buttons and scroll the list into view |
| Set names | Echo Lab shows the in-game Sonata name (`IN_GAME_SET_NAME`, "Sun-sinking Eclipse") and its search matches either name (`setNames`). So do the pages that tell you what to wear: Build my team, Whole account and With what you own (`sonataName`, hunt 1), and `/rotation`, which prints wuwa_calc's loadout words through `sonataText` (the engine's string stays as it is: Build my team parses it back into set keys). Ryan's pages and what prints an echo as they do (Build history, share cards, WaveScan) keep the calculator's "Havoc Eclipse"; `/rankings` is wuwa_calc's own page |
| Tune tab | "Expected damage change"; the bar legend shows on phones |
| Tap targets | `.echo-lab .btn-xs` and summaries ≥ 2.5 rem below 768; Echo plan's toolbar buttons (`ep-tap`) |
| Ask button | the track lifted Ask over the Echo plan bar with its own `--plus-page-bar-h`, a `data-plus-page` spacer and a tuck class; the shell track's `usePlusBar` (`--plus-bar-h`, phone.css § 16) had already landed the same three things for every page, so the merge kept that one and dropped this track's copy |
| Echo plan | "No plan" / "Set in game" headings never wrap; the compact tile's button says "Show grid" |
| Inventory (v3) | § 25: 0.75 rem page padding, the tile's actions as a row under the substats (Duplicate / Odds icon-only), so 73 of 100 cut labels became 8; the top pager sticks under the nav (the inventory page only: the classic calculator's echo browser modal shares the pager classes); a page change scrolls back to the first echo and the Filters panel starts folded on a phone's first visit (`shell/inventoryPager.ts`, a delegated listener and a settings default — no change to Ryan's files) |
| Calculator echoes (v3) | § 26: the Set Bonuses header wraps, the rating guide table lays out fixed; the engine panel's title is "Engine view" on a phone, and its benchmark tile says how it differs from Ryan's Build Score |
| Importer | a big "Pick screenshots" button right under the intro (the album box follows as "Or from a Google Photos album"); the review cards scroll with the sheet (no 50 vh box), full-width selects, "Add N echoes" sticks to the sheet's bottom and the ✕ to its top (§ 27); Read with Claude shows the cost before a key is added |
| Share import | each echo chip names the echo ("Sigillum ✓", "… ! reason") with a one-line legend |
| Empty Echo Lab | "Scan or add echoes" opens the importer (`/inventory?open=import`) |

Gates: `echoLab.cy.ts` checks every tab at 412 and 360 px with 130 % text with the re-roll table, the lock plans and a
benchmark detail open, and the KPI tap on a phone; `phoneLayout.cy.ts` checks the Ask button against the Echo plan
bar and the v3 inventory tile (labels, actions under the substats, sticky pager, folded filters). Unit tests:
`echoLab.test.ts` (ER floor on the advice), `echoLabView.test.ts` (panel = tab under a need, set names, the ER
sentence), `cli/exportMigrate.test.ts`, `shell/inventoryPager.test.ts`.

Left for later: one stat-label table across the plus pages ("CD" chips vs "Crit DMG" vs "Crit. DMG"); a "Tune or
Feed in Echo Lab ›" link beside Ryan's "Finish these first" (needs a hook in his file); streaming benchmark rows as
they finish (a result channel the worker protocol does not have yet).

## E2E gates you can trust — Cypress's Electron, on CI and on this machine (track "ci", 2026-10-31)

The GitHub E2E run on plus had gone red on most pushes since the 2026-10-27 batch, and the local runs every track
does had a list of "inherited reds" nobody trusted. Both came mostly from the test harness, not from the app.

| Piece | Role |
|---|---|
| `cypress/support/plusElectronRendering.ts` (one import line in Ryan's `cypress/support/e2e.ts`) | after every screenshot, restarts an idle screencast (8 px JPEG, never acknowledged) so the hidden Electron window keeps drawing 60 frames a second. Electron only, never while a video records |
| `cypress/support/plusCommands.ts` | `cy.myRankingsRow(id)`: on `/my-rankings`, wait for the row, or for a run that ended without it (status "live", the empty state, the error alert), then assert the row with the page's status and error in the message. Used by `myRankings.cy.ts`, `energyCheck.cy.ts`, `phoneLayout.cy.ts` instead of a bare 120 s `cy.get` |
| `.github/workflows/e2e.yml` (Ryan's file, one plus step) | a failed shard uploads `cypress/screenshots` as `cypress-screenshots-<shard>` (14 days). Before this, a CI flake left nothing to look at |

**1. One frame a second after a screenshot (CI and local).** Cypress takes each Electron screenshot (`cy.screenshot` and
the failure screenshot of a CI run) between `Page.startScreencast` and `Page.stopScreencast`. Once the screencast stops,
the window draws about one frame a second for the rest of that spec: measured 60 fps before a `cy.screenshot`, 1 after
it, on any page (`/info` too), in the same test and every later test of the spec. The next spec starts at 60 again.
`requestAnimationFrame`, smooth scrolls and transitions crawl, and each forced layout waits about a second (Cypress's
own `elementFromPoint` took 1.3 s in a profile). Ryan's `workspaceReadiness.cy.ts` screenshots in its first test, so
"clicking the buffs warning opens the section" got about four frames inside its 4 s assertion: the smooth
`scrollIntoView` never moved (section top 804 on CI and here). It passed only when those frames came early enough,
which is why it looked like a regression from the batch: plus's scroll container, nav offsets and the calculator page
were not the cause (the same failure reproduced at b143c030, and a copy of the spec without the first screenshot
passed every time). With the idle screencast the spec passed 6 runs of 6 under `taskset -c 0,1`.

**2. No frames at all in local runs, unless Electron is told how to draw.** On this machine (Wayland), Cypress's
hidden Electron window gets no frame callbacks: `requestAnimationFrame` never fires and `cy.screenshot` hangs. That is
where the plus comments "rAF never fires in headless Electron" come from. It is true only here: CI runs under Xvfb and
draws frames. Add `ELECTRON_EXTRA_LAUNCH_ARGS=--ozone-platform=headless` to every local Cypress run:

    ELECTRON_EXTRA_LAUNCH_ARGS=--ozone-platform=headless env -u ELECTRON_RUN_AS_NODE ./node_modules/.bin/cypress run \
      --config baseUrl=http://127.0.0.1:<PORT>,screenshotOnRunFailure=false,video=false --spec <spec>

With it, the "inherited reds" pass: `settingsWorkspaceFlagged` 5/6 → 6/6, `toastOverModal` 0 passing → 3/3,
`teamRotations/teamRotations` 17/19 → 19/19, `calculator/builds` 10/10, `workspaceReadiness` 0/3 → 3/3 (with point 1).
`navUtilityMenuFlagged` goes 0/3 → 2/3; its last red ("shows no badge, dot, or count anywhere in the menu") is Ryan's
own: his #668 added a "New" badge on Scanners (`SCANNERS_NEW_UNTIL = "2026-12-01"`) that his spec forbids, so it
fails on his master too, and on plus's CI from the first push with #668 until that date. The spec stays his. The plus
workarounds written for the frameless harness (timers instead of rAF, the Echo Lab panel's 1 s visibility poll) are
harmless on CI and stay. (`--ozone-platform=x11`, through Xwayland, also draws frames.)

Two phoneLayout checks written the same night for the frameless harness went red once frames were on (final gate,
2026-10-31): the Teams editor test now scrolls to the top before it measures the full summary header (the editor opens
at the list's scroll position, so the header's IntersectionObserver shows the compact stuck strip), and
`expectAskClearOf` retries until Ask has settled (Ask and a plus bar slide down together when the bottom bar tucks,
and Ask passes over the bar on its way off the screen). Both pass with and without frames.

**3. The /my-rankings first row (not solved).** Twice in the post-batch runs a spec waited 120 s for
`[data-test-my-rankings-row="Cartethyia"]` and never saw it (energyCheck's 412 px test, phoneLayout's card reflow).
On the green runs that row lands 3–8 s after the visit. Locally (2 pinned cores, cold and warm dev server, after
`/energy` and after the Settings import) it landed in 2–8 s in 23 tries of 23. So it is a rare hang, not a slow row,
and making the row cheaper would not have helped. CI kept nothing to look at, so the specs now name the state
(`cy.myRankingsRow`) and the shard keeps its screenshots: the next one will say whether the run was still scoring,
finished without her, or showed an error.

Things learned:
- `pkill -f "vite --port 5205 "` run from the Bash tool also matches the tool's own shell (its command line holds the
  pattern) and kills it (exit 144). Use `pkill -f "[v]ite --port 5205 "`.
- Cypress's runner and the page under test share one renderer thread (same origin through its proxy), so a busy page
  slows Cypress's own retries, and timers on both sides fire in order.
- The repo is public, so GitHub's runner has 4 vCPUs, not 2. `taskset -c 0,1` is a stricter test than CI.
- `Cypress.automation("remote:debugger:protocol", { command, params })` reaches the page's DevTools protocol from a
  spec or a support file (Electron and Chrome). `Performance.getMetrics` and `Profiler.start/stop` through it are how the
  frame-rate drop was found.

## Critic fixes — the last pass of the 2026-10-31 night (report `wto-wt/night/reports/critic-fix.md`)

The completeness critic ran Ryan's calculator-core shard on the final tree. That shard is not in the plus gate, and it
found one red. It also found a few phone and label gaps. Each fix below is small and checked at 412 and 360 px with
130 % text.

| Piece | Role |
|---|---|
| `phone.css` § 13 + § 19 | the collapsed live result bar hides Ryan's headline button again (his `calculator/commandSheet.cy.ts` asserts it: a § 13 rule from the fight merge re-showed it, and calculator-core would have gone red on CI). The number keeps § 19's "avg damage" caption instead, so it still says what it is. The bar stays one row, 53 px |
| `myRankings/MyRankingsTeams.vue` (phone block) | a team row's number and its "team avg DMG / rotation" unit (body text) sit on one line, with the member-share bar under them. Beside the unit, the bar had 0 px. `wiring.cy.ts`'s phone loop asserts the bar is wider than 100 px at 412 and 360 |
| `shell/CommandPalette.vue` | below `sm`, titles and subtitles get two lines (`max-sm:line-clamp-2`) before an ellipsis. "Build from my echoes for this team" read "…for thi…" at 412 |
| `endgame/ToaView.vue` | the progress label wraps below `sm` ("Solving the teams you can field at your account" beside "43 / 220"), so the count keeps its label |
| `rankings/RankingsCards.vue` | the grey seconds read "26.2 s loop". The figure may wrap, but the number never breaks, so at 360 px the label drops under it and the card stays on the screen. `accountRankingsPhone.cy.ts` checks both |
| `ai/tools/teamRun.ts` `memberPlanSummary` | `build_team_plan` leaves out `fittingEchoes` for a member whose plan names no sets, layout or main stats (it counted the whole inventory as a fit). Tested in `rileyTools.test.ts` |

## Loose ends from the 2026-10-31 critic (batch 3b, track "loose-ends", 2026-11-02)

Five small items the night critic (`wto-wt/night/reports/critic.md` items 11, 17, 18) and the roadmap's Phase 2b left
open. Report: `wto-wt/b3/reports/loose-ends-build.md`.

| Piece | Role |
|---|---|
| `shell/paletteCommands.ts` `themeItems` + `paletteItems.ts` (group `theme`, run `{ kind: "theme" }`) | the Ctrl+K palette has one **Themes** row per theme, read from useTheme's own `THEME_OPTIONS` (handed in by `CommandPalette.vue` with each one's light / dark look from `getThemeStyle`, so a theme Ryan adds gets a row with no edit here). "Gruvbox theme", subtitle "Switch the app's colours · dark background, light text"; the one in use is marked **Now** and says "In use now". Rows show only when typed for ("gruvbox", "nord", "themes", "light"; the empty palette keeps its one light / dark toggle), and the group lists all nine past the six rows a group shows (`GROUP_CAP`). They answer only to the start of a word (`themeRowAnswers`: two letters of the title, three of a keyword, never the subtitle): scored like other rows, all nine came up for "li", "ba", "ro" and the like, and for "da" they sat between Danjin and the pages; "light" and "dark" list just the themes of that look |
| `shell/shellDom.ts` `syncThemeMenus` | Ryan's theme menus (`ThemeOptions.vue`: the nav dropdown, the phone's More › Appearance) keep their own copy of the theme for the check mark, set on mount and on their own clicks. After a palette switch the palette presses each menu's `[data-set-theme]` button for that theme (his own handler), so the check mark moves too. No edit to his file |
| `teamLinks/TeamListEngineNote.vue` (two lines in Ryan's `TeamRotations.vue`: the import and one tag under "All Teams Summary") | the Teams list says what its numbers are: "Damage and DPS here are **this app's calculator** over each action list. Energy check, Rotation cue cards and Tower of Adversity show **Riley's wuwa_calc** DPS, which differs." Worded like the Teams editor's line (`TeamPlusLinks.vue`). On David's Aemeath team the list reads 378,332 DPS (the CLI's `team` prints 378,331: rounding) while /energy, /rotation and /endgame read 367,567 (`trace`: 367,566.91); both are right for their engine. Phone: five lines at 412 px / 130 %, inside the summary box, above the tiles. The wider cross-page number story is track "fix-numbers"' |
| `echoLab/EchoLabPlan.vue` (intro line) + "Echo Lab pass 2" above | the Tuner plan keeps its damage-per-Tuner order (decision recorded there); the intro now says the order in plain words |
| `rankings/syncUndo.ts` `makeSyncUndo` | **fix:** Undo kept only the report's "updated" teams, but a sync also rewrites a team whose loop did not move: its enemy (a level-90 enemy set by hand comes back as wuwa_calc's Lv 100 / 20 % RES), a generated name, the description and handoffs. Undo now keeps every synced team whose stored record changed in any field, fresh action ids aside (a re-import gives every action a new id, which alone is no change). A fresh import synced again still offers no Undo (`rankings.cy.ts`) |
| `rankings/syncWritePath.test.ts` (browser and CLI halves) | the write path end to end on small synthetic accounts. **Browser:** the real team store, `importTeamFromRankings` as the account bar runs it, with five saved teams: one whose loop changed (rewritten in its own slot order, fresh unique ids, the run's enemy over its own, the report's deltas), one re-imported from the same row ("unchanged", only ids new), the player's own team (byte for byte), a team with a character the app lacks ("failed", "… is not released in this app yet", nothing written), and one whose enemy was set by hand; Undo puts back exactly the teams from before, old action ids included. **CLI:** `writePreparedTeam` + `writeSyncedExport` on a v9 file with a key no writer knows: only the synced team and its members' loops change; `meta`, `inventory`, the unknown store and top-level key are byte for byte, the favourites and `activeCharacter` inside the two rewritten stores stay, a member the export lacks is skipped and named, and a second sync of the synced file replaces its loops instead of adding them again. `syncUndo.test.ts`: an "unchanged" team whose record moved is kept, one with only fresh ids is not |
| Glacio Chafe table (checked, not changed) | the app's stack table still ends at 13 and Riley's goes to 16; file and line below. Engine data and Ryan's tables are not this track's to change |

**Glacio Chafe, where the 13 lives (2026-11-02, plus-b3 d530c488):**
- `packages/formulas/src/index.ts:1769-1786` `getGlacioChafeMotionValueByStacks`: rungs 1..13 (13 = 40,753), and any
  higher count falls back to the 13 rung (`?? motionValueByStacksMap["13"]`). Ryan's own 3.7 change took Electro Flare
  to 16 (`getElectroFlareMotionValueByStacks`, :1827-1846), not Chafe.
- `src/components/CalculatorEnemy.vue:313`: the enemy panel's Glacio Chafe slider has `max="13"`.
- `src/sim/rankings/castMapper.ts:147` `tickCap` (13 for Chafe) and `:173` `ENEMY_CAP.glacioChafeStacks: 13`, the same
  in `wuwa-tools/rotation-port/map_rotations.py` `tick_cap` / `ENEMY_CAP` (lines 42/44 on wuwa-tools main, 100/102 on
  b3/2026-11-02): both mappers clamp to the app's table, as they must.
- Riley: `vendor/wuwa_calc/src/shared/status.ts:122-127` `GLACIO_CHAFE_ACTIONS` has 16 rungs (14 = 47,546,
  15 = 54,338, 16 = 61,130: the 11→13 step of 6,792 continued, the same shape Ryan's Flare extension took).
- Effect today: of the 149 stock team presets, only "Xuanling · Suisui + Chisa · S6R5 (wuwa_calc)" (both variants) runs
  to 16, pressed at 13 with the enemy set to Chafe 13. On David's export the same composition (his "Xuanling S6R3 ·
  Suisui + Chisa") has six Chafe ticks, all at 16 in Riley's run and pressed at 13: `npm run cli -- team 2` gives
  6,444 avg damage a tick, 38,663 of the team's 7,660,011 (0.5 %). The tick formula is linear in the motion value, so
  at the 16 rung (61,130 / 40,753 = 1.5×) they would add about 19,300 (+0.25 %); what else reads the enemy's Chafe
  setting is not counted in that. When Ryan's table gains 14-16, raise `tickCap`, `ENEMY_CAP` and the Python twin
  together and re-emit those presets.

Decisions: the theme rows appear only when typed for, so the empty palette stays as it was; the Teams list label is a
plus component with a one-line mount, not a change to Ryan's tiles; the Tuner plan order stays by damage per Tuner
(David delegated it). Gates: `paletteItems.test.ts` (theme rows, the mark, ranking), `syncUndo.test.ts`,
`syncWritePath.test.ts`; Cypress `themes.cy.ts` (palette finds Gruvbox, switches, marks it Now, moves Ryan's check
mark, lists all nine for "theme", a light theme survives a reload), `fightPages.cy.ts` (the Teams list's line on a
412 px phone at 130 % text, on screen and above the tiles), `rankings.cy.ts` (a fresh import synced again offers no
Undo), `echoLabTuner.cy.ts`, `phoneLayout.cy.ts`.

## Cost to max — what it takes to raise a character, in the `/account` drawer (track "materials", 2026-11-02) — `src/sim/materials/`

The drawer's **Cost to max** section: the Shell Credits, EXP and materials that take a character to level 90 with all
five Forte skills at 10, the two inherent skills and eight stat bonuses, and their weapon to its last level. Two ways to
count, a switch at the top: **From saved levels** (what the calculator has saved) or **From level 1** (a new pull). It opens
on the saved levels when anything below the top is saved, else from level 1 — the calculator saves no level for most
characters, and "nothing left" for everyone would say nothing. No Waveplate or day estimate: the source has no drop rates.

| Piece | Role |
|---|---|
| `data/materials.json` | **GENERATED** by `wuwa-tools/materials/materials_sync.mjs` (`--game-version 3.7`, read 2026-11-02; 110 KB, 12 KB gzipped): per character the ascension ranks 1–6 (as `[cap it is paid at, cost]`), one Forte skill's levels 2–10 (the generator checks the five are equal), the two inherent skills, the two stat-bonus tiers (× 4 strands); per weapon its rarity curve, last level and ascension steps (credits folded in); item names and rarity; the level EXP curves and 0.35 / 0.4 Shell Credits per resonator / weapon EXP. Only characters and weapons the app lists are written (the release guard) |
| `materialsData.ts` | `loadMaterials()`: the table as its own chunk, loaded when a drawer first opens (a failed load says to reload the page, see below) |
| `costToMax.ts` | pure: `savedProgressOf(storeRecord)` reads `characterLevel` ("50+" = level 50 ascended), `talents`, `weapons[weapon].weaponLevel`, nothing guessed; `costToMax(table, key, saved, { from })` applies the calculator's own defaults (level 90, skills 10, the weapon's last level), flags each part that used one (`assumed`), and sums each part — `level`, `forte`, `extras` (inherent + stat bonuses), `weapon` — into credits, EXP (and the top EXP items it takes, rounded up) and materials. The `extras` part is `counted` only from level 1: the calculator does not save inherent skills or stat bonuses |
| `MaterialsCostToMax.vue` | the section: the switch (two `aria-pressed` buttons), a one-line intro, a note naming what is not saved when nothing sits below the top (`unsavedWords`: only the values the store lacks, none when all of them are saved at the top), **All together** (credits, Premium Resonance Potions / Premium Energy Cores, every material as a chip with a rarity edge), then **Where it goes** — one `<details>` per part (title "Level 50+ → 90", "not saved" / "not in the total" tags, credits; inside: the assumption in words, ascensions to go with their credits, the EXP and what feeding it costs, the materials) — and the source line ("the game's own upgrade tables, version 3.7 (read 2026-11-02)") |
| `account/AccountCharacterDrawer.vue` | the section sits under "What to invest in next" (keyed by the character, so the switch resets per character) |
| `phone.css` § 29 | below 768 px the switch takes the full width and it and each part's row are 40 px tall at 130 % text |

Source and checks (spike `~/Projects/wto-wt/b3/materials-spike/`, scratch; the generator's README has the detail):
- Costs: the game's own upgrade tables, read offline through the encore API (the API Ryan's asset CLI uses). Never named
  in the UI. Level curves: Dimbreath/WutheringData ConfigDB at `e9234ffe` (3.1.19) — all three resonator groups are one
  curve to 90 (2,438,000 EXP), weapon curves by rarity; they match the Fandom wiki's levelling tables row by row.
- **Checked step by step against Kuro's own community wiki** (wiki.kurobbs.com's entry API): Hsin and Suoming (3.7),
  Changli, Mortefi, Buling, Blooming Jadehaven, Blazing Brilliance, Commando of Conviction — 86 comparisons, all equal.
- **Every entry against Fandom, live (verify round 1, 2026-11-04):** the table re-fetched byte-identical; all EXP curves row by
  row; ascension, Forte and a stat strand for all 56 non-Rover characters, Forte and a strand for the four Rovers; ascension for
  116 of 124 weapons, the other 8 being the two Fandom errors below and six with no total block there (they have their
  rarity's exact cost shape).
- The Fandom wiki agrees on ascension, Forte, stat bonuses and weapons, **not on the inherent skills**: its
  `Module:Skill Upgrade` hard-codes tier 1 then tier 2 materials for every character; the game and Kuro's wiki use tier 2
  then tier 3 (Changli: Basic Ring + Reactive Drip, then Improved Ring + Polarized Drip). Do not "fix" the table from Fandom.
- Resonator levelling's 0.35 Shell Credits per EXP is in no table we read: it is the Fandom page's rule, and its 1 → 90
  total (853,300) is what two guides print (one adds the 170,000 of the ascensions: 1,023,300). Weapon levelling's 0.4 is
  the game's `WeaponExpItem` cost.

Rules: numbers only from the table; a kit newer than the table says so ("no entry for … yet") instead of guessing; no
drop rates, so no Waveplates or days. Item names are the game's English names.

Things learned:
- encore leaves the second Rover of each element with no skills or stat nodes; it shares the first one's
  `SkillTreeGroupId`, and both genders cost the same — the generator borrows them and checks the ascension costs match.
- The calculator's level picker writes "20", "20+", … "90": "40" still owes the ascension at 40, "40+" does not.
- 1★ / 2★ weapons stop at 70 (the game's quality table, the calculator's own picker, the Fandom wiki: four ascensions,
  26,000 credits for Training Broadblade), yet their breach table still prices a fifth step at 70 with no rank after it.
  The generator drops rows at the cap and `costToMax` never counts a step at the top (verify round 1, 2026-11-02).
- Rover ascends with 1 Mysterious Code per rank (5 in all): the game's table and Kuro's wiki agree; the Fandom wiki's
  Rover page prints 46 (its template assumes a boss material). Another Fandom figure not to "fix" the table from.
- Fandom's pages for Daybreaker's Spine and Solsworn Ciphers swap the two material families' counts (Mech Core 6 / 8 / 6 / 20,
  Waveworn Shard 6 / 6 / 10 / 12). Kuro's wiki matches the game's table step by step on both (Mech Core 6 / 6 / 10 / 12, Waveworn
  Shard 6 / 8 / 6 / 20), and on Pulsation Bracer, the same two families, where Fandom agrees too. A third Fandom figure not to
  "fix" the table from.
- Chromium keeps a failed dynamic import until the page reloads: on headless Chrome 155, one 503 on a module and every later
  `import()` of it failed at once with no new request (other engines not tested). So "reopen to try again" could not work there;
  the section says to reload. (`perf/chunkReload.ts` reloads once for a stale chunk; it stands aside when offline, after a reload
  in the last minute, or with storage blocked, and those are when this text shows.)
- "Nothing below the top" is not "nothing saved": Cartethyia, Galbrena and Sigrika have all five Forte skills saved at 10
  on David's export, and the note used to say those were not saved while the Forte row, rightly, carried no such tag.
- Cypress's webpack hands a JSON import over as the namespace, Vite as `default`; the spec reads `default ?? module`.

Gates: `materials/costToMax.test.ts` (the table covers every app character and weapon, no Lily; from level 1 for Hsin +
Blooming Jadehaven, Changli, Mortefi, a 4★ and a 1★ weapon — the totals the spike checked; Training Broadblade's four ascensions and nothing left at 70; saved levels 50+ / Forte
6·10·10·8 / weapon 80; nothing saved = maxed with every guess flagged; "40" vs "40+"; junk levels), `cypress/e2e/
accountCostToMax.cy.ts` (saved view with the figures from the same function, the switch, a part opened, 4,460,260 from
level 1, the source line without the API's name; Ciaccona with nothing saved; the note naming only what is unsaved, gone when
all of it is saved at the top; Forte partly saved; a weapon the table lacks; the table failing to load; 412 px at 130 %:
nothing past the edge, 40 px controls); `account.cy.ts` unchanged and green. `phoneLayout.cy.ts` was run four times on 2026-11-02 under a
load average of ~60 (16 agents on the box): every one of its 16 tests passed in at least one run, the reds moved from
run to run and two runs ended in Electron renderer crashes — verify round 1 then ran it once through, 16 / 16 (load ~50). wuwa-tools:
`node --test materials/materials_sync.test.mjs`.

## Whole account — gear several teams from one inventory, no echo worn twice, `/build-team?mode=account` (batch 3, track "roster-optimizer", 2026-11-02)

Build my team gears **one** team. With 20+ characters, teams compete for the same echoes, and gearing them one by one
gives the first team the best echoes whether or not that is best for the account. "Whole account" is a second mode of
`/build-team` (a **One team / Whole account** switch under the title; `?mode=account`), not a new page: the plusPages
entry for `/build-team` gained the words ("whole account", "account plan", "all teams" …) and the palette has a
search-only section entry "Build my whole account" (`shell/paletteItems.ts` `SECTION_PAGES`). The panel is its own lazy
chunk (`defineAsyncComponent`).

| Piece | Role |
|---|---|
| `account/accountTeams.ts` | the teams the account can field, **the way /account lists them**: rankRoster's `teamCandidatesOf` (your saved teams with a rotation, then the curated and wuwa_calc team presets of characters you own), every member armed, the same three at the same damage folded (your own first), strongest first; the damage is /account's cached ranking when this tab has it for this exact data, else `scoreTeamCandidate` (one frame per team). `defaultSelection`: **every saved team of yours that can be fielded** (a character in two of them gets one build), then the strongest presets that share no member with what is ticked, **at most 4**, strongest first. `defaultWeight`: 1, 0.8, 0.6, 0.4, then 0.2 |
| `account/solve.ts` | pure, the optimizer through Build my team's `AllocationApi`: (a) **greedy** in priority order (teams by the player's order, members inside a team by Riley's share, `priorityOrder`) — each member gets the optimizer's exact best from the echoes nobody before took; (b) **local search over conflicts** (an ordered pair where one member's pick holds an echo the other's loosest pool allows): **pair re-optimisation** (the wanting member first from everything but the others' echoes, then the holder from what is left) and **allocate.ts `swapPass`** (one echo changes hands, the giver backfills — now exported, with an `accept` hook and a pair list) — each move kept only when no member loses their build, **no ER floor that held is lost**, and the weighted value rises by more than `minGain`; until a round changes nothing, the 60 s budget, 4 rounds, or "Stop improving". Pairs tried once per allocation state |
| `account/buildAccount.ts` | the store-free orchestrator. Per team (priority order): `resolveTeamCharacters` (pins, builds named for the team, auto team buffs) and today's team total; per member **Build my team's own `prepareMember`** (plan → constraints → optimizer job → today's damage) — **each character once, scored on their part of their highest-priority team's rotation**, and worn in every later team (`alsoIn`, `sharedFrom`). Weight per member = team weight ÷ the team's damage today, so a team's members add up to weight × (team damage ÷ today's). Echoes worn by characters outside the chosen teams are out (`takeFromOthers` is forced off — the plan's promise is no echo twice on the account); a member who gets no new build keeps what they wear in every chosen team, out of everyone else's search. Then `solveAccount` (`minGain` = 0.05 % of the account's weighted damage today), then **the calculator decides**: each team's total with every new build pinned (`teamTotalWithDrafts`) for the improved split and, when it differs, for the greedy's; `score` = Σ weight × team damage ÷ today's; the higher one is the plan (`search.kept`). **A member set up to build whom that plan leaves without a build** keeps today's echoes too — echoes nobody locked, so another plan build could hold one and "Also make active" would put one echo on two characters: when that happens their echoes are locked like a non-builder's and the account is solved again without them (on what the improvement pass has left of its budget; each pass drops one member at least), `search.locked` names them and their note says they keep today's echoes (critic fix, 2026-11-03). Then `finishMember` per member (draft + the calculator's numbers, as Build my team) and the echoes that change hands (`moves`: worn today by someone else's active build or chosen-team build) |
| `buildTeam.ts` (refactor) | `buildMyTeam`'s body split into `prepareMember`, `memberSearchApi` (the relax levels, today's build competing, the memo, the scorer, swap legality and backfill), `finishMember`, `teamTotalWithDrafts` / `teamTotalsWith`, `filterPoolIds` — each member carries its team's `resolved` records and enemy. `build-team` output on all three saved teams of the 9-16 export is byte-identical to plus-b3 (JSON minus `ms`) |
| `account/accountApply.ts` | after the confirm: `saveAccountPlan` = **build history first** (`snapshotCharacters(…, "before-account-plan")`, the new label "Before Account plan") then `applyAccountPlan`: a **new** build per character named **"Account plan"** (" (2)", " (3)" … never an existing one), pinned through upstream's `setTeamCharacterBuild` in **every chosen saved team** the character plays in (presets have no saved team to pin), "Also make active" = upstream's `equipBuild`. `accountApplyRequest`: every member with a new build, except one who keeps exactly today's echoes and plays in no other chosen team. Undo (`wtplus:buildAccount:undo:v1`, the last apply): created ids, every previous pin, activated records and the `equipped` maps; verbatim while the touched records and pins still fingerprint as right after the apply, else only what is still ours and unused (Build my team's rules); `undoAccountPlanSaved` snapshots "Before undoing Account plan" first |
| `account/useBuildAccount.ts`, `BuildAccountPanel.vue`, `accountView.ts`, `buildAccount.css` | the panel: **Teams** (ticked teams in priority order with up / down / remove, "How much this team matters" 1 · the most … 0.2 · the least — the defaults follow the order until you change one; a line per character in two ticked teams; "More teams your account can field" to tick, at most 8; the sets / main stats / main echo switches shared with One team's options) → **Plan** (wuwa_calc's plan per team through `rileyClient`, then `buildAccount` in **upstream's optimizer workers through Build my team's `workerBackend`** — no new worker entry; the stage in words, per member the phase and combinations checked, elapsed seconds; "Stop improving, show the plan" during the improvement pass; Cancel) → **Review & save** (weighted team damage vs today, the first pass alone, Energy Regen needs met before → after, why the plan is below today when it is, what the improvement pass did and why it stopped, the heuristic said in words; a card per team — today → plan with the change, "matters 0.8" — and per member their damage on their part of the rotation, ER vs need, notes, "also worn in team 2" or "wears the build planned in team 1", their five echoes behind a disclosure; the echoes that change hands; the save bar with Also make active / Change teams / Save n builds, a confirm that lists every build and pin, Undo account plan) |
| `account/buildAccountCli.ts` + `cli/index.ts` | `npm run cli -- build-account [--teams "1,Sigrika,A+B+C"] [--weights 1,0.8] [--budget 60] [--list] [--any-set] [--any-main-stat] [--keep-main-echo] [--no-auto-buffs] [--pretty]` — read-only; `--list` prints the fieldable teams with the default choice |

Rules:
- **A heuristic, said so on the page:** each member's build is the optimizer's exact best from what is left; how the echoes
  are split between members is a best effort (greedy + local search), not a proven optimum.
- **Every number shown is the calculator's** (team totals with the drafts pinned, each member's damage on their rotation in
  their team's context, character-screen ER), at the rankings' enemy (level 100, 20 % RES) so it sits beside /account. The
  optimizer's per-member score only ranks: it scores a member on their own part of the rotation with teammates' current gear
  giving the buffs, while the team total also sees what a support's echoes do for the others — which is why the calculator
  has the last word between the greedy and the improved split.
- **ER first, like Build my team:** a loadout that meets the member's Energy Regen need beats one that does not, so the plan
  can score below today when today's builds miss their need; the review counts the needs met and says so in words.
- **Nothing is written without the confirm**; new builds only; the active build changes only with "Also make active";
  echoes are never taken off anyone. Undo on the page, and every character's build before the plan in Build history.
- Without "Also make active" the plan is a set of saved builds (and pins in your saved teams) to switch to; with it every
  planned character wears their plan and no echo is worn twice among them. That includes a member whose team already pins
  a build with these echoes (an earlier save leaves exactly that): they get a new build too, or they would stay on an active
  build holding echoes the plan gave to someone else.
- **The review counts what the save writes:** a member who keeps their echoes is left out of the save only when their number
  does not move either. The same echoes can score more with the run's set or main-echo buffs switched on (Build my team's
  `worthSaving`), and the team totals count that build: leaving Xuanling out promised 5.56M -> 5.61M and delivered 5.45M.
- **One enemy, said on the page:** every team is scored at the rankings' enemy, so a saved team with its own enemy reads
  differently on Teams (Xuanling + Suisui + Chisa: 5.56M here, 7.66M there, with its 9 Havoc Bane and 13 Glacio Chafe stacks).
  The pins make Teams wear the plan's builds; they do not make the two numbers equal.
- **The time budget is the local search's own** (60 s, counted after the first pass): on a slow phone the first pass alone
  can pass 60 s, and the improvement pass still gets its time. Solving again after a lock shares that one budget: the second
  solve gets what the first improvement pass left, and is not charged for either first pass.
- **After a save or an undo the Teams step reads the teams again** (the pins and damage moved), keeping the chosen teams,
  order and weights, so planning again starts from the saved builds. An undo waiting on the Teams step is a row in the page,
  not a second fixed bar: on a phone it covered Plan. There is no undo during a run.

Measured (9-16 export, 39 characters, the default 4 teams: Aemeath + Mornye + Lynae, Sigrika + Mornye + Lucilla — Mornye in
both —, Cartethyia + Shorekeeper + Ciaccona, Xuanling + Suisui + Chisa; 43 fieldable teams listed in 3.8 s by the CLI):
- CLI `build-account` (inline backend, one thread): **28.9 s** + 0.9 s for wuwa_calc's plans. 11 new builds, 4 echoes change
  hands (Moonlit Clouds 1-costs between Lucilla and Chisa), 4 competing pairs, the improvement pass found no better split.
- The page (dev build, the optimizer's workers, while 7 other tracks ran Cypress — load average 70–90): **27–62 s** end to end,
  plans included (27.1, 37.5, 48.8, 62.2 s over four runs). Under the 2-minute aim.
- Result: Energy Regen needs met 7 → 9 of 10; weighted team damage −0.7 %, the same on the page and in the CLI since
  Shorekeeper's tie is settled (36.4K → 42.8K on both; "One answer on every backend" under Build my team):
  Aemeath −1.5 % and Cartethyia −4.2 % to reach the 115.1 % / 116.7 % their loops need (today 110.8 % / 106.8 %); Xuanling
  +3.2 % (the same echoes: his Song of Feathered Trace 5pc buff, switched on), Lucilla +12.9 %, Suisui +9.6 %; 9 builds to save.
- An earlier run kept one swap the optimizer scored as a tiny gain while the team totals went slightly down: hence
  `minGain` and the calculator check.

Gates: `account/solve.test.ts` (exact fake optimizer: **the greedy gives a contested 4-cost to the earlier member and the
local search hands it to the later one — exactly +0.6 × 99 − 1 over the greedy**; a low weight keeps it where it is; 12
seeded random inventories never lose value nor reuse an echo; a move that costs a met ER floor is refused; disjoint pools
mean no local-search solve; the budget, "stop improving" and cancel), `account/buildAccount.test.ts` (real engine, the
public Cartethyia fixture + three armed teammates, two shipped team rotations that share Cartethyia and Ciaccona: one build
each in the first team and worn in the second, no echo twice, nothing an outside character wears, sets / main echo / layout,
team totals equal `teamTotalOf` with the builds worn, moves; default teams and weights; the write path on real Pinia stores:
history first, "Account plan" builds, pins, active untouched, exact undo, names never reused, make-active with the
`equipped` map and no echo twice, partial undo after an edit), `account/accountView.test.ts` (the page's words);
`cypress/e2e/buildAccount.cy.ts` (v3: the mode switch, the saved teams ticked with weights 1 / 0.8, reorder, remove and
re-add; plan → review → no echo twice → save through the confirm → "Account plan" builds pinned in both saved teams,
"before-account-plan" in history, active echoes untouched → undo after a reload; cancel; 412 px / 130 % and 360 px),
`phoneLayout.cy.ts` (`/build-team?mode=account` in the route loop).

Left out: per-member ER floor edits in this mode (the plan's needs are used; build one team on its own to change one); a
per-member Save tick (the plan is a whole — saving part of it could put an echo in two builds); trying every priority
order (12 members have too many; the local search does that job); a team-objective score for supports (Build my team's
follow-up, unchanged here); weights other than the five steps on the page (the CLI takes any).

**The cards count up to the headline (2026-11-09, hunt round 2 numbers 5).** "keeps today's echoes" is said only of a
member the Save leaves alone, the ones "N keep today's echoes" counts. A member whose echoes stay today's and who still
gets a build says why, from the Save's own rule (`sameEchoesSave`, which `accountApplyRequest` now asks): `teams` ("same
echoes as today, saved as a new build so teams 1 and 2 pin the same one": Mornye, in two chosen teams), `active` (Also
make active, and the pinned build is not the one worn), `buffs` (the same echoes score more with the run's buffs on).
The CLI's member table reads "(same echoes, new build)" beside "(kept)" the same way.

## Echo Lab in the inventory — verdict and roll chips, a plus sort, Feed candidates (track "inventory-quality", 2026-11-02) — `src/sim/inventoryQuality/`

Echo Lab rated every echo, but only on `/echo-lab`; Ryan's inventory (250+ echoes on David's phone) showed none of it.
Now, on **Inventory › Echoes** (v3 and classic), a **Tools+ Echo Lab verdicts** bar sits under Ryan's Filters panel: a
one-line "what this is", an (i) that says what Keep / Spare / Feed and "Top 4% roll" mean, **Open Echo Lab ›**, a
**Sort** select (Inventory order · Best rolls first · Feed first), a **Feed candidates N** toggle and a status line
("Echo Lab is judging 258 echoes on your 23 builds… 40%", then "128 keep · 59 spare · 71 feed. Rating rolls: 116 of
247…", then "… Tap an echo's chip for why."). Every echo gets a chip: `ECHO LAB [Keep] Top 1% roll · Worn ›`. A tap
opens `/echo-lab?echo=<id>`: that one echo's verdict row, open, with who it is for and **How good is this roll**.

| Piece | Role |
|---|---|
| `inventoryQuality.ts` | pure view model: `chipFor` (loading / ready / stale / none; verdict, reason, roll in words, hover text, aria label), `rollText` ("Top 12% roll", "Bottom 30% roll at +20", never "Top 0%"), `rollTone` (Echo Lab's rating bands), `applyInventoryView` (the sort and the filter over Ryan's filtered list; ties keep his order, unrated last), `feedCount`, `barStatus` |
| `useInventoryQuality.ts` | the shared layer, built once in a detached effect scope (made from the first chip's setup, its computeds would stop when that chip unmounts on the next page): verdicts from the Echo Lab pass (`useEchoLab`, the same worker, module state and sessionStorage cache as `/echo-lab`, so both pages say the same thing), the target each echo is rated on, ratings (the exact one when Echo Lab's detail ran it this visit, else the quick one), the run (the 20 echoes on screen first, then 48 a batch), edits re-judged 1.5 s after they settle, and another tab's edit adopted here (`onAccountAdopted`, registered on the bar's first activation so it belongs to the layer's scope) re-judged while the page is open: a character's weapon changed in another tab left the chips on the old verdicts until the page was left (2026-11-08 hunt F3). The sort is remembered (`localStorage["wtplus:inventory:sort"]`), the filter is per visit like Ryan's own. `plusInventoryView(list)` is the one hook in his list computed: Inventory order with the filter off returns his list untouched without touching Echo Lab |
| `InventoryQualityBar.vue`, `InventoryQualityChip.vue`, `inventoryQuality.css` | the bar and the chip (a real button: name, focus ring, disabled while loading, native `title` hover text — no floating-vue Popper per chip). The chip is a full-width strip by default (card footers, a phone, where phone.css § 25 already lays the tile's actions out as a row under the substats) and a three-line stack in the v3 tile's action column from 768 px; compact density drops the label and the reason. Muted text stays at ≥ 75 % of the text colour: worst measured contrast 4.72 : 1 (dark), 6.1 : 1 (light) |
| `echoLab/rollRatings.ts` | the quick "how good is this roll" for a batch of echoes (job kind `rollRatings` on `echoLab.worker`, no new worker entry). The exact one (`rollQuality.ts`) scores ~1,000 outcomes per echo, about 1 s each: 4 minutes for 250 echoes. This one blanks the echo's lines in the slot it is rated in, prices each live substat with one engine scoring of an average roll, scores Crit Rate's top roll (and its lowest when even the average overshoots) to find its headroom under the 100 % cap, and one Crit Rate + Crit DMG scoring for their cross term, then values every outcome with those prices (exact up to 4,000 outcomes, else 4,000 seeded samples). Memoised per session; the worker host does not keep batches in its result cache (they would push the pass and the re-roll advice out of it) |
| `echoLab/useEchoLab.ts` | `runRollRatings(items, signal, snapshot?)` / `ratingOf(echoId, target)`: one module map per account fingerprint, cleared with the rest on a new fingerprint, and kept in the sessionStorage cache next to the pass (`ratings`, same cache version: an older cache simply has none). A caller's older snapshot never adopts its fingerprint (an edit meanwhile has already moved the page on). These two functions are the cache's only door, so the result-cache track's persistence can be plugged in there |
| `echoLab/echoLabView.ts` | `qualityTarget(row, characters)`: where an echo is rated (the built character wearing it, else its best owner's slot, else Tune or Feed's target) — one rule for the chips and Echo Lab's detail, so the chip's exact figure is the detail's. `VerdictFilters.echo` (one echo by id) |
| `echoLab/EchoLabView.vue`, `EchoLabVerdicts.vue` | `?echo=<id>` opens the Verdicts tab filtered to that echo with its row open, a notice ("Reminiscence: Kronaclaw from your inventory: its verdict, who it is for and how good its roll is."), **‹ Inventory** and **Show every echo**; the notice is scrolled under the nav bar; the feed list hides while one echo shows; the URL keeps `echo` while the filter is on |
| Ryan's `InventoryEchoesBrowser.vue` | 11 lines: three imports, `<InventoryQualityBar />` after his Filters panel, `<InventoryQualityChip>` in each of his three card variants (the v3 tile's slot, the compact card's footer, the classic footer), `inventoryViewKey` in his page-reset watch (a new order starts at page 1), and `return plusInventoryView(allEchoes, unfinishedFilter.value || duplicatesFilter.value)` at the end of `echoesList` |

Decisions (made without David, 2026-11-02):
- **Quick on the chip, exact one tap away.** The chip's roll is the quick estimate, said so in its hover text and the
  (i); once Echo Lab's detail has run the exact one for that echo (this visit), the chip shows that instead. On
  David's export the quick rating sat within 2.1 points of the exact one for 9 in 10 of all 247 rated echoes (mean
  0.89, worst 5.9; 89 % within 2, which is what the (i)'s "usually agree within 2 points" rests on; the exact one's own
  1,000 samples wobble by about 1.3). That export has almost no unfinished echoes, so 62 echoes were also cut down to
  each of 1, 2, 3 and 4 lines: mean 0.09, 1.09, 0.83 and 0.97, 9 in 10 within 2.3, no bias, worst 8.9 on a two-line
  echo (checked 2026-11-04). Before the Crit Rate cap was modelled the
  worst was 9 points (a 10.5 % Crit Rate echo on a build 7 points under the cap); the cross term took the mean from
  1.18 to 1.05 on 40 of them.
- **Rated where Echo Lab rates it**, so the chip and the detail never disagree on the build. Echoes worn only by a
  character the pass leaves out (no weapon, fewer than five echoes) and echoes no build can slot get a verdict but no
  roll, and the hover text says why. 247 of David's 258 echoes get a roll.
- **"Top 12% roll"** = only 12 in 100 of the echoes of its kind it could have been (set, cost and main stat; as many
  lines rolled at random, Kuro's tier odds) do more damage on its owner's best rotation. A partial echo reads "at +15"
  and is compared with +15 echoes. A great roll can still be Feed ("Top 3% roll · No gain anywhere": a better copy is
  worn), which is the honest answer.
- **Feed first** puts the surest fodder on top: feed, then spare, then keep, the worst roll first inside each.
- **The plus sort stands aside for Ryan's ranked lists.** While "Finish these first" or Duplicates is on,
  `plusInventoryView(list, keepOrder)` keeps his order; the sort comes back when he turns them off. Both orders mean
  something: "Finish these first" is ranked by the chance of reaching the tuning goal, and its "Fresh echo" divider
  sits before the first echo that does not beat a fresh one, so re-sorting left that divider claiming the echoes under
  it were worse than a fresh one when many were better. The sort is remembered, so this happened with no plus control
  in view. "Feed candidates" is a filter, not an order: it still narrows his list, in his order. The (i) says so.
- **A roll sort reorders once.** The sorts read a snapshot of the percentiles taken when the player picks a sort, when
  a pass lands and when every roll is in, not each batch: re-sorting per batch re-rendered Ryan's tiles five or six
  times while the chips filled (one 301 ms task on a phone). Meanwhile the status line says "The order updates when
  every roll is in." A reload of the same account reads the ratings from the cache and sorts at once. The echoes on
  screen are always rated next, so turning to page 9 fills page 9's chips within a batch.
- **Stale while revalidate.** Locking or marking an echo as trash changes the account, so Echo Lab judges it again
  (~2 s, then the ratings). The chips keep the last verdict (a dashed edge, "Updating: …" in the hover text; not dimmed, they stay live buttons and dimming fell under AA), and Feed
  candidates and the sort keep working, so bulk-marking the feed list as trash does not empty the list under the
  player's thumb. A rating held over applies only while the echo's lines and target are unchanged.
- **The tap navigates to Echo Lab** (the brief), so Ryan's page number and filters reset on the way back: they are
  local refs in his file. The plus sort and the Feed filter survive (module state). An in-place sheet would keep the
  page; left for later.
- **v3 and classic.** The classic footer took the same chip for one line, so both have it.

Measured (David's seeds, 258 echoes, 23 five-echo builds). In Node the pass took 1.9 s and the quick ratings for all
247 rateable echoes 2.2–5.1 s (2,437 engine scorings, ~10 an echo). In headless Chromium at 412 px / 130 % text the
first verdicts showed 2.8–3.1 s after navigation and every chip had its roll after 6.4–9.9 s (dev server, box load
~50); with the box at load 75–98 (16 agents) the production build took 19–23 s. Long tasks, production builds A/B
under the same load: the page's boot render is Ryan's (his inventory alone: 571–1,088 ms; with the chips: 636–877 ms);
after it, the chips add no task over 130 ms with Inventory order (the account snapshot runs in its own task after the
first paint; ratings are saved once per run). With a roll sort on, the one reorder when every roll is in re-renders
the page's 20 tiles, the same work as Ryan's page turn (157–373 ms vs 174–228 ms for a page turn, same load).

Gates: `inventoryQuality.test.ts` (16) and `echoLab/rollRatings.test.ts` (7) on the public fixture;
`cypress/e2e/inventoryQuality.cy.ts` (4: chips, the sort reorders and is remembered, Feed candidates narrows to the
badge's count, a tap opens Echo Lab and the chip then carries the exact figure, 260 echoes at 412 and 360 px with 130 %
text in dark and light); `echoLab.cy.ts`, `echoLabTuner.cy.ts` and `phoneLayout.cy.ts` unchanged and green.

Left for later: an in-place sheet with the Echo Lab detail (keeps Ryan's page and filters; the tap navigates today);
persisting the exact ratings next to the quick ones; a roll chip on the calculator's own echo slots.

## The 10-31 screens, refined — track "fix-new-screens" (batch 3, 2026-11-02; report `wto-wt/b3/reports/fix-new-screens-build.md`)

The batch-3 audit of what the 2026-10-31 batch added (`b3/reports/audit-new-screens.md`) found no high items. Each
item below was re-checked on plus-b3 (after Ryan's #686 sync) first; all of them still reproduced. Contrast, focus and
tap targets went to fix-a11y-themes; numbers that disagree across pages (the sync's DPS, the team's two names) went to
fix-numbers.

| Piece | What changed |
|---|---|
| `ai/ui/AssistantParkedQuestion.vue` (+ one line in `AssistantPanel.vue`) | an Explain tapped before a key is stored parked its question and numbers in the composer, which only shows once a key is in, so the tap seemed to do nothing but open the key setup. Above the setup a "Your question is ready" card (`role="status"`) now shows the question, the attached numbers' title, "Add your key below and it waits in the message box, with these numbers attached. Nothing is sent until you tap Send.", and a × that forgets both. Unit test beside it; `wiring.cy.ts` checks the card and the × |
| `myRankings/MyRankingsTeams.vue` | the team placeholder rows' grey bars are `min(11rem, 100%)` (and `min(5.5rem, 100%)`) with `min-w-0` on their cells: an 11 rem bar is 229 px at 130 % text and pushed a 412 px page to 418 px for the first seconds of scoring. `phoneLayout.cy.ts` samples the page width from before the app mounts until the placeholders are gone |
| `account/AccountCharacterDrawer.vue` + `AccountView.vue` | the drawer's roster rank reads "…" with "ranking · 7 scored so far" while the roster scores (it counted `ranking`, which is null until the end: "#1 of 0 scored"); `shownRanking` gives the count. `AccountCharacterDrawer.test.ts` holds the three cases, `account.cy.ts` checks "of 3 scored" after |
| `phone.css` § 15 | a toast is one row on a phone, its text then its ×, read from the left (DaisyUI stacks and centres an alert's children below 640 px): about 70 px for one or two lines instead of 210, so "Key saved. Ask away." clears the Ask sheet's header and the WaveScan add no longer covers its count tiles. Extended in place rather than a new section. `wavescanNewEchoes.cy.ts` holds the height and the × beside the text |
| `echoLab/EchoLabPlan.vue` | "Echoes to tune now" says what its gain is: "+25.2k damage per rotation for Phrolova", or "+34.9k damage per rotation, summed over 2 characters" (it read "+34.9k damage in all"). On a phone that tile takes the row and the two "left after" tiles sit under it; each step's number has its Now / Week chip under it so the echo's name and set get the card's width ("Sun-sinking…" at 360). `echoLabTuner.cy.ts` |
| `buildHistory/diff.ts`, `view.ts` | a percentage stat's change is in points ("−12.0 pts" for 24.0 % → 12.0 %; flat stats stay plain numbers), and the change is the difference of the two numbers as shown ("1,262 → 1,240" is −22; from the raw values it read −21); `whenText` joins the clock with no-break spaces, so "PM" never wraps alone on the Restore button (V8 swaps ICU's U+202F back to a plain space). Unit tests in `view.test.ts` / `buildHistory.test.ts`, `buildHistory.cy.ts` |
| `shell/NotFoundView.vue` | each page is linked once: the guess, then the main pages without it, then the Tools+ pages not linked above (/acount listed My account three times and Today twice). The search row moved up under the guess, so a phone's Ask button no longer sits on it. `notFound.cy.ts` |
| `shell/paletteCommands.ts` `contextTargetOf` | `/build-history` is about `?char=` (the page writes its pick there), else the calculator's character: "On this page" offers Share their build, Weapon value and Substats & what-if. `paletteItems.test.ts` |
| `rankings/filterChips.ts` `importableMatters`, `RankingsAccountBar.vue`, `RankingsCards.vue` | "Only teams I can import" is disabled at My account while "Teams I can field" is on and the option is off (turned on under a Riley tier, `x=` stays in the link, so the box there can still take it off), with the reason ("no effect here: … teams with Lily never show at your account"): Riley's `teamWanted()` already drops teams with a resonator the account lacks, so it only wrote `x=Lily` into the link (104 → 104). A free resonator (4★ / Rover form) would still show there, so the helper keeps the option then. A phone's list head adds "hiding teams with Lily" while any Without name is set (the chip sits past the right edge of the chip row). `accountRankingsPhone.cy.ts` |
| `wavescan/WavescanNewEchoes.vue`, `WavescanEchoGroups.vue` | after the plus add, when the full import would add no second copies, the fold line (next table) says "Every echo in this scan is in your inventory now, so the full import is folded away: it has nothing new to add", or "…: the full import below has nothing new to add" once it is opened (Ryan's card still reads "37 echoes ready to import"; no edit to his file). When part of the file couldn't be read it says "Every echo that could be read", since the warning above it counts those. It was a second line beside the fold line until the 2026-11-03 critic found the two saying the same thing. On a desktop a group's echo cards sit two (lg) or three (xl) to a row. `WavescanNewEchoes.test.ts`, `wavescanNewEchoes.cy.ts` |

Left as they were:
- Sync my teams rewriting an "unchanged" team that Undo didn't restore (audit L2): fixed on the loose-ends track
  (ed940304 on plus-b3, `syncUndo.ts` / `syncTeamsHeadless.ts`), so not touched here.
- The Tuner plan's 3–4 s cold load (L13): the plan job prepares every character just as the pass does, and the worker
  runs one job at a time. Queuing the plan before the pass measured the same (3.2–4.1 s against 3.6–3.9 s, three runs
  each on a loaded box), so the order stays; the page shows its progress line meanwhile.

## Core pages, refined — Ryan's calculator, optimizer, inventory, Teams, Settings and the nav (2026-11-02 core audit, track "fix-core")

The read-only core audit (`wto-wt/b3/reports/audit-core.md`, run on plus 786c87df before the #686 sync) found 1 high,
5 medium and 11 low items on Ryan's pages where the plus hooks live. This pass owns H1, M1, M2 and L1–L11 (M3–M5, the
numbers and names, went to the fix-numbers track). Each was re-checked on plus-b3 (after #686) first: all still
reproduced. Fixed: every high and medium item and L1–L9. L10 and L11 are Ryan's charts and tables (below).

| Piece | What it does |
|---|---|
| `phone.css` § 30 (H1, M2) | below lg every item of a grid inside `.calculations__screens` may shrink below its min-content. Ryan's section layouts are column-less grids (`grid gap-4 lg:grid-cols-3` and the like), so below lg the one implicit `auto` column was as wide as its widest nowrap line: a wuwa_calc rotation's name and "Steady-state loop…" description, printed with `truncate` in the optimizer's target card, made the setup column **1,988 px** in a 412 px screen. Most of the 37 set icons, the main-echo cards and the target were cut off, and nothing scrolled (`overflow-x: hidden`), so the scrollWidth gates never saw it. At 130 % text the Weapon section ran 15 px wide (level and refinement steppers), and at 360 px the Enemy level and Custom Buffs inputs were cut. Also: the optimizer's minimum-stat row wraps (select, then value and ✕), and the Enemy type buttons take a quarter each with less padding ("Calamity" ran 5 px past 360). Clip probe after the fix: 0 cut elements in all 10 phone sections at 412 and 360 px, 130 % text, with David's data. The verify pass found two things the shrinking rule left: Custom Buffs' Attack / HP / Defense rows (a Flat and a % box each) covered their label ("Defense" under "FLAT" at 412 px, all three labels hidden at 360), so those rows let the boxes wrap under the label when it doesn't fit beside them; and the optimizer's Stat · Attack · Rotation tabs ran 15 px out of their card at 360, so they take half DaisyUI's side padding. `phoneLayout.cy.ts` checks both (label text inside its box, tabs inside their card) |
| `phone.css` § 30 (M1) | `html:has([data-test-live-result-bar]) { overflow-anchor: none }` below lg. At the end of a section Ryan's result bar compacted on the scroll down (`useScrollCollapse`), the page got 26 px shorter, the browser clamped and scroll-anchored the position by more than his 8 px threshold, that read as a scroll up, the bar expanded, and so on: 13–21 tuck changes in 3 s with no input (the bottom bar and Ask slid in and out). § 16's room for Ask at every page end is what let short sections reach the loop. Without anchoring the clamp happens once: 0 changes. It is wider than the audit saw: with anchoring on, one scroll to any point of the optimizer (y 400, 800, 1500) left the bar flipping 13–17 times in 3 s with no input; with the rule it stays compact. A spacer that keeps the page's height while the bar is compact did not help (7–15 changes): anchoring drives it, not only the clamp. Desktop scrolls inside its own panel (the page scrolls 80 px), so no loop there. The cost: when the bar compacts mid-page, the content under it moves up by the bar's lost height (7–26 px) instead of being held in place. **One line in Ryan's `calculator/commandSheet.cy.ts`** ("shrinks while scrolling down"): Cypress's click on the avatar scrolls the page to y 140, so the bar is rightly compact when the test starts; it only passed because the flicker showed it expanded now and then. The test now starts with `cy.scrollTo(0, 0)` |
| `phone.css` § 31 a (L1) | on a v3 phone Ask steps aside while Ryan's More menu or section switcher is open (DaisyUI focus dropdowns: `:focus-within`). Ask (z-55) sat on their last rows ("GitHub", "Build Card"), and taps on the right half opened Ask |
| `phone.css` § 31 b + `echoScan/PhoneEchoBatchParser.vue` (L2) | in the inventory's Import echoes sheet the phone-screenshot batch comes first below 768 px (`order: -1`, the rule under it instead of above). Its intro is two lines ("One screenshot per echo … Pick them all at once."); the rest and the Sonata tip sit under "How to take them". "Pick screenshots" is at y 270 instead of ~520 px down |
| `buildHistory/BackupKeptNote.vue` + `components/SettingsBackupRestore.vue` (Ryan's, one template line + one import line) (L3) | under "This replaces all of your existing data — this can't be undone.": "Kept: the build each character wears now is saved first in Build history ("Before a Settings import"), with its five echoes, to restore from there. Not kept: their other saved builds, levels and talents, your other echoes and your teams. Download a .json backup above first." It states what `importGuard.ts` and a restore do: a version is the worn build only (a second saved build and the echoes it wears are gone after an overwrite), and a restore leaves level and talents as they are. Build history is a link |
| `wavescan/WavescanNewEchoes.vue` (L4) | Ryan's Echoes card (his Add / Replace, the scanned loadouts, "N echoes ready to import") folds away once it would only duplicate: after this card's add, or while it would add second copies of echoes counted here as owned. A line says why, once ("…it would add 4 echoes you already own as second copies: Phantom skins stored the other way round, and close matches." / "…it has nothing new to add."; the note above used to say the first as well, and "below" while the import was folded), an unreadable echo's note points at "Other import options" while the card is folded, and "Other import options: equip the scanned loadouts, replace my inventory" opens it again (`aria-expanded`). No edit to his file: the plus card sets `data-wt-fold-upstream` and a sibling selector hides the next card. An empty inventory (all new, no second copies) keeps his card open. A second scan starts over: Ryan's "Read pasted data" swaps the scan without remounting this card, so a watch on `mapped` forgets the last add and any open fold |
| `phone.css` § 31 c (L5) | light themes: the Teams editor member cards' white HP / DEF / ATK / Crit / Energy Regen icons are inverted, as § 21 does for the Forte card. Every viewport |
| `teamContext/AutoTeamBuffsToggle.vue` (L6) | the team buffs switch has a caption a phone shows (its explanation was only in `title`): "Uses your teammates' real builds. Off: each character's Team Buffs panel." (and the reverse when off), `aria-describedby` on the switch, `text-xs` so it follows the phone's text size. The caption sits outside the switch's `<label>`: inside it, a tap on the words flipped the switch (every team's numbers moved) and a screen reader read them twice |
| `cli/format.ts` `dmg` + `cli/index.ts` (L7) | the CLI's damage and DPS columns (`calc` attacks and rotations, `team`) are rounded up with the app's `displayDamage`: `team` now prints 9,458,278 / 378,332 DPS and `calc Aemeath` Stage 1 3,495 / 12,615, the same as /teams and Stats & Damages. JSON output is unchanged (raw numbers); `rank` and `weights` keep `int` (their pages don't use `displayDamage`) |
| `shell/calculatorScreen.ts` + `components/Calculator.vue` (Ryan's, one hook line + one import line) + `shell/paletteItems.ts` (L8) | `/?screen=<section>` opens that calculator section (Ryan's keys: character, weapon, echoes, party, enemy, optimizer, rotations, custom-buffs, build-card; a few aliases), then drops the query so the address stays `/`. It also works while the calculator is open (the query changes, the page stays), and Ryan's old `/optimizer` (a redirect to `/`) lands on the optimizer (`route.redirectedFrom`). The palette has queryOnly rows for Optimizer, Rotations, Build Card, Equipped echoes, Weapon, Team Buffs, Enemy and Custom Buffs: "optimizer" now opens the optimizer, not Character. Not "results" (Stats & Damages is a phone-only section in v3) nor classic's resonance chains |
| `nav/railMenu.ts` + `nav/PlusNavMenu.vue` (L9) | the desktop rail's Tools+ menu opens beside its rail item (top = the item's top, moved up only as far as it must to fit the window), not at y 12 over the section tabs. At 1440 × 900 the item is at y 376 and the 632 px menu opens at y 256. Placed on the summary's click with the last height, measured again once open, and on resize |

Left alone, with the reason:
- **L10 (upstream):** the Teams Summary charts colour a character by its position in each chart, so Aemeath is pink in
  the pie and yellow in the timeline. The fix is keying colours by character id in three of Ryan's chart components;
  plus does not draw them.
- **L11 (upstream):** the optimizer's results print "8699674 +0.0%" without separators or a unit. Thousands
  separators need his template; a CSS caption can't add them. A plus caption alone would leave the raw number.
- **L3, the confirm:** Ryan's "Overwrite from text / file" still overwrite on one tap. A confirm belongs in his
  component; the plus note says what is kept and points to the download.
- fix-new-screens' L12 (Wavescan: Ryan's "N echoes ready to import" after the plus add) is the same screen as L4. The
  fold covers it: after the add his card is folded with "it has nothing new to add". If that track also changes the
  "Added N echoes." line, both changes can stay.

Gates: `phoneLayout.cy.ts` "keeps every calculator section inside the screen at 130 % text, with a wuwa_calc-length
rotation" (all 10 phone sections at 412 and 375 px windows, the optimizer's Rotation tab listing a 100-character
name, an innermost-element probe that sees past `overflow: hidden`), "holds the calculator's bars still at the end of a
section" (≤ 1 tuck change in 2.5 s), "keeps Ask off Ryan's phone menus and opens the echo importer on the phone
screenshots"; `corePages.cy.ts` (the rail menu beside its button, the palette's "optimizer" and "build card" rows,
`/optimizer`, the backup note and its link, the team buffs caption and its `aria-describedby`, light-theme stat icons);
`wavescanNewEchoes.cy.ts` (folded, why, open, close; classic opens it through the toggle). Unit tests:
`shell/calculatorScreen.test.ts`, `paletteItems.test.ts` (section rows, and the pages they could shadow still win their
own names), `nav/railMenu.test.ts`, `cli/format.test.ts`, `WavescanNewEchoes.test.ts` (fold, toggle, the add folds it,
and Ryan's card is the next element), `AutoTeamBuffsToggle.test.ts`, `BackupKeptNote.test.ts`.

Things learned:
- A column-less CSS grid is not "one column that fits": its implicit `auto` track is at least its widest item's
  min-content. One `truncate` line inside it widens everything around it.
- Content clipped by `overflow-x: hidden` passes every scrollWidth gate. A clip probe has to look at element rects.
- Scroll anchoring plus a header that changes the page's height on scroll is a feedback loop at the end of a short page.

## Crit luck — damage ranges and the chance to clear ToA floors — `src/sim/critLuck/` (batch 3, track "clear-odds", 2026-11-02)

Every damage figure on the site is an average: each hit counted at non-crit × (1 − Crit Rate) + crit × Crit Rate. In a
real run each hit crits or it doesn't, so a ToA floor "cleared on average" fails half the time when the margin is thin.
This puts a range or a chance beside the averages, from the same engines, hit by hit.

| Piece | Role |
|---|---|
| `spread.ts` | the model, pure: a hit is `{ n, c, p }` (non-crit, crit, chance). `critHit(avg, critRate %, critDmg %)` backs the non-crit figure out of the engine's average so the mean is that average exactly; `hitFromFigures(n, c, avg)` reads the chance off the app calculator's three figures. `momentsOf` (mean, variance, third moment, Σ variance², hits that roll), `effectiveHits` (variance² / Σ variance²: how many equal hits would spread this much), `damageRange` → mean, sd, skew, P10 / P50 / P90 and the method used. `normalCdf` / `normalInv` / Edgeworth and Cornish–Fisher skew terms, `exactDistribution`, seeded `sampleTotals` (`seededRandom` from echoLab/fingerprint.ts) |
| `format.ts` | plain words: `rangeSentence` ("8 runs in 10 land between 7.60M and 8.60M"), `chanceText` ("< 1 %", "62 %", "> 99 %", never a false 0 or 100) |
| `runRange.ts` | a wuwa_calc RunLite's DPS range (`hits` + `hitCrit`, scaled so the mean is `run.total`) — `/rotation` |
| `appHits.ts` | the app calculator's rotation attacks as hits: each attack's `totalDamage` / `critDamage` / `avgDamage` give its chance; its hits split the non-crit damage by `instanceDamageEntries`, `count` presses roll apart; skipped the way `aggregateRotationDamage` skips (switched-off attacks), so the hits sum to the rotation's `avgDamage` |
| `killOdds.ts` | a ToA floor's kill-time distribution off spread fight curves (below); `chanceBy(odds, seconds, pace)`, `killAtLevel`; the distribution is kept at 49 levels (`KILL_LEVELS`, 1 in 10,000 to 9,999 in 10,000) |
| `floorOdds.ts` | /endgame's words: `floorOdds(goals, odds, pace)` → chance to clear, each crest's chance, `sure` (> 99 % every crest), `hopeless` (< 1 % clear), the 10–90 % kill range; `plannedChance` (a plan stage's planned crests); `planLuck` (every planned crest together = the product over timed stages, crests on average = Σ every crest's chance) |
| `engine/rileyRun.ts` | `RunLite.hitCrit` (index-aligned with `hits`: [Crit Rate %, Crit DMG %] or null), `FightCurve.critHits` ([frame, member, damage, Crit Rate %, Crit DMG %] per hit, only when asked), `hitCritsOf(E, run)`, `fightCurve(…, spread)` with `CurveSpread` = null (untraced, as before) / `"trace"` / a curve to borrow from |
| `endgame/effects.ts` | `touchesCrit(spec)`, `floorCurve` / `floorCurves` (the worker walks `floorCurve` one profile per unit; the CLI and AI tools call `floorCurves`) |
| `endgame/toaRun.ts` | `FloorResult.odds` (q rounded to 0.05 s), `runner.curves(…, { spread: true })`, `CHECK_CONTENT = "odds1"` in `checkKey` (a check stored before this runs once more) |
| UI | `ToaFloorCard.vue` (a "Crit luck:" line under each team row, an "At your pace:" line where the player logged a clear), `ToaView.vue` (a one-line intro over the floors, a credits line), `ToaPlan.vue` (each seated timed stage's chance under its stars, the plan's crit-luck sentence), `RotationHeader.vue` (a DPS range under the DPS), `AccountCharacterDrawer.vue` (a range under Best DMG: `RotationScore.range` from `rankRoster`, `RosterCard.range`; `RANKING_CACHE_VERSION` 4, so a cached ranking from before re-scores once) |
| CLI / AI | `npm run cli -- toa --pretty` prints "Clear / ★ / ★★ / ★★★ (crit luck)" per team; the `toa_check` tool and Explain this floor carry the chances |

**Per-hit crit from Riley's engine.** An untraced run keeps no snapshot, and teamrun.ts drops each hit record's `res`
once the fight is over. A traced run's report lines still hold every snapshot: a plain cast is one hit (its own
`stats` → `critOf`, the same reading the rows' `critRate` / `critDmg` use: a dot or tune hit reads only its
Negative-Status-scoped crit), a split press logs each landed hit in `hitLog` ({ avg, crit, noCrit }, floored). Hits are
matched back by slot, member, frame and damage (a split press's hits by slot, member and damage). On the fixture team,
David's 3 saved teams and 24 sampled teams every hit matched, and the matched damage summed to the hits' to the point.
A logged hit's own crit comes from its three figures when it is ≥ 1,000 non-crit and outside the floors' blur of the
row's crit; inside the blur it is the row's (exact, and the same whatever the hit's size).

**Spread curves for the ToA check.** A traced run costs ~5× an untraced one (15–40 ms against 3–7 ms). Crit can only
move with a floor that buffs Crit Rate or Crit DMG (S41: Hazard 1 and 2), so for each team the first profile that
leaves crit alone is traced and the others like it **borrow** its crits hit for hit (frames and members checked; a run
whose hits moved is traced instead); a crit floor is traced on its own. On David's export, curves for 30 teams × 6
profiles took 2.1 s untraced, 7.8 s with spread, 13.9 s tracing every profile (a loaded box), and the borrowed and the
all-traced odds differed by 0.0000 on every floor and crest. Under a DMG-taken ramp a trace's *own* logged crit figures
are the blurred ones (the log reads the ramp at another frame than the hit; 6 hits of 600 on t404), which is one more
reason the ramp floors borrow.

**The kill-time distribution.** The damage dealt by second t only grows, so *the kill lands by t* ⇔ *D(t) − D(start) ≥
HP*: the kill time's distribution is read off D(t)'s. D(t)'s mean is the existing curve (so a floor whose HP is the
average damage by t is down by t about half the time when the hits are many), its variance and third moment add up hit
by hit. Past Riley's ~100 s run the mean follows killTime.ts's extrapolation and the variance grows at the last loop's
own rate (times the ramp squared). Three methods, chosen per floor and team:
- **normal** with Edgeworth's first skew term, where the hits up to the average kill are ≥ 25 effective hits and |skew|
  ≤ 0.3;
- **mixture** (one HP segment): the fewest of the biggest gambles (by variance, at most 10 = 1,024 outcomes, among the
  hits up to where the average deals 125 % of the HP) are played out exactly and the rest stays a bell curve, until the
  rest passes that bar. This is the usual case on real teams: on the fixture team the spread is a few Lynae hits at
  87 % Crit Rate (effective hits 1.3–5), and a floor whose HP is the average damage by t is down by t in ~70 % of runs —
  the plain bell curve said ~60 %, a seeded Monte Carlo agrees with the mixture to 1–2 points;
- **monteCarlo** (several HP segments that aren't bell-shaped): 2,000 seeded runs (seed = row key + floor), every hit
  rolling its crit, segments in order, the next segment counting hits after the frame the last one fell; a run still
  fighting past Riley's run draws the rest of its kill from the same extrapolated spread the normal reads (its CDF
  inverted on a 0.1 s grid). Replaying the last loop's hits there instead (the first build) put every kill on the
  loop's next big hit: on the synthetic account's t404 two-segment floors past 100 s the kill landed 7–9 s after the
  verdict's average kill, so a floor shown as cleared on average read "< 1 %" at the average time + 3 s (verify round 1).
A segment chain under the normal method keeps segment k−1's kill-time distribution on a 0.1 s grid and fights segment k
from each start on its own curve: the hits after a kill are other hits, so their crits are independent of the ones
before. Cost on David's 180 floor-team pairs: ~1.5 s in all, on the main thread between the worker's answers.

**At your pace.** The Calibrate tab's pace scales time (your clear ÷ the sim's), so P(kill × pace ≤ t) = P(kill ≤
t / pace) off the same distribution: the floor card's "At your pace:" line and the plan with "plan at my pace" read it
that way. On David's account every floor reads > 99 % for all three crests at the sim's speed, all 180 floor-team pairs
(the headline teams kill at 15–38 s, the slowest of the 30 candidates at 124 s, against crest lines at 120 s and later;
Hazard 3 and 4, where the slow kills sit, keep ★★★ open to 2:30); the chances bite at a real pace (a clear logged at
×5.6 put Hazard 1's three crests at 88 %).

Rules:
- **Mean = the engine's figure.** Every range keeps the existing average to float precision (tests on the RunLite
  fixture, on the Cartethyia fixture's rotations, on synthetic hits). A line is shown only where P90 − P10 ≥ 0.5 % of the
  mean.
- **Plain words.** "Crit luck:" leads every line; chances are "N %" of runs ("< 1 %", "> 99 %" at the ends), ranges "8
  runs in 10 land between …", the engine and unit named (DPS in wuwa_calc on /rotation, Best DMG in this app's calculator
  in the drawer).
- **Not modelled:** anything but crits — enemy actions, dodges, invulnerable phases, a player's timing, a missed swap.
  Every hit is assumed to roll its crit on its own; the Vigor plan stays average-based and only reports its chances.
  The pages say so in the line itself ("crits only, not enemy actions or your timing"), not only in a hover title a
  phone never shows.
- **A hit is the engine's own.** wuwa_calc's is a bullet (wuwalab's `hits`: any press with more than one bullet splits,
  so each lands as its own `state.hits` row); the app's is one entry of the talent string. A kit that folds repeated
  in-game hits into one bullet rolls them as one, so that hit's spread reads a little wide.
- **P10 can sit above the average.** A total ruled by one high-chance hit is left-skewed: Mornye's best rotation on
  David's export is one 92.5 % hit (effective hits 1.05), only 7.5 % of runs land under the average, so "8 runs in 10"
  starts above it. Likewise the median of a lumpy total is not the mean. Both are right, not a rounding slip.
- **Never a finish past the clock.** At a slow pace the sim's 90th percentile can land past 5:00: `floorOdds` then gives
  no range rather than "8 runs in 10 finish in 5:01–5:11" beside "clears in 6 % of runs".
- **The plan's stars can't be measured once.** Figtree has no ★, so a star is as wide as the device's fallback font: 0.6 em
  to a full 1 em. A plan row has to leave the kill time room at the full 1 em (0.7 rem stars on phones), and
  `critLuck.cy.ts` holds the row to that width, so the check doesn't depend on the fonts of the machine running it.

Gates: `spread.test.ts` (one- and two-hit analytic cases, exact vs Monte Carlo, normal vs Monte Carlo, seeds, scaling,
method choice), `killOdds.test.ts` (a zero margin ~50 % on many hits, monotone CDF, no crit = the average kill, normal vs
Monte Carlo, two segments, past the run with and without a ramp, out of reach, a few huge hits by mixture = Monte Carlo,
pace), `floorOdds.test.ts`, `runRange.test.ts`, `appHits.test.ts` (the Cartethyia fixture's rotations: hits sum to the
calculator's average; the roster ranking's best range), `rileyRun.test.ts` (`hitCrit` per member matches the rows),
`profile.test.ts` (traced = untraced curve + crits; borrowed crits = a profile's own; a Crit DMG floor traced on its
own; mixture vs Monte Carlo on the real engine; the whole check carries odds); `cypress/e2e/critLuck.cy.ts` (every timed
floor's line, the stored distribution and its key, at your pace, the plan's chances and each kill time at the widest star,
/rotation's range and what it leaves out, all inside 412 px at 130 %) and `phoneLayout.cy.ts` (the line inside 360 and 412
px).

## One team, one number — the rules every figure follows (track "fix-numbers", 2026-11-02)

The 2026-11-02 audits found one team printed four ways across pages (Aemeath · Mornye + Lynae: 9.46M per rotation and
378K DPS on /account, 367,567 DPS on /energy, 8,188,277 DPR on /rankings, 315,591 DPS in the Sync report) and three
names for it. The rule set is now code, `display/numberBasis.ts`, and one test runs the same fixture team through each
page's view model (`display/numberBasis.test.ts`):

1. **Two engines, never mixed in one figure.** This app's engine (calculator, /account, /my-rankings, Teams, share cards,
   Build my team's scores) plays a saved action list on your builds. wuwa_calc (/energy, /rotation, /endgame, /rankings,
   Sync my teams) plays its own frame-timed loop. They differ by design: every figure says whose it is.
2. **Units.** This app: average damage per rotation; DPS only where the rotation has a duration (average ÷ duration).
   wuwa_calc: DPS; /rankings' DPR is one rotation's damage averaged over his four (the heading now reads "Avg damage /
   rotation", each figure's seconds "25.0s loop").
3. **Average, never non-crit,** unless labelled. The Teams editor's share bar summed non-crit damage beside a "DPS
   (avg)" header and disagreed with the Summary pie (77/21/2 % vs 84/14/1 %); it now splits average damage — a one-word
   edit in Ryan's `TeamRotationDamageBar.vue` (`normalDamage` → `avgDamage`), kept because plus already put the header
   beside it on the average basis, and no plus-side hook can reach the bar's sum.
4. **Substats.** This app runs the echoes each character wears. wuwa_calc runs a spread that is named beside every
   figure: your echoes (/energy, /rotation, /endgame, Build my team; ChemX32 for a character with none) or the /rankings
   bar's Substats choice (ChemX32 by default) — the Sync report, its confirm and the description each import writes now
   name it ("315,591 team DPS on ChemX32 substats"), and the report says why /energy differs. On the My account tier the
   bar has a line saying what the rows run on (`rankingsMineNote`; on a phone, whose bar stays two rows and whose card
   list already names the spread, the short form sits in ⋯ under the Substats pick), and /account's "This team in
   wuwa_calc" opens the row on My builds (`sb=m`), the spread the hero's sibling pages use.
5. **Enemy.** Level 100 at 20 % resistance for /my-rankings, /account, share cards and wuwa_calc; the Teams page and the
   calculator use each team's or character's own enemy settings.
6. **Energy Regen "have"** is the Energy check's everywhere a need is compared with it: the build card's ER plus a kit's
   always-on ER the app keeps as a switch (`KIT_CONSTANT_ER`, Mornye +10 %). Build my team read the bare build card, so
   Mornye showed 277 % there and 287 % on /energy and in `cli er`, and her floor was held 10 points stricter.
   `buildTeam.ts` `menuErPercent` now is `menuEnergyRegen`, `prepareMemberJob` folds the constant into `erOffset` /
   `currentMenuEr` (so `menuErOf` and `erMinStat` move with it), and both cards add "(incl. +10 % inherent)" with a
   tooltip (`kitErNote`). Build history and the share cards keep the build card's 277 %. Nothing says which figure the
   game's own screen shows: no in-game capture is on record, and Riley's `menuStats()`, which he documents as what the
   game's character screen shows, counts the inherent. One look at Mornye in game settles it. So no user-facing line
   (/energy, Build history's Stats heading, `cli er`, the assistant's notes) calls either figure the character screen's.
7. **One name per team:** `teamLabel(keys, main)` and `teamTitle(storedName)` (`display/teamName.ts`) both give
   "Aemeath · Mornye + Lynae"; `teamTierLine` is the second line ("main DPS S6R5 · supports S1R1 / S6R1"). The share
   sheet, the team card (and its PNG), the palette's Saved-teams rows and team commands, the Explain question, the
   Energy page titles, the /share and /rotation pickers and Build my team's saved line use them; the stored name stays
   in the data, tooltips and search keywords. A phone clamps those lines, so the tier is what must survive: the palette's
   team commands put it before what the command does, and /rotation's tile wraps it to two lines. The import and Sync
   my teams now *write* `wuwaCalcTeamName`: "Aemeath · Mornye + Lynae · S6R5 DPS · S1R1/S6R1 team (wuwa_calc)", the
   label first and the engine last, so Ryan's Teams page (which prints stored names) no longer shows "wuwa_calc Aemea…"
   in every slot. `parsePresetName` reads the old and the new form alike (`kind: "team"` for a bare-name head);
   `isGeneratedTeamName` knows both, so Sync my teams renames an old-form team on its next run, behind its confirm and
   Undo. `phone.css` § 32 gives the Teams cards and leaderboard tiles § 8's two-line clamp from 768 px up.

Other fixes in the same pass:
- **Re-roll advisor (D8):** the line chips follow the plan the card headlines (`rerollPick.ts` `planChips`): the plan's
  re-rolled lines read "Re-roll #1, #2" (by rank), its locks "Lock", and with no plan worth Transducers every line reads
  "Keep". The plan names its lines ("Re-roll Heavy 8.6% and ATK% 10.9%; lock the other 3", `planLinesText`). Before,
  the chips marked lines worth less than a fresh roll, so "Lock 3, re-roll 2" sat over four Lock chips. The calculator's
  engine panel names every line the plan re-rolls; the assistant's `echo_lab` tool reads the same chips.
- **Member loops without a rotation time (core M5):** a member loop imported before 2026-10-26 has no `duration`, so with
  the frame-data lab on the calculator divided Aemeath's 8.70M by her own 12 s (723K "DPS", twice the team's).
  `rankings/rotationDurations.ts` `planRotationDurations` gives such a loop (description "Steady-state loop from the Team
  Rankings page", no duration) the seconds of the synced wuwa_calc team with the same three characters *and* the same
  tier in both names; a loop with no such team, or two teams that disagree, is left alone and listed. Sync my teams
  runs it after the sync (the report lists the times; Undo takes back each one still at the filled value, stored under
  `wtplus:rankings:sync:durations:v1` beside the team undo; a sync that rewrote no team but filled a time keeps an Undo
  with no team in it, as its confirm promises), `cli sync-teams` writes it into the synced export, and
  `cli state --pretty` lists every loop with no rotation time. On David's 09-16 export: 9 loops filled (25 s / 26.62 s),
  Lupa's left alone (no saved Aemeath · Lupa + Lynae team). It reads the equipped build's rotations only: a loop saved
  on a build that is not equipped is neither filled nor listed (none on that export).
- **Share sheet over a wuwa_calc page (L14):** opened from /rotation, /energy, /endgame or /rankings, the sheet says the
  card's number is this app's engine on the team's saved rotation, not the page's wuwa_calc figure.
- **Why the two engines differ, on a phone:** `WHY_ENGINES_DIFFER` is the disclosure under the /account hero's wuwa_calc
  links ("Why does wuwa_calc read differently?": a hover title does not exist on a phone) and a line in /energy's "How to
  read these numbers". /rankings' "25.0s loop" is the last of his four rotations, while his DPS divides by the time all
  four took, so 9.54M ÷ 25 s reads above the 367,566 DPS beside it; the heading's tooltip says so.

Gates: `display/numberBasis.test.ts` (ER on one basis for /energy, Build my team's "you have", its floor and its
result; one damage per rotation and one DPS from /my-rankings, the Teams page and the share card; the share bar equal
to the Summary pie on Average; one team name from keys, old and new stored names, the palette and Explain; the spread
labels), `rankings/rotationDurations.test.ts`, `echoLab/rerollPick.test.ts`, the new-form cases in
`presets/presetName.test.ts`, and `cypress/e2e/oneTeamOneNumber.cy.ts`.

Left for later (in the track report): the optimizer's top-5 list repeating a 90-character rotation name (Ryan's
optimizer UI), the "Teams you can field" vs "Saved teams you can field" label pair (/account vs /my-rankings), and a
"Your build (no buffs)" caption on share cards.

## Saved results — the heavy pages open at once in a new tab, `src/sim/persist/` (track "result-cache", 2026-11-02)

The roster ranking (behind /my-rankings, /account and /weapons), the /account investment plan, the Echo Lab's pass,
benchmarks and Tuner plan, and /weapons' value run lived in module memory and sessionStorage only, so every new tab
scored them again for seconds (the 2026-11-02 desktop audit, D7: 4–10 s cold). Each of those caches already had a
fingerprint of everything its result reads. They now also keep each finished result in this browser's IndexedDB, and a
new tab, a reload after the tab was closed, or tomorrow's visit paints it at once with a quiet "saved 2 h ago".

| Piece | Role |
|---|---|
| `persist/resultStore.ts` | the store seam. `ResultStore` = `get` (both halves of one record) / `allMeta` / `put` (one transaction) / `putMeta` (the LRU touch: only a record that is still there, so a touch landing after an eviction or a Clear never leaves a meta-only record) / `remove` / `clear`. `idbResultStore(indexedDB)`: the plain indexedDB API behind a tiny promise wrapper, database `wtplus-results` v1 with two object stores, `meta` (key, cache, schema, build, savedAt, usedAt, bytes: what the LRU and Settings read) and `data` (the result as JSON text), so the LRU's "used just now" touch rewrites a few bytes, not megabytes. One connection, dropped on `close` and on `versionchange` (Clear in another tab, a Cypress delete), reopened on the next call. `memoryResultStore()`: a Map with the same contract, for the tests |
| `persist/savedResults.ts` | the layer. `read(cache, schema, fingerprint, isValid)` → `{ value, savedAt }` or null; `write(cache, schema, fingerprint, value)`; `usage()`; `clear()`; `savedSlot(cache, schema, isValid)` binds one page cache. Key `${cache}\|${fingerprint}`: one record per cache and data state, so the two option states of /my-rankings and an undone edit each keep theirs. `appBuildId()` = package version + `WUWA_CALC_COMMIT` + the deployed commit (`VITE_VERCEL_GIT_COMMIT_SHA`, the one Vite inlines for `share/buildCodec.ts appStamp`; "dev" elsewhere) |
| `persist/useSavedNote.ts` | "saved 2 h ago" + the tooltip ("Saved in this browser on …. Shown without scoring again because nothing it reads has changed since; Recompute scores it fresh.", naming Re-run on Echo Lab, whose button says that), ticking once a minute |
| `persist/SavedResultsCard.vue` + one import and one line in Ryan's `pages/SettingsView.vue` | **Settings › Saved results** (under Preferences in v3, under the tabs in classic): a one-line "what this is", the count and size per page, **Clear saved results**. "This browser isn't keeping results" in a private window. Characters, echoes and teams are never touched |
| `myRankings/rankingCache.ts` | `savedRankings` (cache `ranking`, schema `RANKING_CACHE_VERSION`); `writeCachedRanking` also saves (in the background) unless `persist` is false; `readSavedRanking(fp)` reads it back and makes it this tab's cached ranking too. Used by `MyRankingsView.vue`, `account/useAccountData.ts`, `weaponValue/useWeaponValueData.ts`: memory → sessionStorage → **saved** → score |
| `account/investCache.ts` + `useAccountData.ts` `runPlan` | `savedPlans` (cache `investPlan`) files the plan under the **ranking fingerprint alone**, with its full key (ranking fingerprint + the ER needs key, as the tab cache uses) inside. The ER needs wait on the energy check (`energy.ready`, up to 20 s, a few seconds on a second visit), so /account paints the saved plan as soon as the ranking is there and compares the full key once the needs arrive: equal (the same data and build give the same needs) → kept; different (a measurement failed this time, say) → planned again exactly as before. `writeCachedPlan(key, plan, storage, savedUnder)` saves only when given the ranking fingerprint. A cancelled plan is never saved, and one that reads as cancelled is rejected |
| `echoLab/useEchoLab.ts` | `savedLab` (cache `echoLab`): the pass, benchmarks and Tuner plan of the tab's `StoredCache` record, rewritten after each job that changes one of them (`writeSaved`). The tab copy also carries the inventory's roll chips and Farm next since those tracks; the saved copy leaves them out, and a write that has none of the three (roll chips rated on /inventory, a Farm next list) never replaces a saved pass. A copy just read back counts as written, so roll chips rated in a new tab neither rewrite it nor make a two-day-old pass read "saved just now". `restoreSaved(fingerprint)` runs once per fingerprint per page load and fills in only what this tab lacks; the pass, the benchmark and the Tuner plan jobs all await it before deciding to run, so landing on `?tab=benchmark` in a new tab starts no job. The benchmarks are scored with the energy check's ER needs as floors, and a lookup that times out (20 s) or fails falls back to none, so the record also holds `benchErKey` (`erNeedsKey` of the needs they were scored on). A restored copy paints at once, and the two places that show the figures, the Benchmark tab (`runBenchmarks`) and the re-roll tab (`checkBenchmarks`, the scores beside its characters), compare it with this visit's key once the needs arrive: different (or a copy saved before the key existed) → dropped, and the Benchmark tab scores them again, the /account pattern (critic fix, 2026-11-04). Nothing else asks: the lookup starts the energy check, and /inventory restores this record for its verdicts alone. A drop leaves the saved copy as it was, so a roll-chip write still doesn't re-save a two-day-old pass as "just now" |
| `weaponValue/valueCache.ts` | `createValueCache(…, saved?)`: with a cache name, `write` also saves and `readSaved(key)` reads back. `/weapons`' value run (`weaponValue`) and the selector's resonator pools (`weaponSelector`) |
| `cypress/support/plusCommands.ts` | a global `beforeEach` deletes `wtplus-results`: Cypress's test isolation clears cookies, localStorage and sessionStorage but not IndexedDB, and a spec would otherwise open on a result an earlier test scored |

**When a saved result is shown.** Only when the cache's fingerprint (the same one the tab cache used: a hash over every
character, echo and team the result reads, plus its options), the cache's own schema version and the app build all
match. Anything else is a miss, and the record is dropped when it is read: another build or schema, a torn record (meta
without data or the reverse), unparseable JSON, or a value the cache's validator rejects. Writes sweep every other
build's records. Past `SAVED_RESULTS_CAP` (20 MB of JSON, counted in characters) the least recently used go, never the
one just written; a result bigger than the whole cap is not saved. Over the browser's own quota the layer frees half of
what it keeps and tries once more.

**The build id includes the deployed commit**, not only the package version and the wuwa_calc commit the brief named:
the package version is Ryan's `0.0.1` and never moves, and a Ryan sync can change the calculator's damage math with
neither moving. So every deploy is a miss, and the first visit after it scores again (once). In `vite dev` and local
builds the commit reads "dev": after a code change that moves a number, bump that cache's version (as before) or press
Clear in Settings.

**Tab copies answer to the same rules** (hunt fix, 2026-11-05). The first read on every page is the tab copy, and a phone
checks a deploy with a plain reload, so a tab copy with no build in it kept the old build's figures beside the new
build's (Echo Lab's old benchmark 7.75M beside Set lab's new 7.59M). `tabCopyStamp()` = `appBuildId()` + when Clear was
last pressed in any tab (`wtplus:savedResults:clearedAt` in localStorage). Every tab copy is filed under it, in
sessionStorage and in module memory (the ranking, plan and echo-check keys, `valueCache`'s `full`, Echo Lab's `stamp`), so
another build's copy is a miss and so is one from before a Clear in another tab. The stamp is read fresh on each read, and
`sharedRanking` compares it at the end of a run, so a run that outlived a Clear keeps nothing.

**Falls back silently.** No `indexedDB` (some private windows), a getter that throws, an open that fails, a quota error
or a read slower than `READ_TIMEOUT_MS` (2.5 s): reads miss, writes report false, nothing throws, and the page scores
exactly as before. The tab cache (memory + sessionStorage) is unchanged and still answers first.

**Clear saved results** empties the database and this tab's copies: it removes the six sessionStorage keys itself
(`TAB_COPY_KEYS`, the echo check included: Settings usually never loaded the cache modules; a unit test checks the list
against each module's key), calls every loaded cache's `onSavedResultsCleared` hook (module memory, Echo Lab's in-flight
jobs) and moves the tab-copy stamp, which ends another tab's copies and a ranking run still going. A plan or value run in
another tab that ends after the Clear still saves; those two runs stop when their own page closes, so it takes a second
tab open on them.

**Measured** (production build under `vite preview`, 1440 px, David's export seeded, a fresh Chromium profile per page:
visit once until the page is done, close the tab, open a new one and time it; ms after navigation start until the
page's "done" marker; the box was shared with other runs at load ≈ 55–65, so absolute numbers are slow, the ratio is
the point; script `wto-wt/b3/shots/result-cache/measure.mjs`):

| Page, second visit in a new tab | before | after | what "done" is |
|---|---|---|---|
| `/my-rankings` | 17.7 s (4.0 s on a quieter box) | **1.3 s** | status "Live" with rows |
| `/account` | 23.0 s (11.1 s) | **1.4 s** | the investment list filled, no progress bar |
| `/echo-lab` | 4.1 s (3.6 s) | **1.0 s** | the pass's KPIs and engine-runs line |
| `/weapons` | 20.7 s | **0.8 s** | the "Scored …" foot line |
| `/endgame` | 1.0 s (0.85 s) | 0.5 s | unchanged code: its check was already in localStorage |

Saved sizes on that account: ranking 134 KB, plan 42 KB, Echo Lab 286 KB (pass + benchmarks), weapon value 89 KB:
about 0.55 MB per data state, so the 20 MB cap holds some thirty states.

Left as they were:
- **`/endgame`** keeps its check in localStorage (`wtplus:endgame:check`, keyed by engine commit, account, builds and
  season data) since batch 2, so its second visit was already fast.
- **`/energy`** keeps its measurements in localStorage (`wtplus:energy:v1`, per composition, keyed by engine commit
  and account) in a long-lived singleton; Clear does not reach it.
- Re-roll advice and "How good is this roll" stay per page load (quick, asked one echo at a time).

**Only what fully scored is kept.** A saved result repeats in every new tab until the data, the build or a Recompute
changes it, and a tab copy on every reload, so a transient failure must not get into either. Module memory keeps showing
what it scored for this page load, the page says so ("Partial · this visit only" and `PARTIAL_RANKING_TEXT`), and a reload
or a new tab scores again. The real case is a phone losing its signal mid-run: `perf/chunkReload.ts` stands aside when offline,
Ryan's `getCharByName` swallows the failed import, and `rankRoster` reads it as "not a character this app knows", so a
character drops out with no error. Ryan's `getWeaponByName` swallows it too, and `buildCharacterContext` then scores the
build with no weapon at all: lower numbers, no error, nothing in the result to tell. Measured on a production build
before these guards: going offline mid-run saved a ranking of 1 character and 0 teams, and every new tab repeated it as
"Live · saved just now · data unchanged".
- `watchLostChunks` in `savedResults.ts`: Vite's `vite:preloadError` on window is the one sign of a lost chunk, so a page
  load that sees it writes nothing from then on. One check covers every main-thread cache, kits and weapons alike.
  `vite dev` has no such event (no preload helper), so the checks below still matter there. The flag lasts one page load,
  so `sharedRanking` also marks the ranking `incomplete` (`lostChunk()`): a weapon loss sets nothing else, and a tab copy
  of it used to come back healthy after the reload and let the plan and weapon values built on it into the saved results.
- `rankRoster` sets `incomplete` when a character the roster offers (`isRosterCharacter`) lost its kit, a rotation list
  failed, or a runnable team threw. An id the app really lacks fails on every run and does not count, nor does a saved
  team with no actions. A whole ranking's JSON has no such key, so `npm run cli -- snapshot` is unchanged.
- `writeCachedRanking` keeps an `incomplete` ranking in memory only; `planSavedUnder` keeps a plan on such a ranking, with
  errors of its own or finished after a lost chunk out of the saved results, and `runPlan` passes a null storage for it;
  `/weapons`' value run and the selector pass `persist` false to `valueCache.write` on the same test, which keeps a value to
  this page load.
- `rankingResultKey`: a plan, a weapon value, the selector or the echo check built on an `incomplete` ranking is filed
  under the fingerprint + `partial:<computedAt>`, so Recompute or a reload never reads it beside the whole ranking of the
  same data. `useBuildAccount` does not reuse such a ranking's team damage.
- Echo Lab's `savedCopyOf` drops a pass that skipped a roster character as `NOT_IN_APP` (the worker's kit failure;
  "needs five echoes" and the like are real and repeat on every run, so they are kept), and leaves benchmarks out when
  their ER needs were not whole (`erNeedsSettled`: the energy check timed out at 20 s or a team failed, so a floor can
  be missing and the numbers read too high; a team it answers "not measured", such as a custom team wuwa_calc has no
  loop for, is an answer that repeats on every visit, and does not count). The ER needs are not in Echo Lab's fingerprint, so two guards answer for
  them: this one at the write, and `benchErKey` at the read (the "Closed gap" note below), which also catches a copy
  saved before this guard. /account confirms its ER key on read the same way. `writeCache` runs the tab copy through the
  same `savedCopyOf`, so what did not fully score stays in module state.
- A short lookup is not kept (`lookupErNeeds`): the next job asks again, and the energy check retries a team that failed.
  Benchmarks on short needs are asked about again each time the tab opens and read the real floors once there are some.
  Set lab and re-roll answers on short needs (`askedShort`) run again the next time they are asked for. Until then the
  page says the needs are missing (`data-test-echo-lab-floors-missing`). A check that keeps timing out costs its 20 s on
  each job.
- A deterministic engine error on one account therefore means that page never saves for it: it scores on every visit,
  as it did before this feature. On David's export nothing trips it (24 characters, 96 teams, 72 plan items, 24 weapon
  rows, 0 errors; Echo Lab's one skip is "needs five echoes").
- Echo Lab's Re-run asks for a `fresh` run: the worker drops that job's result and the session, so the button scores and
  the line reads a time, not "cached". The first run of a job on a page still answers from the cache.
- Writing the record merges with it (`writeSaved`): a tab holds less than the record when another tab added to it, so what
  this tab lacks stays, and a tab copy counts as already saved (`hydrateFrom`), so roll chips rated after a reload write
  nothing.
- Left open: Echo Lab's worker has no `vite:preloadError`, so a weapon chunk alone failing there is not seen. It needs a
  blip that spares the next kit, and the ranking usually fetched those chunks first.

**The fingerprints leave out the optimizer panel** (`scoredCharacters`, `echoLab/fingerprint.ts`). `mainEchoes`, `echoSets`,
`minStats`, `optimizationTarget`, `damageType`, `ignoreOtherResonantorEchoes` and `loadoutFormat` say what to search for next,
nothing scored reads them, and Set lab's "Filter and open" writes one, which used to throw away every saved result.
`optimizer.echoSetPassives` and `.mainEchoBuffs` stay in: `headlessOptimizer` reads them for Build my team and the echo check.
A team's `enemyConfig` stays in too: the ranking overrides it, but `buildTeam.ts` reads it for the echo check, whose key is
built on this fingerprint.

**Another tab's edit** (`storage/crossTabSync.ts`). A tab takes what another tab stores, and `onAccountAdopted` then
refreshes /my-rankings, /account, /weapons and /echo-lab, once the writes settle and only while the tab is visible.

Closed gap (verify1, fixed 2026-11-04): Echo Lab's benchmarks are scored against the energy check's ER needs
(`lookupErNeeds`), which the Echo Lab fingerprint does not carry; the tab cache had the same gap. If the energy check
timed out (20 s) or failed on the visit that scored them, the saved benchmarks kept floors that were too low until the
data, the build or Benchmark's re-run changed them. The record now carries `benchErKey`, and a copy on other needs is
dropped where the figures are shown (the `echoLab/useEchoLab.ts` row above).

Gates: `persist/savedResults.test.ts` (Map store: round trip, keys, `savedSlot`; another build, a new wuwa_calc commit
and a bumped schema are misses and are dropped; other builds swept on write; the build id's parts; corrupt records
dropped: unparseable JSON, data without meta and meta without data, a shape the cache rejects, `null`, a record naming
another cache; the LRU (a read counts as use, as many evicted as it takes, never the newest, too big refused), the
browser quota (frees half, retries once), usage per cache for this build only; no store, a throwing getter, a store
that rejects everything, a store that never answers (timeout), a value with a cycle; Clear's hooks and its key list; a
read's late touch after the record went). `myRankings/rankRosterIncomplete.test.ts`, `rankingCache.test.ts`,
`account/investPlan.test.ts`, `weaponValue.test.ts`, `energy/erNeedsSettled.test.ts`: what did not fully score stays out,
and an id the app lacks or a team with no actions does not count as a failure. `persist/savedResultsLru.test.ts`: the LRU against a plain reference model
on eight seeded random sequences of writes, overwrites, too-big results and reads. `weaponValue.test.ts`: a value cache
forgets its tab copy on Clear until it is disposed (the selector makes one per mount and disposes it on unmount).
`persist/tabCopies.test.ts`: every tab copy against a deploy, a Clear in another tab, a run that outlives a Clear, what did
not fully score, and a page load that lost a chunk. `echoLab/useEchoLabSaved.test.ts`: a short lookup asked again, a tab
reloaded onto its copy, a pressed Re-run. `myRankings/MyRankingsViewRun.test.ts`: the switch moved back during a run, the
partial note. `weaponValue/selectorPersist.test.ts`: the selector's rows on a ranking with holes. `storage/storage.test.ts`:
a scored page follows another tab's edit.
`cypress/e2e/savedResults.cy.ts`: /my-rankings, /account and /echo-lab (pass + benchmarks) each scored once, then a new
tab (sessionStorage cleared + reload) paints the saved result with the marker `data-saved-result` and the page never
passes through "scoring" (a MutationObserver installed before load records every status), Recompute drops the note;
roll chips rated on /inventory in a new tab leave Echo Lab's saved record as it was (same `savedAt`, no ratings in it)
and the next /echo-lab still paints it; a kit lost to a network failure keeps the ranking and the Echo Lab pass out of
the saved results and the next tab scores the whole roster; benchmarks scored while the energy check failed are left
out of the saved copy; Settings › Clear empties the database and the next visit scores; without IndexedDB the page
scores as before and Settings says nothing is kept.

## Contrast, focus and keyboard — `src/sim/a11y/` (track "fix-a11y-themes", 2026-11-02)

The 2026-11-02 audits (`wto-wt/b3/reports/audit-a11y-themes.md` and the a11y items of the core, desktop and
new-screens audits) found one keyboard trap, closed dialogs in the Tab order on every page, muted text under WCAG AA in
the default dark theme (61 % of visible plus text), status colours at 1.3–3 : 1 on light themes, an Ask panel and a
play-along overlay that neither took focus nor gave it back, and 22–37 px phone targets on the most-used pages. This
pass fixes them at the source: theme tokens, one build step, the shell, and phone.css.

| Piece | What it does |
|---|---|
| `a11y/a11y.css` § 1 (imported from `main.ts` after `phone.css`) | per-theme tokens for every `THEME_OPTIONS` theme: `--wt-muted` (the lowest alpha muted base-content text may have: 0.8 dark, 0.69 light, 0.75 nord, 0.52 synthwave…), `--wt-muted-tint` (a higher floor inside tinted cards, chips and pills: the /account hero, character cards, `.wt-chip`, `.cc-pill`, `.en-chip`…), `--wt-edge` (form-field borders at 3 : 1), `--wt-text-p/s/a/in/su/wa/er` (a status colour used as text: the theme's own colour with its oklch lightness moved by `--wt-l-X` where it read under 4.5 : 1, so warning stays amber), `--wt-focus` and `--wt-gold` (the maxed "S6 R5" gold, darker on light themes). Declared on `:root, [data-theme]`, so a box in its own theme (the share sheet's Light / Dark card, TeamCard / PostCard) resolves its own colours rather than the page's |
| `a11y/vitePlugin.ts` (`vite.config.ts`, one plugin) | rewrites plus CSS as it loads, in `src/sim` files only: `color: oklch(var(--bc) / a)` → `max(a, var(--wt-muted))`, the same for `--…ink…` / `--dim` / `--faint` custom properties, `opacity: a` (not in `@keyframes`, not under a `:disabled` rule) → `max(a, var(--wt-muted))`, `color: oklch(var(--su))` → `var(--wt-text-su, …)`, and a primary `outline` → `--wt-focus`. About 350 declarations without touching a line, and the next page written the plain way gets the same. Alphas and opacities from 0.25 up to 0.9 only; borders, fills and backgrounds keep their colours |
| `a11y.css` § 2, the plus scope | on a plus page (`html[data-wt-plus]`, set by PlusShell for `PLUS_PAGES` and the 404) in the shell's own surfaces (Ask panel, AI settings, palette, Tools+ menu, share sheet, welcome card) and in WaveScan's "Add only new echoes" card, which sits on Ryan's Settings page (`[data-test-wavescan-new-only]`): Tailwind's `opacity-25…75` and `text-base-content/30…75` get the same floor (`:where()` keeps their weight, so `hover:opacity-100` still wins); `text-primary` / `link-primary` / `text-success`… and the outlined primary and secondary badges (the "Tools+" badge beside a title, WaveScan's "Phantom skin") use `--wt-text-*`; a plain `.link` (style.css's `#646cff`, 3.9 : 1 on dark) takes the primary; a line dimmed with `opacity-50/60/70` that holds a link is dimmed by its colour instead, so the link keeps full strength (the credit lines); `text-[9/10/11px]` become the same size in rem so the phone's text size applies; form fields get `--wt-edge` borders. Ryan's pages keep his look |
| `a11y.css` § 3, everywhere | closed `<dialog class="modal">` is `visibility: hidden` (DaisyUI's `display: grid` kept them laid out at opacity 0: the image lightbox's and ConfirmDialog's "close" buttons were Tab stops on every page, and screen readers listed every closed dialog); a focus ring on dropdown and menu items (the rail's theme and More menus showed focus only as a faint fill); the skip link's look; `scroll-padding` so a focused control scrolls clear of the nav and the Ask button; `prefers-reduced-motion` stops the "Scoring" pulses, the refresh spins and the skeleton shimmer |
| `a11y/shellA11y.ts` + `PlusShell.vue` | `setPlusScope`, `markMain` (AppLayout's `.content` is `role="main"`, `#wt-main`; not on /rankings, where Riley's `<main>` is one; no standing `tabindex`, which would make a click on page text focus the box instead of `<body>` and stop Esc closing the Ask panel; the skip link adds one while it holds focus), `installSkipLink` ("Skip to content", first in `<body>`, to Riley's `<main>` or `.content`), `focusReturn` (the Ask panel gives focus back to what opened it, else the re-rendered Ask button; only when focus was left in the panel or on body), `scrollBehavior()` ("auto" under reduced motion; the eight JS smooth scrolls use it) |
| `rankings/tabEscape.ts` + `controller.ts` | Riley's filter bar walks Tab round `[#optionSearch, …bubbles]` with `preventDefault`, so with no filter set Tab never left the search box (WCAG 2.1.2). A window capture-phase listener, while /rankings is mounted, hides the press from his listeners at the ring's two ends (`stopImmediatePropagation`, no `preventDefault`): the browser moves focus on. His ring still works between bubbles and through the search hits. Vendor untouched |
| `ai/ui/AssistantPanel.vue`, `ai/useAssistant.ts` | the panel takes focus when it opens or an Explain button sends a question (the composer; the key field while there is no key); on a phone the sheet is `role="dialog" aria-modal="true"` and its heading takes focus (no keyboard popping up), unless focus is in the sheet already (Send keeps the composer and its keyboard). The composer is "Your question for Claude" (it shared "Ask Claude" with the button). `shellDom.anyModalOpen` ignores the panel's own sheet |
| `rotation/CuePlay.vue` | play-along takes focus (its box: Space / Enter play the next swap), `#wt-app` is `inert` while it is up (Tab stays in the overlay), focus returns to "Play along" on close; Enter / Space on a focused button inside it now press that button |
| `nav/PlusNavMenu.vue`, `shell/CommandPalette.vue` | the Tools+ menu is a list of links (its `role="menu"` promised arrow keys it never had); the menu's search row hands focus to the menu button before the palette opens, so closing the palette lands there, not on `<body>`; the palette has a "Cancel" button below `sm` (a phone has no Esc) and its listbox is named "Results" |
| `phone.css` § 33 | 40 px targets below 768 px on plus pages: every `btn-xs`, the small selects, tabs, /today's checklist boxes, switch, chips and links, /account's and /my-rankings' page strips, refresh buttons, the ER chips, Build history's delete, the Ask panel's model chip, `<summary>` disclosures; inline links grow a hit box around the text (padding with an equal negative margin). The play-along dots keep their size, 1.5 rem apart with a 2.5 rem tall hit box (13 at 2.5 rem wide don't fit) |
| small edits | the hard-coded golds and the ToA stars use the tokens; `/account` and `/my-rankings` segment counts drop a second dimming; `/account` cards are named by their own text plus "open details" (the `aria-label` hid damage, rank and grade); the Tools+ badges inside the Echo Lab / Echo plan h1s are `aria-hidden`; /rankings has a visually hidden "Team rankings" h1; /today's refresh svg is `aria-hidden`; `role="status"` on the scoring labels of /account, /my-rankings and Echo Lab; the /weapons R5 tick label is 11 px |
| `display/WorkStatus.vue` (2026-11-05, the critic's item 9) | a long compute said to a screen reader at its start and its end: a `sr-only` `role="status"` line that is on the page before its words arrive, the ticking count kept out of it, and 400 ms for `busy` to settle so a gap between two phases is not called the end. On /energy (the check and the scan), /rotation, /endgame, /weapons and /rankings' phone line. A page whose own `role="alert"` speaks for a failure passes `doneText: ""`. `WorkStatus.test.ts`; `workStatus.cy.ts` logs every change to a live region from the first paint and holds the start, the end and no count between |

The floor is for text. Where the dim itself is the information it must not apply: ToA's unearned crest stars are
`opacity-[.25]` / `opacity-[.3]`, because `opacity-25` floored to 0.8 in dark made 1 of 3 crests read as three stars.
Only the named `opacity-25…75` utilities are floored, so an arbitrary value is the way out. PlusShell reads the matched
route record's path, not `route.path`: the router also serves `/account/` and `/Account`.

Gates: `a11y/a11y.test.ts` measures every token against DaisyUI's own colours for all nine themes (muted text on
base-100/200/300 and a 5 % tint, the tinted floor on a 10 % tint, borders at 3 : 1, every status colour and the focus
ring on base-100/200/300 and on its own 15 % tint); `vitePlugin.test.ts`, `shellA11y.test.ts`, `rankings/tabEscape.test.ts`;
`cypress/e2e/a11yThemes.cy.ts` (real Tab out of the /rankings search box, closed dialogs hidden, the skip link and one
main landmark, muted labels and the Tools+ menu at ≥ 4.5 : 1 in dark, light, nord and pastel measured in the browser,
Ask and play-along focus in and back, the palette's phone Cancel, /today's 40 px targets at 412 px / 130 %).

Measured with the audit's own probe (`b3/audit/a11y-themes/a11y.mjs --contrast`) at 412 px / 130 %, David's export:
/today in dark 177 text nodes, 5 under AA (all Ryan's bottom-bar labels at 4.48); /account dark 32 of 317 (was 183 of
321); /echo-plan dark 33 of 758 (was 528); /my-rankings dark 16 of 457. Small targets: /today 27 → 0 (the probe still
lists the 40 × 40 steppers at its own < 40 cut-off), /echo-plan 11 → 0, /energy 10 → 0.

Left, with the reason:
- The /account hero's lead card tints its top-left corner with the element colour at 26 %: chips and links there read
  3.6–4.1 : 1 at the strongest point of the gradient (5+ elsewhere on the card). Lowering the tint is a design call.
- Text dimmed twice: closed 2026-11-05 on /account's chip counts, Echo plan's "N to lock" and legend chips, /weapons'
  name line (the row's dim is on the portrait now) and Echo Lab's filter counts, with the two colour-mixes behind nord's
  gain figures. All nine themes read 4.5 or more; `a11yThemes.cy.ts` holds them. Left: Echo Lab's "·" separators (2.9,
  decorative), its "weak" line (4.38 at worst: the dim is what it says), and Ryan's v3 bottom-bar labels at 4.48 (his CSS).
  `color: color-mix(…, black)` is still not rewritten by the build step: about 40 declarations, each measured against its
  own tint, so they were changed where they failed rather than all at once.
- Riley's own /rankings table styles (skittle CSS's `--dim`, `--faint` are floored; his hard-coded colours are not).
- The palette's per-theme rows (audit L10): track "loose-ends" built them this batch.
- Interim counts while /account scores ("Teams you can field" 7 → 15 → 30): the scoring label is a `role="status"` now,
  but the KPI isn't marked "so far" (a wording change in a page another track is reworking).
- 200 % zoom on /rankings (L12): the fixed account bar still leaves room for one card in a 450 px tall window.

## Desktop and tablet — 1024 to 1920 px and the 768 px tablet (2026-11-02 desktop audit, track "fix-desktop")

The batch-3 desktop audit (`wto-wt/b3/reports/audit-desktop.md`, items D1–D20) walked every plus page at 1440, 1920,
1024 and 768 px. Fourteen items came to this track. All fourteen were re-checked on plus-b3 (after Ryan #686) and still
reproduced, except where noted below. Two root causes ran through them. First, plus layouts switch on the **window's**
width, but Ryan's v3 shell takes 64 px for its rail from 1024 px and shows his phone header and bottom bar below 1024
(not 768: the audit's "the shell switches at 768" was only AppLayout's `display: block`). Second, a plus page wider
than the window grew Ryan's one-track `.contain` grid instead of shrinking.

| Piece | What it does |
|---|---|
| `echoLab/echoLab.css` + `EchoLabVerdicts.vue` (D1) | the verdict table or its cards is a **container query** on the tab (`.el-verdicts`, `container: el-verdicts / inline-size`), not a media query: table from 71.25 rem of page (the columns' minimum), two columns of cards from 36 rem, one below. At 1024–1279 px with the rail the page scrolled 225 px sideways and the Verdict column was off the screen; now it is two columns of cards there and the table from 1280. The markup's table-or-card `lg:` classes became `el-card-only` / `el-table-only` / `el-owner-name` / `el-owner-gain`, styled in the same queries. rem, so a bigger text size moves the switch too |
| `phone.css` § 34a (D1) | `#wt-app .contain > .content { min-width: 0 }`: a too-wide page no longer widens Ryan's shell (the bars and banners stay the window's width) |
| `phone.css` § 16 (D2) | from 769 px the calculator is a fixed-height column with its own scroller (`.calculations__screens`); Ask's 5 rem clearance under it made the page 80 px taller than the window, so at the end of the inner scroll the wheel moved the window. On that page `.content` keeps only Ryan's bottom-bar padding from 769 px; phones (the page scrolls there) keep the clearance |
| `phone.css` § 19 (D11) | the "avg damage" / "non-crit damage" / "crit damage" caption under the calculator's big number shows on every width (it was phone-only, so a desktop's 8,699,674 had no unit) |
| `weaponValue/WeaponValueBar.vue` + `WeaponValueView.vue` (D5) | at 768–899 px the bar gets a row of its own under the name, signature and figure (the name and signature columns took their 15 / 13 rem first and left the bar 60 px, so the R2–R5 ticks ran together); the chart head moves its axis to a row of its own the same way |
| `myRankings/MyRankingsCharacters.vue`, `MyRankingsTeams.vue`, `MyRankingsView.vue` (D6) | the column widths follow the page (`container: mr / inline-size` on `.my-rankings`): tighter below 73 rem, the weapon as its art alone below 57 rem from 768 px up (phones stay cards, `phone-tables.css`). At a tablet width the weapon header gets the room its word needs and the two figure headers wrap in their own columns ("WEAPON BEST ROTATION" and "AVG DMG / ROTATION ▼BEST UPGRADE" ran together); the S / R pills and the ER chip wrap in the name cell (the "ER short 4.4%" chip ran over the weapon); a team's name and ER chips go under its portraits when the cell is too narrow for both (they ran over the damage and its bar) |
| `phone.css` § 24 (D19) | the page H1 hides under the phone header (which already names the page, below 1024 px) on Today, Build history, Energy check, Share & import, the Rotation team list, Echo Lab and Echo plan too, as on the four pages before; /endgame keeps its H1 ("Hazard Zone clear check", not the header's "Tower of Adversity") and drops the "Endgame · Tower of Adversity" line over it. On a phone /today's lone clock icon goes with its H1 (its intro is already phone-hidden). Selected by each page's own hooks, no markup change |
| `account/AccountHero.vue` (D17) | the KPI tiles' captions take two lines before an ellipsis ("23 fully built · weapon + 5 e…" at 1024) |
| `myRankings/MyRankingsToolbar.vue` (D16) | while a ranking runs, a checked switch keeps its colour, faded (DaisyUI drew it grey and empty, so "Upgrade estimates" and "Team buffs from members" read as off); the tooltip says it unlocks when the ranking finishes |
| `buildHistory/BuildHistoryView.vue` + `buildHistory.css`, `echoPlan/echoPlan.css`, `endgame/ToaView.vue` (D14) | wide screens: before any version, Build history's right-hand column says what it will hold ("What changed", from 1024 px; phones already read it in the Versions card). From 1536 px Echo plan widens to 112 rem with three columns of cards (4,125 px tall at 1920 before) and /endgame to 112 rem with the floors four a row (the whole Hazard Tower side by side) |
| `rotation/cueModel.ts` + `CueCard.vue` (D15) | the cue card's blocks add up to the fight. A folded block (`Loop ×3`) shows `totalDamage`, every pass's damage ("28.87M dmg in all 3", with the last pass in the tooltip); before, it showed one pass, so opener + 3 × loop came to 38.46M against the timeline's 38.15M. The footnote gives the cut-off swap-in's seconds and damage ("…then Mornye again for the fight's last 1.4 s (4k dmg)"), so 27.4 + 3 × 25.0 + 1.4 = 1:43.8. The Opener's tooltip says why wuwa_calc's own opener reads 28.8 s on the timeline (its section ends inside the first loop's swap-in). The Discord export is unchanged (`block.damage` per pass) |
| `echoPlan/useEchoPlan.ts` + `storage.ts` `ticksOf` / `restoreTicks` + `EchoPlanView.vue` (D20) | "Mark all N done" takes a copy of the ticks, grid snapshots and stamps first; the button that follows is "Undo mark all", which puts them back exactly (memory only, until the next tick or untick), and a toast says so. "Clear ticks" asks first (Ryan's confirm dialog): it also forgets the snapshots "changed since you set the plan" compares against |
| `shell/NotFoundView.vue` (D18) | the 404 says the list opens from "the Tools+ menu on every page: Tools+ in the side bar, or the bar-chart icon at the top" (it named only the bar-chart icon, which a desktop's rail doesn't have) |
| `nav/PlusRailAsk.vue` + `nav/PlusNavMenu.vue` + `shell/askDock.ts` + `PlusShell.vue` (D12) | on the v3 desktop (Ryan's rail, from 1024 px) **Ask is a rail item under Tools+** (sparkle pill, primary colour, "Ask", Ctrl J in the tooltip, `aria-expanded`, toggles the panel). PlusNavMenu renders it beside its `<details>` in the rail variant, so Ryan's NavRail is untouched. While it is mounted (`askInRail`, a mount count) the floating button isn't drawn: it sat over right-column figures on every desktop page (/account's rail, Echo Lab's Verdict column, /weapons' "Next copy"). Phones, tablets under the phone header, the classic UI and windows under 720 px tall keep the floating button (the rail is ~640 px and the item adds ~62: at a 1366 × 768 laptop's ~657 px the rail's theme and … menu ran off the screen; `RAIL_ASK_MIN_HEIGHT`). Both carry `data-test-ai-open`; the rail one also `data-test-ai-open-rail` |
| `shell/askDock.ts` `shouldDock` + `PlusShell.vue` + `phone.css` § 34b (D13) | from **1440 px** the open, expanded panel docks: PlusShell sets `wt-ai-docked` on `<html>` and the page column narrows by the panel's 420 px, so the card whose Explain opened it stays in view. Below 1440 the panel lies over the page as before. Why not 1280: there the docked page was 800 px while the pages' window-width rules still chose their desktop layouts (/account's hero number was cut, the /my-rankings rotation column was 40 px). At 1440 the docked page is ~950 px, a 1024 px window's worth with the rail, which every page is laid out for; the two width-driven tables (Echo Lab, /my-rankings) follow it through their container queries. Surveyed docked at 1280 and 1440 on all 13 plus pages, the calculator, Teams and Inventory: no sideways scroll |

Found on the way, `phone.css` § 34c: the rotation play mode centres the swap on its stage (`CueStage.vue`), so at 360 px
with 130 % text a long swap overflowed both ways: its "Now" row rose over Leave / Pause (phoneLayout.cy.ts's click on
Leave failed twice in the batch run) and its end ran over the Next line. `justify-content: safe center` plus
`overflow-y: auto`: centred when it fits, from the top and scrolling when it doesn't. Desktop unchanged.

Gates: `cypress/e2e/desktopLayout.cy.ts` (v3, public fixtures): Echo Lab cards at 1024 and the table at 1280 with no
sideways scroll; the calculator at 1440 no taller than the window with its caption; Ask in the rail, docked at 1440
(the page column ends at the panel), not docked at 1280, floating again at 1000; a plus H1 hidden under the phone
header at 768 and shown at 1440; /my-rankings at 768 with every header inside its own column; Echo plan's Undo mark all
(back to exactly the hand tick and its snapshot) and Clear ticks behind a confirm; the weapon value bar wider than 400
px at 768. `rotation.cy.ts` checks "in all 3" and the footnote's seconds; `assistant.cy.ts`'s palette test now checks
the floating button (the rail item is a nav item and stays). Unit tests: `shell/askDock.test.ts`, the cue plan's
"adds up to the fight" in `rotation/rotation.test.ts`, the tick undo in `echoPlan/echoPlan.test.ts`.

Left alone, with the reason:
- `/rankings` at 1920 (D14): the empty right half is Riley's own page layout (his table and his comparison aside,
  embedded); changing it means editing his layout.
- Palette theme commands (D18): track loose-ends owns palette theme rows. The /endgame naming (D18): the H1 already
  carries "Endgame · Tower of Adversity" as its eyebrow on a desktop, which is what the audit suggested.
- The classic UI on a desktop keeps the floating Ask (no rail to dock it in); classic is opt-in since Ryan #602.
- Things learned: Chrome 155 does not trap `position: fixed` descendants inside a `container-type: inline-size`
  element (tested: the fixed box stays at the viewport's origin), so the Echo Lab's phone popover sheet and the
  /my-rankings options sheet are safe inside the containers. And a container query needs its container to be an
  ancestor: `.el-table`'s own border is styled from `.el-verdicts`.

## Why this number — the damage formula, opened up, `src/sim/anatomy/` (batch 3c, track "damage-anatomy", 2026-11-04)

Ryan's breakdown says where a **stat** comes from; nothing said where the **damage** comes from. One sheet, for one
character on one rotation, in this app's calculator at level 100, 20 % RES (`RANKING_ENEMY`): (1) the rotation's damage
by skill type and by attack, as a share of the total; (2) one hit (the biggest press by default, any selectable, a tap on
a table row opens that row's biggest) as a receipt of named factors down to the non-crit, crit and average figures; (3)
"What moves this number most": each factor one step up, run through the engine on a copy of the build, sorted by this
hit or by the whole rotation. Read-only: no AI, no key, nothing written, no route.

| Piece | Role |
|---|---|
| `anatomy.ts` | pure, and it computes no damage: `rotationAnatomy(result)` → `lines` (one per rotation line that deals damage), `hits` (lines of one attack at one figure read as one `HitChoice`, biggest single press first), `byAttack`, `byType`, `leftOut`, `reconciled`. `hitAnatomy(line)` → `factors` / `neutral` (those at exactly × 1), `critFactor`, the per-press figures, `baseReconciled`, `critReconciled`, `note` |
| `anatomyRun.ts` | the engine side: `openRotation(input)` (`calcCharacterRotationDamage`, the very call /my-rankings and /account score with, plus each action's attack data for what the rows don't carry: `attribute`, `talents`); `stepsFor(run, hit)`; `applyStep` (a clone: a roll through `withSubstat`, a custom buff, a skill level, a stack; nothing written to); `movesOf(run, hit)` → `rows`, `flat`; `rotationChoices` (every rotation of `rotationCandidates`, scored, best first) |
| `anatomyView.ts` | the sheet's words: gains ("+8.48 %", "under 0.01 %" rather than a false zero), hit options, the crit sentence, why lines were left out, the two sorts |
| `AnatomySheet.vue` | the one sheet: a native modal `<dialog>` (right side from 768 px, whole screen on a phone, sticky heading with the close button). On the main thread with a pause between runs, as /my-rankings' Substats panel is |
| `AnatomySheetHost.vue`, `anatomyRequest.ts` | `requestAnatomy(id, rotationName?)` → the shell mounts the sheet lazily on the first request (the share sheet's pattern); only the request (a few lines) is in the entry chunk |
| `WhyNumberButton.vue` | the button. On /my-rankings an opened row's actions, the /account drawer under Best rotation, the calculator's engine panel under a new line with the rotation's damage. The palette: "Why this number: <name>" per set-up character (`paletteCommands.ts`, run kind `anatomy`), first under "On this page" where the page has a character |
| `anatomyCli.ts` | `cli anatomy`: the sheet as text, and `--check` |
| `anatomy.test.ts`, `shell/paletteItems.test.ts`, `cypress/e2e/damageAnatomy.cy.ts`, `phoneLayout.cy.ts` (two cases) | below |

**The seam.** `packages/formulas` already returns every figure's parts in `damage.totalDamageContext`, one shape per formula
path, because Ryan's breakdown reads them. So no hook, no edit in `attacks.ts` or any upstream file, and no copy of the
formula's inputs: `factorsOf` only says which of those fields multiply together on each path.

| Path (`ctx.type`) | The factors | Steps |
|---|---|---|
| `attack` | stat × multiplier × (1 + DMG Bonus) × (1 + Amplify) × (1 + special) × (1 + Total DMG) × (1 + Endgame) × DEF × RES | one mid roll of the scaling stat, of the attack type's DMG Bonus (Echo: +10 % Echo DMG; Intro, Outro: +10 % element), of Crit Rate and of Crit DMG; +1 skill level; +10 % Amplify, special, Total DMG; 10 % more DEF ignored; 10 % less RES |
| `attack` + `isFixed` | the fixed amount | none: nothing moves it |
| `spectroFrazzle`, `aeroErosion`, `fusionBurst`, `glacioChafe`, `electroFlare` | level base × stacks' multiplier (+ Electro Rage) × (1 + multiplier bonus) × (1 + Amplify) × DEF × RES | one more stack on those ticks, +10 % that status's Amplify, 10 % more DEF **reduced** (DEF ignore can't reach it), 10 % less RES |
| `glacioBiteForte` | as a status, with the Forte's percentage for the stacks, and special and Total DMG | Forte level, Glacio Chafe Amplify, special, Total DMG, DEF reduced, RES |
| `tuneBreak` | level base × multiplier × (1 + multiplier bonus) × (1 + special) × (1 + Tune Break DMG Bonus) × enemy type × (1 + Tune Break Boost) × DEF × RES | +1 Forte level on an attack with its own table (the engine reads those at the Forte level, whatever the action type), special, Tune Break DMG Bonus, DEF ignored, RES |
| none, or a type it doesn't know | nothing | nothing |

Rules:
- **Reconcile or don't show.** The factors must multiply back to the engine's own non-crit figure, and Crit Rate and Crit
  DMG must lead from it to the engine's average and crit figures, within `RECONCILE_TOLERANCE` (1e-12 relative; a chain of ten
  doubles rounds to ~1e-15). The two stages are judged apart. A stage that fails is not shown; the engine's figures stay and
  a note says what is missing. Nothing is ever inferred to close a gap: there is no "other" factor.
- **The real case.** `getGlacioBiteForteDamage` multiplies `(1 + totalDamageEndgame)` and leaves it out of its context, so a
  Glacio Bite under an Endgame Total DMG can't be reconciled: the sheet shows no factors and says so (tested in both layers).
  A hit with no context at all (the Magic Box's `calcMidnightVeilDMG`, a legacy `damage.damage`) shows its figure the same way.
- **A step is what the row says.** A mid substat roll (`medianRoll`: a tier the game can show) where the game has that
  substat, a skill level or a stack where the factor has one, otherwise a +10 % buff (`BUFF_STEP`). The test holds each one to
  it: the factor moves by exactly that much in the engine's own context. A step that does nothing is listed as no effect
  (Crit Rate past 100 %, RES reduction on a plain Tune Break), not hidden and not shown as a gain; a stack past the top of the
  table is dropped (Electro Flare's 17th reads 0 in the engine, which would show as −100 %).
- **No step is estimated.** A factor nothing can feed gets no row: the level base, the enemy type, Tune Break Boost (no
  custom buff or substat reaches `computeTotalTuneBreakBoost`).
- **Steps don't rest on the factors.** They are engine runs, so an unreconciled hit keeps them.
- **The stat is the one the figure holds.** An action's own ATK, HP or DEF buff makes the engine recompute that stat in place of
  the kit's (`finalAtkDefHpVal`: DEF over HP over ATK), so `scalingAttribute` follows it: the receipt and the roll name that stat.
- **One figure.** The sheet's total is `calcCharacterRotationDamage` at `RANKING_ENEMY` on the rotation the row names (two of
  one name wait for the scores, and the better one stands, as in the ranking): the /my-rankings row to the unit, and the
  lines add up to it (`reconciled`). The calculator's own header can read higher: it is the character's own enemy and rotation,
  so the engine panel's new line says "level 100, 20 % RES".
- A rotation's healing and shields, lines a build hasn't unlocked and lines that deal nothing are left out and counted.

Measured on David's 09-16 export: `cli anatomy --check` opens 24 characters, 117 rotations, 1,349 hits (1,305 attack, 30 Negative
Status, 11 Tune Break, 3 fixed): none fails to reconcile, every rotation's lines add up, and 2,534 steps on the hits of each
best rotation lowered nothing. The sheet's rotation and total equal `cli rank`'s for all 24 characters. Click to the figure 0.25 s, to the steps
0.38 s, on a dev server; with Chromium's main-thread throttle at 4× (this all runs on the main thread, so the throttle does reach
it): 1.1 s and 2.7 s, 0.5 s to another hit (a step's engine run is shared by the rotation's hits, so only that hit's own DMG Bonus
step runs anew).

Things learned:
- Aemeath's biggest hit is 42 % of her rotation, and +10 % Total DMG moves it more than any substat, but one mid roll of Crit
  Rate moves it 0.29 %: she sits at 99.6 %. The sheet says in one screen what the substat table implies.
- `totalDamageContext.totalDamage` is the Total DMG **multiplier**, not the damage; `damage.totalDamage` is the non-crit figure.
- `calcDamage`'s `talentModifierAdd` lands on the last hit, or on a kit's own split, and HeavySlashNightfall's stacks add
  outside it, so `rawTotalTalent` + add is not always `totalTalentValue`. The multiplier factor is `totalTalentValue`; the parts
  are only a note under it.
- A chain-locked attack still has its figures on the row (`originalIsEnabled: false`); the sum skips it, so the sheet must too.
- `cy.press` doesn't reach a native `<dialog>`'s close watcher in Electron: Escape was checked in Chromium over CDP.
- A row's `talent` text is the kit's, even where a chain replaces the table (S6 Carlotta's Death Knell, Cantarella's Diffusion):
  the hits under the multiplier come from the engine's `instanceDamageEntries`, which are what ran.
- The seven Tune Break attacks with a table of their own (Tune Rupture, Hack Response, Seraphic Duet) read it at the **Forte**
  level in `calculateAttackDamage`, even Lucy's, whose action type is `liberation`.
- The sheet stops keydown at the `<dialog>`, as the palette does: over /rankings Riley's document-level handlers took the arrows
  (`preventDefault`, and a `focus()` into the inert page), so they no longer scrolled the sheet.
- "why this number" reads as a question, so `rankPalette` put "Ask Claude" first and Enter would have sent it to Claude (and
  spent a call, with a key set). A question now goes first only when no command's title reads as what was typed; "why is my
  team so low" still does.
- The audit's contrast probe reads a gradient on `.an__inner` as the background of everything inside it, and the tint really did
  put the top of the sheet at 4.1 : 1 in dark. The tint moved to the sticky heading, whose text uses `--wt-muted-tint`.

Gates (2026-11-04): `anatomy.test.ts` (ATK, HP and DEF scalers against the build's own stat; five statuses; Electro Rage and a
kit's proc; Tune Break and a Tune Rupture Response; Glacio Bite with and without the gap; fixed; every attack of every kit in the
roster in one sweep; the Cartethyia account's every rotation against the ranking; each step's factor moved by its stated size;
nothing written to; the words), `paletteItems.test.ts`, `damageAnatomy.cy.ts` 6/6, `phoneLayout.cy.ts`. Contrast (the audit's probe,
scoped to the sheet): 0 of 131 text nodes under AA in dark, light, nord, pastel and synthwave.

Left out: a team view (the sheet is one character; `/my-rankings` team rows have no single rotation of theirs to open);
where each factor's value comes from (Ryan's stat breakdown says that for stats; for DMG Bonus and Amplify it would need the
engine to report sources); an Explain button (the brief is no AI); a route (nothing needs a deep link: every entry is a button on a
page that knows the character).

## Writes that hold up — saves, undo, two tabs, a full browser (hunt round 1, track "writes", 2026-11-05)

The account lives in three persisted stores and every write path above leans on them. This round made the paths say the truth when something around them goes wrong. Report: `wto-wt/b3/reports/hunt1-writes-fix.md`.

| Where | What |
|---|---|
| `storage/persistGuard.ts` | the plugin's `storage` (one option in `main.ts`). The same writes, but it remembers which stores the browser refused (`refusedStores`), since the plugin drops the error. `accountStoresRefused()` after `await nextTick()` is how a save knows, because the plugin writes on the watcher's flush. `roomFor(n)` tries a scratch key, so a size check never risks the account. `noticeRefusedWrites` (PlusShell) tells the player about any write nobody else took responsibility for, after a wait that lets a save take itself back first. |
| `storage/crossTabSync.ts` | a tab adopts what another tab stores for `character`, `inventory`, `teamRotations` (the `storage` event). Not `$hydrate`: that is a deep `$patch`, which keeps what the other tab deleted. It replaces each top-level field with writes held back, because a write back would answer the other tab forever, each keeping its own `activeCharacter` (a tab's shown character stays its own unless it left the account). |
| `buildTeam/apply.ts`, `account/accountApply.ts` | **a save is all or nothing:** `snapshotForWrite` before the first write, `rollbackWrites` when one throws, and the undo record is written last, so the save before keeps its Undo. **Undo decides per character** (`undoFates`, nothing written, so the confirm can say it first): `restore` (untouched: back verbatim), `remove` (changed, build unused), `keep` (active or edited), `gone`. Going back beside a kept build can put one echo on two characters, and the toast names them (`clashes`). A pin goes back only to a build that still exists. |
| `useBuildTeam.ts`, `account/useBuildAccount.ts` | **a review stands for the account it was planned on** (`accountFingerprint`, taken as the run starts). Undo drops a review that no longer matches and reads the page again; Undo of the review's own save keeps it, since the account is then what it was planned on. Save refuses a review that no longer matches (`SaveRefused("stale")`), which also covers another tab's write. A write the browser refused takes the whole save back (`SaveRefused("storage")`). `save()` is async for that one tick. |
| `buildTeam.ts` `memberAfter`, `after.withTeam` | the member's figure the review shows: their part of the team total with every new build worn, so members add up to it and match what a save gets. `after.value` stays their own change alone and still decides `worthSaving`: a teammate's gain is not a reason to save a build. `teammatesNote` says what it reads with only their build changed. |
| `rankings/syncUndo.ts` | the fingerprint leaves `buildIds` out: a pin is not an edit, and Undo keeps today's pins. Loop times come out only for teams put back (`fillsToUndo`). `syncWithUndo` stores the record before the first write; a record still `pending` on load was cut short and is settled from what it left (`cut`: it never reached the loop times, so that Undo leaves them alone). |
| `buildHistory/importCheck.ts` | `checkImport`, one call in `settingsBackup.ts`: all three stores parsed and shaped, and room for them and the "Before a Settings import" versions, before the first write. `ImportRefused`'s message is the toast (`importOrExplain`, one line per caller in Ryan's two panels). |
| `shell/confirmRouteGuard.ts` | a confirm settles as cancelled when the path or query changes; a hash the page writes for itself leaves it open. `afterEach`, so a guard that asks first and a duplicate navigation do not count. `restore(v, id)` still takes the character the dialog named, in case the page moves without a route change. |
| `wavescan/WavescanNewEchoes.vue` | Add takes back what it added when the browser refused the inventory. |

Ryan's files touched, each the smallest that works: `main.ts` (one option, one import), `settingsBackup.ts` (one call replaces the three parses), `SettingsBackupRestore.vue` and `SettingsImport.vue` (the import lines wrapped so a refusal reaches a toast).

Gates: `storage/storage.test.ts` (real stores and plugin), `confirmRouteGuard.test.ts` (a real router), `useBuildTeam.test.ts`, `account/useBuildAccount.test.ts`, `buildHistory/importCheck.test.ts`, `useBuildHistory.test.ts`, `syncUndo.test.ts`, `buildAccount.test.ts`, `buildTeam.test.ts`; `buildAccount.cy.ts`, `buildHistory.cy.ts`, `wavescanNewEchoes.cy.ts`.

**Settings › Delete your data takes the whole account** (`storage/deleteAccount.ts`, hunt round 2, 2026-11-09). Upstream
blanks `character` and `inventory`; `deleteAccountData` (one line in `clearAllUserData`) adds the teams and everything
kept from the account. `STORAGE_RULES` lists every key and database the app writes with "goes" or "stays" and why: the
account and what was copied or worked out from it goes, this device's settings stay, and so do the Convene pull history
(the game drops pulls after six months) and Today. `deleteAccount.test.ts` reads the source and fails on a `wtplus:` key
that is not listed. The card and the confirm say what goes and what stays (`DELETE_*`, 3 lines in `SettingsDelete.vue`).
An /energy tile gives no all-clear, and names nobody for crit, where no member has a build (`EnergySummary.built`).

## Phone flows — what a tap, a swipe and Back do (hunt round 1, track "phone-flows", 2026-11-06)

A walk of the phone flows at 412 and 360 px with real touch events. Nothing here changes a figure; each fix makes a page
say or keep what it already knew.

| Where | Rule now |
|---|---|
| `buildTeam/useBuildTeam.ts`, `account/useBuildAccount.ts` | **A review outlives Back.** The steps are no history entries, so Back left the review and Forward found step 1. Each keeps its last review in module memory (`keptReview`, `keptPlan`), tied to the account fingerprint and, on One team, to the request; `load()` restores it, with the options it ran with, only under the team-buff switch it was scored under (the fingerprint does not hold the switch: Back restored a switch-on review with it off, Mornye 132K where the page gives 87.3K; 2026-11-08 hunt F2), and otherwise says why over the plan (`SWITCH_CHANGED_TEXT`; Whole account's `PLAN_SWITCH_CHANGED_TEXT`). A switch move while the page is open puts down the review or the run in flight, and on Whole account reads the Teams step's rows again under it (their team damage is scored under the switch too). Change plan / Change teams, a save, a new run, a stale review and Settings › Clear saved results all put it down. **Memory only:** a Back that crosses a full page load (a link opened straight into the page, then Back out of the app) costs a re-run, as a reload does |
| `useBuildAccount.ts` | **The teams you chose outlive a reload:** `wtplus:buildAccount:choice:v1` holds the order and weights. A team that is gone is dropped, none left is the default |
| `account/echoCheck.ts`, `ownUpgrades.ts`, `investPlan.ts` `rankedTeamImpact`, `BuildTeamView.vue` | **The page a row opens prints the row's figure.** A preset has no saved rotation, so the review had no team total and a +8.8 % team row opened a page showing only wuwa_calc's −1.7 %. The row's link names the team it was scored on (`?rankedTeam=`), and the review scores that team before and with the new build by the row's own rule: the tile "Team on My account". wuwa_calc's tile stays beside it: they are two engines and can disagree, both labelled |
| `echoLab/EchoLabSets.vue`, `setLabView.ts` `setsNotOwned` | **No filter that finds nothing.** A layout of sets you own none of goes to Farm next and says why, so a saved filter is never swapped for an empty one. A layout with one set missing still filters, and the confirm says which set the optimizer can't use |
| `shell/askBackGuard.ts` | **Back closes the Ask sheet on a phone** and stays: it is a section, so no close watcher takes the gesture. A guard on the router aborts that one Back, which puts the address back. A link in the sheet is a push and goes on; the side panel on a wide screen leaves Back to the page |
| `shell/paletteItems.ts`, `paletteCommands.ts` | **A title beats a keyword for two or more words** (`TITLE_BONUS`), and the "reads as a title" test looks at every row, not only the best: "which set" opens the command, not Ask. One word stays with the keywords. "Set lab" is a section row; "Cost to max: <name>" opens `/account?focus=<id>&section=cost`, the drawer at that section. Closing it takes both off the address |
| `account/useOwnUpgrades.ts` | **Leaving stops a check, and says so** on the way back, as Cancel does. A finished check is not told it stopped |
| `account/AccountCharacterDrawer.vue` | `overscroll-behavior: contain`, as every other sheet: a swipe past its end moved the page behind by 3,500 px |
| `shell/settingsLinks.test.ts` | Every plus link to Settings names its section: a bare `/settings` lands on Preferences, with the section list behind a phone's menu |
| Phone text | A row that opens nothing shows its text whole: /endgame's team rows (`sm:` on the clamps), /account's invest rows (the item drops under the name and wraps), Set lab's conditions (no clamp) |
| `echoLab/EchoLabView.vue`, `endgame/ToaView.vue` | Only a tile that filters is a button. The Plan tab counts crests only with a team: without one it is the low floors assumed clear, 12★ for nobody |

Round 2 (2026-11-09), three more of the same kind:

- `account/pinSection.ts`: **the drawer opened at Cost to max stays there.** On a cold load it grew from 881 to 2,835 px
  after its one `scrollIntoView`, leaving the section at y 1193 of 915. The section is put back whenever the content
  above it changes size, until the player touches the drawer (wheel, touch, pointer, key) or 20 s pass.
- `shell/askBackGuard.ts` `installSheetBackGuard`: **Back closes /my-rankings' Options sheet and /rotation's Play along**
  and stays on the page, as it does for the Ask sheet (neither is a `<dialog>`). One Back closes one sheet, and each
  guard forgets the Back once that move is over, so a link in a sheet still open is not swallowed.
- `buildTeam/BuildTeamPlanCard.vue`, `BuildTeamResultCard.vue`, `phone.css` § 38: **a member card says the whole name.**
  "Yangyang: Xuanling" read "Yangyan…" at 360 px; the card carries the short name, and a name that still does not fit
  sends the Save switch or the order arrows to a second row.

## Upgrades and stale tabs — what a deploy does to someone already here (hunt round 1, track "upgrade-regress", 2026-11-06)

Both builds served in turn on one origin, the way `vercel.json` serves them, with one real browser profile carried across. The
deploy itself is safe. Nothing here changes a figure; the first row is the batch's one regression, the rest were on production.

| Where | Rule now |
|---|---|
| `presets/starredPresets.ts`, one line in Ryan's `main.ts` | **A star follows its stock team.** Ryan's store keeps a star by the preset's name, and the 2026-11-04 rename moved all 149. `migrateStarredPresets` rewrites old names before Pinia reads the record: the rule maps all 149, checked against the data at 7152c2a6^. It runs on every load, not once behind a flag, because an old backup restored later or a tab still on the old build brings old names back |
| `optimizer/optimizerTarget.ts`, one line each in `CalculatorOptimizer.vue` and `OptimizerWorkspaceSetup.vue` | **A target that points at nothing is no target.** `liveOptimizerTarget` reads a Rotation target whose rotation is gone as unset, so the picker's default applies: her first rotation, else an attack. 6 of the 7 Rotation targets in David's export dangle, and Run did nothing for those characters while the panel said Target chosen. A rotation deleted while the screen is open still reaches Run, which says so (`no-target`) |
| `perf/chunkReload.ts` `workerWouldNotLoad`, `reloadOnce` | **A worker's script is a chunk too.** It raises no `vite:preloadError`, so a tab older than the site hung on it. A script that would not load fires a bare `Event`; a worker that threw fires an `ErrorEvent` with a message, which is how the two are told apart (checked on a real 404, not only a blocked request). `reloadOnce` is the one guarded reload, and says whether it went |
| `Calculator.vue` | The run reloads to `/?screen=optimizer`, as a plain reload opens the calculator on Character. With the guard spent, the message stays up (`worker-failed`) |
| `buildTeam/workerBackend.ts`, `BuildTeamView.vue`, `account/BuildAccountPanel.vue` | These hold a plan a reload would lose, so they do not reload on their own: `STALE_TAB_ERROR` says to, and **Reload page** replaces a Try again that could only fail the same way. A worker that threw keeps its own message and its Try again |
| `rankings/controller.ts` `retire` | A dead worker leaves the pool and its team goes back in line; with none left the line is solved on the main thread. Without this it sat at 0 for good: a load failure can land before a worker holds a team, so nothing asked again, and `settle` would hand the next team to the same dead worker. In practice the pool warms up on load, so a stale tab already on `/rankings` has live workers and this is for a script that stays blocked |
| `perf/chunkReload.ts` `watchPendingRoute` | **The reload goes where the click was going.** A chunk a navigation was waiting on loads that route, not the page it left. `onError` clears the route as well, since `afterEach` does not run for a navigation that throws, and a later chunk must not jump to it. A protocol-relative path never counts, and the same address reloads, as assigning a URL to itself with a hash loads nothing |
| `utils/settingsBackup.ts` (one line, Ryan's) | **Delete your data** clears the saved results too. It still leaves `teamRotations` (Ryan's rule) and the plus stores such as `wtplus:energy:v1`: which of those count as "your data" is David's call, not settled here |
| `Calculator.vue` (one character, Ryan's) | Lupa's chain handler reached for the classic buffs panel, which v3 does not mount: 22 errors a load. No figure was wrong: all of her damage values matched classic at 7 chain states with and without the change, so `lupaChainsV3.cy.ts` checks the console |

A tab on production 786c87df at the deploy still has the old code, so it can hang once more; these rules start with the tab after it.

**A starred stock team is kept under both names** (`presets/starredPresets.ts`, hunt round 2 F3, 2026-11-09). Rewriting
the old name to the new one lost every star on a rollback: the build from before the rename looks a star up by the old
name. A name that matches no preset is ignored by either build, so both stay in the list. `installStarTwins` (PlusShell)
moves the pair together when this build stars or unstars, or the old name left behind would star the team again on the
next load. A lone name gets its twin on load and nothing is unstarred on a guess, so an unstar made on the old build
during a rollback comes back on return. Checked on the production build: 2 of 220 starred with both names, 0 with one.

**A team key from Team rankings is stored with its three members** (`rotation/useRotationRun.ts`, `rotation/rankingsLink.ts`,
2026-11-23). Riley's key (`tNNN-…`) is a place in his team list and moves with his updates: after the one of 2026-11-22
production's "Continue: Aemeath · Lupa + Lynae" card on `/rotation` opened Aemeath · Verina + Lupa. `/rotation` now reads
`&chars=A,B,C` beside the key and opens those three when the key names another team, with a note; a stored card without
members is not offered again; and every link the app writes (the Rotation button on a team's page, the assistant's
rotation tool) carries them. A bare-key bookmark made before that day still opens whatever team holds the key now: the
link has nothing else to go by.

## The optimizer and the solvers at their edges — a figure stands for what it says (hunt round 1, track "solver", 2026-11-06)

1,544 random configs never moved a top five through the bound; every wrong number below was elsewhere: a stat read from today's
build, a headline counting builds the Save skips, rows that outlive what they were scored on.

| Where | Rule now |
|---|---|
| `calculator/stats.ts` `mergedSelfBuffsForBreakdown` (Ryan's) | A set's AdditionalBase ATK **adds** to the character's own. It replaced it, so an attack with its own ATK (Phrolova's Maestro on Hecate) moved 0.2 % for a passive worth 12.8 %, and the calculator read 2 to 6 % under the optimizer on what-ifs |
| `calculator/optimizer.ts` `computeLoadoutFinalStats`, `sim/optimizer/rotationScore.ts`, `loadoutBound.ts` | **A loadout's attacks read that loadout's buffs.** `OptimizerLoadoutStats.loadoutBuffData` (Ryan's field since #687; plus's fix and his were the same fix) carries the self and chain buffs as its stats resolve them. They came from `context.charBuffsData`, today's ER and HP: Mornye's rows read up to 22.8 % over Equip and in the wrong order. `optimizerCalculatorParity.test.ts` holds it |
| `workers/processor.worker.ts` (Ryan's) | A Healing or Shield target reads `healAmount` / `shieldAmount`, as his inline `optimize()` does. Every loadout read 0 and the top five were whichever came first |
| `Calculator.vue` (Ryan's #706, batch 5) | **A run's rows outlive what they were scored on, flagged.** Plus threw them away on a build or weapon change (`optimizerRunBasis.ts`, `run-outdated`, retired in batch 5): his `OptimizerStaleResultsAlert` now answers for every non-echo change, weapon and build included, and the rows keep comparing against the build they ran on. See "Ryan's batch-5 merge on plus" at the end |
| `Calculator.vue`, `CalculatorOptimizerWorkspace.vue` | A run that ends with no rows says why (`filtered`, `no-target`, `worker-failed`); leaving the page stops its workers, so coming back and running again can't hold 16 |
| `buildTeam/buildTeam.ts` `teamFigureOf`, `useBuildTeam.ts`, `buildTeamView.ts` `membersAsTicked`, `teamTickNote` | **The headline is what the Save gets.** `result.team.after` wears every new build, and `defaultSaveSlots` often leaves some unticked: a team read −4.6 % over a Save worth +2.6 %. `teamFigure` is the team with the ticked builds worn, worked out before the review shows and again on each tick (an older answer never lands over a newer one; one that fails reads blank, not another build's). The cards read their part of it, an unticked member too: the build the Save leaves them, beside the ticked builds, as "After Save" with a note giving the new build alone (Chisa read 484K as her build alone and saved 386K, because Suisui's ticked build left Thousand-Puppet Pavilion; hunt 2), so the cards add up to the headline; wuwa_calc's figure follows the ticks; a line says what the total counts and what every new build would read. A review of an account that changed since is left alone: Save refuses it. `build-team --json` carries `defaultSave` |
| `buildTeam/buildTeam.ts` `fillEmptySlots`, `resultNotes`, `account/accountView.ts` `memberNote` | **No build keeps an empty slot it can fill.** Sets stay at every relax level, so a plan's set the player owns four of gave four echoes (Lupa −15.0 %, now +8.2 %; Whole account built one to three). Each empty slot takes the best echo of any other set under the cost limit, after the search, so the set pieces stay and all it can do is add: not a set another member's plan names, not an echo another member wears. It runs past the solve memo, whose key says nothing of what is free, and before today's build is weighed. At the limit the slot stays empty and the card says so (the search can rate 4 + 4 + 3 + 1 above any five: four teams on David's export, all unticked by default); a filled one is said too. The job holds the plan's sets only, so two fillers of one set read their 2-piece bonus at nothing in `optimizerValue`: the page's figure is the calculator's |
| `buildTeam/constraints.ts` `ruleOf` | The optimizer's hide flag is a pool rule, so `legalInSlot` obeys it: the swap pass could backfill a hidden echo and Whole account saved it |
| `engine/rileyClient.ts` | A shared request belongs to no one caller: a second team opened while the solver started got the first caller's abort, and Ryan's presets blaming the engine |
| `buildTeam/useBuildTeam.ts` | A run that ended after another took over leaves the page alone: Cancel then Build showed step 1 for a second |
| `energy/energyFormat.ts` `kpiReading`, `unmeasuredDetail` | **An all-clear reaches only as far as what was measured.** With nothing measured /energy's tiles read a dash, not "0, every Liberation paid"; over some teams they say how many; the account tile tells a check that failed from teams it can't read |
| `echoLab/EchoLabView.vue`, `echoLabView.ts` `leftOutNote` | Set lab and Re-roll move on from a character they can't show: a link to one says so and who it shows instead, until the player picks someone. Aemeath on four echoes opened on Sigrika's answer |

## Ryan's Optimize team on plus — one optimizer path, the Team page's numbers (sync of #687 and #688, 2026-11-06)

Ryan's #687 moves `optimizeWithWorkers` out of `Calculator.vue` into `workers/optimizerRun.ts` and adds an Optimize team
button behind a lab (ADR 0052): one search per character, then an exact combiner over each character's best 2,000.
Nothing here merges it with Build my team or Whole account: that is David's call, and the comparison below is for it.

**Where the hooks went.** Every plus line in the old function body was diffed against the new file.

| Hook | Now |
|---|---|
| `planOptimizerGeneration`, the deduped pool, `skipDominatedPartials`, the cross-shard hash off for a unique pool | `optimizerRun.ts` |
| the load bound (`pruning: pruneSetupOf(...)`) | `optimizerRun.ts`, in the processors' init |
| a stopped run publishes nothing (`distributeWork`) | `optimizerRun.ts` |
| a worker that cannot load | `optimizerRun.ts` catches it and tears the run down; `onWorkerFailed` is the calculator's message and reload. A caller without the callback gets `onAborted`, so his team run rejects where it would have waited for good |
| `optimizerPress`, `endOptimizerRunWith`, `stopOptimizerRun`, the character-change stop (`optimizerRunBasis` retired in batch 5) | stay in `Calculator.vue`, around his call |

`tests/calculator/plusOptimizerRunHooks.test.ts` pins each of these: a sync that drops one fails there by name (nine mutants, all red).

**One fix for stat-scaled buffs.** Ryan's `loadoutBuffData` does the same job as plus's 39af3d7c, at the same call sites,
so his form stays and `rotationScore.ts` and `loadoutBound.ts` read it. Plus's two neighbours cover what his does not and
stay: a Healing or Shield target in the worker (bd865860), and a set's AdditionalBase adding to the character's own
(d952b5ed, `stats.ts`).

**Why the bound still holds.** Steps 1 to 3 of its argument are about echo stats and set labels and do not change. Step 4
said the score is non-decreasing in those inputs, and that needs one more line now that the buffs an attack reads depend
on the loadout. A self or chain buff is its static part plus `floor((stat − min) / step) × value`, capped and clamped at
0: non-decreasing in ER, Crit Rate or HP (CritOverflow likewise), each pinned by `optimizerPool.test.ts`. The virtual
loadout goes through the same `calculateFinalStatsFromBuffs` and scores with the buffs it resolves itself, so every buff
is read at a stat at or above any real loadout's. `specificTalentBuffs` are the one place a value replaces instead of
adds (`Object.assign`), but a character's per-talent AdditionalBase writes its key at every stat, even 0, so the source
of a key depends on the buff settings, never the loadout. A set's could break that, since it comes and goes with a label:
none has one, and `tests/calculator/plusStatScaledBound.test.ts` pins it. Pruning stays on, and it costs nothing: `optimizer-bench` scores
exactly the same loadouts as before the merge.

Proof, none of it on the kits the first admissibility tests used (none of those scales on a stat):
`tests/calculator/plusStatScaledBound.test.ts` scores every loadout through upstream's own path on Mornye, Jingran, Brant, Sigrika,
Shorekeeper, Roccia, Qiuyuan, Augusta and a set's ER-scaled ATK, against every prefix's bound (run wider by hand:
`STAT_SCALED_SEEDS=1,2,… STAT_SCALED_POOL=big`). Six mutants of the bound go red, and the one that drops a set's ER-scaled
ATK is caught only there. Figures: `wto-wt/b3/reports/sync-687.md`.

**Team page numbers.** His composable read each character's stored Team Buffs panel. The Team page on plus reads
`resolveTeamCharacters`: builds by name, team buffs from the real members. Those sat −47 % to +123 % apart on the 9-14
export, no team equal, and auto team buffs are off under Cypress, so his spec could not see it.

| Piece | Role |
|---|---|
| `teamContext/teamOptimizerPage.ts` `readTeamPage` | the records the Team page reads; `withBuilds` re-reads them with new echoes on. A panel the resolver derived names the team, and it keeps a panel that does as the player's own, so `withBuilds` clears those first: without that, team buffs never followed the new builds |
| `teamContext/teamOptimizerPage.ts` `allowStatRounding` | a derived buff holds its provider's stat to one decimal, so a floor taken from a build could rule that build out by 0.05 points and warn about a gap that isn't there |
| hooks (his files) | `useTeamOptimizer.ts`: the records, the guards, `resolveForTeamPage`, the proof line, and Save starting from the build the page read (one named for the team, with no pin). `teamOptimizer.ts` `verifyTeamCombination`: `total` is the page's figure with the builds worn, `matches` still compares the search with what it scored, so a mismatch stays a real bug |
| `teamContext/teamOptimizerOnPlus.test.ts` | the composable itself, real stores, the real worker modules, auto team buffs on: the current total, every row, and the page after Save (six mutants, all red) |

**On a phone** (`phone.css` § 36, `cypress/e2e/teamOptimizerPhone.cy.ts`): the stat tiles sit two to a row, because three
read "CRIT…", "CRIT…", "ENE…" at 412 px (his single-character Spotlight shares them and gains this too); the results table
sizes to its content, so "vs current" and its figure show whole at 360 px with the per-character columns scrolling in
beside them; small buttons are 40 px. `[data-test-team-optimizer]` joins the scope in `a11y.css` § 2, so the page gets the
per-theme status colours and the muted floor: `text-warning` was 1.5 : 1 and `text-success` 2.7 on light. The edit sheet's
26 px checkboxes are left: they are his Optimizer Workspace's panels. #688 puts his frames chip on every action card, one
more row, so `phoneLayout.cy.ts`'s card budgets rose by a row.

**With auto team buffs on, Optimize team never says "No better combination exists".** A member's echoes can move a
teammate's buffs (Shorekeeper's Energy Regen, a 5-piece set), and the search scores each member alone. Its proof holds for
buffs held still, which they aren't, so it reads "Best found". Rows are still the Team page's figures.

**The three tools on one account** (9-16 export, the three saved teams, defaults, Team page figures):

| Team | Today | Optimize team | Build my team | Whole account (one enemy, all three at once) |
|---|---|---|---|---|
| Aemeath + Mornye + Lynae | 9,458,277 | 9,458,277 (+0.0 %), Aemeath at 110.8 % ER | 9,341,889 (−1.2 %), Aemeath's 115.2 % met | −1.2 % |
| Xuanling + Suisui + Chisa | 7,660,011 | 7,662,264 (+0.0 %) | 7,800,564 (+1.8 %) | +1.5 % (5.64M at the rankings' enemy) |
| Sigrika + Mornye + Lucilla | 7,234,657 | 7,285,908 (+0.7 %) | 7,290,183 (+0.8 %) | +0.9 % |

They can disagree, on purpose: Optimize team has no Energy Regen need and searches the sets you wear and saved, and
keeps anyone under 5 % of the damage; Build my team follows wuwa_calc's plan and its ER need and may reach other sets;
Whole account shares one inventory across teams at one enemy. Optimize team's edge is that the split of echoes between
members is exact, not a best effort; on these teams it had little to split.

## Writes that hold up, round 2 — two tabs, a sync, a full browser (hunt round 2, track "writes", 2026-11-08)

Round 1 made each write say the truth; this round made each one act on what the account holds at the moment it writes.
Report: `wto-wt/b3/reports/hunt2-writes-fix.md` (the hunt: `hunt2-writes.md`).

| Where | Rule now |
|---|---|
| `account/useBuildAccount.ts` `rowsOn`, `useBuildTeam.ts` `loadedOn` | **Rows and the team carry the account they were read from.** A Teams step or a plan left open while another tab changed a team planned on the old members, passed the stale check (taken at Plan) and pinned one character's build in another's slot. Plan / Build on a changed account reads them again and says so (`ROWS_CHANGED_TEXT`, `TEAM_CHANGED_TEXT`); the Teams step and the plan follow `onAccountAdopted` too. This page's own save carries `loadedOn` forward, so Change plan → Build after a save still runs |
| `apply.ts` `newestUndo`, `undo(described)`, `clearUndo(undo)` | **Undo acts on the last save, whichever tab made it.** An older tab's Undo took back its own older plan and deleted the newer plan's Undo. A page now undoes the newer of its record and the stored one; a newer save that came while the question was open refuses (`UndoRefused`, nothing written); a clear removes only the record it undid. Whole account and One team alike |
| `apply.ts` `editFingerprint`, `rotationsKey` | **Loop times are no edit.** Sync my teams writes `rotations`, and Undo compared the whole record, so 7 of 9 stayed "active" after one sync. The fingerprint leaves rotations out; `after["rotations:<id>"]` is "" when the save left them alone (Undo then keeps today's) or their fingerprint when it changed them (verbatim only while they read so). An undo stored the old way still reads the whole record |
| `account/accountApply.ts` `accountApplyRequest(…, activeBuildOf)` | a pinned build that is also the active one is worn: planning again with Also make active wrote 7 identical copies |
| `buildHistory/history.ts` | **A page-memory list stands only until the browser takes a write.** After one refused write it went on standing for that character: a version stored later was hidden and then written over (the build from before a restore was lost). It is dropped on the next stored write, merged with what another tab stored after it, and an empty one still shadows a deleted version. `historyInMemoryOnly()` means "some history is held here only"; the restore toast and Whole account's note speak for their own write |
| `buildHistory/restore.ts` `intoBuildId` | **Restore writes into the build its question named**, or refuses (`RestoreRefused`): another tab switched builds while the dialog was open |
| `rankings/syncUndo.ts`, `RankingsAccountBar.vue` | **Sync keeps an Undo that works.** A sync that rewrote no team keeps the last one's (`carrySyncUndo`, fingerprints moved past the re-import's fresh action ids) with the loop times it filled. A browser that refuses the pending record refuses the sync (`SyncRefused`); a finished record or loop-time list it refuses lives in page memory with a "lasts this visit only" toast. `teamFingerprint` is a hash, so the finished record is no bigger than the pending one it replaces. The teams are read after the confirm, and a failed team stays out of the Undo |
| `utils/settingsBackup.ts` `importEchoesFromRaw` (Ryan's, 3 lines) | Import echoes adds under a fresh id (a pasted id overwrote an echo you own) and skips anything that is not an echo object |

Gates: `useBuildAccount.test.ts` (rows another tab changed, two tabs one Undo), `useBuildTeam.test.ts`, `buildAccount.test.ts` / `buildTeam.test.ts` (loop times after the save), `buildHistory.test.ts` (a refused write then room, restore into the named build), `syncUndo.test.ts`, `importCheck.test.ts` (Import echoes); `rankings.cy.ts` (a second, unchanged sync keeps the Undo).

## Ryan's #689 to #697 on plus — buff plans, guides, loadout pills, build card layouts (sync of 2026-11-09)

Merge 05323856 (upstream 186c54f6, 8 commits, 115 files). Six conflicts; no character, attack or echo data changed, so
no preset, breakpoint or table was regenerated and the snapshot moved no number on either export.

**What he changed that plus hooks into.** #689 rewrote `useTeamOptimizer.ts` around team buff plans (ADR 0053): it
lists which set and main echo team buffs each member could provide, builds every combination ("plan"), scouts each
one, fully searches the closest, and a result may carry changed Team Buffs panels that Save writes into the new build.

| Hook | Now |
|---|---|
| the Team page's records (`readTeamPage`, `characters`, `storedCharacters`) | `useTeamOptimizer.ts`, same lines in `loadBaseline`; his offers and plans start from them |
| `allowStatRounding` on the guards | same line; with buffs linked his guards keep only the typed stat floors, which is what it adjusts |
| `resolveForTeamPage` (each row is the Team page's figure with those builds worn) | same call, now inside his per-plan loop; `verifyTeamCombination` in `teamOptimizer.ts` merged untouched |
| never "No better combination exists" with auto team buffs | one line under his new proof expression, which stays byte-identical |
| Save starts from the build the page read | under his two new `teamBuffs` lines in `saveAsBuilds` |
| **new: a plan's panel is not saved over a derived one** | `teamPage.derived` (`teamOptimizerPage.ts`), one condition where he fills `teamBuffsBySlot` |
| lazy routes, `#wt-app`, chunk reload, storage guard | `main.ts`: his two guide routes load lazily like the other info pages |
| the build card's address | moved with his rewrite from `CalculatorBuildCard.vue` to `buildCard/BuildCardWatermark.vue` |
| wuwa_calc's credit | `InfoCredits.vue`: its own section under his new layout, his `THANKS` list untouched |
| the product's name on Legal | `LegalView.vue`: eight places in his text, and the page description |
| plus pages menu, presets hooks, inventory chips and sort, the share strip | `navSections.ts`, `CalculatorRotations.vue`, `InventoryEchoesBrowser.vue`, `Calculator.vue`: merged with every plus line in place |
| `public/sitemap.xml` | plus's six addresses plus his guides hub and 13 guides on the plus address (his `guides.test.ts` reads the file) |
| plus's "No rotation for … yet" panel (`presets/RotationsEmptyState.vue`) | **retired.** His #690 adds his own empty state to `CalculatorRotations.vue` with the same test ids (`rotations-empty-presets`, `-create`), so both panels showed and each button existed twice. His stays, with "How rotations work"; plus's two lines left his file. Import is behind ⋯ again |

**Buff plans with auto team buffs.** The search scores a plan on the panels the plan sets. The row shown is still the
Team page's figure with those builds worn, where a derived panel follows the builds: a member wearing Moonlit Clouds
turns it on for the next one, as the plan assumed. Why the new hook: a derived panel names the team, and the resolver
keeps a panel that does as the player's own. Saved into a build, it would stop following the builds from then on.
`teamOptimizerOnPlus.test.ts` goes red without it (`["panel", "derived"]`). A panel the player set is saved as he
wrote it. Not done: his "team buff changes" lines list what the plan asked for, not a re-read of the derived panels.

**On a phone:** `phone.css` § 37. § 3's echo card grid had caught his v3 loadout card, so content ran over the next card
and the new "Already equipped" pill sat off screen; one card to a row below 640 px. The build card's layout picker cut
"Showcase" and its opacity slider ran off at 360 px. His guide drawer came out 360 px on a 390 px screen wherever
scrollbars take room (his own spec, which his CI never runs: it has no shard for root-level specs). His info pages and
guides needed nothing.

**His "Also on …" against plus's worn rules.** `echoes/equippedBy.ts` reads the inventory's `equipped` map: the echoes
on each character's active build. A build pinned to a team but not active, which Build my team and Whole account leave
by default, does not show there, so a loadout can read as free of other wearers while a pinned build holds the echo.

**Hunt round 2 on Optimize team (2026-11-09, report `wto-wt/b3/reports/3d-optimize-team.md`).** Five more hooks in his
files, each one line or a short marked block that calls a plus module:

| Hook | Where in his files | Plus module |
|---|---|---|
| a stat floor row with no stat picked is not a floor | `workers/optimizerRun.ts` (`plainMinStats`), the bar's count in `OptimizerWorkspaceSetup.vue`, the "minimums" chip in `TeamOptimizerSetup.vue` | `optimizer/statFloors.ts` |
| the Edit drawer edits the build the team pins | `optimizerSettingsStore(useCharacterStore())` in `CalculatorOptimizerEchoSetPassive.vue`, `CalculatorMainEchoBuff.vue`, `CalculatorOptimizerMinStats.vue`, `useOptimizerEchoBuffs.ts`; `provide` and the drawer's line in `TeamOptimizerSetup.vue`; `await loadBaseline()` first in `run()` | `teamContext/optimizerSettingsScope.ts` |
| a run's sets, main echoes, minimums and advanced settings are its own | `OptimizerWorkspaceSetup.vue`: `if (props.embedded) return` before its store write, and the `initialChoice` prop | same |
| a pick that is the build of today is not saved again | since Ryan's ADR 0061 his `savePlan()` (`saving` / `unchanged`) does it; plus keeps only the results page's line (`TeamOptimizerResults.vue`: no Save button when nothing would be saved, `NOTHING_TO_SAVE`). `slotsAlreadyWorn` and its helpers were removed in batch 5 | `teamContext/teamOptimizerSave.ts` |
| a tab older than the site reloads once | `useTeamOptimizer.ts`: `onWorkerFailed` on the search, the count worker's `onerror` | `perf/chunkReload.ts` `workerFailureMessage` |

The drawer's echo buff switches are the only thing it saves, on the pinned build when that is not the active one (the
calculator's Optimizer reads them when that build is active), and the drawer says so. Auto team buffs keep a snapshot of
a pinned build, which is why `run()` reads the records again. The light-theme stat tile icons are a rule at the end of
`a11y/a11y.css`. Not done: leaving Optimize team still drops a run without a word, and the search's scorer still drops
a per-action weapon passive override (his Discord alert is untouched).

## Ryan's #693 to #725 on plus (sync of 2026-11-16)

Merge 8ea567f0 (upstream 3792a442, 16 commits, 139 files). Version 3.8 is in: the resonator Lily and the pistol Lullaby,
with her frame data, rotation presets and substat weights. With it came his substat roll values on the Echo Insights
panel (#693), picker filters remembered per character (#709), a delta that did not move printed as a plain "0.0%"
(#703), "Already equipped" on a loadout you wear (#705), the set icon on echo rows (#708), Hide impossible on by default
for team buffs (#701), and two calculator fixes (#699, #700). He changed no dependency, build or CI file. Report:
`wto-wt/b4/reports/sync.md`.

**Hooks.** Ten of his files had changed on both sides. Five merged on their own, five conflicted, four of those where
his new import and a plus import landed on the same line. Every plus line in the ten is the line it was: the changed
lines of `git diff 186c54f6 80a4d09b -- <file>` and of `git diff upstream/master 8ea567f0 -- <file>` are the same set
in each. The other 77 files of his that plus edits were not touched by this merge.

| His file | Plus hook | Now |
|---|---|---|
| `cli/index.ts` | the import and the `registerPlusCommands(program)` call | kept, under his new `parseIdOption` |
| `public/sitemap.xml` | plus's address on its 20 pages | kept, with his two new dates (home 2026-11-11, `/updates` 2026-11-16). He added no page |
| `src/calculator/attacks.ts` | the Glacio Chafe `console.log` taken out | kept out |
| `src/calculator/stats.ts` | `mergedSelfBuffsForBreakdown` is the sums the final pass used | kept; his `countStatSteps` fix is higher in the file |
| `CalculatorCommandBar.vue` | `:data-damage-type` on the Live Result Bar's hero (`phone.css` reads it) | kept |
| `CalculatorEchoInsightsPanel.vue` | `<EchoLabEngineHook>` and its import | kept as the last child of the open panel, now under his roll table, "Try a change" and footnote instead of under his old two lists |
| `WorkspaceWeaponPanel.vue` | the Baseline badge on the equipped row, the footnote's last sentence, `ownedWeaponCandidate` for the scored rows | kept; his rows now print through `signedImpact` |
| `TeamOptimizerResults.vue` | Save only when there are names to save, `NOTHING_TO_SAVE` | kept; his "vs current" now prints through `signedPercent` |
| `TeamOptimizerSetup.vue` | `floorCount`, the drawer's scope line and `provide`, `:initial-choice` | kept |
| `src/stores/settings.js` | `lodash/merge` instead of the whole of lodash | kept; his `setCharacterFilters` and `setGlobalFilters` use no lodash |

**Lily.** Plus code never named her. A kit Riley's engine has and the app lacks is found by `notInApp()` against the
app's own character list, so the rankings, Sync my teams, Build my team, the Tower check, the energy check and the
weapon page started to take her teams the moment her folder arrived. Thirteen tests did name her, as the one absent
kit. They now hold a kit back themselves: `rileyHeadless(source, guard)` and `createRileyClient({ notInApp })` take the
release guard as an option, the app's list by default, and the plain-data tests name a made-up resonator. The stock
presets, breakpoints and materials leave her out until they are regenerated: `manifest.notInApp` says `["Lily"]`, and
two tests stay red on that until then (`costToMax.test.ts`, `wuwaCalcPresets.test.ts`).

**Numbers.** Only Sigrika moved, and only through #699. Sound of True Name's 5-piece bonus is +20 % Crit Rate for Echo
Skill damage, and he had it on every attack. She wears five pieces, so her Crit Rate reads 76.9 % where it read 96.9 %,
and her rotations and teams are 0.2 % to 0.8 % lower. Shorekeeper's Build Score went from 22.71 % to 22.69 % (#718, her
Energy Regen weight). #700 moved nothing, because it makes Schemata of Runes and Soliskin Vitality exclusive when a
switch is flipped, not when a saved build is read. A build saved with both on keeps both, and reads about 6 % to 10 %
higher than with one.

**One more roll, twice on one panel.** His table and plus's Engine view both say what a roll of a substat adds, a few
lines apart, with slightly different figures. On one rotation the two methods agree to the hundredth of a percent
(Xuanling: Crit DMG +4.37 %, Heavy Attack DMG +2.66 %, Crit Rate +2.46 %, ATK % +2.36 % from both). On a page they
differ because they measure different things: his reads the Live Result Bar's target on the character's own enemy and
prints damage, plus reads the best rotation on the ranking enemy and prints a percent. Nothing was removed in this sync.

**Five plus specs went red, none of them in his CI**, from three causes. Two quoted his "+0.0%" (`optimizerExact`,
`teamOptimizerPhone`). One checked a layout only the Lily team had (`rankings`, under "Things learned"). Two looked for
the Engine view on the first screen (`echoLab`, `damageAnatomy`): his table put about 500 px above it, and the sidebar
that holds the panel is sticky. On a desktop 900 px tall the view, and his own "Try a change", now come up only in the
last quarter of the Echoes screen's scroll. The specs scroll to it; where the view should sit is an open question.

**Things learned.**
- **A test on "the top row" inherits what is special about the top row.** The phone detail's "Back and Import on one
  line" held only because the top team had Lily, which hid the build link. Every other team had its four controls on a
  line of their own, on production too. The spec now checks the layout every team has.
- **A plus spec that quotes his text breaks when he rewords it.** #703 dropped the sign from an unchanged delta in 30
  files. After a sync, grep the root-level specs for the strings his diff removed.
- **`cy.contains(selector, text)` reads the selector's own element.** A container's text runs sibling spans together
  ("12,3450.00% vs current"), so a pattern that must not follow a digit never matches there. Read the one span.
- **To list what his diff adds, diff from the merge base.** `git diff 80a4d09b upstream/master` also counts every line
  plus changed as one of his additions. `git diff 186c54f6 upstream/master` does not.
- **A sticky column taller than the screen hides its lower end until the page is nearly scrolled out**, and one
  `scrollIntoView` stops short of it, because the column sticks under the scroll. A hook at the end of one of his
  panels moves every time he adds to the panel: after a sync, look at where each hook ended up, not only whether it
  renders.
- **A candidate that moves nothing still needs a look.** #700 was on the list of commits that could move a number. It
  moved none, and the reason was a saved build the rule never reads.

## Version 3.8 data — Season 42's HP, the banners, Today, and what to re-read at each version (batch 4, lane "data-38", 2026-11-16)

Nothing here is a new page: it is the dated data behind `/endgame`, `/convene`, `/today` and `/weapons`, brought to
game version 3.8 (live since 2026-11-12), and what that showed about each source.

| Page | What was stale | Now | Source (read 2026-11-16) |
|---|---|---|---|
| `/endgame` | Season 42 shipped on its first day without floor HP | `data/toa/s42.json` has the sheet's cycle 42 block (re-run of `toa_sync.mjs --season 42`); teams are timed, the plan is back | ChemX32's sheet, tab "ToA HP Charts" |
| `/convene` Banners, advisor | the seed ended with 3.7's second phase (Nov 11): nothing running | 3.8 Phase I: Sigrika, Qiuyuan, Solsworn Ciphers, Emerald Sentence (`emitBannerSeed.ts --update`: notice 5754, release 5783), plus Lily's banner and Lullaby's, hand-entered | Kuro 5754 (text), 5736 (image) |
| `/today` | missed the running 7-day login event, did not know the Nov 26 double drop, no end date for 3.8 | reads "✦Duration✦ <dates>" on one line; `rules.json`: `versionEnds["3.8"]`, two `manualEvents`, `checked` | Kuro 5783 (text), 5736 (image) |
| `/weapons` Selector | "Selector list for 3.7, last checked 2026-10-26" | both standard lists re-read for 3.8: unchanged, stamped 3.8 | Kuro 5783 |

**Kuro's news feed has holes, and the calendar now says so.** The Convene notices in the feed (text) are all the
generator can read. Missing from it, each named by its version's patch notes: version 3.2's first phase (Sigrika's
first run: there is no Convene notice for that phase at all) and, since version 3.6, the own banner of most new
resonators and their weapons (Jingran, Hsin, Suoming, Lily; Qingxiao's still had one). Kuro announces those in the
"Update Content | Version N" image post instead. Consequences:

- **A banner with no earlier run in the feed is not a first run.** The Banners tab used to badge it "First run", which
  made Sigrika's 3.8 rerun one. `runInfo` (ConveneBannersTab.vue) gives such a card no badge and the line "No earlier
  run in Kuro's news, which misses some banners."; a rerun the feed holds reads "Last run in Kuro's news: …". One line
  under "Running now", one sentence in the pull advisor's intro and the History footnote say the list is what Kuro's
  news holds.
- **Hand-entered banners: `convene/data/bannerManual.json` + `data/shippedBanners.ts`.** One record per image post,
  keyed by that post's article id (the card's "Kuro's notice" link opens it), holding what the image states: banner
  title, 5-star, 4-stars, the Duration line. `SHIPPED_BANNERS` = generated seed ∪ hand-entered records, and the four
  readers that used the seed alone take it (`convene/ui/useConvene.ts`, `today/useToday.ts`, `ai/tools/convene.ts`,
  `ai/tools/today.ts`). `bannerSeed.json` stays generated: never add to it by hand (a full regeneration would drop
  the row without a word). Same rule as Today's `manualEvents`: Kuro's text wins (a text notice of the same banner
  folds into the same card), released content only (enter a banner once it has started; 3.8's second phase and the
  Reverb banners on the same image are not entered). A hand-entered 5-star the app does not carry yet has no key
  (initials on the card, "The calculator doesn't have this item yet." in the advisor) until the app's own sync adds
  it; `banners.test.ts` takes the expected key from `allCharactersList` / the weapon lists, so it holds on both sides
  of that sync. The strict test on the generated seed (every featured name resolves) stays strict.

**Today.** `durations.ts` reads three Duration forms now: "✦Duration: <dates>", a lone "✦Duration✦" with the dates on
the next line, and "✦Duration✦ <dates>" on one line (3.8's "Gifts of Bygone Dreams"). The Endstate Matrix row never
names a version Kuro has not: inside a cycle the next update is the live version + 0.1 ("Resets with the 3.8 update"),
in the cycle's last version it reads "Ends with version 3.8, ≈ Dec 22" and its overdue state says "A new version is
out" (2.8 was followed by 3.0). `__fixtures__/patch38.json` is article 5783 cut after its events.

**What to re-read when a version goes live** (each has a test that goes red until it is done, tied to the newest
release time in `bannerSeed.json`):

1. `npx tsx src/sim/convene/tools/emitBannerSeed.ts --update` after the first phase starts (and again after the second).
2. Open that version's "Update Content" image post and its patch notes. Banners in the image with no Convene notice →
   `bannerManual.json`. Double drops in the image only → `today/data/rules.json` `manualEvents`. "…, before
   maintenance" → `versionEnds`. Then `checked` (`today.test.ts`: the newest version has a stated end and `checked` is
   on or after its release).
3. `weaponValue/data/pools.json`: read the patch notes for the Standard Convene lists, stamp `gameVersion`, each
   Kuro-sourced pool's `version` and `checked` (`weaponValue.test.ts`).
4. A new Tower of Adversity season: `toa_sync.mjs` (wuwa-tools `endgame/README.md`), and again once the HP sheet has
   its block. Season 42's arrived a week in. Per-slot HP has repeated since cycle 40: Seasons 41 and 42 have the same
   six totals, and Hazard 4's two bosses are one fight this season because both resist Spectro.

Falls due: 2026-12-03 10:00 server time, 3.8's second phase (seed `--update`; its three reruns should come as a text
notice, the Reverb banners may not). 2026-12-07 04:00, Season 43 (`toa.test.ts` pins `[41, 42]`, and `toa.cy.ts`'s
ended-season tests expect "S43" to be the season still due). 2026-12-22 04:00 UTC+8, 3.8 ends and with it Endstate
Matrix cycle 2: `rules.json` `matrix` needs the next cycle from Kuro's post.

Tests that keep a state alive after the data moved on: `toa.cy.ts` takes the HP out of the shipped season file on the
way to the page (`seasonBeforeItsHp`, a `cy.intercept` on the dev server's module) for "HP not published yet", so the
test does not flip when a block arrives or a new season ships without one.

Contrast on the Convene tabs: the lines this lane wrote or rewrote (the note under "Running now", a card's run line,
the History footnote, the advisor's source sentence) are `text-base-content/80`, 5.0 to 1 or better on light, dark,
nord and pastel; `conveneTracker.cy.ts` measures them on three themes. `/70` gave 4.2 on dark, `/55` 3.0 to 4.0 on a
card. The tabs' other muted text is still at `/50` to `/60` and below AA on dark and nord: the plus text floor
(`a11y/a11y.css`) is scoped to plus pages and `/convene` is Ryan's page with plus tabs on it.

## A second check of the 2026-11-10 fixes — data, a male Rover, the Tower (batch 4, lane "verify-b", 2026-11-16)

Each fix shipped on 2026-11-10 had been checked once, by the agent that wrote it. This lane used the site again as a
player would: a second tab, a restored tab, a run still in flight, an account that plays the other Rover, the clock past
a season's end. What it changed, and the rule behind each change.

**Delete your data reaches every tab.** `sessionStorage` is per tab, so the tab that deletes cannot reach what another
tab keeps there, and that tab's pages hold the account in memory. After a Delete the other tab's Ask sheet still showed
the conversation about the deleted account, its copies of the ranking and the investment plan stayed, and an Energy
check still running there wrote the deleted teams' measurements back into `localStorage` when it finished.
`deleteAccountData` (`storage/deleteAccount.ts`) now ends by writing a stamp, `wtplus:account:deletedAt`, and marks it
as acted on in its own tab (`wtplus:account:deleteSeen`, sessionStorage). `installDeleteWatch` (PlusShell, before
anything reads a tab copy) does two things with it:

- on load, a tab whose seen mark is not the stamp drops every session key the rules say goes (`honourDeleteElsewhere`:
  the Ask chat, the saved results' tab copies, the open team). This is the tab a phone put to sleep and restores later
  with its sessionStorage: no `storage` event ever reaches it;
- on the stamp's `storage` event, a tab that is open drops the same keys and reloads, as the deleting tab does 1.5 s
  after its toast. The reload is what ends a check in flight and empties the page caches (the Energy check keeps every
  measurement it loaded in a module Map and writes the whole Map back on its next save).

A chat started after the Delete carries a seen mark equal to the stamp, so it stays. In the deleting tab the same keys
go once more on `pagehide`: a check that ends inside the 1.5 s before the reload would otherwise write its result after
the sweep. Both names are in `STORAGE_RULES` as bookkeeping that stays.

**One Rover, two keys, at every bridge from wuwa_calc.** Riley has one Rover per element; everything read off his run
names her by the female key (`appKeyOf`), and an account holds one form. The first fix (52cdb575) covered the loops and
the stock teams. Five bridges still wrote or matched the female key:

- `reslotActions` (Sync my teams, both the page's and the CLI's writer) matched a saved team's members by exact key, so
  the team List Presets had just saved under the male key was refused: "does not hold the same three characters as the
  rankings row". It now matches by kit (`sameKit`, rankings/rileyNames.ts); `preparedForTeam` re-keys the prepared
  team's members, handoffs and member loops to the keys the saved team holds, and `preparedForAccount` gives a new
  import the form the account plays (`accountKeyOf`). A member's own loop is saved on the record the account has;
- `plansForTeam` (buildTeam/plans.ts) joined wuwa_calc's pick to a member by exact key, so a male Rover got no pick: he
  read "Your current build" and "no measured need", was labelled Main DPS and was served echoes first. Matched by kit
  now, and the plan carries the member's own key;
- `teamSpecOf` reads a Rover named in a `?members=` link as the form the account plays. Team rankings' "Build from my
  echoes" names the female key, and the page opened on a character the account does not have.

- `scanCandidates` (the Energy check's scan of every composition the account can field) filed a male Rover's nine
  compositions under the female key: "not set up" for a Rover who is, and a team row of his never found its measurement.
  It takes the account's key for each member now (`memberKey`, passed by the page and by `cli er`);
- `rileyTeamTarget` (the assistant's team argument given as a wuwa_calc team key) names the account's form too, so the
  player's saved team of the same three is found.

`sameKit(a, b)` is the question to ask whenever a key that came from a wuwa_calc name meets a key from the account.
Left as they are, display only: `/rotation`'s stock tiles and the cue card's portraits show the female form.

**An ended season waits for nothing.** `planEmptyText` (endgame/planEmpty.ts) is the Plan tab's sentence while there is
no plan. The day after a season ends it read "The plan comes once Season 42's floor HP is published" (or, with the HP
in, "Check your teams first." beside a button that is off). An ended season is asked first and names the season that
is due.

**Checked and holding**, each tried in the browser at 412 and 360 px, 130 % text: Delete in one tab (storage,
IndexedDB, every page, Back four times, an empty account twice, a ranking in flight); an echo a saved build holds
(the chips and Feed candidates after a build is saved elsewhere, two builds holding one echo, the assistant's
`echo_lab` and `search_inventory`); a season without floor HP with last season's check and a logged clear in the
browser, on its last day, in `cli toa` and `toa_check`; stars under the old name; Cost to max held at the top for 10 s
on three characters, through the palette too; Back on Options and Play along after an in-app move; the stat tile icons
on light, pastel and nord; the member card's name; the three "numbers" labels.

**Back on the first page of a visit** (`shell/sheetHistory.ts`). The Back guard cancels a router move, and a page
opened from a bookmark or a shared `/rotation#chars=` link has none behind it: Back with the Ask sheet, Options or
Play along open left the site. A browser hands Back to a page only when an entry of that page's own is behind the
current one, so one is made on the tap that opens the sheet (a `watch` with `flush: "sync"`, so it is still that tap),
and only where the router's state says nothing of the app is behind (`history.state.back == null`). The page then has
two entries with one address and one router state: B, marked as a base, and P, the pad the player is on.

- Back from P lands on B. With a sheet open it is closed and the page goes forward to P; with none open the Back is
  passed on (`history.back()`), so leaving the site still takes one press.
- vue-router is never told of a move between P and B: to it they are one route at one position. The listener that
  keeps the event from it is put on the window when `askBackGuard.ts` loads, not when a guard is installed. A window's
  popstate listeners run in the order they were added, and `main.ts` imports the app before it creates the router.
  Added later, the router heard of the move first and finished it in a microtask before this listener ran, which then
  no longer knew where the page had been: Back stayed on the page with the sheet still open (seen in the browser, and
  the reason for the module-level `createSheetHistory`). `cypress/e2e/sheetBackFirstPage.cy.ts` goes red if that order
  is ever lost.
- A second opening adds nothing (the entry is a pad already). Where an entry of the app is behind, nothing is added and
  the router guard does the work, as before. In a tab with nothing at all behind the page, the passed-on Back has
  nowhere to go and the page stays: leaving then takes one more press. Not checked: a phone's real Back button, which
  a test here cannot press (Chrome skips entries a page adds without a tap; this one is added on a tap).

## Automatic backups — the whole account kept in this browser, and a copy out through the share sheet, `/backups` (batch 4, track "auto-backup", 2026-11-16) — `src/sim/backup/`

The account lives in one browser's storage. Before this, the only copy was a file the player had to remember to
download from Settings. Writes were already guarded (the two "Writes that hold up" rounds): a refused write takes the
save back, two tabs stay one account, an import is checked whole before its first write and keeps the builds worn in
Build history, Build my team / Whole account / Sync my teams each have an Undo. Not guarded: the account as a whole
against the browser losing its storage, an import's teams, levels, other builds and unworn echoes, a bulk delete, and
the records only plus keeps (they were in no file but Convene's own export). Report: `wto-wt/b4/reports/auto-backup.md`.

| Piece | Role |
|---|---|
| `backupStore.ts` | the store seam, the pattern of `persist/resultStore.ts`: IndexedDB `wtplus-backups` v1 with `meta` (id, when, why, content hash, sizes, what is inside) and `data` (the file, gzip bytes or text). `add(meta, data, replacing?)` is one transaction: nothing is stored when the id is there (two tabs, one backup a day), and the backups that make room go in that same transaction or not at all. `memoryBackupStore()` for the tests; `dropBackupDatabase()` for Delete your data. Imports nothing |
| `codec.ts` | gzip through the browser's own `CompressionStream` (a 362 KB account is 39 KB), plain text where there is none. No dependency |
| `backupFile.ts` | what a backup is, as one file: **Ryan's own export, made by his `getExportData`**, plus one top-level field `wtplus: { v, madeAt, reason, keys }`. `BACKUP_PLUS_KEYS` is every rule of `STORAGE_RULES` whose `backup` is "account". `contentHash` is over the content alone (not when or why), and over a file as written, so a later build that stops keeping a record does not read old backups as damaged. `parseBackupText` takes one of ours or his plain export, and takes only those four keys from a file: a file is never a way to write another key |
| `storage/deleteAccount.ts` | each `StorageRule` now also says `backup`: `export` (his three stores and the data version), `account` (in a backup: the Convene pull history, the logged Tower clears, the Echo plan, the album-import record), `copy`, `cache`, `preference`, `session`, `marker` (none of them in one) or `secret` (the assistant's API key: never in a backup or a file). The type makes a rule without a decision a compile error; `deleteAccount.test.ts` pins both lists by name |
| `counts.ts` | "24 characters · 258 echoes · 3 teams · 40 saved builds · 0 pulls": a character counts once a weapon is equipped (My account's "set up"), saved builds are his builds list, pulls go through Convene's own decoder. `isEmptyAccount`: none of the four |
| `retention.ts` | pure. The newest 7 daily; of the older daily ones the newest of each of the 4 most recent weeks; the newest 20 taken before something or by hand; all under 12 MB as stored, oldest first, never the one just written |
| `autoBackup.ts` | `createBackups({ store, now, cap, channel })`: `take(reason, capture)`, `read(id)` (both halves there, the bytes unpack, the content still gives its hash: else "damaged"), `list`, `remove`, `clear`, `available`. Never throws into the app. Every change is told to the other tabs (a BroadcastChannel) and to the list on screen (`backupsChanged`) |
| `liveCapture.ts` | the account as stored now through his export code, `takeNow(reason)`, the current account as file text (Download and Share work where the browser keeps no backups), and the start of the bulk guard. Apart from `autoBackup.ts` so that module never imports his `settingsBackup.ts` |
| `install.ts` | the only part in the main bundle (PlusShell): a 4 s timer, a visibility listener (again after an hour: a home-screen app stays open for days) and one lazy import. `backupAllowed()`: under Cypress the backups stand aside unless a spec sets `wtplus:backup:e2e`, as the welcome card does |
| `importHook.ts` | two lines in his `applyImportedDatabase`: `beforeAccountReplaced(raw, getExportData)` after his checks and before his first write reads the account on the spot and keeps it as "Before an import"; `.restore()` after his last write puts the plus records back one tick later, so his stores are in storage first and a full browser refuses these rather than them |
| `plusRestore.ts` | the plus records of a backup. **The pull history is merged, never replaced** (`mergeIntoHistory`, Convene's own): pulls are facts, the game drops them after six months, and a restore must not lose one made since. A history this build cannot read is left alone. The clears, the Echo plan and the album record go back to the backup's, removed when it had none; a record the file does not list is not touched |
| `restore.ts` | `restoreBackupText`: read and checked first (not a backup, a newer format, stores that do not parse: refused with today's account not even saved), then `takeNow("before-restore")` (a browser that keeps backups but could not store this one stops here), then his import, then the plus half. `inspectBackupText` counts what is inside after his migrations, for the confirm |
| `bulkGuard.ts` | a backup before a bulk delete, with no line in his files: `$onAction` on `inventory.deleteEcho` and `teamRotations.deleteTeam`, which his Delete selected, Delete all trash, Wavescan Replace and Teams' Delete selected all call in a loop. The account is read before the first delete and kept once the burst reaches 5 echoes or 2 teams (1.5 s without another ends it) |
| `outside.ts` | Download (`.json`), Share (`navigator.share` with a File, offered only where `canShare` says yes), and `wtplus:backup:state`: when a copy last left this browser, and an automatic backup that could not be stored |
| `BackupsView.vue`, `BackupStatus.vue`, `BackupCopyFirst.vue`, `useBackups.ts`, `backupText.ts`, `backup.css` | the page, the status card (page / Settings / My account), the button in the Danger Zone, their state, their words, their styles (`.bk-`) |

**Where it is.** A page, `/backups` (Tools+ menu, palette: "backup" opens it, Settings › Backup & restore is the next
row). Not a panel inside Ryan's Backup & Restore: eleven backups with four buttons each under his three cards would be
a screen and a half of scrolling on a phone before the first row, and a page is found from the palette and linked from
My account. Settings › Backup & Restore gets the status card under his cards (one line in `SettingsView.vue`, like
Saved results), My account gets the line alone under Today, and both link to the page.

**When a backup is taken.** The day's: 4 s after the first load of a day on which the content hash differs from the
newest backup's. So it holds the account as the last session left it, before today's first change. Before an import
(his Settings import, text or file, classic or v3), before a restore, before a bulk delete, and by hand. Never of an
empty account, never twice for the same content. An account that was deleted keeps its pull history (Delete's own
rule), and that is still backed up.

**Restore.** The confirm says what is replaced and with which backup, that today's account is saved first, and what
happens to the plus records; the list is two short lines because the dialog's list box scrolls past 12 rem. Then the
page reloads, as after a Settings import. A second tab follows through `crossTabSync` without a reload. **Restore from
a file** takes a `.json` or `.txt` copy, or his plain export (then the plus records stay as they are).

**A copy outside.** Download is a `.json` that imports on plain wutheringtools as it is: his import reads `meta` and
`data` and ends with the same three stores as from his own export (`restore.test.ts`). **Share sends the same text as
a `.txt`.** Browsers share files of a short list of types (MDN, `Navigator.share()`, "Shareable file types"): `.txt` /
`text/plain` is on it, `.json` is not, and a file that is not is blocked. The line "Last copy saved outside
this browser: 34 days ago / never" turns amber after 30 days, counts his own Download .json too (heard by its test id
from the Settings card, no line in his components) and then says what that copy lacks.

**A full browser.** With the origin's quota really hit (Chromium's `Storage.overrideQuotaForOrigin`), deleting the
oldest and writing again lost backups for nothing: a delete does not give its room back at once. So the oldest go only
in the transaction that stores the new one. In Chromium that swap is refused as well, which means a full browser keeps
the backups it has and takes no new one; the page says so until one is stored again ("could not be stored: this
browser has no room left").

**Delete your data** takes the backups (the database is deleted) and the outside-copy record: they are whole copies
of the account. The Danger Zone card offers "Download a copy first"; the confirm says the automatic backups go.
Deleting a Convene history says the backups made before still hold it.

Ryan's files touched: `utils/settingsBackup.ts` (one import, two lines in `applyImportedDatabase`),
`pages/SettingsView.vue` (one import, one tag), `components/SettingsDelete.vue` (one import, one tag), `main.ts` (one
route). `phone.css` is not used: every rule is the page's own.

Tried in a real browser: the day's backup on David's seeds (39 KB stored, 362 KB as a file); two tabs opened together
on one profile (one backup, both lists show it); Restore in one tab with another open on /teams (it follows); the
quota above; a damaged record (stored bytes overwritten: refused, account untouched); IndexedDB that throws on access
(the page says backups are unavailable, Download still works, a file restores after saying today is not saved first).
Not tried on a phone: the share sheet itself (no Web Share on this machine; the spec stubs it).

Gates: `backup/backupFile.test.ts` (what is in a file and what never is, his import reads it as his own, the hash),
`autoBackup.test.ts` (one a day, unchanged, empty, two tabs, retention, a full browser, no IndexedDB, damaged records,
the codec), `restore.test.ts` (real stores and plugin: a version 3 export through his migrations, pulls merged,
refusals that change nothing, the hook in his import), `bulkGuard.test.ts`, `install.test.ts`, `backupText.test.ts`,
`storage/deleteAccount.test.ts` (each rule's backup decision); `cypress/e2e/backups.cy.ts` (11 tests on a real
IndexedDB at 412 px and 130 % text, 360 px too), `deleteYourData.cy.ts`.

Left out: Build history and every Undo (copies of builds: a restore would write over the "Before a Settings import"
versions the import has just made, and the backups are now the whole-account history), this device's settings (as in
his export), an "after" backup of a bulk delete, scrubbing a deleted Convene history out of older backups, encryption
of a file (it holds the in-game UID the pull history is filed under, and no token).

## What each level is worth — which level-up to do first, in the `/account` drawer (batch 4, track "level-priority", 2026-11-16) — `src/sim/levels/`

The drawer's section under Cost to max. Cost to max says what it takes to raise a character; this says **which level-up
to do first**: every level-up left, what it adds to damage on the player's own build, and what it costs. Guides call it
skill priority; here it is computed on the build, the rotation and the team.

**What a step is.** Found before anything was designed: which levels the calculator stores, and which of them the
damage engine reads (`calculator/buildCharacterContext.ts`).

| Step | Stored (`characters[id]`) | Unset means | The engine reads it as | A step here |
|---|---|---|---|---|
| Character level | `characterLevel`, one of "1", "20", "20+", … "90" ("+" = ascended at that cap); shared by every build | "90" | base HP / ATK / DEF, and the level term of every hit's defence factor | yes, by the game's caps |
| Weapon level | `weapons[<weapon>].weaponLevel`, the same strings; part of a build | the weapon's last level (90; 70 for a 1★ / 2★) | the weapon's ATK and its second stat | yes, by the game's caps |
| Forte skills | `talents.basic / skill / forte / liberation / intro`, 1–10; shared by every build | 10 | each attack's multiplier at the level of its own skill | yes, one level at a time |
| Stat bonuses, inherent skills | switches in the build's `buffs` (`StatBonus…`, `InherentSkill…`), not levels | off | self-buffs | no: one line under the list says so (Cost to max prices them) |
| Outro Skill, Tune Break, echo skills | nothing | — | one fixed multiplier | no: nothing to level |

A level or weapon step runs to the next cap and carries the ascension it stands before ("70 → 80" pays the ascension at
70, then ten levels of EXP; "70+ → 80" is EXP alone), so every step ends on a value the calculator's own picker writes.
From level 1 that is 59 steps: 7 + 7 + 45 (a weapon that stops at 70 has 5).

| Piece | Role |
|---|---|
| `levelSteps.ts` | pure: `levelsToday` (what the calculator saved, each gap filled as the calculator fills it and flagged in `assumed`; or level 1 across the board), `nextStep` / `trackToTop`, `withLevels` (the record the engine reads: the three fields the pickers write), `stateFrom` / `parseLevels` (levels given by hand), `sumCosts`. **No cost is tabled here:** a step costs Cost to max before it minus Cost to max after it (`costToMax` twice), so a track's steps add up to its figure there to the credit, and every step from level 1 adds up to Cost to max from level 1 less the inherent skills and stat bonuses (4,460,260 − 630,000 for Camellya and Red Spring). EXP items are rounded up once over the summed EXP |
| `levelPlan.ts` | async, time-sliced (`slicer`), cancellable: the gains. Own = the roster ranking's best rotation through `calcCharacterRotationDamage` at the ranking enemy, as `scoreRotation` does, on `withLevels`' copy. Team = the invest plan's `createTeamScorer` (`teamFor` / `buildBlock` / `impact`), so a team figure is exact or absent with its reason. `rows` = each track to its top alone; `path` = the order; `everything` = all of it; `inert` = tracks that move nothing |
| `levelWorth.ts` | pure, free of the engine: the plan's shape, `basisOf` / `compareWorth` (the ordering), `inertText`, `assumedWords`, `pathHeadline`. Split out so the view model, the CLI's printer and a Cypress spec can read a plan without bundling the calculator |
| `levelsView.ts` | pure: the words and figures (`gainText`, `costText`, `gainChips`, `basisLine`, `pathHow`, `headlineText`, `everythingText`, `inertLine`, `smallTeamLine`, `NOT_MODELLED`, `ORDER_BLIND`), shared by the drawer, the CLI and the assistant |
| `LevelsWorth.vue` | the section. Loads the cost table (`materials/materialsData.ts`), scores once the section has been on screen (`IntersectionObserver`: a drawer opened and closed above it scores nothing), the order only when its view is opened |
| `levelsCli.ts` | `npm run cli -- levels <character> [--from 1] [--at level=80,liberation=6] [--team <t>] [--by gain]`: two tables, or JSON without the engine's working states |
| `ai/tools/levels.ts` | the assistant's answer: a mode of `weapon_value` (`show: "levels"`, `levels` = where the character stands) |
| `account/AccountCharacterDrawer.vue` | mounts it under Cost to max; `SECTION_TARGETS` lets a link open the drawer at `cost` or `levels` |
| `shell/paletteCommands.ts` | "What to level first: <name>" (`/account?focus=<key>&section=levels`), found by "skill priority", "which skill", "level up" |

**Two views of the same steps.** *Each on its own*: one line per track taken from the starting levels to its top
("Resonance Liberation 6 → 10"), the biggest gain first, each with its Shell Credits, EXP items, ascensions and a fold of
materials; then all of it together, which is more than the lines add up to because level-ups multiply. *Level in this
order*: a path that takes the best next step, scores the build again at the new levels, and so on to the top, with a
running gain and bill and a headline ("The first 3 steps give +7.6% team damage for 81,500 Shell Credits."). The first
twelve steps are on show; the rest sit behind "Show all".

**Rules, and the calls behind them:**
- **The order takes the step with the most gain per Shell Credit, not the biggest gain.** Steps are not the same size.
  By the biggest gain a ten-level weapon step (+6.2 % team for 496,480 Shell Credits) goes before one Resonance Skill
  level (+3.7 % for 30,000), and the order contradicts the list, whose top line is that skill taken to 10. Per Shell
  Credit they compare, and the order reads like the advice players give: cheap Forte levels first, the last level of a
  skill late. The line above the order says how it is built. `pathOrder: "gain"` (`--by gain`) is the other order, one
  tap away in the drawer ("Order by the biggest gain instead"): the same steps to the same end, the biggest jumps
  first. Shell Credits are the one cost every step shares; with no drop rates in the table, materials cannot be
  weighed against each other.
- **What the steps are ordered by** (`basisOf`): the team's damage where the character has a team figure (a support's own
  damage says little), their own without one, and healing or shield strength for a rotation that heals or shields for
  more than it hits at the starting levels (Verina's Healer Rotation). Every row still carries the other figures, each
  with what it is a percent of ("team", "own", "healing").
- **Level and Forte levels are shared by every build; a weapon level belongs to one.** When the strongest team pins a
  build other than the active one, level and Forte steps keep an exact team figure (the pinned build reads the same
  `characterLevel` and `talents`) and the weapon step has none, with the invest plan's own reason ("the team runs
  Camellya's "Team build" build"). "All of it" for that team leaves the weapon step out.
- **A step that moves nothing** (no damage, healing, shield or team change, to the last bit) is not shown as "+0.0%":
  "not used in this rotation (<rotation>)" for a Forte skill, "changes nothing on this rotation" for a level. It keeps
  its cost, goes last in the list and is left out of the order, which names it.
- **Nothing saved is most accounts.** The calculator saves a level only when its picker is touched, and runs level 90,
  Forte 10 and the weapon's last level otherwise: on David's account all 39 characters read as fully levelled. So the
  section opens on *From level 1* for a character with nothing saved below the top (as Cost to max does), the saved view
  says what is not saved and where levels are set, and a third start, **Other levels**, is a what-if on where the
  character stands in game: seven pickers that open on what the calculator counts, so an endgame account only lowers
  what is not there yet. It writes nothing and adds no storage key; the levels tried are kept per character for the
  page visit. Setting levels for good stays the calculator's job: a write from this drawer would be a new write path
  (two tabs, undo, build history) on a page that only reads.
- **A support's levels hardly move a team**, and the section says it when everything together is under 1 %.
- **The order does not know the game's unlock rules** (which Forte level opens at which ascension): no table the app
  reads carries them, and none is stated. `ORDER_BLIND` says so under the order, in the drawer, the CLI and the tool.
- **The assistant has no new tool.** The registry is at the 20 strict tools one request may carry, and its first twelve
  are pinned byte for byte (the prompt-cache prefix). `weapon_value` got a second mode instead; its two new inputs are
  required and nullable, so they count against the 16 union-typed parameters (7 used), not the 24 optional (21 used).
  With nothing saved the result tells Claude to ask where the character stands rather than answer "nothing left".
- **"What to invest in next" has no level row.** Every kind there is wired in six places (the filter chips, the row's
  title and link, the card's headline, the drawer row, the persisted plan), the list sorts by one bare gain while a level
  step is only honest beside its cost, and the plan would load the cost table on every `/account` visit.

Things learned:
- `savedProgressOf` keeps any level string that parses ("55"), and the engine has stats only for the fourteen the
  pickers write: any other reads as no base stats at all. `levelsToday` counts such a value as not saved.
- A team's rotation need not use what the character's own best rotation uses: Camellya's Normal Attack levels read
  +12.2 % own and +0.0 % team from level 1, because the team preset never plays them.
- A gain under 0.005 % printed "+0.00%" beside rows that are exactly zero; it prints "+<0.01%".
- A spec that imports a view helper bundles everything that helper imports: `levelsView.ts` importing the plan's types
  from `levelPlan.ts` pulled the damage engine (and its `node:` imports) into Cypress's webpack. Hence `levelWorth.ts`.
- `:ranking-teams="x ?? []"` hands a child a new array on every render, which a watcher reads as new data.

Gates: `levels/levelSteps.test.ts`, `levelPlan.test.ts` (a row equals `scoreRotation` / `scoreTeamCandidate` at the new
level and today's figure is the ranking's own; the running total at every step equals the build with those steps
applied; the first steps are the best per Shell Credit by brute force; nothing left, level 1, levels by hand, no weapon,
no rotation, an unused skill, a healer, no team, a pinned build, a table without the character, cancel and cap),
`levelsView.test.ts`, `levelsCli.test.ts`, `LevelsWorth.test.ts` (the section on a store of synthetic characters: it
waits for the roster, costs alone without a weapon, the what-if pickers), the `weapon_value` cases in `ai/tools/pageTools.test.ts` and
`ai/ui/toolSummary.test.ts`, the palette case in `shell/paletteItems.test.ts`, and `cypress/e2e/accountLevelsWorth.cy.ts`
(saved levels read against the cost functions, the order both ways, From level 1, nothing saved, Other levels with the
calculator's data unchanged, no weapon, the table failing to load, the palette's link, 412 px at 130 % text). Three
mutations were run against the unit tests and each went red: the weapon step keeping a team figure under a pinned build,
the order ignoring cost, a path step scored from the start instead of from the step before it. Checked by
hand against `cli calc`: Lynae at level 80 and 90 reads 1,362,236 and 1,536,724 on her saved loop, and the row's own
gain is that ratio (+12.81 %).

Left for later: the stat bonuses as steps (their keys map to the table's two tiers; a rotation action with its own buff
override freezes them, which needs handling first); the game's unlock order, once a source for it is in the materials
generator; a level row in the invest list, if the list ever shows a cost beside a gain; materials per step of the order
(the list has them per track).

## The 11-10 fixes, checked a second time — teams, pins, solvers (batch 4, lane "verify-a", 2026-11-16)

The pins fix (8802ecc0), the Energy Regen floor in Build my team and Whole account (4ede02b1, cc91e850, c8214d55) and the
four Optimize team hooks (ad5aa25b, ae06beb7, b17f20bf, 2b4a6007) each had one check, by the lane that wrote it. This
pass used the site: four accounts built from one export (a team that pins weaker builds than the active ones, the same
builds made active, a team that pins the stronger builds, the export as it is), every page read against Teams, a pin
moved in the tab and from a second tab, the pinned build deleted, a pinned build with an empty slot, each run saved,
reloaded and undone. All nine held on the pages they named. Five things next to them did not:

- **Build my team asked wuwa_calc at the active builds** (`buildTeam/buildTeamAccount.ts`). The pins fix covered
  /energy, /rotation, /endgame and `cli er`; Build my team's Plan step, the review's "wuwa_calc DPS … → …" and
  `cli build-team` still used `rileyAccountOf`. A team whose pins run 353,983 read "wuwa_calc · your echoes · 367,567
  DPS" there, the plan's 3-cost main stats came out for the other builds, and the figure after a Save counted a member
  whose box is not ticked on the active build. One rule now, `buildTeamAccount(team, …, { auto, drafts })`: a saved team
  at the builds it runs (`rileyAccountForTeam`), a ticked new build pinned in its slot's place (what apply.ts writes);
  three nobody saved at the active builds. Whole account's plans still ask at the active builds: it prints no wuwa_calc
  figure, so nothing disagrees on screen, but a pinned build with another weapon gets the active weapon's need.
- **Optimize team's drawer and a build read by name** (`teamContext/optimizerDrawerScope.ts`). The drawer's scope came
  from `team.buildIds[slot]` alone. A slot with no pin whose build the resolver finds by name ("Moonlit (Lupa +
  Galbrena)", David's own habit) is read by the Team page and the search, and the drawer wrote the active build instead:
  the 11-09 finding again, for the second way a team picks a build. `drawerScopeOf(team, characters, { slot,
  characterId }, auto)` is the build `resolveTeamBuilds` gives the slot. **It has one caller to gain:** the `drawerScope`
  computed in `TeamOptimizerSetup.vue`, a file the 2026-11-16 merge rewrote, so that line goes in after the merge.
- **Whole account stacked copies of a plan** (`buildTeam/account/accountApply.ts` `alreadyStored`, `storedBuildOf`). A
  chosen team nobody saved gets builds no team pins; with "Also make active" off nothing wears them either, so the next
  run planned the same builds and Save wrote "Account plan (2)", "(3)" … beside them, each an exact copy. A member no
  chosen saved team would pin, whose plan equals one of their stored builds (every build field, the worn build left
  out: that one is `sameEchoes`' question), is left out of a Save that would not make it active. The review counts them
  apart ("No new builds, 9 keep today's echoes, 2 already saved"), their card says which build holds the plan, and the
  count is not asked again once this review's own Save is in. With "Also make active" the build is still written.
- **Energy check's floor per character was read off the first team in the list** (`energy/energyCheck.ts`
  `characterFloors`, its `haveIn`). Since the pins fix a character has an Energy Regen per team. Two teams that share
  the need (a kit's own floor always does) and run different builds of her gave "has 287.0 % · ok · 2 teams" or "has
  250.6 % · short" depending on which was saved first. On a tie in the need the floor names the team whose build has
  less; /my-rankings' ER pill reads the same floor. The need, and every team's entry in `all`, are unchanged.
- **The assistant's wuwa_calc tools asked at the active builds** (`ai/tools/riley.ts` `rileyForTeam`). The 11-09 report
  named this seam and left it: `energy_check`, `team_rotation`, `build_team_plan` and `toa_check` ran on an engine bound
  to the export's active builds, so "Explain these needs" on a pinned team answered 367,567 DPS beside "build: Team
  plan" and the page's 353,983. A provider takes its account as an export, so a saved team's question hands it the
  export as that team reads it (`resolveTeamBuilds`), which is `rileyAccountForTeam`'s account and shares the page's
  memo; three nobody saved, and a team on its active builds, keep the one engine. `toa_check` (`ai/tools/endgame.ts`
  `seasonCheck`) gives each pinned team that engine through the runner's per-call `account`, and keys its check with
  `pinnedAccounts` as `useToa.ts` does, so the page's stored check is reused on an account with pins too.

Held, and how it was tried, is in `wto-wt/b4/reports/verify-a.md`. Open, from 11-09, both outside tonight's merge:
- **Leaving Optimize team drops the run and its results.** It is a mode of the Teams page (`showOptimizer` in
  `TeamRotations.vue`), not an address: Back from the results or mid-run goes to the page before /teams, Forward comes
  back to the team with the optimizer closed. Back alone is `installSheetBackGuard` on `showOptimizer` (five lines in
  `TeamRotations.vue`); keeping the result for Forward or a reload means holding the last rows per team and account in
  `useTeamOptimizer.ts`, as Build my team's `keptReview` does (about forty lines and a test).
- **A per-action weapon passive override is ignored by the search.** `scoreOptimizerRotation` (`calculator/optimizer.ts`)
  rebuilds an override action's final stats from `variant.weaponPassiveStats`, then hands `buildOptimizerCalculationContext`
  the un-overridden `context.weaponData`, which is where an attack reads per-attack passives (DMG Deepen, DEF ignore).
  One line: pass `weaponData: { ...context.weaponData, weaponPassiveStats: variant.weaponPassiveStats }` in that call. It
  is upstream's scorer and the load bound scores through it, so it wants the `statScaledBound` and `optimizerPool` suites
  and a scorer-against-`calcTeamRotationDamage` test with it. No rotation on David's export uses such an override.

## Resonator briefs — `/kit` and `/kit/<name>`, `src/sim/kits/` (batch 4, track "kit-pages", 2026-11-16)

wuwa-tools has generated a brief per resonator from Riley's kits and precomputed solves since 2026-10-12
(`knowledge/kits/<Resonator>.md`), written for Claude. They answer what David asks most (how is this character played,
what do the sequences change, which teams, what is each step of investment worth) and had never been on the site. These
two pages show the same facts in plain words and read them against the account.

| Piece | Role |
|---|---|
| `data/kits.json`, `data/kitIndex.json` | GENERATED by `wuwa-tools/rotation-port/export_kits.mjs`, never edited. `kits.json` (450 KB): `_meta` (both commits, the basis, the unit, the nine Team Costs with what each means, his sustain supports, one ER roll), `builds` (one row per member as fielded, `[loadout label, resonator, sequence, weapon, rank]`; a team names three by index) and `kits[<Riley's name>]`: role counts, his team notes, the damage mix in the best S6R5 team, each loadout (weapons with kind and ranks, echo options, substat order, ER tiers, the loop at every level that presses other casts, what each sequence changes, and `pick`, the solver's build in the best s0r1 team that fields it with that run's ER rolls and requirement), the sequences (name, kind of loop change, his note), the top teams at every Team Cost (three; for a resonator fielded both ways the best two per role too; the other sustain supports of the flex slot as `alts`) and the ladder. `kitIndex.json` (6 KB): who has a brief, with element, weapon, rarity tier, team counts |
| `kits.ts` | the model, pure, imports neither table. The registry rule (`kitsInApp`, `fieldableTeams`, `teamsWith`), addresses (`kitSlug`, `findKit`: a slug, Riley's name or an app key of either Rover gender), `teamOf`, the Team Cost codes and labels (`COST_CODE` is his `page/model.ts` map, labels are `rankings/filterChips.ts` `RILEY_TIERS`), `rankingsPath`, `nearestCost`, `loadoutTitles`, `loopAt`, `loopChanges`, the ladder readings and every sentence the pages print |
| `onAccount.ts` | `onAccountOf`: the "On your account" block, pure. Owned or not with sequence and weapon rank; the best team the account can field; who is missing when it can field none; the roster ranking's team when one is cached; the next sequence that changes the loop; the links |
| `load.ts` | `KIT_INDEX` (a static import of the small file) and `loadKits(url)`: one `fetch` of the briefs per page load, a failure never kept, `BriefsError.kind` telling a dropped connection (`network`) from an answer that is not the briefs (`stale`) |
| `KitListView.vue` | `/kit`: every brief the app shows, the account's own first with S and weapon R, filtered by element, role and a search box. Reads the index only. The filters live in the address (`?element=Fusion&role=main&q=aem`, replaced, not pushed), so Back from a brief lands on the list as it was left |
| `KitBriefView.vue`, `KitTeamRow.vue`, `kits.css` | `/kit/<name>`: On your account, the role, the loop in a sentence with the cue card, the sequences that change how they are played and every sequence with Riley's note, the builds, the best teams at all nine Team Costs, the ladder. Any other address of the same brief (`/kit/RoverAeroMale`) is replaced by its own |
| `shell/plusPages.ts`, `main.ts` | the "Resonator briefs" entry and the two lazy routes |
| `shell/paletteCommands.ts` | `Kit brief: <name>` for every character with a kit, set up or not, typed-only like the other character commands |
| `account/AccountCharacterDrawer.vue`, `myRankings/MyRankingsCharacters.vue` | one "Kit brief" link each: the drawer's header line, the row's tab strip |
| `a11y/shellA11y.ts` `isPlusPath` | a page under a plus page is a plus page (`/kit/aemeath`), so the muted-text floor reaches the briefs |

Rules:
- **Who is shown is decided at run time from the app's own character list** (`isRosterCharacter`), never by a name in
  the code or in the data. The table carries every resonator Riley fields. A brief whose resonator the app lacks is not
  listed and its address says "No brief". A team whose flex slot goes to one falls to the best sustain support the app
  has, at that team's own DPS, and says who his first pick was; a team with one in any other slot is left out. So a kit
  appears by itself on the day the app gets its character, with no regeneration (Lily, on the merge of Ryan's 3.8).
- **Every figure is wuwa_calc's team DPS on his standard builds** (enemy Lv100 at 20 % RES, Lv90, skills Lv10, ChemX32
  substats) and says so: the line under the section chips, the unit beside each figure ("team DPS, wuwa_calc"), the
  ladder's heading. The one figure of this app's engine is the roster ranking's team, labelled "average damage per
  rotation … by this app's engine" and "not comparable with Riley's figures below". Each team has two links: his table
  at that Team Cost with the three resonators picked (`/rankings#tc=…&r=A,B,C`), and the same team at the account
  (`#tc=mine&r=…&sb=m`, as `/account` opens a team).
- **The team the account can field** is the best one, among the top teams of every resonator in the table (their rows
  and each row's alternates, `teamsWith`), whose members are all set up; a 4★ or a Rover form counts as owned, as on
  Team rankings' "Teams I can field". It is read at one Team Cost: for a resonator he fields as a main DPS, the cost
  that runs one main DPS at the account's sequence (S2, S3, S6, and the R5 one with an R5 weapon; `nearestCost`); for a
  support, his default view; where that cost has no such team, his default view, then the first on his menu that has
  one. The line under the team says which and why.
- **The roster ranking is read, never scored, here**: memory, then sessionStorage, then the saved results, for the
  fingerprint of the account as it is now with the investment estimates on and then off. With one, the block shows the
  best team with them by its own sort (average damage) and Build my team and the cue card act on that team; with one
  that has no team of theirs it says so; with none it offers "Rank my teams".
- **Words come from the data.** Sentences are templates in `kits.ts` and `onAccount.ts`. Cast names are the engine's
  and the page says so. Riley's notes are quoted as his and labelled; the generator leaves out any clause of a note that
  cites a datamine site by name, and a test checks the shipped file for those names.
- **No pronoun for a resonator**: the templates say the name or "them".

Things learned:
- **A failed dynamic `import()` stays failed until the page is reloaded** (the browser keeps the failure in its module
  map), so "Try again" after a dropped connection could never work; the first Cypress run showed it. The briefs are
  fetched from the file's address instead (`import url from "./data/kits.json?url"`, which the build emits as
  `assets/kits-<hash>.json`), and a fetch can simply be made again. A tab older than the site asks for a hash the new
  build no longer serves: that answer is not the briefs, `fetchBriefs` calls it `stale`, and the page takes the guarded
  reload of `perf/chunkReload.ts` (`reloadOnce`) as a lost chunk does.
- Under `vite dev` the page's own module for that address is `…/kits.json?import&url` and the data is
  `…/kits.json?t=…`: a Cypress intercept that fails both takes the whole page down, not the data.
- DaisyUI's `.btn` does not shrink in a wrapping flex row: "Riley's table at S6R1 DPS · R1 supports" pushed the page to
  389 px at 360 px until the button got `flex: 0 1 auto; min-width: 0; white-space: normal`.
- A link that inherits its colour reads 3.5 to 4.1 : 1 on a card on the light and the dark theme alike. The a11y build
  step only rewrites a `color: oklch(var(--p))` it can see, so `.kit-link` declares it; chips, pills and the list's row
  (an `<a>` around the whole card) declare the text colour.
- A resonator's own three rows per Team Cost are not where an account's teams are when they stand in a hundred teams:
  Mornye's block first read 71.1K at S0R0 and called it the cost nearest to the account.
- Many kits declare several loadouts under one label (Brant and his main-DPS build, Phrolova's three rotations):
  `loadoutTitles` tells them apart by role, then echo set, then a number, the most fielded first.
- A brief is long on a phone (about 10,000 px at 412 px and 130 % text, down from 15,200), so everything that is not
  the first of its kind is a native `<details>`: eight of the nine Team Costs (one line each: label, best team, DPS;
  the cost nearest to the account stands open), the teams after the best inside an open cost, the second and third
  builds and their loops, and what the standard builds are. A closed `<details>` keeps its content laid out and only
  stops painting it, so Cypress calls that content visible and `getBoundingClientRect()` gives it a height: a test
  reads the fold's `open` attribute and `checkVisibility()`. The contrast probe opens every fold first.
- The `/account` drawer's link sits on its own line under "Fusion · Sword · 5★": beside it, a 360 px phone wrapped the
  link and left the separator behind on the line above.

Regenerate (after `export_breakpoints.mjs`, on the app clone the tables are for):
`WUWA_APP=<app> WUWA_CALC=<app>/vendor/wuwa_calc node <wuwa-tools>/rotation-port/export_kits.mjs`, then
`npx vitest run src/sim/kits`. The Markdown briefs and both JSON files come out of the one run; the script stops if the
first row of a Team Cost differs between a brief and the JSON.

Size: `assets/kits-<hash>.json` 449.94 kB (100.29 kB gzip), fetched by a brief page only; `KitBriefView` about 30 kB,
`KitListView` 6.5 kB; the index and the model's shared part are a 13.9 kB chunk that only `/account`, `/my-rankings`,
the palette and the two kit pages import. Nothing of it is in the entry chunk but the two route lines and the menu entry.

Gates: `kits.test.ts` (the tables agree with each other, every kit resolves to an app character or is left out by the
registry rule, every team, pick, ladder row and breakpoint resolves, no datamine site is named, a made-up absent
resonator is left out of the list and of its teams, the readings), `onAccount.test.ts` (made-up accounts: not owned,
owned at S0, S6 and S6 R5, alone, a support, past a breakpoint, a male Rover, a 4★ nobody set up, with and without a
cached ranking), `load.test.ts` (one fetch, a failure retried, a stale answer), `shell/paletteItems.test.ts`,
`a11y/shellA11y.test.ts`, and `cypress/e2e/kit.cy.ts` at 412 px and 130 % text (filters, search and Back; a brief opened
from the list; its links; Cost to max and back through the drawer's link; a resonator not owned; an app key as address;
an unknown name; the account that can field her team; AA contrast on a light and a dark theme; a failed load and its
retry; no sideways scroll).

Not done: a brief does not run wuwa_calc at the account (the links to Team rankings' My account tier and to the cue
card do); a team's figure is per Team Cost, not per account; the ladder is his best s0r1 team's only; the briefs page
has no assistant tool of its own (`ai/tools/kit.ts` still reads the breakpoints table).

## What's new on Tools+, and what moved in your numbers — `/whats-new`, `src/sim/whatsNew/` + `src/sim/numbersLog/` (batch 4, lane "after-update", 2026-11-16)

Two questions the site could not answer: "what was added, and where is it?" (he read a report file on a computer) and
"why did this number change?" (asked after every sync). One page, two parts.

### Part 1: New on Tools+

| Piece | Role |
|---|---|
| `whatsNew/entries.ts` | the list, hand-kept: `id` (stable, never reused: the marker stores it), `date` (the day it **reached the site**, not the day it was built), `title`, `text` (one or two sentences, the way you would tell a friend), `where` (the taps, joined with " › "), `link` (an in-app route; `{character}` = a character of the account), optional `tag`. New entries go at the marked spot at the top. Ryan's `/updates` is linked from the page in one line, never copied |
| `whatsNew/whatsNew.ts` | pure: `groupByDate` (newest day first, the file's order inside a day), `unseenIds`, `readSeen` / `seenMarker`, `entryLink` / `linkCharacter`, `unseenText`, `dateLabel` (read from the text, not through `Date`: a day is a day in every time zone) |
| `whatsNew/useWhatsNew.ts` | the one reactive copy of the marker (`wtplus:whatsNew:seen`, `{ v: 1, ids }`). The menu, the card and the page read it, so showing the list clears the other two at once; another tab's visit clears this tab through the `storage` event |
| `whatsNew/WhatsNewView.vue` | the page: two tabs (`?tab=numbers` is part 2; a tab change is a `replace`, so Back leaves the page). Entries by day with a tag chip, "Where", and **Open**. What was unseen when the page opened keeps a "New" chip until it is left |
| `whatsNew/WhatsNewCard.vue` | `/account`'s one line, "3 new things on Tools+ since your last visit", only while something is unseen |
| `nav/PlusNavMenu.vue` | a dot on the Tools+ icon (bar, header and rail), a count on the What's new row, and one line at the top of the open menu while something is unseen: the row itself is the last of 14, and nothing else would say what the dot is for |

**What counts as new.** No account in this browser (`isNewVisitor`): nothing, so no dot. An account and no marker: the
newest day only (he has used the rest for weeks). A marker: every id not in it, so an entry added later under a day
already seen still counts. The marker is written when the **list** is shown, not when the page is reached on Your
numbers. It is a preference: Delete your data leaves it (`STORAGE_RULES`).

**Truth of the list.** `whatsNew.test.ts` reads `main.ts` and fails on a `link` that is not a route, on a repeated id, on
a date that is not a day, and on a file that is not newest-first. `cypress/e2e/whatsNew.cy.ts` clicks every distinct
Open link and expects a page that is not "Page not found". Left out on purpose, because there is no page to open for
them: the Ask assistant's tools, the search palette's commands, Page not found.

### Part 2: Your numbers

A small log of the account's own figures, and a plain answer to "what changed since last time, and why".

| Piece | Role |
|---|---|
| `numbersLog/signature.ts` | the signature's shape (`BuildSig`) and how two are read against each other (`changedParts`). Imports nothing: the pages load it |
| `numbersLog/entry.ts` | the recorder's side, loaded only after a ranking has run (it borrows `sequenceOf` and `refinementOf` from the engine): `entryFromRanking`, and `buildSignature(record, echoIndex)`: the build a ranking scored, hashed in five parts (weapon · Resonance Chain · levels · echoes · the rest) plus the weapon key, refinement and sequence in plain values, and `rec`, the whole record with every saved build and the echoes those wear (a team can pin any of them). Echoes are resolved through the inventory and hashed without their id, so tuning an echo moves the hash and a re-import under new ids does not. Bookkeeping no score reads (a build's saved time, notes, the optimizer's search panel) is left out, so it is never named as a cause. `teamDefinitionHash`: a saved team as the ranking reads it (members, pins, actions, timing; not its name or its own enemy) |
| `numbersLog/log.ts` | the entry's shape (`at`, `build`, `autoTeamBuffs`, per character: best rotation, damage, signature; per fieldable team: damage, members, definition hash), `sameRecord`, `appendEntry` (an entry equal to the last is not stored; `MAX_ENTRIES` 30; `MAX_BYTES` 160,000, oldest dropped first), and the stored form: every string once in a table, rows of indexes. Two records of David's account (24 characters, 50 teams) are 15 KB, about 3 KB for each one after the first |
| `numbersLog/recordRanking.ts` | the one writer. `sharedRanking` calls it (through a dynamic import, so the module loads after the run) when a run it **started** ends whole and is cached. It waits for idle time, checks that the stores still hash to the run's fingerprint (an account edited mid-run records nothing), builds the entry, and appends it under a Web Lock. Never throws |
| `numbersLog/logStore.ts` | `localStorage["wtplus:numbers:log:v1"]`: read, write (a refused write drops the older half and tries once more, then gives up), `withLogLock`, `logVersion` (this tab's writes and other tabs', through `storage`) |
| `numbersLog/importStamp.ts` + one line in `buildHistory/importGuard.ts` | `wtplus:numbers:importedAt`: stamped in the same `hardSetState` listener that keeps a Build history version, which only `applyImportedDatabase` (Settings import, backup restore) reaches |
| `numbersLog/compare.ts` | two entries → `moves` (before, after, the change as a share of the old figure, the cause), `appeared`, `gone`, `steady`, `appUpdated`, `importedAt`; `causeText`, `changeText`, `biggestMoves` |
| `numbersLog/view.ts`, `useNumbersLog.ts` | the four states (`no-account`, `empty`, `first`, `compared`), their sentences, `staleness` |
| `numbersLog/NumbersMoved.vue`, `NumbersMoveRow.vue`, `NumbersMovedCard.vue` | the full list on `/whats-new?tab=numbers`; one row; `/account`'s card with the three biggest moves and **See all** |
| `myRankings/rankingCache.ts` | `noteScored` in `sharedRanking`'s `then`; `fingerprintOptions`; `rankingsInFlight`; the `onOtherBuildRecord` listener that hands the log the last build's ranking |
| `persist/savedResults.ts` | `onOtherBuildRecord(hook)`: a saved result of another app build is still dropped unread, but a listener is handed it first when the cache, the schema and the fingerprint all match and its cache accepts the value |

**What is recorded, and when.** Only a run: `/account`, `/my-rankings` and `/weapons` all go through `sharedRanking`, and
its `then` is the one place a ranking is both finished and known to be whole (`incomplete` is set there for a lost
chunk). A ranking painted from this tab's copy or from Saved results never passes it, so it is not recorded a second
time as if new. A Recompute scores again and finds its entry equal to the last: nothing is stored, only `seen` (the
last finished ranking this browser saw: fingerprint, build, time) moves. A new app build with the very same figures
**is** a record (the build id is part of `recordKey`), so "the update moved nothing" can be said. So is a build that
changed without moving a figure (the signatures are part of the key): were it skipped, the next update would be read
against the old signature and the build would be blamed for what the update did. A team he only renamed is not. Two tabs that score
the same account add one entry: the second reads the first's under the lock and finds its own equal.

**The "before" of the first record after an update** (`recordEarlierRanking`). Saved results drop the last build's
ranking the moment a page asks for it, which is also the moment before the new build's run starts. The log is handed
that ranking first and keeps it as a record of that build, at the time it was saved, when: it is a ranking of the very
account in the browser (the stores hash to the fingerprint it was filed under, so the signatures taken now are the
ones it was scored on), it is newer than anything the log holds, and it does not equal the last record. From the
second update on, the log has it already (it was recorded when it was scored) and nothing is added. On the first
visit after this feature ships it is what lets `/account` say "The app was updated between the two" with each figure
that moved, instead of "Nothing to compare yet". The run's own record awaits it, so the two cannot land out of order.
It is lost when `RANKING_CACHE_VERSION` is bumped in the same release (the fingerprint, and so the record's key,
changes), when Ryan's migrations rewrite the stored account, or when another page's write swept the old build's
records before a ranking page was opened: then the first record is simply the first.

**The cause of a move** is the first of these that is true, and each is a fact the two records hold:

| Figure | True | Said |
|---|---|---|
| a character | their signature changed | "You changed this build: echoes, weapon (A → B)", naming each part |
| a team | a member's `rec` changed | "Chisa's build changed." |
| a team | its definition changed | "You changed this team: its rotation, its timing or the builds it pins." |
| a team | the team-aware buffs switch differs | "The team-aware buffs switch was turned off." |
| either | the app build differs, and none of the above | "An app update: no build in it changed." |
| either | none of it | "Nothing the log records changed: the builds, the team and the app are the same." |

When one of the first four is true **and** the app build differs too, the row adds "The app was updated between the two
records too, so part of this may be the update.": the log cannot split a move between the two, and naming the build
alone would be a guess. An app update is never tied to a named upstream change: the log cannot know which one, so the
page links What's new and Ryan's Updates once, above the list. A Settings import between the two records is said once at the top, and the
rows then read "This build is different", not "You changed". An import that changed nothing is not blamed for a later
change (the stamp must be newer than `seen`). A character or team in only one record is listed under "New since then"
or "No longer there". Rotations of one trio with the very same two figures are one row (the pages fold them the same
way, `dedupeTeams`), his own team first.

**Edges.** First record ever: "Nothing to compare yet. This is the first record, taken just now." No account: the page
says what it will do. An older record he picked that the cap has since dropped: the picker and the list both fall back
to "the one before" (`pickedBase`). A ranking running in this tab: said, and the list follows when it ends (a poll every two
seconds, and `logVersion`). A log behind the account or the app (`seen` against the stores' fingerprint and
`appBuildId()`, worked out off the first paint): "Your account changed since the last record. Open My account"; a log
that holds only the last build's ranking (the run after the update has not finished) reads as behind the app. Delete
your data deletes the log and the stamp. A clock set back never reorders the log (`at` is forced past the last entry).

**Weight.** `/whats-new` and `/account`'s card read the log through `log.ts`, `compare.ts`, `view.ts`, `logStore.ts` and
`signature.ts`, none of which may import the ranking engine or the recorder except as types (`signature.test.ts` reads
their import lines). The recorder (`recordRanking.ts`, `entry.ts`) is a lazy chunk of its own, fetched after a run.

**Storage.** `localStorage`, not the Saved results database: that one drops every other build's records, and this log
exists to outlive a deploy. It is capped well under the account's own size and is the first thing to yield when the
browser is full.

**Known limits.** A character's own figure is scored solo, so a teammate's build is a cause for team rows only. The page
starts no ranking of its own: with a stale log it sends him to My account. The "before" of an update needs the old
build's ranking of this exact account to still be in Saved results (see above).

Gates: `whatsNew/whatsNew.test.ts` (13); `numbersLog/log.test.ts`, `compare.test.ts`, `signature.test.ts`,
`view.test.ts`, `recordRanking.test.ts`, `earlierRanking.test.ts` (85: dedupe, both caps, a half-scored ranking refused
at three layers, every cause and its precedence, bookkeeping never blamed, a full browser, a second tab, a clock set
back, the wiring through `sharedRanking`, another build's record handed over and what is never taken from it);
`cypress/e2e/whatsNew.cy.ts` (15: the list, every Open link, the dot, seeded logs for each state, a real run (score,
reload without a second record, refine a weapon, score again, read the cause) and a simulated update (the saved
ranking rewritten in IndexedDB as an older build's, then the first visit)).

## The generated data with Lily in the app (regen of 2026-11-16)

Ryan's 3.8 registers Lily and the pistol Lullaby. Riley's engine has had her since 2026-10-22, and until this sync the
generators cut everything for an app without her. Everything derived from the pair of upstreams was regenerated on the
merged head. Riley is unchanged at 7bcbb24; the app's vendored fork of his engine is e95d4e6.

| File | Before | After |
|---|---|---|
| `presets/data/rotations/*.json` | 151 loops on 49 characters | 155 on 50: Lily's own two, one more each for Hsin and Mortefi |
| `presets/data/teams.json` | 149 teams, none with her | 149, 15 of them with her |
| `presets/data/manifest.json` | `notInApp: ["Lily"]`, 13 loops renamed | `notInApp: []`, nothing renamed, 0 casts unmatched |
| `presets/data/breakpoints.json` | 49 resonators | the same content, stamps only (she runs one loop at every sequence) |
| `materials/data/materials.json` | version 3.7: 64 characters, 124 weapons, 150 items | 3.8: 65, 125, 151 (Lily, Lullaby, Reverie Lily) |
| `rankings/__fixtures__/wuwaCalcLoops.json` | 51 loops of 17 resonators | 54 of 18 (her three; the 51 before unchanged) |

**Her loop, and the one rule it needed.** A loop of hers presses the four Basic Attack stages, Reverie Blend, the Woven
Fairytale heavy, Fairytale's Finale, her echo and Eternal Bloom: nine actions. Riley wrote her kit from the 3.8 beta.
Her Basic Attack stages read 74.28 / 100.68 / 106.09 / 159.08 % there and 63.62 / 116.60 / 95.43 / 153.80 % in the
released game, which is what Ryan's rows hold. So no motion value matched. Left to the cascade, Stage 4 landed on her
Resonance Skill (159.08 against 159.05, inside the ±0.06 tolerance: a second Blend in every loop), Stage 2 stayed
unmatched, and Stages 1 and 3 passed as kit multipliers. `castMapper.ts` `OVERRIDES.Lily` names the four rows, and its
`DIFFERS` entry (`"_differs"`) says the two sides hold other data for these presses. A hand-mapped cast under it is
pressed at the app's own value and reported under `MapReport.differs`, never as a multiplier the kit's buffs would have
to supply. The stock card says so in words: "Motion values that differ between the two (wuwa_calc's Lily is the 3.8
beta's kit, the app's rows are the released game's; each press is scored at the app's)". Same rule in wuwa-tools
`map_rotations.py`; the fixture test replays her loops through both.

**What her stock loops do not carry.**
- **Healing.** Riley's `heal` is a marker with no amount, so his run has no cast for Slumberland or the Woven heals,
  as for every other healer. The app has rows for them, and Ryan's own four presets press Slumberland Healing.
- **Her Liberation and Outro.** Both are 0-MV casts in his run and no action here. What they give the team (25 % All
  DMG Amplification, Dream Aroma's ATK, Silvered Dream's Echo Skill crit) reaches a teammate through the team buffs,
  which `teamContext` derives from the real team, never through her own rotation.
- **Dreambind's continuous damage.** His kit leaves it out (no tick rate in his data); the app has the row.
- **Numbers that are the beta's in his table.** Dream Aroma is a flat 7 % ATK a stack in his kit, and in the game it is
  0.1 % for each 1 % of her Energy Regen above 190 %, up to 7 %. The Blend's cooldown is 5 s there, 13 s in the game.
  His DPS for a team with her is his engine's figure under those rules. The app scores its own rows.

**Stock teams are the best three line-ups for each main DPS at each tier.** With her in, 15 of the 149 are teams with
her, and they took the place of teams without her. For an account that does not own her the list holds fewer teams it
can field: on David's export `cli rank` scores 84 stock teams where it scored 93 (ten left, one came in). No figure of
his moved: the snapshot
shows 0 changes on both exports, and every character's best rotation deals what it did. Loop names changed on
three characters: the best loop of his Galbrena reads "Lily + Qiuyuan" where it read "Lupa + Qiuyuan" (same actions,
same 6,566,772), and two stock loops of Sigrika and one of Zhezhi name Lily, none of them their best.

**Caches.** `RANKING_CACHE_VERSION` stays 6 through this regeneration (the lane had raised it to 7; the coordinator
took that back at integration). On the site a deploy already drops every tab copy and every saved result, because each
answers to the app build (`tabCopyStamp`, `appBuildId`), so a cached best rotation cannot name a preset that is gone.
And a bump changes the fingerprint and the schema a saved ranking is filed under, so `onOtherBuildRecord` would never
hand the last build's ranking to the numbers log, and the first visit after the deploy could not say what it moved
(`numbersLog/recordRanking.ts`). Where the build id does not move, as on a dev server, press Recompute after a
regeneration. No other cache needed a bump: `echoCheckCache`, `investCache` and `valueCache` carry the same stamp and
no version of the preset data.

**Cost to max, 3.8.** Lily's six ascension ranks, the five Forte ladders, both inherent skills and the eight stat
bonuses, and Lullaby's six ascension steps, were compared with Kuro's own wiki: 20 comparisons, all equal. The source
of the tables now serves a Forte skill's ten rows out of level order for 19 of 65 records. The generator reads each row
by the level it names, and stops when the rows are not exactly levels 1 to 10.

**Things learned.**
- **A match inside the tolerance is not a match across groups.** 159.08 and 159.05 are a Basic Attack stage and a
  Resonance Skill. The cascade's first rule looks at the number before the group. When a kit's values are other data
  on the two sides, name the rows.
- **A git-ignored scratch folder can hold the only copy of something shipped.** Encore's one stock loop is a mapping
  from before Riley stopped solving her. It lives in `rotation-port/out/<state>/presets/Encore.json` and nowhere else.
  A fresh worktree emitted 154 loops on 49 characters, without a word. The three files were copied over, and the
  emitter now reads the app's manifest first and stops, before it writes, when a run would leave a character without
  the stock loops the app ships.
- **A stamp names the engine that ran, which is not always the upstream commit.** The breakpoints and the kit briefs
  read e95d4e6 (the vendored fork) where they read 7bcbb24, with the same content. The presets' manifest still reads
  7bcbb24, through a fallback.
- **A check that passes for an empty list checks nothing.** With `notInApp` empty, the loop over it in
  `wuwaCalcPresets.test.ts` ran zero times. The test now tries its rule on a made-up resonator first.

## Open items from batch 3d — the assistant's rotation link and what-if on pinned builds, a male Rover on /rotation, Whole account's guard (batch 4, lane "open-items", 2026-11-16)

Three things written down as open on 2026-11-09, and what was found on the way. Report: `wto-wt/b4/reports/open-items.md`.

**The assistant on a team's pinned builds.** The three wuwa_calc tools were sent to a saved team's own account by the
verify-a lane the same evening (`rileyForTeam`, see its section above). What this lane adds to that:
- **The /rotation link.** `team_rotation` linked the page by the row it had solved, and a row link carries its own
  picks: `useRotationRun` runs such a row at the active builds (a Team rankings row as /rankings showed it). On a team
  saved with a plan that was not made active the answer read 362,854 DPS and its link opened on 367,567. A team asked
  at its own account (`riley !== base`) is linked as `#chars=A,B,C`, which the page reads at the saved team's account
  (`ofComposition`); a team on the active builds keeps its row link. The members are the saved team's own keys in its
  own order (`ai/tools/riley.ts` `memberKeysOf`), and the answer names the pinned builds (`pinnedBuildsOf`).
- **`what_if` with a team and `substat_weights` with a team** (and `cli weights --team`) laid their change over the
  ACTIVE build and then scored the team, whose resolver put the pinned build back on top: every hypothetical read +0 %
  on a team that pins a build for the character (R5 to R1: 0 % for −23.11 %), and a pinned build wearing other echoes
  weighed every substat at nothing. Both now lay the change over `resolveTeamBuilds(...).characters`, the record the
  team runs, stamped as its active build so resolving the team again leaves it alone.
- Which resolver every tool that takes or scores a team goes through. The app engine's `resolveTeamCharacters`, so a
  saved team on its pins: `calc_team`, `what_if` and `substat_weights` (`cli/engine.ts` `calcTeam`), `rank_roster`
  (`rankRoster` `scoreTeamCandidate`), `weapon_value` (`investPlan.ts` `createTeamScorer`; where the team pins another
  build than the active one it gives no team gain and says "the team runs X's “Account plan” build"). wuwa_calc through
  `rileyForTeam`, the builds the team runs: `energy_check`, `team_rotation`, `toa_check`, `build_team_plan`. No build
  read: `list_team_presets`, `rankings_link`.
- Not done: the assistant in the browser never passes `autoBuffs`, so it reads teams with team buffs on while the
  pages follow the switch (`teamContext/autoTeamBuffs.ts`). With the switch off the two can differ. And
  `team_rotation` reads the team it was given by name, where /rotation reads the first saved team of those three: two
  saved teams of the same three with different pins can disagree.

**A male Rover on /rotation.** The stock teams are filed under the female key and the picker listed them as they came
("RoverElectroFemale · Mornye + Rebecca", her portrait, `#chars=Roverelectrofemale,…`). `rotation/pickerTeams.ts`
`stockEntries` puts each one through `teamPresetForAccount`, as the rankings, Teams › List Presets and the assistant do
since 2026-11-09, and titles it with `teamLabel` like every other plus page.
- **For every Rover element:** `accountKeyOf` (rankings/rileyNames.ts) now reads an element the account holds in
  neither gender in the gender of the Rover it does play (`roverGenderOf`: male when every Rover form it has set up is
  male, female when every one is female, null when it has none or both). Rover is one resonator who changes element,
  and the picker lists teams whether or not the account owns them. A male Aero Rover's account gets the Electro and
  Spectro teams as his. Every reader of `accountKeyOf` gets this; `cli rank` on the 9-16 export does not move.
- `rotation/MemberAvatar.vue` draws the portrait of `accountKeyOf(appKey)`: wuwa_calc's run names his one Rover by the
  female key, so the opened team drew hers.
- `engine/rileyAccount.ts` `savedTeamOf` compares compositions by wuwa_calc's names, so a Rover counts in either gender:
  `#team=t…` names the female form, and a male Rover's saved team was not found from it, which left its pinned builds
  unread. The assistant's own lookup (`ai/tools/riley.ts` `savedTeamOf`) goes through it, and `energy_check` reads the
  team's Energy Regen under the keys the saved team lists.

**Whole account never saves a set that makes a team worse** (`buildTeam/account/buildAccount.ts`, step 3c). The solver
maximises the account's weighted damage, so the team that matters most may take another team's echoes and leave it
reading lower than today; the plan was saved whole.
- After the solve and step 3b, every team whose calculator total with the plan's builds is below today's, by a whole
  point of damage, keeps today's builds: the members planned in it are taken out of the solve (`lock`), what they wear in
  every chosen team and what they wear now goes to nobody, and the account is solved again on what the improvement pass
  has left of its budget. A character has one build in the plan, so a team that still reads lower after that, because of
  a build planned in an earlier team, sets those members back as well and then reads today's figure exactly. Each pass
  sets back one member at least.
- **Energy Regen still comes first**, as in the search and in Build my team's `bestSaveTicks`: a team that reads lower
  because its new builds meet more Energy Regen needs than today's builds do (the character-screen figure, read as
  `finishMember` reads it) stays in the plan, and `whyLower` already says why. On the 9-16 export that is both lower
  teams (Aemeath −1.2 % to reach 115.2 %, Cartethyia −3.7 % to reach 116.7 %), so the guard keeps nothing there.
  Whether that case should be kept as it is too is David's call: `guard: "strict"` is the switch, and
  `cli build-account --strict-guard` shows it (teams 1 and 3 at ±0 %, weighted +0.7 % against −0.5 %, 5 builds for 9).
- `result.guard` lists each such team with today's total, the total the plan read, and who was set back; a member set
  back carries `keptFor`. `accountView.ts` `guardNotes` says it: a line on the summary, a sentence on the team's card
  with both whole figures and the names, and "stays as it is" only for a team none of whose members gets a build. The
  headline's count of builds is unchanged: a member set back is neither a new build nor one who "keeps today's
  echoes", like any member without a build, and their row and the team's card say what happens to them (in an
  ordinary note's colour: `buildAccount.css` on `data-kept`). The Save was already "every member with a draft", so it
  writes nothing for them and leaves their pins alone.
- While the account is planned a second time the running view says why under the stage line (`onStage`'s `again`:
  "guard" here, "locked" for step 3b, which repeated its stages without a word; `AGAIN_TEXT`).
- A member planned in an earlier team who has no build there reads "keeps today's build, as in team N" in the later
  team; it read "wears the build planned in team N" for anyone.
- `guard: false` and `cli build-account --no-guard` give the plan as the solve leaves it. The page never asks for that.
- Not done: a team that gains damage but loses an Energy Regen need it meets today is not caught (the search is
  ER-first, so it should not happen; nothing checks it). The members of a kept team who had no build anyway keep their
  own "Not enough echoes" row. A real phone was not used.

Gates: `ai/tools/teamPins.test.ts` (real engine, synthetic account: the link of a pinned team and of a team on the
active builds), `ai/tools/teamPinsWhatIf.test.ts`, `rotation/pickerTeams.test.ts` and `myRankings/roverForms.test.ts`
(every Rover element, both genders, the saved team from his key), `buildTeam/account/accountGuard.test.ts` (real engine:
the first solve lowers the second team by 4.7 %, the guard leaves it at today's figure and the first team still gains;
a third team sharing the main DPS; the Energy Regen case stays in the plan; the Save's builds worn read each card's
figure; the review's words); `cypress/e2e/rotation.cy.ts` (a male Rover's picker and opened team) and
`buildAccount.cy.ts` (a team kept as it is, at 412 px and 130 % text, through the Save).

## Buffs that cannot be on together, and three loose ends of Optimize team (batch 4, track "post-merge", 2026-11-16)

### A build with two buffs on that the game does not allow together — `src/sim/buffConflicts/`

Ryan marks buffs that cannot both be active with `mutuallyExclusiveWith` (his ADR 0031) and enforces it where a switch
is flipped. Nothing re-reads a build saved before he marked a pair, so such a build keeps both on and every page counts
both. His #700 marked Sigrika's Schemata of Runes and Soliskin Vitality; David's Sigrika was saved with both.

| Piece | Role |
|---|---|
| `buffConflicts.ts` | pure. `conflictsIn(defs, record)`: the pairs both on in one build that his definitions mark exclusive, read from his field on character buffs, chain entries and the passives of the weapon that build holds; a pair only one side declares counts. "On" is the engine's rule: the switch is on (an always-on weapon passive needs none) and a stacked buff has at least one step of stacks. `buildRecordsOf`: the live record is the build in use (its own `builds[]` entry is stale by design), each other entry is laid over it. `findBuffConflicts(characters)`: the whole account. `withOnly`: a copy with one side off, for a figure. `keepOnlyUpdate`: his own `buildBuffToggleUpdate` for the kept side, plus the other side off for a pair only the other declares |
| `conflictFigures.ts` | the best rotation (the roster ranking's candidates and enemy) and the strongest team the account can field (`createTeamScorer`, exact or absent with the reason), scored as saved, with only the one, with only the other. Copies only: the account handed in is never changed |
| `conflictText.ts` | the wording, and `overcountOf`: what the pair does, read off the figures |
| `useBuffConflicts.ts` | one state for the app: a check per visit and again when a switch it reads changes or another tab writes; figures in slices; `keepOnly` |
| `BuffConflictNotices.vue` | the notice: `/account` (top, with the quiet list), the character drawer, the opened `/my-rankings` row; the row carries a "Reads too high" pill |
| CLI and assistant | `cli conflicts` (every pair, the figures, what each does), a warning on `cli calc`, the same line in `calc_character`'s notes |

Rules:
- **Hard-code no buff.** The check reads his field; a pair he marks later is found with no change here. A test walks
  every kit he ships and expects each marked pair to be found when a build has both on.
- **Marked exclusive and both on is not always a double count, so the notice claims only what it measured.** For some
  pairs the engine already takes one alone: Lupa's Sequence 3 over her inherent skill (`stats.ts` drops the inherent's
  RES ignore), Brant's two Moments. On David's account three of four pairs are of that kind. `overcountOf` reads it off
  the three figures: `twice` when the saved figure is above both single ones (the warning, the pill, the CLI warning),
  `stronger` when it equals one of them (one quiet line on `/account`, folded: "The engine already counts only … so no
  figure reads too high"), `neither`, `unknown` (nothing to score: said as "if").
- **Never change his data to compute a figure.** Every figure runs on `withOnly`'s copy; tests compare the account
  before and after.
- **Nothing is switched off for the player.** Which one is right depends on how the character is played, so the notice
  shows his own description of each and three buttons: the calculator on the section that holds the switches
  (`/?screen=character`, or `weapon` for two weapon passives), and Keep only for each side. Keep only takes a Build
  history version first (label "Before keeping one of two buffs"), then writes his toggle update through
  `setCharacterData`, to the build in use only. It writes nothing, and looks again, when the pair is no longer both on
  in that build or the build in use was switched since the check. A saved build that is not in use has no such button.
- The figures are the roster ranking's: "as saved" for the build in use is the `/my-rankings` row's own number.

Figures (9-16 export): Sigrika's best rotation 6,758,150 as saved, 6,380,883 with only Schemata of Runes (5.6 % lower),
6,094,439 with only Soliskin Vitality (9.8 % lower); her team Sigrika · Mornye + Lucilla 7,187,788 / 6,800,878 /
6,492,783. Two copies of the export with one buff off each, run through `cli team`, gave the same two team figures.

Not covered: a per-action override (`advancedConfig`) that switches a buff on for one action. The check reads the
build's switches.

Gates: `buffConflicts/buffConflicts.test.ts`, `useBuffConflicts.test.ts` (four mutants red: a stacked buff at 0 counted
as on, the active build read from its stale entry, Keep only without the "still on" check, a figure worked out on the
record itself), `cypress/e2e/buffConflicts.cy.ts` (the notice and figures, nothing written by working them out, Keep
only, the row pill, the calculator link, the drawer at 412 and 360 px at 130 %).

### Optimize team keeps its last result — `teamContext/teamOptimizerKept.ts` (hunt 2, phone flows L2)

Optimize team is a view inside `/teams` with no history entry, and its state lives in the component: Back, another
page or "Back to team" dropped the result and stopped a search, with no word. The rule is Build my team's `keptReview`:
the result stays in page memory, tied to the team, to `accountFingerprint` as the search read it and to the team-buff
switch it was scored under. Opening Optimize team on that team again shows it, with the setup it ran with and a line
that says so. Anything it read having changed, a Save, "Edit & run again", a new search or Settings › Clear saved
results puts it down. A search that leaving stopped says so once on the way back, as the echo check on `/account` does;
its workers belong to the component, so it cannot go on without the page. Memory only: a reload costs a re-run.
Leaving is seen through `onScopeDispose`, so the hook in his composable is the memory, `restore()` at the end of
`initialize()` and the note in what it returns. No confirm on leaving: no plus page has one, and a phone's Back cannot
be held reliably.

### What the search cannot read — `teamContext/teamOptimizerOverrides.ts` (hunt 2, solver L1)

An action that switches a weapon effect for that action alone is worked into the stats by his scorer
(`scoreOptimizerRotation`), but the attack is handed the build's own weapon data, so an effect an attack reads itself
(a DMG Amplification for one damage type, a DEF ignore) stays as the build has it. The search then ranks on a score the
Team page does not calculate, and his page asked the player to report the team in the Discord. Rows were the Team
page's figures all along. Now, on a mismatch on a team with such a switch, the Team page's calculation runs once more
with those switches taken out: when that is exactly the search's score, the gap is this and nothing else and the page
says so (`TeamOptimizerOverrideNote.vue`); any other mismatch keeps his alert word for word.

The cause is one line in his shared scorer and is not changed here: `buildOptimizerCalculationContext({ ...context,
weaponData: { ...context.weaponData, weaponPassiveStats: variant.weaponPassiveStats }, ...variant.effectiveEnemyStacks },
…)` in `src/calculator/optimizer.ts`. Tried on a scratch copy: the mismatch test flips (the search then reads the
switch), type-check clean, his calculator tests and plus's optimizer and Build my team suites green (65 files, 843
tests). A rotation with per-action overrides is scored by his function alone and is never pruned (`rotationScore.ts`,
`loadoutBound.ts` return early for one), so the load bound's argument is not touched by it.

### The drawer on a build read by its name (verify-a, 2026-11-16)

`TeamOptimizerSetup.vue` told the Edit drawer the team's pin and nothing else. With no pin and team buffs following the
team's members, the Team page reads a build named for the teammates, and the drawer said "Default build" and wrote the
calculator's settings. It now asks `drawerScopeOf` (`optimizerDrawerScope.ts`) for the build `resolveTeamBuilds` gives
the slot. A Cypress case can cover it after all: team buffs are off under Cypress only until the spec ticks the switch.

Gates: `teamContext/teamOptimizerOnPlus.test.ts` ("when the page is left", "with a per-action weapon switch"),
`optimizerDrawerScope.test.ts`, `cypress/e2e/teamOptimizerPhone.cy.ts` (9 tests), his `teamRotations/teamOptimizer.cy.ts`.

Things learned:
- **A marker in his data is a claim about the game, not about his engine.** Three of four marked pairs on one account
  were already counted once. Measure before you warn.
- **A harness that calls a composable outside a component never unmounts it.** `effectScope()` and `scope.stop()` give
  a leave to test, and `onScopeDispose` in the plus module needs no line in his unmount hook.
- **His cancelled run's promise never settles.** A test that awaits it hangs.

## Lily on every plus page — the first kit built on Unison and on Intro-counted stacks (batch 4, track "lily", 2026-11-16)

Version 3.8's resonator arrived with the sync above and plus stopped skipping her by itself: nothing in plus named her,
it asked the app's own character list. What was left was what her kit does that no kit before it did. Report:
`wto-wt/b4/reports/lily.md`.

**Three rules in `teamContext/resolveTeam.ts`** (team buffs derived from the real team). Each over- or under-buffed
every team she is in:

| Rule | The game's text | What plus did before |
|---|---|---|
| A buff for a Resonator who has Unison reaches only a kit that has it | Silvered Dream's ATK: "can trigger Unison Response". Lullaby's ATK and Flower of Tinged Yearning's rider: "gains Unison or triggers Unison Response". Hsin's Shared Light: "when they gain Unison". Suoming's Canopy Rumble rider: "while having Unison Boon" | every teammate got them: up to +59 % ATK on a Galbrena or a Qiuyuan |
| A stack count the team's loop decides is read off the team | Dream Aroma: "1 stack per Intro Skill cast by a Resonator in the team other than Lily … Removed when Lily is the incoming Resonator"; 2 per Intro from her S1; her S2 pays crit per stack | the buff's cap, 4 stacks, at S0 |
| A clause that says when a buff ends is no Outro handoff | the same "Removed when Lily is the incoming Resonator" | in an imported team (it records who follows whom) only the member after Lily got Dream Aroma |

Who has Unison is read off the kit, never a list of names: `boon` = the kit has a `UnisonBoon` buff (Ryan's own marker,
the one `effectiveBuffStacks.ts` reads), `gains` = a skill text of the kit grants it ("Jinhsi gains Unison", "grants
Hsin Unison"). A kit with a Resonance Mode named Unison (Hsin) has both in that mode only. Riley's engine draws the same
line ("Only a Unison Boon reactor can gain Unison Boon at all, so a Jinhsi beside Suoming never holds it"). The receiver
of Dream Aroma hears one Intro when they are next in line after Lily and every teammate's when they are not; where the
team's order is not known it is every teammate's, the most the loop reaches. Silvered Dream counts the Unison Boon the
receiver can hold (`getEffectiveMaxStacks`, with what the team just handed them). `teamCountedNodes()` names the nodes
the resolver reads although their definition has no number (her S1); the assistant's `get_kit` uses it, so the node is
no longer "text only".

Measured on three imported teams at S0 with a standard pistol (David's export plus a Lily record, never committed): the
team totals read 6.0 % to 6.1 % lower than before (Sigrika · Lily + Lucilla 6,753,568 to 6,348,715), 8 % to 9 % lower at
S2 with Lullaby. Derived buffs and the same ticks set on each member's own panel give the same total to the digit.

**`/energy`: the need is not the whole story for a kit that turns Energy Regen into team buffs.** The need is what a
Liberation costs in the loop, or the floor Riley's loadout keeps (Mornye 260 %, Shorekeeper 240 %). Lily's buffs grow up
to 260 % and his loadout keeps no floor for her, so a Lily at 239.8 % read "ok · +67.2 %". `energy/buffCeiling.ts` reads
the ceiling off the app's own buff definitions (a stack's own cap, `perStackMaximumValue`, not the four stacks' total)
and the card, the breakdown, `cli er` and the `energy_check` tool say it beside the need: "Lily's team buffs (Dream
Aroma, Silvered Dream) grow with Lily's Energy Regen up to 260%. This build has 239.8%: 20.2 points more would raise
them." Suisui (260 %) and Shorekeeper (250 %) get the same line. It is never folded into the need: no band, score or
substat weight changes.

**The pull advisor answers for a resonator the account lacks** (`convene/newResonator.ts`,
`ui/ConveneNewResonator.vue`). The calculator has no build to score, and the row said so and stopped. Riley's engine
plays whole teams for such a resonator, and the weapon page's selector already asked it (`rankResonatorPool`): one copy
at S0 on his best weapon for her that is not a signature, each main DPS's best team with her against that main DPS's
best team today. Under the row a button runs it on demand in the app's one solver worker (266 team runs in about 12 s
here) and prints a sentence with both teams and both figures. Nothing is stored. DPS is named as wuwa_calc's on every
figure.

**The Echo Lab's feed list says who was not counted** (`echoLab/echoLabView.ts` `feedCaution`). A resonator pulled
today has a weapon and fewer than five echoes; the lab scores a swap against the echo it replaces, so it leaves that
build out, and an echo only that resonator wants reads Feed (Lily at four echoes: her HP% Flower of Tinged Yearning
1-cost). The page said "Left out: Lily (needs five echoes to compare against)" in small print under the verdict table.
The feed list now carries it where the echoes are: "Not counted: Lily, who wears fewer than five echoes. An echo only
Lily could use can be on this list, so check before you feed it." No verdict changes; the reason is one constant
(`NEEDS_FIVE_ECHOES`) the engine and the page share.

**Looked at and right as it was:** the release guard and everything behind it (rankings chips and portraits, Sync my
teams, the import, Build my team, the Tower check, the energy scan), `/account` and `/my-rankings` (her card says "own"
beside her own damage and "no team figure" until a team is saved), `/weapons` (Lullaby as her signature; the page offers
nobody another kit's signature), Build my team (her Energy Regen is kept through `teamBuffNeeds`), Echo Lab (she is
judged on her own rotation like every build), `/echo-plan`, `/rotation`.

**Things learned.**
- **A new kit's buff text is a new kind of sentence.** The handoff rule matched "incoming Resonator" anywhere, and
  Dream Aroma says it about its own end. After a version, read every new team buff's text against each text rule.
- **A cap in the data is not a realistic stack count.** `maxStacks: 4` was true of Dream Aroma and reached only at S1.
  Where the stacks come from the team's loop, the team has to be asked.
- **Two engines can both be right and disagree on what "need" means.** Riley's kit pays Dream Aroma in full whatever
  her Energy Regen is, the app scales it with what she has. The page shows his need and says the app's ceiling beside
  it, and neither figure is changed to match the other.
- **The newest resonator is the one a page built on "characters you have built" forgets.** A pull lands with a weapon
  and no echoes. Whatever a page leaves out for being unbuilt, it should say so at the point where the player acts on
  the result, not under it.
- **A cached prompt prefix is a contract.** `get_kit`'s description could not take a new sentence (a test holds the
  first twelve tool definitions byte for byte), so the new fact went into the result, where a field name explains it.

## Ryan's #693 to #725 on a phone, and one answer to "one more roll" (track "sync-polish", 2026-11-16)

The sync above got the gates green and left two things that only show in a browser: his new roll table beside plus's
own "One more roll is worth" lines on one panel, and his new and changed screens on a phone at 130 % text. Report:
`wto-wt/b4/reports/sync-polish.md`.

**One more roll, once.** On the calculator's Echo Insights panel his table is the answer (#693). Plus's Engine view
there (`echoLab/EchoLabEngineView.vue`) no longer lists the three "One more roll is worth" lines. It keeps what he does
not have: the benchmark, the Energy Regen line, Re-roll first, the Echo Lab link and Why this number. Plus's own list
stays where it was: `/my-rankings` › Substats and `cli weights`.

**Where the hook is.** `<EchoLabEngineHook>` moved one line inside `CalculatorEchoInsightsPanel.vue`: from the last
child of the open panel (under his footnote, 1,236 px down a sticky sidebar at 1440 px) to the line above his
`data-test-echo-insights-roll-note` block, so the order is Build Score, Echo Insights' two summary lines, the Engine
view, then "Priority substats" and his table. Nothing else in his file changed.

**A bar, not a card.** Open, the view is 420 px tall in the desktop sidebar and 963 px on a phone at 412 px and 130 %
text (1,061 px at 360). Above his table that put the table's first row at 1,017 px on a 900 px screen, in a sidebar
that is sticky and already taller than the screen, and a full phone screen before it. So the view is a native
`<details>`: closed it is a bar, 60 px on a desktop and 120 to 141 px on a phone, that says its two findings on one
wrapping line (`echoLab/engineSummary.ts`, pure and tested): "Benchmark 132% (100 % = a realistic spread) · Re-roll
first: Reminiscence: Kronaclaw", plus "Energy Regen short" as a warning when the build is under its teams' need. It
opens to the rest. His table starts at 657 px at 1440 x 900 (573 with no view above it), 978 px on a phone at 412 px
(827) and 1,025 px at 360 (853). `OPEN_BY_DEFAULT` in the component is the one word that makes it arrive open instead. While it is closed the jobs still run, since the
bar prints their result. Open, the rotation line and the echo's name wrap where they were cut ("On Basic Rotation
(Tu…", "Reminiscenc…").

**The line on Substat weights.** `/my-rankings` › Substats says under its intro how its figures differ from his: his
panel measures the attack or rotation in the Live Result Bar on the calculator's enemy; plus's list places the roll on
an echo you wear and scores the best rotation on the ranking enemy, level 100 and 20 % RES (read from `RANKING_ENEMY`,
so the line cannot drift from the constant). Its link is `/?screen=echoes` and makes the row's character the
calculator's active one on the way. On David's Xuanling the two read 4.33 % (his, +235,982 on 5,444,225) and 4.37 %
(plus, on 5,009,966) for a typical Crit DMG roll.

**`phone.css` § 39, his components.**
- a) The roll table. He folds Top roll under Typical roll in a narrow panel; at 130 % that left "top +403K · 3 in 100"
  on four lines under every figure, and at 360 px the table was 331 px in a 275 px box. Each row is a card: the substat
  on its own line, then Per 1%, Typical roll and Top roll side by side under their own captions (`::before`, since his
  one header row cannot sit over cells that no longer line up). A flat stat's "per 10" is its caption.
- b) Try a change: the select took the width of its longest option.
- c) His chooser dialogs. The filter panel is open until someone closes it and sits in a toolbar that does not scroll.
  The echo browser's open panel is 1,400 px tall at 130 %, the dialog 915: the list under it was 21 px tall. The
  toolbar takes 45 % of the screen at most and scrolls inside that.
- d) In those dialogs: the weapon browser's rarity buttons wrap, a weapon row's badges and Equip take their own line
  instead of sitting on the stars, an impact badge that wraps grows with its text.
- e) An echo tile's edit footer wraps. f) The optimizer's Top 5 rows are two lines (the change column was off the
  screen at 412 px and 360). g) A teammate's name in the Team Buffs header takes the line it needs ("M…" for Mornye).

**`phone.css` § 40, plus's own rules out of place.** § 3's echo card grid caught his v3 echo card in the echo browser,
a plain column: the main stats sat in a second column 0 px wide, off the screen. Back to his column inside his
dialogs. It is the second card § 3 caught by accident (§ 37 a was the first), and both times the selector was "every
`.echo__content` that is not compact".

Everything in c, d, e, f, g and § 40 was so before this sync as well (checked against a lane still on the pre-merge
code): the sync did not cause it, the look after the sync found it.

**Things learned.**
- **A panel that is open by default in a toolbar that does not scroll can leave the list no room at all.** At 100 %
  text it leaves a third of the screen; at 130 % it left 21 px. And what is behind a list nobody can see goes
  unnoticed: the broken card under it had been there for weeks.
- **A page-level overflow probe misses a box an ancestor clips.** Probe for elements past the edge *and* for boxes
  whose content is wider than they are, then read the picture: the 21 px list had no overflow at all.
- **To tell an old problem from a new one after a sync, shoot the same screen on a server still on the old code.**
  Same probe, two ports, one minute.
- **`:nth-child(n)` is a specificity lift that matches every cell.** His scoped `.row td:first-child[data-v]` is
  (0,3,1); a reset keyed on a test id and tag names loses to it without one more class or pseudo-class.
- **A flex item with `flex: 1` has a zero basis and never asks for a line of its own**, so `flex-wrap` alone changes
  nothing: its neighbours stay beside it and sit on its content. Give it a basis.
- **A grid item is as wide as its longest unbreakable word unless it has `min-width: 0`.** `grid-cols-1` is
  `minmax(0, 1fr)`, and the card still grew past the dialog on "Resonance Liberation DMG Bonus".
- **His pinned Echo Insights bar is keyed by the build and comes back closed when it remounts.** A spec that opens it
  with one tap and then reads the table fails on a slow load: tap until it is open with its figures in. And do not save
  a file under a running spec: the page reloads and the bar closes.

## What each level is worth — second check (batch 4, lane "check-levels", 2026-11-16 / 11-17) — `src/sim/levels/`

An independent check of the section above, by using it on copies of the 9-16 export. Two findings, one commit each.

- **A level that adds nothing by itself no longer ends a skill's track** (84cdf0ef). The calculator's tables hold a few
  levels equal to the one before (Galbrena's Resonance Skill 9 reads like 8); the order took that +0 step for a skill
  the rotation never uses and dropped the rest of it. Such a level is now one step with the next one that moves
  something ("Resonance Skill 8 → 10"), with `flatNote` under it.
- **The order says what its price leaves out** (ba502108). It ranks by gain per Shell Credit, and every Forte level from
  7 up also takes one of a material no Shell Credits buy (a weekly boss's). `forteGateMaterial` reads it from the
  table (the one material new at Forte 6 → 7, one per level up to 10; true for all 65 characters of the 3.8 table, and
  the test fails if a later table breaks it); `plan.gate` holds it; `gateText` says it beside a step's cost
  ("3 materials, among them 1 × Curse of the Abyss"), `gateLine` once under the headline with how many steps take it.
  The CLI prints an "Also takes" column (`alsoTakes`, `pathNote` in JSON); the assistant gets `alsoTakes` and
  `priceNote`. The order is unchanged: the table has no drop rates or weekly limits to weigh the material with.
- Held, by hand: own and team gains against `cli rank` on copies (Galbrena, Zhezhi, Verina; three rows each), one whole
  path applied step by step (Galbrena, 34 steps, every running figure), every step's cost against Cost to max and an
  independent reading of `materials.json` (Galbrena, Suisui, Danjin with a 2★ sword, Lily and Lullaby; from level 1 and
  from mid-way starts with ascended and unascended caps: each ascension on exactly one step), and the page, the CLI
  (both orders) and the assistant's tool on the same start.

Gates: `levels/levelGate.test.ts`, `levels/levelPlanFlat.test.ts`, `cypress/e2e/accountLevelsWorth.cy.ts`.

## What moved in your numbers: the second check (batch 4, lane `check-after-update`, 2026-11-17)

Tried with two real production builds on one origin and one kept browser profile (production's 80a4d09b, then this
branch), the way David's phone meets the deploy, and by making each cause happen for real on the dev server.

- **A stock team is filed under its rotation's name.** An app update that regenerates the presets renames some, drops
  twins and takes trios off the list, so the first visit after tonight's update read "1 new · 8 gone" with nothing of
  his gone. `compareEntries` reads a stock rotation that is in only one of the two records by its three members: the
  best renamed rotation against the best of its new names is one row (`Move.renamed`), a dropped twin of a trio still
  listed is neither gone nor new, and a trio the list no longer has (or has for the first time) is listed once, marked
  `stockByUpdate` when the app build changed, under its own heading with a line that says it is the app's list.
- **A ranking painted from the saved results is recorded when it is not the one the log saw last**
  (`recordSavedRanking`, called from `readSavedRanking`). An account put back to a state scored before has its ranking
  in the saved results, no run follows, and without this the log never caught up: the page asked him to open My
  account for ever. Painted again, it only moves "last seen".
- **The import note names a restored backup too.** A restore on /backups goes through Ryan's import and stamps the same
  mark (`importText`, `IMPORT_CARD_TEXT`).
- Held when tried: an app update's moves and cause (Sigrika −0.7 %, her teams −0.5 to −0.65 %, "An app update"); a
  renamed loop with the same figure is steady; an echo, a weapon refinement, a teammate's sequence, two at once, an
  undo, a restore, Delete your data (both log keys go); a reload mid-run records nothing; two tabs ranking at once give
  one record; 40 distinct records at David's size keep the newest 30 in about 87,000 characters.

### Resonator briefs: the second check (batch 4, 2026-11-17)

- **Figures.** Nine teams of four briefs (Lily, Aemeath, Lynae, Shorekeeper; S0R0 all to S6R5 all) read the brief's DPS on Team rankings to the digit, once its "Avg damage / rotation" heading is tapped (his page floors, the brief rounds). The table opens on damage per rotation, so the brief says where its figure is. A main DPS's ladder steps at S2 / S3 / S6 are his S2R1 / S3R1 / S6R1 figures; a support's are the generator's own runs (his Team Costs raise the main DPS only), and a limited or standard support's brief says its higher Team Costs leave it at S0.
- **When Riley's kit is not the game's, the brief says so, from data.** `kits.json` carries two optional fields per resonator, both written by `export_kits.mjs` and gone by themselves on the regeneration after his kit is fixed: `differs` (read from the stock loops' "Motion values that differ" report, so `emit_app_presets.py` runs first; Lily: the 3.8 beta's four Basic Attack stages) and `unmet` (the engine's own "cast without forte1 … (needs >= 300)" warnings while the script runs it; Lily: her Woven heavies without the 300 of her Forte gauge). `differsText` and `unmetText` put each in a card above the account block.
- **Not owned:** under Riley's best team the brief names the team a pull would open (`ifPulled`: the best of his teams with them whose teammates the account has), unless that is the best team itself.
- **A loop lists each possible main echo's Echo Skill** behind its own condition; `loopSentence(casts, mainEchoes)` reads them as one step.

## Ryan's batch-5 merge on plus — one answer where his code and plus's did the same job (batch 5, lane "post-merge", 2026-11-23)

His #706, #745 (ADR 0061) and #663 landed on top of plus's own rules. Where both did one job, one answer stays.

| Where | Rule now |
|---|---|
| `Calculator.vue` (#706) | **Optimizer rows are flagged, never wiped.** A weapon change (R5 → R1), another build picked, finished or in flight: the rows stay, his alert says the setup changed, the row and its comparison read as run, and Run again reads the new weapon. Equip loadout on a flagged row equips real echoes and the alert stays: accepted. A press on a slow start (character and weapon held back) lands unflagged: the press gate starts the run after both are in, so his snapshot is never of a half-loaded page. `endOptimizerRunWith` clears his snapshot with the rows. `optimizerRunEnds.cy.ts` |
| `Calculator.vue` `followOptimizerBaseline` | A run that lands after the build changed only its echoes (another build picked mid-run, same weapon and buffs) compares with the build now worn. His baseline moves when the build's stats change, and during a run there is no snapshot to move, so the rows compared with the build the run started on, unflagged |
| `teamContext/resolveTeam.ts` `OPTIMIZE_TEAM_BUILD` | **An Optimize team Save touches its own team only.** His Save names the build "<team> optimizer" and pins it; a generated team is named after its members, so that name mentions both teammates and the by-name rule handed it to every other unpinned team of the same three (a synthetic pair moved 573,423 → 1,504,946; David's teams are "wuwa_calc … · Mornye + Lynae" and would have done the same). A build named so is read through its pin only; "Built for …" (Build my team) keeps the rule |
| `teamContext/optimizerCopyName.ts` | "Optimize a copy without them" makes the player's own team: the generated mark ("(wuwa_calc t307)", "wuwa_calc …", "… (wuwa_calc)") comes off, so Sync my teams never rewrites the copy and puts the hand-set buffs back |
| `teamContext/typicalPanel.ts`, one line in his `CalculatorTeamBuffsWorkspace.vue` | **Recommended teams' typical buffs are a default.** "Use team" names both teammates, so the resolver kept the panel as the player's and stopped deriving (synthetic Aemeath + Lynae + Mornye: 1,207,362 → 1,437,192, +19.0 %, on his S0 guesses). The panel is stamped (`teamBuffs.plusTypical`) as Use team wrote it; while it reads so, plus derives; a change by hand makes it the player's again. Use team without buffs is the same as picking the two by hand: the player's. The calculator's own tab is his, unchanged |
| `phone.css` § 41 c | his per-slot echo cards (#745) one to a row below 640 px: two to a row, the substat rows ran out of them and the results page was 549 px wide at 412 (this lane and `sync-polish` both fixed it; the two rules are one, in § 41 c) |
| specs | his `teamOptimizer.cy.ts` reads plus's "Nothing to save" line after a Save (his confirm dialog's nothing-to-save branch is not reached on plus); `teamOptimizerPhone.cy.ts` follows his new Save wording and the "vs current" now under each row |

Held already, now pinned in `teamOptimizerOnPlus.test.ts`: after Save the new builds are pinned and not worn, a derived member's build keeps the stored panel and the next read still derives, a second Save adds nothing, a by-name build is what Save starts from, and with auto team buffs off the plan's panel is saved as his. On David's three saved teams (auto on and off) none of 30 rows asked for a Discord report and all five Saves matched.

## The seam on Riley's 211d7d0 (batch 5, 2026-11-23)

What the Riley run seam (`src/sim/engine/`) had to follow when `vendor/wuwa_calc` moved from his 7bcbb24 to 211d7d0
(fork 821f8db), beyond the moved import paths:

- **`Tier` is `Rarity`.** `listTeams` marks a member `free` (owned at S6 by every account, his `accountOf`) on
  `Rarity.FreeS6`: the 4★s and the Rover forms. His new `FreeS0` (Encore, Lingyang, Verina) and `FreeS2` (Jianxin)
  are not owned by default, by him or by plus. `teamAccount.test.ts` checks plus's two copies of the rule
  (`energyCheck.isFreeCharacter`, Weapon value's selector) against the engine's flag on every member of his list.
- **The fight ends on the last Outro.** His `runTeamInner` now drops an Outro hit that lands on the fight's last frame,
  and plays no cut-off swap-in after it. `countedHits` (rileyRun.ts) is the one reader of `state.hits`: his run nulls
  each hit's `res` once filed, so the last frame's hits are matched back to the run's `fightTotal`. The cue plan names
  the loop's first swap-in (`startsOver`) where there is no `wrap` visit, so the cue card, the Discord text and the
  assistant's `team_rotation` still say who the loop starts over with.
- **Keys moved.** His team list is 911 teams; a key is a position in it. Tests find a team by its three members
  (`profile.test.ts` `keyOf`); the Cypress spec of /rotation pins t425 (Shorekeeper · Lynae · Iuno) and t5 (Lily ·
  Sanhua · Suoming) and says so.
- **Two new keys of his page** in `STORAGE_RULES`: `wuwa.owned.v1` (the Value page's roster: goes, in a backup) and
  `wuwa.teamViews` (his team page's tabs: a preference that stays).
- The Wave 0 fixture was regenerated on 821f8db; its reference totals for the enemy profile came from the fork without
  the profile patch (5227416) and from Riley's own 211d7d0, equal to the cent.

## Ryan's #726 to #747 on a phone (batch 5, lane "sync-polish", 2026-11-23)

His eight PRs of the 2026-11-23 merge, looked at on a phone at 412 and 360 px with 130 % text, on David's account and
on small synthetic ones. Report: `wto-wt/b5/reports/sync-polish.md`. Five rules in `phone.css` § 41, each with a check
in `cypress/e2e/phoneLayout.cy.ts` that fails without it; § 42 (plus's own rules his changes moved) was not needed.

- **a) The Attacks tab (#730).** His Normal, Average and Crit columns were `w-20`, 104 px each at 130 %, so an attack's
  name had 105 px beside his new pin and took five lines. The figures take their width, the name the rest (two or
  three lines at 360). The pin (18 px), the Pins Left / Right switch and Expand all / Collapse all get 44 px targets;
  the pin through an invisible ring, so rows keep their size. The Overview tab's stat pin is the same button and has
  the same ring.
- **b) Recommended teams (#663, a lab).** He put the list in Team Buffs' summary column, which a phone folds behind
  "Team Contribution & Active Buffs · Show": on a phone the lab showed nothing. The list shows under that button, open
  or not. A team's card keeps its names whole, its tag pills hold their text, Use team drops under them, each
  teammate's sequence and Sig get their own line, and the filters, the buffs switch and Use team are 44 px tall.
- **c) Optimize team's per-slot echo cards (#745).** Two to a row below 640 px, 133 px tiles for a card that needs about
  310: the Teams page was 523 px wide at 360. One card to a row (as § 37 a for the Spotlight), the substat list held to
  the card (his column is `align-items: start`, so the list was as wide as its longest row), long substat names wrap.
- **d) Optimize team's "how this plan differs" line (#745).** Up to 333 px in the Top 5 table § 36 b sizes to its
  content: it ran past the table's scroller. It wraps within what the screen leaves beside the rank.
- **e) The classic optimizer's stat change (#747).** "(+3.1%) · ATK% +10.9% · Flat 0" was one run of inline text in a
  right-aligned cell: it broke inside its parts and pushed "Crit Rate" to two lines. One part per line.

Fits as he built it: the v3 optimizer's stat changes in Highlights, "Your setup changed since this run" with Run again,
Optimize team's setup with his new notes and its Save sheet, `/updates`. The test ids his diff adds and the ids in
`src/sim/**/*.vue` have nothing in common. One question answered twice: whether optimizer results still match the
setup. Plus's run basis (`optimizer/optimizerRunBasis.ts`) drops the rows when the build or weapon changes and says why
on the setup screen; his #706 keeps them with an alert for any other change. Which one owns a weapon change is the
`post-merge` lane's call (see its report).

## The regenerated data, checked a second time (batch 5, 2026-11-23)

A second check of what Riley's 211d7d0 regenerated: the stock loops, the two new mapper rules, the briefs, the breakpoints. Three fixes, all in the generators and the in-app mapper (wuwa-tools `rotation-port/` mirrors each):

- **Lingyang's Lion Awakens is pressed at the game's value and says so.** The game's level-10 table holds 99.41 % per hit *before* Lion's Pride (+50 %); Riley's kit holds 66.27 % with the inherent on top, so his run counts the Intro one third low. The press was a name-only review match; it is now an override under `_differs` in `OVERRIDES.Lingyang` (`castMapper.ts`, `overrides.json`), so each Lingyang stock loop's description lists both values and asks to keep Lion's Pride on, and `/kit/lingyang` opens with the "Riley's engine holds other numbers" note (`kits.json` `differs`). Goes by itself once his kit holds 99.41.
- **No replacement character reaches a page.** His `lingyang.ts` was saved with U+FFFD where a dash was; `plain_note.mjs` reads it as " — ". `kits.test` and `wuwaCalcPresets.test` fail on any U+FFFD in `kits.json` or `breakpoints.json`.
- **A staged echo's stage may be a run of the row's hits** (`echoStage`): Crownless 3 (100.56 × 2) and 4 (67.04 × 3) matched no single term, and Crownless 1 and 2 (a fifth of the row) read as ticks first, so four stages made two presses. Now matched on runs, before the tick rule. No stock loop presses a plain Crownless today; a /rankings import of another loadout can. Thundering Mephis' sixth stage (his three thunders against the app's one) still goes by its name, flagged for review.

Checked and left: both mappers agree on every loop of every state (3,520); every new kit maps at 1.00 of Riley's motion value, and the loops outside 0.85–1.15 are the batch-4 ones (kit multipliers the app applies through buffs, Tune responses the app's loop does not press); every best-team figure in `kits.json` (711) equals a fresh run of his engine. `/my-rankings` picks a character's best loop by damage per rotation, not per second, across stock loops of 25 to 34 s: the length of a loop can decide which one leads (Camellya's batch-4 best was the 34.3 s one).

## Team buffs from your own builds on the calculator (batch 5, lane "real-panel", 2026-11-23)

Ryan's calculator reads one character's Team Buffs panel: two teammates picked by hand and a switch for each buff they
could give. The damage figures, the rotation totals and the echo optimizer's target all read it, and it is filled by
hand. Plus's team resolver (§ "Team-aware buffs and builds") already derives the same panel for saved teams from what
each teammate's build really provides; the calculator's own panel never got it. Now a plus card above his buff list
(`teamContext/RealTeamBuffsCard.vue`, on the v3 screen `CalculatorTeamBuffsWorkspace.vue` and the classic
`CalculatorPartyBuffs.vue`, one tag and one import each) does:

- **Two teammates picked:** one sentence says whether the panel is what the player's own builds of them give ("3 buffs
  here are not what your own builds of Shorekeeper and Qiuyuan give"); **Use their real buffs** writes the derived panel;
  **Why** opens what differs, what the builds turn on and leave off, with a reason for each ("Off: your Mornye is S1;
  it needs S2", "On: Lynae holds Spectrum Blaster at Rank 1", "reads Shorekeeper's real 255 % Energy Regen"), and the
  notes (a teammate with no build, counted as the resolver counts them; buffs worded for "the incoming Resonator", which
  a pair with no rotation hands to this character).
- **No teammates picked:** the player's saved teams with this character are one-tap choices.
- **A teammate's build changed since a fill:** "Your Iuno changed since these buffs were filled from your builds" with
  Refresh. Nothing is rewritten on its own.

`teamContext/realPanel.ts` is the pure part: `deriveRealPanel` runs `resolveTeamCharacters` on the trio (with the
character's own panel cleared, so the resolver derives instead of keeping it) and explains its result; it copies none of
the resolver's rules. `realPanelWrite` is the write (`setCharacterData` merges, so every other buff that is on is turned
off in it). `panelDifferences` compares a stored panel with the builds and counts only what the calculator reads: a
kit buff of someone no longer picked stays stored and counts for nothing, and a weapon's missing Rank reads 1.

**The stamp rule.** A panel this button wrote is stamped like Recommended teams' "Use team" (`typicalPanel.ts`,
`markTypicalPanel(record, "builds")`), so a saved team of those three keeps deriving live from the builds. Any change by
hand afterwards makes the panel the player's own again, and the resolver keeps it.

Each fill first saves the character's build to build history as "Before Use their real buffs"; that version's Restore
puts the old panel back. Ryan's "Your setup changed since this run" alert (#706) fires after a fill through his own
watch on the panel. Spec: `cypress/e2e/teamBuffsFromBuilds.cy.ts`.

## The seam on Riley's 211d7d0: the second check (batch 5, lane `check-engine`, 2026-11-23)

- **`countedHits` reads his per-member sums.** The last frame's hits are settled slot by slot against the run's own
  `fightBySlot`, so the dropped Outro is taken from the member who cast it. Matched to the whole `fightTotal`, a frame
  where the Outro and another member's hit dealt the same damage lost the other member's hit (the per-member split
  wrong, the total right), and a frame of more than 12 hits counted the Outro. A run without `fightBySlot` keeps the
  whole-total search. Checked against the hits his engine itself counts (`runTeam(…, variants)` hands back
  `base.hits`): equal on all 911 S6R5 and 833 S0R1 teams and on 25 `mine` runs of a real account.
- **The enemy profile unset is a no-op on every team:** the fork's totals equal Riley's unpatched build on all 1,744.
- /endgame's progress card wraps on a phone: the step's label takes the line, the count and Cancel go under it
  (`toaPhoneProgress.cy.ts`, 360 px at 130 % text).

## Team buffs from your own builds: the saved team beside another pair, and the second check (batch 5, lane check-panel)

- **The saved-team line.** When the calculator's Team Buffs panel names a pair that is not the pair of any saved team with this character, the card says so under its first line ("You saved a team of Sigrika with Mornye and Lucilla: tap it to use their real buffs instead.") with one choice per saved team (at most three; more than one reads "You saved N other teams with …"). A tap picks that pair and fills their real buffs, after the same Build history version as any fill. When the panel's pair is a saved team's pair (either order), nothing more is shown. The rule is `otherSavedPairs` in `teamContext/savedTeamPairs.ts`, which also gives the choices when no teammates are picked. On David's Sigrika (Shorekeeper + Qiuyuan in the panel, Mornye + Lucilla saved) the tap moves her headline 7,760,516 → 8,225,286.
- **A saved team of the same three is read through its rotation and pins.** `deriveRealPanel(…, savedTeam)` passes the team's actions, handoffs and pinned builds (the character's own slot excepted: the calculator shows its active build) to the resolver, as the Teams page does. Without that, an Outro worded for "the incoming Resonator" reached both teammates on the calculator while the team's rotation handed it to one, and one team read two numbers. Across David's 33 saved teams (2026-09-14 export), 28 of 96 members differed before the fix and 0 after. The Why list names the case: "Off: in your saved team's rotation, Iuno's Outro goes to Augusta." A trio with no saved team keeps the no-rotation rule and its note.
- **The card follows the inventory.** It re-derives when an echo one of the three wears is edited in the inventory, not only when a record changes (Energy Regen from a substat moves Shorekeeper's and Mornye's typed values).
- **A fill lands on the character it was tapped for.** The derivation is async. A switch of character before it answers no longer writes the first character's teammates over the next one's panel, and a reading for one character or pair never shows on another.

## Saved teams behind Team rankings: the sync notice (batch 5, 2026-11-23)

A team saved from Team rankings (an import from a team's page, a stock team preset, a team Sync my teams rewrote) is a copy of Riley's rotation on the day it was saved. When the app moves to a new wuwa_calc, the copy does not. `src/sim/syncNotice/` says so, and sends the player to the existing Sync my teams; it builds no second sync.

- **The stamp.** A saved generated team carries `wuwaCalcCommit`, the engine it was read from: an import and a Sync write `WUWA_CALC_COMMIT` (`importFromRankings.ts`), a stock preset carries its manifest's `wuwaCalcCommit` on `data` (`presets/index.ts` `stampTeamPresets`) and the team store's `importTeam` copies it. A Sync that moved what a team scores also writes `syncedAt` (ms). Neither field is read by `teamDefinitionHash`. A generated team without a stamp was saved before batch 5 and is behind.
- **The rule** (`syncNotice.ts`, pure, no solve): a team is behind when its name is generated (`isWuwaCalcTeam`, its own copy of `isGeneratedTeamName`: that module pulls the character data, too much for /account and /teams) and its stamp is not today's commit. A typed or renamed team never counts; a starred stock team is not a saved team.
- **The notice** (`SyncNotice.vue`): one component at the top of /account, above the buff-conflict notices (`AccountView.vue`; the lane first put it in "Teams you can field", which is about 10,800 px down David's phone), and on /teams over the summary tiles (`TeamListEngineNote.vue`, no line in Ryan's file). "All 3 of your saved teams from Team rankings were read before its update of 22 November. Sync my teams re-reads them at your own sequences and weapons, shows what moved, and can be undone." The date is `ENGINE_UPDATES[commit]`: add a line on every engine bump (without one it says "its latest update").
- **The way in.** The button goes to `/rankings?sync=1#tc=mine`; the account bar (`RankingsAccountBar.vue` `askedToSync`) takes `sync=1` off the address and asks its own Sync question once Riley's modules are in.
- **Handled until the next engine.** Hide, or any Sync, writes the commit under `wtplus:syncNotice:handled` (a `marker` in `STORAGE_RULES`); the notice returns when `WUWA_CALC_COMMIT` changes. A team a Sync could not re-read keeps its old stamp, so the handled mark, not the stamps, is what takes the notice away after a Sync.
- **What moved** (`numbersLog/compare.ts`): a team whose definition changed while its `syncedAt` moved reads "You synced this team with Team rankings: its rotation was read again from Riley's engine." instead of "You changed this team…". The log stores each team's sync time as the entry's optional `y` (row index → ms).
- Tests: `syncNotice/*.test.ts`, `numbersLog/syncedCause.test.ts`, `syncWritePath.test.ts` (the stamps on both write paths), `cypress/e2e/syncNotice.cy.ts`.

## `/rankings` on Riley's rewritten page code (batch 5, lane `riley-page`, 2026-11-23)

Riley's "ui update" (wuwa_calc e7a10a9, fork 821f8db) split his page controller into `index.ts` + `loading.ts` + `pool.ts`,
made the detail view a page of its own (`team.html`, `src/page/team.ts`, `./team#t=<team code>`), put icons before names
(`./images/<kind>/<id>.webp`), renamed `Tier` to `Rarity`, and gave resonator filters a chain level. What the app does about each:

- **His pool, the app's worker.** His `pool.ts` builds its worker URL from a template string, which Vite will not bundle,
  and `loading.ts` (so detail.ts, pickmenu.ts) imports it. `rankings/vitePlugin.ts` (in `vite.config.ts`) resolves his
  `./pool.js`, from his page folder only, to `rankings/rileyPool.ts`: his exports and job queue on `solver.worker.ts`, plus
  a sync's `keep`, the rows-so-far `onTeam`, filing by the asked-for `bestKey()`, and the worker-load retirement. It
  imports nothing of his; the controller binds his solver and model (`bindEngine`) once loaded, so a `mine` visit can still
  start workers early. The controller calls his `loading.ts` (overlay, bar, `showError`, `solveQuiet`) as is. The header of
  `rankings/controller.ts` maps each of his `index.ts` / `team.ts` functions to the port's.
- **His team page is a state of `/rankings`.** "View rotation" and a card push `pageUrl(key)`'s hash (`#…&t=<code>`)
  through vue-router; `team=` links (plus's, older ones) still open it, his `hashTeam()` reads both, and his `syncHash()`
  writes `t=`. Same address, so the solved table survives the trip and his relative `./images/` and `./dist/solves/` stay right.
- **Level filters.** `r=Cartethyia` is her at S0 now, `r=CartethyiaS2` at S2. His own Team Cost select settles them
  (`settleLevels()`); the account bar and plus's `r=<name>` links do not go through it, so the controller settles after
  every hash read and at the start of every table pass, and writes the settled hash back (`applyHashSettled`,
  `settleLevelsNow`) — never under an open team page, whose address it would rewrite. The chips read an entry's level off
  (`filterChips.ts` `tokensOf`) and keep the other entries' levels as written.
- **`Rarity` numbers** (a const enum, erased): Limited 0, FreeS6 1 (a 4★ or Rover form, everyone's at S6), FreeS2 2, FreeS0 3,
  in `rankings/rileyNames.ts` `RARITY`, checked against his source by `rileyNames.test.ts`. The everyone's-at-S6 kind was 2.
- **Icons.** `scripts/skittle-sync.mjs` copies `images/{resonators,weapons,echoes,sonatas}` and `unknown.webp` to
  `public/images/` (about 5 MB). Plus rules that patch his look live in `skittle-theme.css`, never in the generated
  `skittle.css` (the "25.0s loop" rule was lost there once); on light themes his bar figures are darkened like `--mem`.
- **Not hosted:** his Tier List and Value pages (`tierlist.ts`, `value.ts`, `roster.ts`) and his first-run tutorial.

## Tier list and Roster value: Riley's two roster pages inside the app (batch 5, lane `riley-pages`, 2026-11-23) — `src/sim/rileyPages/`

Riley's "ui update" (e7a10a9) added two pages to his site: **Tier List** (`tierlist.html`, `src/page/tierlist.ts`) and
**Value** (`value.html`, `src/page/value.ts`, `src/solve/packing.ts`). The app hosts both at `/tier-list` ("Tier list")
and `/roster-value` ("Roster value"), his modules straight from the submodule, the way `/rankings` hosts his comparison
and team pages (`rankings/controller.ts`).

| Piece | Role |
|---|---|
| `controller.ts` | one persistent `.skittle-root.wt-riley-pages` per page (`<div class="valuepage"><div id="app">`: his body class becomes a scoped ancestor), his module imported once after it exists; later visits drive his own controls (`rerun`: his hash read with `applyHash()`, his `#cost` set and its `change` dispatched, so his handler re-solves and redraws). Holds back his boots' `hashchange → location.reload()` while his module evaluates (`withoutHashReload`), moves his `loading.ts`'s one `#loading` into the page shown (`adoptOverlay` / `returnOverlay`; when these pages imported it first, `/rankings`' own box is swapped for it as that page mounts), routes his relative links (`links.ts`: `./team#…` and `./#…` open `/rankings`), registers the account like `/rankings` (main thread, workers, `rankings/controller.ts` `updateAccountState`), sets his `roster.ts` build filters per page (one module serves both), and applies the owned-set rule before his `prepare()` reads `wuwa.owned.v1` |
| `ownedSet.ts` | the owned-set rule (below), DOM-free; `ownedSet.test.ts` |
| `RileyPageHost.vue` | the shell: title, one lead line, "What the numbers are" (the explanation and the credit), the "At my own sequences and weapons" button, the phone block buttons (`data-wt-view`), the links line |
| `TierListView.vue`, `RosterValueView.vue` | the two routes: their text, Roster value's owned line and "Tick my account's resonators" |
| `rileyPages.css` | undoes `/rankings`' theme where it hides his Team Cost box; hides his README (it names a frame-data site); the phone layout |

**The owned set (Roster value).** The account's set is every resonator of his roster that the account owns, plus the
ones his engine counts as everyone's (`Rarity.FreeS6`: 4-stars and Rover forms, solver.ts `accountOf`); his free
5-stars (Jianxin, Encore, Lingyang) and Verina are ticked only when the account has them. No account (nothing owned) →
his default stands. His page keeps the ticks in `wuwa.owned.v1`; plus remembers what it last wrote there
(`wtplus:rosterValue.applied`, a `marker` row in `STORAGE_RULES`). While the ticks equal that, they follow the account
(the line names who was added or removed); once they differ, they are the player's own ("Your own ticks: N resonators,
M different from your account" with **Tick my account's resonators**). Ticks found before plus wrote any (a backup,
his own site's) count as the player's unless they already are the account's set. His **Reset Account** does what he
wrote; the next open is the account's set again.

**My account.** Both pages open on the Team Cost in the address (his s0r1 without one), never on a long solve unasked.
With an account, **At my own sequences and weapons** sets his select to `mine`: the first time every team is solved in
the worker pool (7.9 s to rows for a 33-resonator account on a 32-core desktop; the overlay is up within 0.9 s showing
"Running Calculations… 0 / 833"), then saved in his `wuwa.solves.v1`; Roster value after the Tier list needed 1.5 s
more (its every-Matrix-on teams).

**Phones.** His tables are one grid each (`display: contents` rows, one `.sec` per block). Under 768 px one block shows
at a time, chosen by the 44 px buttons over the page: `.sec:nth-child(n of .sec)` per row, his heading cells by
position, three tracks (`max-content minmax(0, 1fr) max-content`), long names cut with an ellipsis, a Roster value row
with nothing on the shown side hidden. The whole page scrolls (his headings stick to the screen). Ticks are 44 px.

**Not the same thing twice.** Convene › Pull advisor (one resonator at a time, the app's engine, real builds) and My
account › What to invest in next each carry one line linking Roster value; Roster value's "What the numbers are" says
how they differ. `/rankings`' credit line links both pages.

Spec: `cypress/e2e/rileyPages.cy.ts`.

## Tier list and Roster value: the second check (batch 5, 2026-11-23)

A fresh check of the two pages above, by using them; tests in `cypress/e2e/rileyPagesCheck.cy.ts`. The figures are his: every Tier list block at s0r1, s6r5 and s6r1 mdps with Matrix off and on, and Roster value's score and top rows at three Team Costs and after hand ticks, equal his rules run headless on the shipped solves. What changed in `rileyPages/`:

- **A `change` stops at the page's root.** Once /rankings has been opened, his `table.ts` listens for `#cost` and `#matrixToggle` changes on the whole document and would run a /rankings pass off-screen on the same workers for every Team Cost or Matrix change here.
- **The router is told after his hash writes.** His pages write the hash with `history.replaceState`; the router's next push saved the address it last knew over that entry, so Back lost the reader's Team Cost. `syncRouter()` (as /rankings does), and a location the page already stands on is not re-run.
- **/rankings' "so far" box when these pages came first:** his `loading.ts` then holds our box; `rankings/controller.ts` `showSoFar` writes into whichever box his `loading.ts` holds, and our box carries the "so far" note.
- **Tick lists are read as his page reads them:** a name his roster dropped is neither counted nor named.
- **His mode headings** (Best Team DPR, Neutral Score Gain) are buttons for the keyboard; **tier names** are mixed toward the theme's text colour (4.5:1 or more on light and dark); **the My account line** names his free 5-stars run from S2 (Jianxin), read from his rarities; **on a phone** the heading is for screen readers only and the one-time hint is one line, so the first row is above the fold at 360 × 800 with 130 % text.
- **Still open:** a My account solve left mid-way keeps running after the page is left; its count shows in /rankings' box and it holds the workers. Stopping it needs his `tierlist.ts` / `value.ts` to make their `load()` stale on a signal (a fork patch).

## Ryan's #726 to #747 and Riley's 211d7d0 on plus (sync of 2026-11-23)

Merge 700a862a (upstream af622fe2, 8 commits, 79 files). In it: optimizer results that say when the setup changed
since the run and keep comparing against the build they ran on (#706), Recommended teams on the Team Buffs tab behind
a labs flag, with teammates' typical buffs and a CLI to fill the data in (#663), pinned attacks and remembered groups
on the Attacks tab (#730), the team optimizer's alpha pass (#745, his ADR 0061), stat changes beside the total in
optimizer results (#747), and Lily's echo preset with a 2x ER one (#726). He changed no dependency, build or CI file.
The same day the engine moved: `vendor/wuwa_calc` e95d4e6 → 821f8db, Riley's 7bcbb24 → 211d7d0 with the fork's five
patches rebased (fc0c5b1c). Reports: `wto-wt/b5/reports/`.

**Hooks.** Thirteen of his files had changed on both sides; seven conflicted. Every plus line in the thirteen is the
line it was (the changed lines of `git diff 3792a442 6186d62d -- <file>` and of `git diff upstream/master 700a862a --
<file>` are the same set), but for the three places below where his new code does the plus rule's job.

| His file | Plus hook | Now |
|---|---|---|
| `cli/index.ts` | the import and the `registerPlusCommands(program)` call | kept, after his new `edit team-data` command |
| `public/sitemap.xml` | plus's address on its 25 pages | kept, with his new date on `/updates` |
| `src/calculator/teamOptimizer.ts` | `resolveForTeamPage` in `verifyTeamCombination`, `matches` read off the records the search scored | kept, in his new formatting |
| `Calculator.vue` | the press gate, one run at a time, the run-basis rule, `/?screen=`, 61 lines in all | kept beside his run snapshot (#706) in the merge; the run-basis rule was then retired for his flag (the section "Ryan's batch-5 merge on plus" above), and his Run again got one plus guard (next paragraph) |
| `TeamOptimizerResults.vue` | Save only when there is someone to save, `NOTHING_TO_SAVE`, the override note before his mismatch alert | kept; "someone to save" is his `savePlan(row).saving` now |
| `TeamOptimizerSetup.vue` | `floorCount`, the drawer's scope line and `provide`, `:initial-choice` | kept beside his main echo lock badge, copy dialog and buff helpers |
| `useTeamOptimizer.ts` | the Team page's records (`readTeamPage`), stat rounding on guards, the kept result, the worker failure message, the override gap, "never proven with auto team buffs" | kept in his rewrite. **Retired:** plus's `slotsAlreadyWorn` call and its "start from the build the page read" lines: his `savedFieldsFor` skips a character whose build already matches and builds from the slot's own record. **New:** a panel plus derived stays out of the saved build (`teamOptimizerPage.ts` `storedPanel`) |
| `CalculatorOptimizer.vue`, `CalculatorOptimizerWorkspace.vue`, `TeamOptimizerWorkspace.vue`, `TeamRotations.vue`, `src/stores/character.js`, his `teamOptimizer.cy.ts` | one or two lines each | merged on their own, unchanged |

**Run again after a build switch.** His Run again (#706) replays the arguments the run was pressed with: the sets, main
echoes, minimum stats and target. Those settings are kept per build, so after a switch to another build it scored the
new build with the other build's settings while the setup screen showed its own. On production plus's wipe hid that;
with the rows kept and flagged it was reachable. `rerunOptimizer` now ends on the setup screen with the reason
`build-switched` ("You switched builds since that run…") when the build is not the one the run was pressed on, and the
next press runs on what the screen shows (`optimizerRunEnds.cy.ts`). His two other gaps there are his and are left:
the #706 inputs key has no Havoc Bane switch and no Electro Rage switch, so turning those on or off flags nothing.

**The engine.** Riley's seven commits rewrote his page side and moved modules: `shared/` is gone (`substats`,
`mainstats`, `echoes` under `echoes/`; `status`, `tunebreak`, `unison` under `resonators/`), `Tier` is `Rarity`
(`Limited`, `FreeS6`, `FreeS2`, `FreeS0`), the Team Cost box lives in `page/options.ts`, the detail view is its own
page (`page/team.ts`), and his team list is 911 teams (a team key is a place in that list: every `tNNN` in an older
note names another team now). The fork's five patches were rebased by hand, one conflict set each: the "My build"
spread also names itself in his new pick menu, "My account" is an option of his `costBox()`, `fieldablePrimaries()`
sits in his reworked `teamWanted`, the enemy profile's team gear is equipped beside his new per-member `extra` gear,
and `accountOf` reads `Rarity.FreeS6` (4-stars and Rover forms: owned at S6 unless set up; his new `FreeS0` and
`FreeS2` are not owned by default). `shared/profile.ts` stays where it was: the folder is the fork's own now, so it
cannot conflict. Proof that the fork is his engine with nothing registered: every one of his 911 S6R5 and 833 S0R1
teams, run from the shipped picks on his own build and on the fork, gives the same total to the last digit
(`wto-wt/b5/tmp/sync/totals.mjs`).

**Numbers.** The app's own engine moved nothing: the snapshot of both exports reads 0 changes across the merge and on
the batch's last head. Riley's figures moved for most of the roster (his kits and rotations changed): the sections
above on the seam, the regenerated data and its second check say which and why. On David's account nine characters'
best stock loop is another loop now (Camellya −25.7 % per rotation, −12 % per second: her 34.3 s loop is 25.8 s in his
new table), and Sync my teams would move all three of his saved teams (Aemeath +2.7 %, Xuanling +3.8 % per second,
Sigrika −7.2 % per second).

**How the batch ran.** One coordinator and Opus children through T3 `delegate_task`, each in its own worktree
(`wto-wt/b5-*`), briefs and reports in `wto-wt/b5/`. Six lanes on the merged head (`riley-engine`, `riley-page`,
`regen`, `post-merge`, `sync-polish`, `b4-phone`), three new features (`real-panel`, `sync-notice`, `riley-pages`), and
a fresh second check of each (`check-merge`, `check-data`, `check-engine`, `check-panel`, `check-rankings`,
`check-pages`, `check-upgrade`). Two lanes fixed the same screen (Optimize team's echo cards on a phone, § 41 c and a
§ 44 that is gone): a brief has to name what the neighbouring lane owns on a shared screen. Joining two appended CSS
sections with keep-both left the first one's block unclosed and nested the second inside it: parse the stylesheet
after a join (`postcss.parse`), not only the conflict markers.

**Found when the gates ran on the joined head.** Two reds in Ryan's own Cypress shards, which only GitHub's E2E runs
against plus. (1) His Lynae and Zani optimizer specs died on "Maximum recursive updates exceeded in component
<Calculator>" after the merge (both pass on his code alone and on batch 4). An Equip recalculates about sixty times
(each echo's stats, then each buff panel), and his #706 watch replaced its comparison baseline on every one,
re-rendering the page and every result row; with plus's hooks in the same component that reached Vue's limit of 100
re-queues of one job in a flush. Vue checks that limit only in development builds, so no player would have seen an
error, but every Equip did the work sixty times. The watch now queues one move for a burst of changes
(`baselineMoveQueued` in `Calculator.vue`, calling `followOptimizerBaseline()`), and the row an Equip was pressed on
reads the same as before. (2) His `resonanceChains.cy.ts` asserted that no checkbox on the page is checked, and his
#720 turned "Hide impossible buffs" on by default; that toggle sits in the page on every calculator screen (Team Buffs
is `v-show`), so the test is red on his own master. Scoped to `.character__resonance-chains`, with a count so it
cannot pass on nothing. His CI runs no Cypress: a red in one of his specs after a merge may be his.

**Not in this sync: his #749.** Three hours after the merge Ryan took the team optimizer out of his master ("parked on
the labs/team-optimizer branch … while it's reworked. Builds it already saved stay as they are": 39 files, 7,430 lines
out, the Labs flag `teamOptimizer` gone). Plus still has it behind that flag, with what plus built on it (the kept
result, the phone layout, the override note, the saved-build rules above). Following him is a decision, not a merge:
either the feature leaves plus until his rework lands, or plus keeps `useTeamOptimizer.ts`, `teamOptimizer.ts`,
`teamBuffPlans.ts`, the four `TeamOptimizer*.vue` and the store and worker lines they need as its own code. The
`master` mirror carries his ef0f1455; `plus` is merged up to af622fe2.

**One thing of Riley's the second check of `/rankings` measured.** With the Substats box on High Invest, 11 of 296
rows show a score that differs from a fresh `runTeam()` on the same picks by up to 1.2 % (the solver keeps the score
of the substat spread it searched with). The same 11 rows differ the same way on his own build with nothing of the
fork's in it (`wto-wt/b5/tmp/sync/e1.mjs`), so the fork changes nothing there and plus shows his figure as it is.

## The Tools+ menu in sections, and Ask in the phone header (batch 6, lane `menu`, 2026-11-23)

Eighteen pages in one column, each with a description, made the Tools+ menu 853 px tall: beside the v3 rail at
1440 × 900 `railMenu.ts` had to move it up to y 35 (its button sits at y 376), at 1280 × 720 it scrolled inside
itself, and on a phone it was a 2,100 px scroll with the newest pages (Tier list, Roster value) at the bottom.

| where | what |
|---|---|
| `shell/plusPages.ts` `PLUS_GROUPS`, `PlusPage.group`, `plusPagesIn()` | five sections, three or four pages each: **My account** (My account, My roster rankings, Build history, Backups) · **Rankings** (Team rankings, Tier list, Roster value) · **Teams** (Build my team, Rotation cue cards, Energy check, Tower of Adversity) · **Echoes and weapons** (Echo Lab, Echo plan, Weapon value) · **More** (Resonator briefs, Today, Share & import builds, What's new). `PLUS_PAGES` is kept in that order, What's new last. A new page names its `group`; `plusPages.test.ts` fails if a page is in no section or a section passes four |
| `nav/PlusNavMenu.vue` | each section is a `role="group"` named by its heading (a small icon square in a theme tone: `--p`, `--s`, `--a`, `--in`, `--bc`; the words carry the meaning). **Titles only**: each description is the row's tooltip and stays the palette's subtitle and search words. From 1024 px: one column per section, the search row and the What's new line side by side above them: 290 px tall, so the rail's menu opens beside its button at 1280 × 720 and up (`railMenu.ts` still moves it on a shorter window). Under 1024 px: sections stacked, two pages to a line, 44 px rows (px, not rem, so 130 % text doesn't swell the icons): at 412 × 915 every heading is on screen, at 360 × 740 the last one is a short scroll down. The classic bar's menu opens under the bar, centred (anchored to its icon it ran past a 1024 px window). Tab runs down a column, then the next. Opening the menu focuses the current page's row (a selector list used to pick the first row in the document) |
| `nav/PlusHeaderAsk.vue` + `shell/askDock.ts` `dockAskInNav` | on Ryan's v3 phone header (under 1024 px) Ask is a 44 px sparkle button beside Tools+, in the floating button's colour, `aria-expanded`, `data-test-ai-open` + `data-test-ai-open-header`. It counts with the rail's Ask item, so the floating button isn't drawn while it is up: at rest it sat on the right-hand figures of every list (the Tier list's Best team DPR, Roster value's gains, at 412 and 360 px). The classic UI keeps the floating button |

Tests: `plusPages.test.ts`, `askDock.test.ts`; `plusMenu.cy.ts` (sections named and in column order, every heading at
360 × 740 / 130 %, 44 px rows, a row navigates and closes, Escape gives focus back, the classic bar inside 1024 px,
nothing of the page under Ask on /tier-list and /roster-value, the header Ask opens and closes the panel);
`corePages.cy.ts` (the rail's menu top is its button's top at 1280 × 720 and 1440 × 900).

Open: on a classic-UI phone the floating Ask still covers right-hand figures at rest (My roster rankings' damage,
/rankings' first card, the Tier list's DPR, Backups' Download). § 16's room at every page's end for Ask stays on a v3
phone, where there is no floating button now.

## Tier list: the Board view (batch 6, 2026-11-23, lane `tier-board`) — `src/sim/rileyPages/TierBoard.vue`, `tierBoard.ts`

`/tier-list` opens on a **Board**: Riley's tiers as portraits in five bands, T0 (best) to T4, for Main DPS, Sub DPS and
Support (all three side by side from 1280 px, stacked below that, one at a time on a phone through the block buttons
that already sat over his table). **Board | Table** switches to his table, which is as batch 5 left it; the choice is
in the address (`?view=table`; no parameter is the Board), so a link opens the same view and Back returns to it. His
Team Cost and Matrix boxes stay above the board in both views.

**One source of truth.** His `tierlist.ts` exports nothing; its tiers exist only in the table it draws. The board is
that table read back (`parseTierTable`: his `.trow`s, the tier name on the first row of each band, one `.sec` per
block), after every one of his redraws (`controller.ts` `onTierBoard`, a MutationObserver on the page's root, which
also sees his overlay's `hidden` flip). It cannot drift from his table at any Team Cost, Matrix setting, DPR/DPS
mode or "My account" state: there is no second computation. While his solve runs the board fades under "Solving the
teams for this setting". `tierBoard.cy.ts` holds every resonator's block and tier on the board equal to his table at
s0r1 and s6r5.

**Portraits** are his own icons (`./images/resonators/<id>.webp`, the `src` his table draws), so the board and the
table show the same picture and an unknown resonator falls back the way his does; initials where he drew none.
Rover forms carry their names (Havoc Rover, Aero Rover…). Tier names keep his colours as the band's edge and are mixed
toward the theme's text colour as in the table (batch 5's AA fix).

**Your own.** With an account, the resonators of the Roster value set (`ownedSet.ts` `accountOwnedSet`: owned, plus
his 4-stars and Rover forms) get a green ring and a tick and "owned" in their name; the others are faded. One line per
block: "You own 3 of the 9 main DPS in T0 and T1." No account, no marks and no line.

**A tap** opens a sheet (a bottom sheet on a phone, a centred card wider): the block and tier, the best team's three
portraits and names (his team tag read with his `tagTeam`), the figure with its label in words, **Open this team on
Team rankings** (his link through `links.ts`) and the brief (`/kit/<name>`, only where one exists). The sheet is in
the address (`?who=<name>&in=<block>`): Back and Escape close it, focus returns to the portrait.

**Save as image** draws a fixed 1080 px card (2160 px PNG) with fixed colours, all three blocks, and a footer: the Team
Cost in words, Matrix on or off, the day, "Tiers by Riley31415's wuwa_calc · made with Wuthering Tools+". Through
`share/capture.ts`; **Share image** where the browser has a share sheet. The owned rings are in the picture only with
"Show my resonators in the picture" ticked (off by default). html-to-image draws nothing of a `position: fixed` node:
the card sits in the flow inside an off-screen stage.

## Resonator briefs with pictures — portraits, the ladder as bars, the sequence strip (batch 6, lane "kit-visuals", 2026-11-23)

`/kit` was a list of names and `/kit/<name>` a long page of tables. The question a player brings to the ladder is
visual ("how big is the step from S0 to S2, and where is the cliff?"), and a page about a resonator that never shows
the resonator reads like a spreadsheet.

| Piece | Role |
|---|---|
| `kits/ladderChart.ts` | pure: `barWidth` (zero-based, 0..1 of the chart's largest), `sequenceChart` (a bar per row of `ladderSteps`, "+26.6% over S1", the biggest step and the levels that read lower than the one below), `weaponChart` (best first, each against the held weapon, or against the best when Riley's list does not carry it), `rankChart` (gain per rank over the rank below), `costWidths` (the best team of each Team Cost), `sequenceStrip` (S1–S6: which change the loop, which the account has, the step that opens), `MARK_WORDS`, `barSpeech` |
| `kits/KitBarChart.vue` | one chart: a caption line, then a row per figure: label, the figure as text, an inline-SVG bar in theme colours, the change in words and its marks as words ("you are here", "biggest step", "lower than the one below"). Each row also reads as one sentence for a screen reader (`barSpeech`, `sr-only`) |
| `KitBriefView.vue` | the header (portrait in an element ring, the element's wash, chips, "Yours: S2 · Defier's Thorn R1" read straight from the character store so it shows before the briefs load); the three ladder charts, each table under its chart behind **Show the figures**; a bar under each Team Cost's line; the S1–S6 strip above the list of changes |
| `KitListView.vue` | the portrait grid: two tiles a row on a phone, `auto-fill` from 640 px; the element and weapon type in words on every tile (the ring and wash are never the only cue) |

Rules:
- **A chart draws the table's rows, never a figure of its own.** The test reads the chart's labels against the table's
  cells (`kit.cy.ts`), and `ladderChart.test.ts` draws every shipped ladder.
- Colours: `--p` bars, `--su` for the account's own (with "you are here" beside it and a ring), `--er` for a level
  that lowers team DPS (with words), `--wa` for a sequence that changes the loop (with ↻). The element colours are
  `display/names.ts` `ELEMENT_COLORS`, used for the ring, the header's edge and wash and the tile's top edge only.
- No transition anywhere: nothing moves when a fold opens.
- A narrow tile or header wraps a long weapon name inside its chip (`white-space: normal` on `.kit-tile .kit-chip` and
  `.kit-head--hero .kit-chip`): "S1 · Starfield Calibrator R1" and "Yours: S6 · Everbright Polestar R1" passed a 360 px
  screen before it.

Data the charts made visible (not changed: the tables are generated): Suisui's S3 reads 3.2 % lower than her S2 in
Riley's run (marked "lower than the one below" and said under the chart); Jianxin's ladder starts at S2; Buling,
Verina and Jianxin carry no weapon list, so they have no weapon chart. No kit has `ladder: null` today; the section
stays absent for one, as before.

## Your numbers over time — `/whats-new?tab=numbers` › Over time, and My account's card (batch 6, lane `trends`, 2026-11-23)

The numbers log keeps up to 30 records of every character's and team's damage, and "What moved" read only two of them.
"Over time" draws every record as a line: is my team going up as I farm, and what was that drop two weeks ago?

| Piece | Role |
|---|---|
| `numbersLog/trends.ts` | pure, engine-free (like `compare.ts` and `view.ts`): `buildTrends(log)` (one `Trend` per character and per team id, a point per record), `trendList` (three groups, the ones that moved sorted by the size of their change, the rest counted), `lineRuns` (what is drawn joined), `trendSteps(log, trend, names)` (each step with its marks and words), `bestSavedTeam`, `trendChangeText`, `trendNote` |
| `numbersLog/compare.ts` `figureCause` | the cause of one figure's step, through the very `characterCause` / `teamCause` a comparison uses. The words are `causeText`'s. There is no second cause engine: a step on the line and the same pair in "What moved" say the same thing |
| `numbersLog/NumbersTrends.vue` | the list under the comparison: Your teams, Characters, Stock teams (behind "Show stock teams (N)"). A row: portraits, name, a small line, first and newest value with their dates, the change in percent of the first figure and in damage, with ▲ / ▼ / = beside the colour. The open row is `?trend=<key>` (`c:<id>` / `t:<id>`, a `replace`), so Back leaves the page and /account can link to one |
| `numbersLog/TrendChart.vue` | the opened chart: y from zero, a point per record (tap, hover, ←/→/Home/End on the focused chart; a readout line under it), dashed lines with letters where something known sits between two records, the steps newest first in words, and every record as a list |
| `numbersLog/TrendSpark.vue` | the small line, scaled to its own range (the list says so once) |
| `numbersLog/NumbersMovedCard.vue` | /account's card: the best saved team now (`bestSavedTeam`: the highest saved-team figure in the newest record) as a small line with its change in words, linking to its opened chart |

**Rules of the line.**
- **x is record order, not time.** Records come in bursts (three in an evening, then nothing for a week); on a time axis a burst is one dot. Every point carries its date (the readout, the list, the first and last dates under the axis), and the chart says "one step to the right is one record, however long it was between them".
- **A gap, never a zero.** A team missing from a record (it could not be fielded) is a gap: the line is not joined across it, the point list says "not in this record". A step across a gap is read from the record before it.
- **The buffs switch breaks a team's line.** A team figure taken with the team-aware buffs switch the other way is another measurement: a new stretch (`seg`), never joined, and the row's change is read inside the newest stretch only ("the change is read from the switch on"). A newest record alone on its side says "nothing to compare with since the team-aware buffs switch was flipped", never "no change". A character's figure is scored solo, so the switch does not break it (compare.ts reads it the same way).
- **Marks** (letters, never colour alone): U app update · I import or restore (an `importedAt` anywhere in the step) · S Sync my teams (`synced` moved with the definition) · T team changed (`def` or members) · B build changed (the character's signature, or a member's `rec` for a team) · X buffs switch. A step with a mark and no move says "This figure did not move."; a move with nothing recorded says "No recorded cause.".
- **Sorting and the fold.** Biggest change as a share of the first figure first, then the bigger absolute change. A line whose every value is equal folds into "N characters did not move in any record."; a line that went down and came back counts as moved (its change reads "no change since …").
- **Scales.** The small line is scaled to its own range and says so once; the change is always in words. The opened chart starts at zero.

**States.** No account, no record, a ranking running: "What moved"'s own texts (Over time is drawn only in the `compared` state). One record: "The line over time starts with the next record", no chart. The card draws its line only from two records and when a saved team is in the newest one.

**Storage.** None. The stored form, the caps and what makes an entry are unchanged; the open row lives in the address and the stock switch in component state.

**Cost.** At the caps (30 records, 24 characters, 100 teams, 122 KB stored): decode 1–3 ms, every line built and sorted 1–10 ms, one row's steps under 2 ms (tsx). The steps are built only for the open row. Browser render time at the caps: see the lane report.

Gates: `numbersLog/trends.test.ts` (13), `NumbersMovedCard.test.ts` (2), `cypress/e2e/numbersTrends.cy.ts` (5: the rows, the fold, the stock switch, an opened chart with its marks' words and point list, the keyboard, a reload, one record, the switch break, 360 px).

## Gear map — every equipped echo on one screen, coloured by its roll, on `/account` (batch 6, lane "gear-map", 2026-11-23) — `src/sim/gearMap/`

My account gave each character a build score and Echo Lab judged one echo at a time, but "which of the echoes I wear
are the weak ones, across the whole roster" had no screen. The **Gear map** section (under the roster and teams) has
one row per set-up character (portrait, name) and five cells, the echoes in the order they are worn. Each cell is
coloured and lettered by Echo Lab's roll rating: **E** Excellent roll, **G** Good roll, **A** Average roll, **B** Below
average, **P** Poor roll, **–** no roll to rate (no substat lines yet, an echo not in the inventory, no build to rate it
on), a dashed cell for an empty slot. Above the grid: a legend in words, one line on what a roll is compared with, the
count in the lowest two bands ("7 of your 115 equipped echoes are in the lowest two bands (Poor roll or Below
average)") with the count per band, the five weakest equipped echoes (each a link to `/echo-lab?echo=<id>`), and a
**Rows: Roster order · Weakest gear first** switch (per visit). A tap on a cell opens a modal `<dialog>` (a bottom
sheet under 640 px, a centred panel above): cost, set, main stat, the substat lines, Echo Lab's verdict and roll in its
own words, and **Open this echo in Echo Lab ›** / **Farm next: the best farm for every slot ›**. Escape, a phone's
Back (the dialog's close watcher) and the backdrop close it; focus returns to the cell. Nothing in it writes.

| Piece | Role |
|---|---|
| `gearMap.ts` | pure: `gearRows` (the pass's `LabCharacterSummary.slots` for five-echo builds; for a set-up character the pass leaves out, the echoes whose `wornBy` says it wears them now), each cell's chip = `chipFor` with exactly the inputs `InventoryQualityChip.vue` passes, its step = the chip's `roll.tone`, its words = `ratingOf(percentile).band`; `sortGearRows` (weakest first = the row's lowest percentile; unrated rows last, ties in roster order), `gearSummary` / `summaryLine` (band counts, the five lowest), `gearProgress` (whole only when judged and every rateable equipped echo has its rating), `cellLabel` ("Verina, slot 4, Cruisewing, ATK% 1-cost, Poor roll, Bottom 5% roll, Echo Lab: Keep") |
| `GearMap.vue` | the section: `useInventoryQuality()` (the inventory's Echo Lab layer: one pass, one worker, one sessionStorage cache, one set of quick ratings shared with the inventory and `/echo-lab`), `activate()` when the section comes within 300 px of the screen (IntersectionObserver), released on unmount; WorkStatus for screen readers; a real `<table>` (caption, column and row headers); a phone turns each row into a name line over five cells; 12 rows, then "Show all N characters" |
| `AccountView.vue` | one async component (loaded after the page, like BackupStatus) and one mount line after the roster / teams grid |

Decisions (made without David, 2026-11-23):
- **One source.** The map never rates anything: every figure is the inventory chip's, so the cell, the chip and Echo
  Lab's detail say the same thing (the quick rating until Echo Lab's detail has run the exact one this visit, as the
  chip). An echo worn by a character that is not a five-echo build is rated where the inventory rates it (its best
  owner's slot), and the sheet says so.
- **Never half shown.** While the pass runs or ratings are still coming in, the section says "Rating rolls: n of m
  equipped echoes… The map shows when every one is in." If the rating run gives up, the map shows with an alert naming
  how many are unrated and Try again; the counts leave them out.
- **"The lowest bands" = Poor roll + Below average** (below 40 in 100 is Average's floor in Echo Lab's words).
- **Colours:** the theme's state colours (success, info, neutral, warning, error) with their own content colour for
  the letter (text 4.77 : 1 or more in light, dark, Gruvbox dark); the fills alone missed 3 : 1 against the page in
  places, so every cell and swatch has an outline in the text colour (4.6 : 1 or more) and a letter.
- **Farm next** links to the Farm next tab as it is: it cannot be focused on one character's slot from an address
  (`farmFocus` is page state in `EchoLabView.vue`); a `?character=` for the farm tab would let the link land on the slot.
- **The sort is per visit** (no storage key).

Measured on David's seeds (24 set-up characters, 115 equipped echoes): from the section scrolled into view to the map
3.5–3.6 s on a cold session (dev server, headless Chromium, 412 px). `/account` opening (time to the roster grid,
412 px at 130 %, dev server): 931 / 1,106 / 1,019 ms without the section, 1,050 / 928 / 978 ms with it; the same two
long tasks (117–155 ms and 253–290 ms) either way; the map stays idle until scrolled to.

Gates: `gearMap.test.ts` (8, on the public Echo Lab fixture: rows, the agreement with `chipFor` / `rollTone` /
`ratingOf` for every rated cell, empty / left-out / no-line cells, the summary, the sort, the half-computed guard,
the screen-reader label); `cypress/e2e/gearMap.cy.ts` (3: every rated chip on the inventory's first page equals the
map's cell for that echo, the sheet and its Echo Lab link, Escape and focus, Weakest gear first, 360 px at 130 % text
with 44 px cells and whole names).

## Share my roster — the whole roster as one picture, `src/sim/share/` (batch 6, lane "roster-card", 2026-11-23)

The third share card beside the build card and the team card: every set-up resonator (a weapon equipped) as a tile,
with the account's top three teams. Opened from **Share my roster** in the My account hero (`AccountHero.vue`, one
button) and from **Your whole roster** on `/share`. A picture only: unlike the other two cards it embeds no data
(the sheet says so), so nothing here touches the share format or `pngMeta.ts`.

| Piece | Role |
|---|---|
| `rosterCard.ts` | the model, pure: `rosterTiles` from My account's own `rosterCards` (accountView.ts), sorted by its default `sortCards(…, "damage")` (best rotation damage first; unscored ones by name), owned only; each tile = name, element, 5★ / 4★, sequence, weapon (`weaponDisplayName`) and refinement, the calculator's `characterLevel` when the record holds one, upstream's Build Score (`buildScoreOf`, as the account card prints it). `rosterTeams` = `fieldableTeams(ranking)`, one row per trio (the same three on another rotation is left out), top three, named with `teamTitle`; a ranking marked `incomplete` counts as none. `rosterGrid`: 1–4 tiles → 2 columns (112 px portraits), 5–12 → 3 (96), 13–24 → 4 (80), 25+ → 5 (68); the type never shrinks, the card grows taller. `rosterAltText` (the preview's `aria-label`), `rosterFilename` (`my-roster-YYYY-MM-DD-wtplus.png`, local date) |
| `RosterCard.vue` | the template: 1080 px wide, fixed px and fixed dark colours (the picture is the same from every screen and app theme), element accent from `cardView.ts`'s `ELEMENT_COLOR` (the cards' palette), 5★ gold / 4★ violet border **and** a "5★" / "4★" label, the name on its own line wrapping at words to two lines (five Rovers stay told apart at 40), weapon and score lines truncate with an ellipsis. Footer: "Wuthering Tools+" and what the figures are (this app's engine, each team's own rotation, enemy level 100 with 20 % resistance; Build Score; S and R) |
| `RosterSheet.vue` | its own `<dialog>` (ShareSheet.vue is built around a build / team payload): the card scaled to the box (height measured with a ResizeObserver), switches for Build Scores, the teams strip, 4-stars, a title; all reset on every open, nothing stored. Download / Share… / Copy picture through `capture.ts` (`captureCard` at the measured height, `downloadBlob`, `shareFile` with the "needs one more tap" toast, `copyImage` with the blob as a promise); the last picture is kept until the card changes. The team figures come from `readCachedRanking` / `readSavedRanking` under My account's fingerprint (investment on, the auto team-buffs switch): **never scored here**, so with no ranking in this tab or browser the card says to open My account and shows no figure. Back closes it through `installSheetBackGuard`; Escape is the dialog's own |
| `RosterShareButton.vue` | the button; the sheet is an async component mounted on the first tap |
| `rosterCard.test.ts`, `cypress/e2e/rosterCard.cy.ts` | the model (sort, steps at 1 / 4 / 8 / 12 / 13 / 24 / 40, hidden fields, teams with / without / incomplete ranking, one row per trio, alt text); the hero button → sheet, the strip's figure is the hero's text, toggles and title change the preview, Download hands over a PNG 2160 px wide (stubbed `createObjectURL`), choices gone on the next open; `/share` at 360 px with no ranking |

Measured on this box (Chromium, dev server): David's 24 resonators capture in about 0.9–1.1 s (2160 × 3432 px, 3.1 MB);
40 synthetic ones in 1.5–2.6 s (2160 × 3500, 3.1 MB; the upper figure with a Cypress run beside it). The buttons wait
and the sheet says "Drawing the picture…" meanwhile.

## Batch 6: the second checks, and what the coordinator added (2026-11-23)

Each of the six features above was built by one lane and then used by a fresh second lane told to assume it had bugs. All six found some (20 fixes, each with a test seen red without it). What changed against the sections above, and what is still open:

- **The Tools+ menu and Ask** (`check-menu`). `phone.css` § 16 kept room at every page's end for a floating Ask that a v3 phone no longer has (88 px of nothing at 130 % text): the room goes while the header Ask is there (`#wt-app:has([data-test-ai-open-header])`); /rankings, the calculator and the classic UI keep their rules. The section marks measured 1.47 to 2.36 : 1 on light: each tone is mixed toward the text colour (3.3 : 1 or more on light, dark, Gruvbox dark, synthwave, nord, pastel). On a short phone the menu scrolls itself to the current page's row when it opens. Open: nothing keeps the header Ask clear of an iPhone's notch in landscape (one line in `PlusHeaderAsk.vue`, not testable here); nothing on a phone says in words what the sparkle is; the classic UI's floating Ask still covers something on 8 of 18 pages at phone width (the classic bar has room for the header button: about an hour with its specs).
- **The Tier list's Board** (`check-tier-board`). On a v3 phone the board was below the fold: one short lead (`.wt-tlead-board`, switched by `.wt-riley-page--board`) replaces the page lead and the board's own line, so the first portrait starts at 520 px at 412 × 915 (was 659) and 555 px at 360 × 740 (was 690). The owned mark is `--wt-own` (success mixed 35 % toward the text colour): 4.7 : 1 or more in every theme, measured by a test. The saved picture's footer says "Ringed: in my account" when rings are drawn. Share image keeps a picture that needs a fresh tap (`pendingShare`) and asks for it, as the roster sheet does, where it used to download without a word. Closing the sheet after Back from a brief returns focus to its portrait. Open: one dead Back step after the sheet reopens from Back; the board rings every 4-star and Rover form as owned (the Roster value rule), so Danjin is ringed on an account that has not set her up.
- **Resonator briefs with pictures** (`check-kit-visuals`). The account's own bar is the chart's colour with a ring in the text colour and an edged "you are here" chip in the Yours colour: drawn green it read as "good", was 2.86 : 1 on light, and on a Cartethyia at S6 sat on the best weapon and the biggest step at once. A falling step's bar and the strip's "you have it" edge mix their state colour 70 / 30 with the text colour (3 : 1 on light). A ladder that starts above S0 (Jianxin's starts at S2) says so under its chart, and says when the account's sequence has no bar. All 54 briefs were read by script at 360 px: bars equal table rows, every label its table's figure. Open: the weapon chart's "you are here" sits on the bar at the ladder's rank (Red Spring R1 for an account that holds R2).
- **Your numbers over time** (`check-trends`). A team's B mark follows `compare.ts`'s own rule (a Sync that wrote the loop time into the members' saved loops read "S B" over words that said Sync only; a swapped-in member with another build read "B" under "You changed who is in this team"). A figure in one record only (a character or team new to the log) has no line yet: each group says how many, and they are not counted among the unmoved. The card on My account counts the records that hold its team ("in 2 of 3 records") and says "first recorded …, nothing to compare with yet" for one. A link with `?trend=` scrolls the opened row into view under the sticky header (it opened 1,260 px down the page). The chart's zero line is `--bc` at 0.6 (2.82 : 1 on dark at 0.5). Open: the points are 20.5 px targets (the arrow keys and the list reach the same values); the step list is cached by record count and newest time.
- **Gear map** (`check-gear-map`). The summary (the count in the two lowest bands, the five weakest, and "Weakest gear first") counts only damage dealers: resonators the kit index fields as a main DPS in at least one of Riley's teams (`gearRoleOf`: `findKit` + `rolesOf` on `kitIndex.json`). Echo Lab rates a roll on its wearer's own damage, so a support's echoes read as poor luck: their cells still say what the inventory's chip says, their row and sheet carry a note, and the summary names whom it left out. On the account it was built against: "0 of the 60 echoes your 12 damage dealers wear are in the lowest two bands" (it read "7 of your 115", all five weakest on supports). Back closes the sheet through `installSheetBackGuard`, as on every other plus sheet (it left /account). An account of supports only prints no band counts. Open: a resonator Riley never plays as a main DPS (Zhezhi, Chisa, Ciaccona, Lupa, Lucilla, Yinlin, Sanhua, Danjin) is not counted even when the player carries with them; the map reads each character's active build and does not say so.
- **Share my roster** (`check-roster-card`). The strip shows the best team of each of the account's three strongest main DPS (`teamMainDps`: the member the team's name leads with, through `parsePresetName`; a team whose name names nobody falls back to "no trio twice"), where it showed the three highest figures and so one main DPS three times. The figures stay the ranking's own. Opened while My account is still scoring, the sheet waits for that run (it never starts one) and fills in when it ends; it read the result once and stayed on "open My account". A weapon's name wraps to two lines (at 25 resonators and five columns most were cut). Open: a support can sit on two of the three teams; closing the sheet mid-capture still saves the file, as the build sheet does.
- **By the coordinator.** Roster value and the Tier list's table end where the table ends below 768 px (`rileyPages.css`): Riley's `main` keeps 420 px of room under its table for his own pop-ups, which inside the app was a blank band before the links under the table (on production since batch 5; `rileyPagesCheck.cy.ts` measures it). Six What's new entries dated 2026-11-24.
- **Seen and left** (not this batch's code): `backups.cy.ts` can fail when another page is loaded straight after a Settings import, because the "Before an import" backup is written without waiting (`backup/importHook.ts`); in the app the import is synchronous and no reload follows, so the write completes. The sections above the Gear map on `/account` keep growing for about 8 s after the page opens on a large account, which moves the page under a reader who scrolled early.

## Transducers: every way to lock an echo, and which echo gets the next one (batch 7, 2026-11-26) — `src/sim/echoLab/lockSets.ts`, `rerollAdvice.ts`, `transducerRank.ts`, `transducerCli.ts`

David: "a transducer rankings for echos that i have. like which echos i should use the transducer on. i want to be able to filter by how many transducers it costs / substats to keep and also filter by resonator. give me a best outcome for the transducer. id assume locking crit rate crit damage is going to be the best but go through the work for that".

**The game's rule** (version 3.1 patch notes, "Added Substat Data Modification"; read 2026-11-26 through the community wiki's API, pages `Version/3.1` and `Transducer`): Data Bank › Data Modify, from Data Bank level 21. "Use a Transducer to adjust the Substats of a selected Echo to random stats, excluding locked Substats. This can only be done on fully tuned 5-star Echoes." "With 2 or fewer locked stats, consume 1 Transducer. With 3 locked stats, consume 2 Transducers. With 4 locked stats, consume 3 Transducers." "You may choose whether to apply the Modification results. Discarding the result does not refund used Transducers." Transducers come from events, the Pioneer Podcast and the Item Exchange (60 Illusive Coral each). So `DEFAULT_LOCK_COSTS` = 1 / 1 / 1 / 2 / 3 was right, and the words "verify in game" are gone from the tab, the calculator panel, the assistant's tool and the tests. **Not published:** how often each stat type lands (every type the kept lines do not hold is taken as equally likely, as everywhere in Echo Lab), and whether a re-rolled line can come back as the stat it was. The text excludes only locked substats, so the default lets it (`canRepeat: true`); `canRepeat: false` reads it the other way, and the pages offer it as a switch because one answer below depends on it.

| Piece | Role |
|---|---|
| `lockSets.ts` | pure. `lockSetReader({ model, lines, base, anchors, canRepeat, exactLimit, samples, seed })` reads the 31 lock sets of a five-line echo (bit i of a mask = line i kept) off **one** line model, the one of the echo with no substats (`lineTable` + `lineModel`, draw 5). An outcome's score is `anchor × what the model says the new lines add on top of the kept ones`, where `anchor` is the engine's own score of the kept lines alone: a result whose new lines add nothing is then exactly the engine's figure. Stats that add nothing on the echo collapse (only which counting stats land, and at which tier, moves the score: a set of j counting stats has chance C(dead, k − j) / C(pool, k)), so a lock set is **counted** outcome by outcome when it has 150,000 or fewer (`DEFAULT_EXACT_LIMIT`) and **drawn** (40,000 seeded tries) when it has more: on David's 114 echoes 3,330 lock sets counted, 204 drawn (mostly "re-roll all five"). `stats(mask)`: P(improve), E[max(0, change)], E[change], min, max. `detail(mask)`: p10 / p50 / p90 (two 512-bin histograms that meet at "no change", bin means), `bestOf[n − 1]` = the expected gain keeping the best of n tries (1 to 12), `top` = the best result (every counting stat at its top tier, whichever set multiplies highest) with its chance. `changeOf(mask, newLines)`: one result, for tests and checks. A held line whose value is no tier of the game is read off the straight line between the tiers around it |
| `rerollAdvice.ts` | `echoLockSets(session, id, slot, options)` sets an echo up: the blank echo's score, the line table (the stats that added nothing on this character's last echo are confirmed five at a time first, `session.memo` `deadStats|<id>|<need>`), the pairs, the 30 anchors, the reader. About 70 engine runs an echo (was 260 to 360). `rerollAdvice` reads all 31 sets, then: per line `worth` = the engine's build with and without it, `freshWorth` = the one-line re-roll's average on that scale; `plans` = per number of kept lines the set with the highest expected gain (ties: the lines worth most beyond a fresh line); `recommended` = the best expected gain per Transducer among the plans that gain 0.05 % or more and re-roll no line the ER floor needs (its rule is unchanged); `allPlans` = all 31, best per Transducer first. `method` is `"counted"` or `"drawn"` now. Options: `erNeed`, `canRepeat`, `keepUnknownEr`, `anchor: "model"` (the model stands in for the kept lines: kept to measure the two against each other) |
| `transducerRank.ts` | the view model, no engine imports (the page and the CLI share it). `transducerRows(advices, filter, sort)`: one row an echo with the plan that pays best per Transducer among the plans the filter lets through (`characterId`, `characterIds`, `cost` = Transducers a try, `keep` = lines kept); order `damage` (expected damage per rotation per Transducer, the Tuner plan's unit, so a carry's small gain outranks a support's big one), `percent`, `chance`, `gain`; rows that do not pay last; ties by name and slot, so the order never depends on which answer came in first. `blocked: "erFloor"` when every plan the filter allows re-rolls Energy Regen the build needs; `erUnknown` when the plan re-rolls Energy Regen on a resonator no need is known for. `spendPlan(advices, budget, filter, by)`: "I have N Transducers": per echo one set of locks and a number of tries, a multiple-choice knapsack solved exactly (the test tries every split one by one); it never spends a Transducer that adds nothing. `critKeepCheck`: "keep exactly the crit lines" against the best one-Transducer plan of each echo |
| `transducerCli.ts` | `npm run cli -- transducers [--resonator x] [--cost 1|2|3] [--keep 0..4] [--have N] [--everyone] [--sort damage|percent|chance|gain] [--no-er] [--no-repeat] [--top N]`: the ranking in words, the spend plan, the crit check. Energy Regen needs come from the energy check of the saved teams (`energyReport`), as on the page. Damage dealers only unless `--everyone` or `--resonator` (`gearRoleOf`: Echo Lab rates an echo on its wearer's own damage) |
| `lockSets.test.ts`, `transducerRank.test.ts`, `echoLab.test.ts` | the reader on a formula where the truth is counted outcome by outcome (one result, a lock set's figures, drawn against counted, best of two tries, the best result and its chance, a value between tiers, `canRepeat`); against the real engine on the public fixture, the same tries on both sides (180 results within 0.03 points); each number of kept lines shows the best of every way to keep that many; the rows, the filters, the knapsack, the crit check on hand-written advice |

**Why one model per echo and the engine's score of the kept lines.** The old advice built a line model per lock count on top of that count's kept lines (about 40 engine runs each) and so could only afford one plan per count, taken in one greedy order. One model of the blank echo prices any five lines, so all 31 sets cost no further engine run; anchoring each set on the engine's score of its kept lines (30 runs) keeps the baseline exact. Measured on David's 9-16 export, 114 equipped echoes, 17,100 results scored by the engine on the very tries the reader read (`~/Projects/wto-wt/b7/tmp/coord/validate.mts`): mean error 0.00002 percentage points, median 0, 95 % within 0.002, 99 % within 0.007, the worst 0.046 (Mornye, on a result of −0.53 %); "improves or not" disagreed on 26 of 17,100 (0.15 %). With the model standing in for the kept lines the errors are as small but improve-or-not disagrees on 4.1 %: a re-roll that swaps one line that adds nothing for another is exactly "no change" to the engine and a hair above or below it to a model, so the anchors stay on. The whole account takes 10.8 s in Node (7,981 engine runs, a median of 91 ms an echo), where the old advice took about 40 s.

**What it said on David's 9-16 export, first read** (24 set-up resonators, 12 damage dealers, 59 of their echoes fully tuned; Energy Regen with no known need free to go, which is `--reroll-unknown-er` now: the section "Batch 7: the second checks" below has the figures with the rule that shipped, and the chances after the engine check's fix):
- Best use of one Transducer: Phrolova's Nightmare: Glacio Predator (slot 4): keep Crit Rate 6.9 and ATK % 7.9, re-roll Resonance Skill DMG 7.9, Energy Regen 10.8 and HP 540: 61 % to beat the lines it has, +1.07 % of her rotation expected (54,478 damage), one try in ten +3.36 % or more, +2.27 % expected after three tries. Then Galbrena's Nightmare: Baby Roseshroom (keep both crit lines, 64 %, +0.80 %) and Aemeath's Reminiscence: Kronaclaw (keep both crit lines and ATK % for 2 Transducers, 67 %, +0.75 %).
- The best plan per Transducer keeps two lines (1 Transducer) on 29 echoes, three (2) on 18, four (3) on 9; on 3 nothing pays. On average the best two-line plan gains 0.54 % a Transducer, the best three-line plan 0.31 %, the best four-line plan 0.14 %, keeping one line 0.29 % and none 0.13 %: keeping two lines costs the same one Transducer as keeping none, and on this account no echo's best plan keeps fewer than two (an echo with a single line worth keeping would: a line worth less than a fresh one is better re-rolled, and a line that adds nothing is never worth a lock).
- **"Keep Crit Rate and Crit DMG, re-roll the rest":** of the 38 echoes with both crit lines where a one-Transducer plan pays, keeping exactly the two is the best plan on 14; on 24 one crit line and another stat is better (a low Crit DMG or Crit Rate roll beside a high ATK % or the resonator's own DMG Bonus; Energy Regen on Brant and Sigrika, whose kits scale with it). Always keeping exactly the two still gets 89 % of the best plans' expected gain. On the 8 echoes with one crit line the best plan keeps it on all 8. **This answer depends on the rule the game does not publish:** with `canRepeat: false` (a re-rolled line cannot come back as the stat it was, so a crit line given up is gone for that try) keeping both crit lines is the best plan on 15 of 15. The top of the ranking is the same either way (the same five echoes, the same lines kept).
- Only 7 of the 24 resonators are in a saved team, so only they have an Energy Regen need the app knows; in this first read the top plan re-rolled an Energy Regen line on a resonator it knows no need for. That is what made keeping such a line the default (the section below).

Things learned:
- A try's cost depends only on how many lines are kept, so the best plan per Transducer over all 31 sets is always one of the five "best at its count" plans: a page needs only `plans` for its filters, and `allPlans` for the crit check and a full table.
- A run of tries with the same locks is the best of that many draws from one distribution (the kept lines never change, the others are drawn again every time, whatever was kept in between), so `bestOf` is exact for what it models. Changing the locks after a good result is not modelled: the plan says to read the ranking again after a re-roll that is kept.
- Guides and aggregator sites refused the fetcher (403); the wiki's MediaWiki API (`api.php?action=parse&page=…&prop=wikitext`) answers plain HTTP and carries the patch notes word for word.
- Spare (unequipped) echoes are not ranked: a Transducer on a spare only matters if the result is then worn, which needs the best-owner machinery on every result. The assistant's `echo_lab` tool still asks for re-roll advice without the Energy Regen needs the page passes.

## Transducers — which echo gets the next Transducer, on `/echo-lab?tab=transducers` (batch 7, lane `transducers-ui`, 2026-11-26)

David asked for "a transducer ranking for echoes that I have … filter by how many transducers it costs / substats to keep and also filter by resonator … give me a best outcome". The tab is the page over `transducerRank.ts` (the view model the CLI's `transducers` command shares): `EchoLabTransducers.vue`, with its pure helpers in `transducerView.ts`.

- **The run is the Re-roll tab's.** One `reroll` job per equipped five-line echo of every character the pass lists, through `useEchoLab` `runReroll` / `rerollOf`: the same jobs and cache, so the Re-roll tab, the calculator's engine panel and the ranking never disagree and visiting one warms the others. Order (`runQueue`): damage dealers first (`gearRoleOf`), biggest rotation first, a resonator's slots together. One job at a time, cancelled when the tab is left (the component unmounts), resumed when it opens again; answered echoes are never asked again. On David's 9-16 account (114 echoes): 16.0 s at 1440 px, 17.3 s on the phone profile.
- **Calm rows.** A resonator's rows join the ranking only once all its echoes are answered (`readCharacters`), so the table re-sorts a resonator at a time and a row never jumps under a finger mid-resonator. Progress says "N of M echoes read".
- **Two switches for what the game does not publish** (a re-rolled line may come back as the stat it was: on; keep Energy Regen where no need is known: off) change the job. `runReroll` / `rerollOf` take an optional `extra` (`RerollExtra`: `canRepeat: false`, `keepUnknownEr: true`); `rerollExtraKey` adds it to the cache key, and without it the key and the job are exactly the Re-roll tab's.
- **Everything in the address, no storage key.** `character`, `cost` (1–3), `keep` (0–4), `who=everyone`, `sort`, `have` (1–60, default 3), `repeat=0`, `keepEr=1`; only what differs from the default is written (`viewToQuery`). A cost and a lines-kept count that cannot go together clear the other (`withCost` / `withKeep`; the game's rule `costOfKeep`), so a filter never empties the table by construction; a link with both wrong keeps the lines kept. `EchoLabView.vue` owns the address (it merges `viewToQuery` into its query for this tab and reads a new link while the page is open).
- **Picking one resonator overrides Who** (as the CLI's `--resonator` does), so a support can be looked at on their own. Under "Damage dealers" the left-out supports are named with why.
- **The best use** is the first row that pays under the current filters and order, in words: echo, lines to keep and re-roll, Transducers a try, the chance one try beats the lines it has, expected gain (percent of that resonator's rotation and damage per rotation), a good try (`p90`, never below zero: you may discard), the best it can roll (`top`, "1 try in N"), and the same locks after 3 and 5 tries (`gainAfter`).
- **Energy Regen with no known need.** A row, the best-use block and a budget step whose plan re-rolls an ER line on a resonator in no saved team (`rerollsUnknownEr`) say so in words. On David's account that is most rows: only 7 resonators have a need the app knows.
- **Find it.** The palette command "Which echo should get my Transducer?" (`paletteCommands.ts`), not page keywords: a keyword on the Echo Lab page lands on its first tab and outranked the command. A question-shaped query ("which echo to transduce") keeps Ask Claude first, by the palette's rule. The Re-roll tab links to it ("All echoes ranked ›"); What's new 2026-11-27.
- **Phone.** The tab strip is now eight, four rows of two; a short tab name wraps inside its button ("Tune or Feed" ran 6 px past its button at 360 px). Filter buttons and the row toggle are 44 px.
- **Tests.** `transducerView.test.ts`; `transducers.cy.ts` (v3 UI, the Echo Lab fixture): fills, best use = first row, each filter and the address, a link with filters, mid-run filter, budget, a row's plans and its Re-roll link and back, the switches re-run, 412 and 360 px at 130 %.
- **Not fully tuned.** Equipped echoes with fewer than five lines are listed above everything else, even when none has five (the empty state), each with a link to Tune or Feed.
- **Open.** Spare (unequipped) echoes are out of scope and the tab says so. The time shown after a resumed run is the resumed part only. A failed advice (the echo named, the rest kept) has no test. The best-use block follows the chosen order, so under "Chance to improve" it is the likeliest improvement, not the biggest.

## Transducers tab: the second check (batch 7)

- **Follows the engine's API.** "A good try" comes from `goodTry` (null is said in words: "fewer than one try in ten beats the lines it has"). Every chance goes through `chanceText` (the CLI's rule: "over 99%", "under 1%"). The crit block says how many echoes `erBound` left out. Rows of one resonator that each re-roll Energy Regen, fine one at a time but under the need all together, say so (`jointErRows`) and point at "I have N Transducers", which plans them together.
- **Words.** The tab says once that "keep" means lock in the game's Data Modify screen. The open row's headers are in words. The budget total says it is a sum of resonators' own rotations, not a team figure. The crit block says which reading of "can come back as the stat it was" it stands on. A best result rarer than 1 in 10,000 tries is labelled a ceiling.
- **Behaviour.** While echoes are still being read, the best use says it may still change. A link that names a resonator with no five-line echo here shows everyone and says so. With only supports under "Damage dealers", the empty ranking says to choose Everyone. An echo whose advice failed is asked again the next time the tab opens (`runReroll` no longer keeps an error as the answer). On a phone the echo's name, cost and slot run the row's full width.

## Batch 7: the second checks, and what the coordinator changed after them (2026-11-26)

The engine and the tab above were each used by a fresh lane told to assume they had bugs. Both found some (8 and 15 fixes, each with a test). What changed against the two Transducers sections above:

- **The engine** (`check-engine`, `~/Projects/wto-wt/b7/reports/check-engine.md`). **A try that brought back the very lines the echo had counted as beating it**: the line model's slack read it as a gain of a few millionths, and "flat ATK 50 again beside two lines that add nothing" is 3 to 5 % of all tries. Aemeath's Geospider S4 with four lines kept read 4.5 % to improve where the engine says 0.3 %. `lockSets.ts` now knows the outcome that is the echo as it is (`Prepared.same`) and reads it as exactly no change; over the 114 echoes the old engine-exact four-kept chance and the new one differ by 0.00 points (was up to 4.21), and "improves or not" disagrees with the engine on 1 of 17,100 results (was 26). `MAX_TRIES` is 60, the largest budget: "I have N Transducers" stopped at 12 tries an echo. `spendPlan` reads the echoes in a fixed order (a tie went to whichever advice arrived first) and **holds a resonator's Energy Regen need across all of their echoes**: the floor is read one line at a time, so three of Lynae's echoes could each re-roll a 10 % line and leave the build at 100 % against a need of 118.9 %. `goodTry(plan)` is null when fewer than one try in ten beats the echo ("a good try gains +0.00 % or more" was a promise). `chancePct` / `chanceText`: a chance that is not certain never prints as 100 %. `rerollAssumptions(canRepeat, erNeed)` says the right sentence under `canRepeat: false`. `critKeepCheck.erBound` counts the echoes where keeping exactly the crit lines would re-roll Energy Regen that stays. Checked and right: the probabilities against an independent brute force (all 31 masks, four synthetic echoes, both readings of the repeat rule, weights summing to 1), `bestOf` against a direct simulation, the knapsack, old against new (where the new search picks other lines than the old greedy order, 4,000 engine tries each sided with the new pick in all 8 doubtful cases).
- **The tab** (`check-ui`, `reports/check-ui.md`). It follows the engine's changes (`goodTry` in words, `chanceText`, `erBound`, rows of one resonator that together would break an Energy Regen need say so: `jointErRows`). The echo's name, echo cost and slot were cut on every row at 360 px (the builder's "it wraps" did not hold); the open row's headers are words; the budget total says it adds different resonators' own rotations; the crit block says which reading of the repeat rule it stands on; "Best use so far… it may still change" while echoes are read (it changed three times in the first 14 s); a link naming a resonator who is not set up falls back and says so; a failed echo is asked again when the tab is opened again (`runReroll` kept an error as the answer for good: the Re-roll tab shares the fix); "the best it can roll" rarer than 1 try in 10,000 is called a ceiling; one line says that keeping a line is locking it in the game's Data Modify screen. The page shows the CLI's figures digit for digit.
- **Energy Regen with no known need is kept, everywhere** (the coordinator, after the lanes). Only 7 of the 9-16 account's 24 resonators are in a saved team, so for 17 the app has no need to weigh an Energy Regen line against, and to the damage engine such a line is worth nothing: the ranking's second pick re-rolled Galbrena's Energy Regen 8.4. The energy check over every team the account can field (`cli er --all`, 42 s) reads Galbrena's need in the strongest team that fields Galbrena, Phrolova + Qiuyuan + Galbrena, as 118.2 % against the 118.4 % the build has. `rerollPick.ts` `rerollOptionsFor`, the one options shape the Re-roll tab, the Transducers tab, the calculator's panel and `engineView` share, now sends `keepUnknownEr` when it has no need for the character; the assistant's `echo_lab` tool, which reads no needs, does the same. The Re-roll tab words such a line as kept because the app knows no need (not "the build needs this"). The Transducers tab's switch is on by default (`keepEr=0` in the address turns it off; `RerollExtra.rerollUnknownEr` then lifts the rule for that read, with the cautions as built), and a row says which line is kept and that saving the team tells the app. The CLI keeps by default too (`--reroll-unknown-er` lifts it) and has `--er-scan`: each resonator in no saved team gets the need of the strongest team that fields them (`strongestTeamNeeds`, 100 % where nothing they press waits on energy). **What a resonator needs depends on the team they are played in**: under `--er-scan` Phrolova's Energy Regen is free to go (no gate in any team) while Cartethyia, 5.8 points short in Mornye + Ciaccona + Cartethyia, leads the ranking because any new Energy Regen line closes that gap. Only a saved team says which team counts, so the scan stays an option of the CLI and is not what the page reads.
- **A row that re-rolls a crit line says what it weighed** (`transducerView.ts` `critRerollFacts`): the line, what it is worth on the build, where it sits among the values the game rolls, and the lines kept instead. The second check listed three such rows as figures a player would question; they are the cases where the usual rule fails: a lowest-roll Crit DMG 12.6 beside a high Heavy Attack DMG or ATK % roll, where a re-rolled line can come back as Crit DMG, higher.
- **On the 9-16 account with the rule on** (`cli transducers --have 5`): best use Aemeath's Reminiscence: Kronaclaw (keep Crit DMG 19.8, Crit Rate 8.1 and ATK % 10.9 for 2 Transducers a try: 67 %, +0.75 %, 30,356 damage per rotation per Transducer), then Sigrika's Nameless Explorer (keep Crit Rate 7.5, Energy Regen 10.8 and Crit DMG 21: 2 Transducers, 67 %, +0.76 %), Galbrena's Corrosaurus (keep both crit lines: 1 Transducer, 32 %, +0.36 %), Phrolova's Nightmare: Glacio Predator with its Energy Regen kept (29 %, +0.38 %; 61 % and +1.07 % with the switch off), Galbrena's Nightmare: Baby Roseshroom with its Energy Regen kept (2 Transducers, 51 %, +0.57 %). The best plan per Transducer keeps two lines on 22 echoes, three on 19, four on 12; on 6 nothing pays. The crit rule: of the 23 double-crit echoes where it can be followed, exactly the two is the best one-Transducer plan on 7 (91 % of the best plans' gain; 11 more are left out because keeping only the crit lines would re-roll Energy Regen that stays). With Energy Regen free to go it is 14 of 38 (89 %), and with a re-rolled line unable to come back as its own stat 15 of 15.
- **Still open.** Re-roll advice is not kept across a reload: the tab reads all the account's echoes again on every visit (about 10 s on this box for 114 echoes, more on a phone); a saved copy needs a storage decision (the advice is 21 KB an echo). Spare echoes are not ranked. Energy Regen needs for resonators in no saved team are not read on the page (the CLI's `--er-scan` shows what they would be). Not driven in a browser by the second check: leaving or reloading mid-run, a second tab, Back, a changed account (read in the code only); keyboard use of the controls; the dimmed rows' contrast (none on the account).


## Transducers on spare echoes, on `/echo-lab?tab=transducers` (batch 8, lane `spare`, 2026-11-28) — `src/sim/echoLab/spareTransducers.ts`, `spareView.ts`, `spareRun.ts`, `EchoLabTransducersSpare.vue`

The ranking above reads equipped echoes. Most of an account's echoes are not worn, and a spare with two good lines can be the best place for a Transducer: keep the two, re-roll the rest, and equip the result if it beats what is worn. A Transducer on a spare only pays **if the result is then worn**, so every figure here is against the echo worn now in that slot, never against the spare itself.

- **The engine** (`spareTransducers.ts`, the worker job `spareReroll`). The spare is put into its target slot with the swap the Echo Lab's swap badges use (`swapInto` once for the pointer, then `withInventoryRecord` carries each set of lines being tried: set bonus, main echo and set passives recompute). In that slot: the line model of the spare with no substats, the engine's own score of every kept-line set (the anchors, the spare as it is included), and `lockSetReader` with `base` = the target's build as it is (× the Energy Regen factor when a need is known) and `baseIsEcho: false` (no outcome is "no change"). The plans are read by `rerollPlans` in `rerollAdvice.ts`, the plan-building half of an equipped echo's advice moved out unchanged (the transducers CLI on the 9-16 export prints the same before and after); a line's worth is read against the spare as it is (`anchors[full]`, which is `base` for an equipped echo). A plan's `pImprove` is the chance a try beats the echo worn now; `expectedGain` the expected gain of one try when the result is equipped only if it does. The result is a `RerollAdviceResult` (so `transducerRank.ts` ranks it as it ranks equipped rows) plus the echo it would replace and `asIs`, the spare's own change as it is. Options are the Re-roll tab's (`rerollOptionsFor(needs, target)`), with the tab's two switches.
- **Which spares** (`spareView.ts` `spareCandidates`, from the pass's `BestOwnerResult.echoes`): not worn now (a stale map entry does not count as worn), not held by a saved build (spoken for), 5-star with five lines, a best owner and slot under the swap rules, and **not already better than what that resonator wears** (`best.gain > 0`: that one is equipped, not re-rolled, and then shows in the ranking). One target a spare, its `best`; the closest to an upgrade first. Every other echo is counted under the first reason that holds, and the section says the counts.
- **The section.** Nothing runs until "Read my N spare echoes"; then **every** candidate, one worker job at a time through the shared client, rows appearing and re-ranking as they come, cancelled when the tab is left. The progress line says "Read 41 of 116 spare echoes" with a Stop button; after a Stop, "Read the other 75". Until all are read the comparison sentence says "So far (41 of 116 spare echoes read)": a best spare that changes when a button is pressed is no answer (the first build read 30 at a time, and on the 9-16 account the best spare sat outside the first 30; second check, `check-spare`). The answers live in `spareRun.ts` (module state for the page load, keyed by account fingerprint, the tab's switches, the Energy Regen needs epoch and the spare and its target): coming back to the tab reads on to the count asked for, and a switch reads the same spares again. A row: the spare, its echo cost, the lines to keep and re-roll, "for <resonator>, in place of <the echo worn> (slot)", Transducers a try, the chance a try beats the echo worn now, the gain of one try (of their rotation damage), damage per Transducer, and what the spare does as it is (`asIsText`: "would lower X's rotation damage by 0.98 %: that is why nobody wears it"; a spare that is a copy of the echo worn reads "does what the echo worn there does"). Two spares that aim at the same slot say so (only one can be worn), also when the cost or lines-kept filter hides the first (`sameSlotHidden`). The spares already better than what is worn link to the Verdicts tab, where they are marked as swaps. Rows that do not pay are counted, not shown. The tab's filters (resonator, who, Transducers a try, lines kept, sort) apply through `transducerRows`. One sentence sets the best spare's damage per Transducer beside the best equipped echo's under the same filters. "I have N Transducers" stays equipped-only, and the section says so.
- **Energy Regen the app knows no need for** (second check, after the coordinator's item 5). The tab's switch "Keep Energy Regen where the app knows no need" (on by default) protects the **build's** Energy Regen on a spare, not the spare's line: the swap takes the worn echo's Energy Regen (main stat and lines) and gives the spare's main stat plus the Energy Regen line a plan keeps. `spareErKeep` decides per spare: the spare's line is a floor (passed to `rerollPlans` as `keepUnknownEr`) only where keeping it keeps the build whole; where the worn echo holds no more than the spare's main stat it is free to go; where even keeping it loses points, `SpareRerollResult.erLoss` carries the points and the spare is no row (`spareErLossRows`, one line that names the switch and the points each would lose). With a need known (the Energy Regen factor scores every outcome) or the switch off: no rule. On the 9-16 account 11 spares fall under it, the first build's top row among them (a Nightmare: Glacio Predator with no Energy Regen in place of Phrolova's, which holds 10.8).
- **Second check on the 9-16 account** (`b8/tmp/check-spare/engine.mts`, 4,000 plain tries of each top-five plan scored through the engine with the spare in the slot): chance and gain within 1.3 standard errors on all five. The full read: 116 spares, 44 rows that pay; best a Sabercat Prowler for Sigrika (keep Crit Rate 8.7 and Energy Regen 12.4: 43 %, +0.88 %, 59,445 damage per Transducer). Timing: 8.7 s for all 116 at 1440 px with the ranking done; about 17 to 19 s when pressed while the ranking above still reads (the two share one worker and finish together: neither starves).
- **Figures checked.** On the public fixture (`spareTransducers.test.ts`): 180 tries on three spares, the reader against the engine on the same lines, all within 0.03 points; the spare as it is equals the pass's own swap gain (`best.gain`) to 1e-9. On a formula: a spare against a worn echo 5 % better reads 1 / 1.05 − 1 as it is, and a plan's chance and gain equal the outcomes counted one by one against the worn echo.
- **On the 9-16 account** (browser, phone profile): 116 spare echoes, 30 read in 2.4 s; 115 worn, 1 held by a saved build, 2 not fully tuned, 11 with no slot, 13 already better than what is worn. Best: a Sabercat Prowler for Sigrika in place of the Sabercat Reaver (keep Crit Rate 8.7 and Energy Regen 12.4, 1 Transducer, 43 %, +0.88 %, 59,445 damage per Transducer), against the best equipped echo's 30,356 (Aemeath).
- **Tests.** `spareTransducers.test.ts`, `spareView.test.ts`, `EchoLabTransducersSpare.test.ts` (a stubbed client: nothing before the press, the reads one at a time, rows and the left-out count, a filter, the comparison, cancel on leaving and reading on when back, a switch, a failure and Read again); `transducersSpare.cy.ts` (v3 UI, the fixture: the press, rows, the resonator filter, 412 and 360 px at 130 % text).
- **Open.** The answers are not kept across a reload (the whole read takes about 9 s). A spare is read for its single best target only. The header line "Equipped echoes only: spare echoes in your inventory are not ranked" in `EchoLabTransducers.vue` is the coordinator's to reword.

## Teams I play — Energy Regen needs for resonators in no saved team (batch 8, lane `er-teams`, 2026-11-28) — `src/sim/energy/energyPlay.ts`, `useEnergyNeeds.ts`, `EnergyView.vue`, `src/sim/echoLab/EchoLabTransducersNeeds.vue`

A resonator's Energy Regen need comes from a team: on the 9-16 account only 7 of 24 set-up resonators were in a saved team, so for the other 17 every re-roll screen kept their Energy Regen lines ("the app knows no need"). A need belongs to a team, not to a resonator (Galbrena needs 118.3 % with Phrolova + Qiuyuan, other numbers elsewhere), so the player says which team they play; the app suggests.

- **The record.** `localStorage` `wtplus:energy:playTeams` (`energyPlay.ts`): the compositions marked "I play this team", three app keys each and when. A record only Tools+ keeps and nothing could make again: `STORAGE_RULES` backup `account` (a backup carries it, a restore puts it back; `BACKUP_PLUS_KEYS` is now six) and it goes with Delete your data. A browser that refuses the write keeps the list for the visit and the page says so. Another tab's mark reaches this one (`storage` event).
- **A played team counts as a saved team does.** `useEnergyNeeds()` `playedTeams` (source `"played"`) are measured at the active builds through the existing `measure` and its cache (`wtplus:energy:v1`); `floors` is `characterFloors` over saved + played, saved first (a tie still names the saved team), and a floor's `team.source` says which. A played composition that is also a saved team adds nothing. `ready()`, `recheck()`, `busy` and `erNeedsSettled` wait for played teams too.
- **`needsEpoch`** is each played team's key with its members' needs (0.01 %), sorted. A team being measured again keeps its last needs, so the epoch moves when the list changes or a measurement with other needs arrives, and never on a render or a Re-check that gives the same needs: each move makes Echo Lab read every echo again. `useEchoLab` forgets the re-roll advice **synchronously** when it moves (`flush: "sync"`): with a pre-flush watch the Transducers tab's own watch on the epoch ran first, found every echo still read, and was left at "0 of 15 echoes read" with no rows. The benchmarks are confirmed again the next time a tab shows them (a copy on other needs is scored again), and a Set lab answer runs again when next asked.
- **On `/energy`**: a "Teams I play" block (each team with every member's need and have, Remove) and "I play this team" on every measured composition. The ER floor table says "a team you play" where one sets the floor. One line says what it does: "The app reads each member's Energy Regen need from the teams you save and the ones you mark here."
- **On the Transducers tab**: "Which team do you play them in?" lists the resonators whose advice kept an Energy Regen line with no need known (`keptUnknownEr`), the first three with "Show all". Each has the strongest measured team with them (`strongestTeams`, by the team's damage per second in wuwa_calc at the account), the need there and what the build has, "I play this team", and a picker for another measured team; when none is measured, the existing scan with its progress and Cancel (about 9 s for the 9-16 account on this box); and "Use the strongest team for all N" with what it assumes. After a mark the tab reads again by itself and the resonator leaves the list. Nothing renders when no need is unknown. On the 9-16 account, "all 16" left 2 (their strongest team's loop asks no Energy Regen of them: a need of none is not a need, so the lines stay kept and the row says so).
- **Tests.** `energyPlay.test.ts` (store, floors up and down, a saved team still counts, the epoch, another tab, backup and Delete), `energyPlayEchoLab.test.ts` (benchmarks, Set lab and re-roll advice follow the epoch, and are forgotten before a page's own watch runs), `EchoLabTransducersNeeds.test.ts` (mount, stubbed energy check); `energyPlayTeams.cy.ts` (v3: mark on /energy, Galbrena's "no need known" note goes on the tab and comes back after Remove; a mark on the tab reads again by itself; 412 and 360 px at 130 %).
- **Open.** The tab's rows do not print the need a played team gave (they drop the "no need known" note); a team whose loop asks no Energy Regen of a member still leaves that member "unknown" (`rerollOptionsFor`, the coordinator's); the CLI's `--play` is the coordinator's.

## Transducers: the read kept across visits (batch 8, lane `saved-read`, 2026-11-28) — `src/sim/echoLab/rerollSaved.ts`, `useEchoLab.ts` `runReroll`

The Transducers and Re-roll tabs read every equipped echo again on every visit (114 `reroll` jobs on the 9-16 account, about 15 to 18 s from page load here). Each echo's advice is now saved in this browser through the saved results (`persist/savedResults.ts`, cache `echoLabReroll`: the app build, the LRU, Settings › Clear saved results and Delete your data all hold as they do for the pass) and handed back without a worker job when the same question is asked again.

- **What one advice rests on.** `rerollAdvice` → `prepareCharacter` / `scoreBuild` → the calculator's `buildCharacterCalculationContext` and `calcCharacterRotationDamage` read the resonator's own record (`characters[id]`: weapon, talents, sequence, buffs, the team-buff panel, their saved rotations, their slots) and the inventory records their slot pointers name (`resolveCharacterEchoes`). Every `context.global.characters` read in `src/calculator` is keyed by the scored character, and the ER floor (`menuEnergyRegen`) reads the same record and echoes. The saved teams reach it only through the ER need, which travels in the job's options. So a saved copy is keyed by the resonator's own fingerprint (`rerollCharacterFingerprint`: their record without the optimizer panel, and the five echoes they wear), the slot, and the options exactly as sent (`erNeed`, `keepUnknownEr`, `canRepeat`). `rerollSaved.test.ts` shows it on the public fixture: another resonator's record, an echo another resonator wears, a spare echo, a saved team and the `equipped` map each leave Galbrena's advice identical and Galbrena's key where it was; Galbrena's own echoes and record move the key. After an edit only that resonator's echoes are read again (`transducersSaved.cy.ts` checks it by the records' `savedAt`).
- **The in-page map stays keyed by the whole account** (`rerolls`, cleared by `adopt` on any edit); a miss there asks the saved copies before the worker. The first ask under a set of needs and switches reads every set-up resonator's five slots at once, in parallel (`restoreRerolls`), so the tab fills in one go.
- **Size.** A saved copy keeps the whole advice, all 31 plans of `allPlans` included (schema 2). Until the second check (2026-11-28) it kept of `allPlans` only the crit-keeping plan (12.9 KB a record, 1.50 MB on the 9-16 account), and the re-roll log's sheet, which reads `allPlans` for the advice of the time (the plan for exactly the lines kept), lost it after a reload for 30 of the 31 ways to lock. Now 114 records, 2.45 MB, the largest 22.2 KB (the store's cap is 20 MB). The tests read saved copies through `transducerRows`, `spendPlan`, `critKeepCheck`, `pickRerollFirst`, `planChips` and `adviceFor` (all 31) and get what the fresh ones give; `transducersSaved.cy.ts` logs a try after a reload. The save sits apart from the job: a copy it cannot make never turns the answer shown into an error.
- **Second check (2026-11-28), times with a 4× CPU throttle** on the phone profile: a reload sat at "0 of 114 echoes read" for 20 s (the 120 saved reads, 1.0 s unthrottled), then filled at once; first read 50.8 s. Open: why the restore grows so much more than the throttle.
- **Measured on the 9-16 account** (headless Chromium, the dev server): first read 15 to 17.6 s from page load at 1440 px, 16.2 s on the phone profile (412 px, 130 % text); a fresh page load afterwards 2.0 to 2.7 s to "114 of 114 echoes read", the same rows, and every section's text (best use, ranking of all 114, budget, crit check) identical to the fresh read. Of those 2 s: about 1.1 s the app and the pass before the tab asks, 0.3 s the ER needs lookup, 0.8 s the 114 store reads.
- **Honest about it.** `useEchoLab` exposes `rerollSavedAtOf(characterId, slot, extra)`, `rerollsSavedAt(items, extra)` (the oldest saved answer shown, null when all were read on this visit) and `rereadRerolls()` (drops what is shown, never hands those saved copies back, and the next job asks the worker to score afresh). The tab's progress line says "read earlier (saved 2 h ago)" with a Read again button (added by the coordinator).
- **Not saved:** an answer that failed; an answer read while the browser says it is offline (a weapon chunk the worker could not load scores as no weapon with no error, `getWeaponByName` swallows it, and a saved copy would repeat that; the saved pass has the same gap for weapons). A job that started before a Clear (in any tab: `tabCopyStamp`) is shown and not saved; a store read that lands after one is not shown.

## Transducers: the re-roll log, "I re-rolled this" and "Your re-rolls" (batch 8, lane `reroll-log`, 2026-11-28) — `src/sim/echoLab/rerollOutcome.ts`, `rerollLog.ts`, `rerollLogStore.ts`, `EchoLabRerollLogButton.vue`, `EchoLabRerollLog.vue`

Three things the ranking cannot know by itself: the echo after a re-roll the player kept, whether the game lets a re-rolled line come back as the stat it was (unpublished; the answer to "is keeping the crit pair always best" flips with it), and whether the chances shown were right. A log of the player's own tries answers all three.

- **What a try did** (`rerollOutcome.ts`, the `rerollOutcome` worker job): the engine's own score of the resonator's build (`prepareCharacter`'s best rotation) with the given five lines in that echo's place (`withSlotRecord` + `withLines`, so an inventory echo and an inline one are read as the engine reads them), against the build as it is. No line model. Tested against `scoreBuild` on the public fixture.
- **The record** (`rerollLog.ts`, pure): `wtplus:echoLab:rerollLog` in `localStorage`, at most 500 entries. An entry: when, the resonator, slot, echo id (null for an echo inline in the build) and species, the five lines before, the fields kept, the five lines the game showed, kept or discarded, the Transducers (`costOfKeep`: the 3.1 rule), the advice of the time for exactly those lines kept (`allPlans`: its chance to improve and expected gain, and which reading of the unpublished rule it stood on), the engine's measure, written, undone. **Storage rule:** Delete your data removes it (it is about the echoes the account holds), and it is `account` in the backup classes: a record only Tools+ keeps that nothing could make again, so every backup carries it and a restore puts it back (`BACKUP_PLUS_KEYS`; `PLUS_KEY_NAMES` names it when a restore fails).
- **"I re-rolled this"** on every ranking row and on the best use opens a sheet (a DaisyUI bottom sheet on a phone, a real `<dialog>`: Escape closes, focus goes back to the button). The lines kept start from the plan and can each be switched, never all five; the Transducers follow from them. For each re-rolled line, the stat (only stats the kept lines do not hold and no other new line took) and the value (only the game's tiers, `rollTiers`), as native selects: quick mid-game. Then "I kept the new lines" or "I discarded them". The engine measures the new lines on the account as it is, before anything is written.
- **The write waits for the sheet to close.** A kept result on an inventory echo goes on the echo through the inventory store's own `patchEcho` (the ten substat fields) when the sheet closes, when the row goes away with it open, or at once if the sheet was closed while the engine measured; then `useEchoLab().refresh()`, what the page does when it opens. Writing at once took the sheet away mid-use: any account change drops the Echo Lab's whole result. Before closing the player can choose "Don't change the echo" (the entry is then marked undone). An echo inline in a build is logged and not written, and the sheet says so. A discarded result changes only the log.
- **Undo** (in the log) puts the old lines back through `patchEcho` and reads the account again, only when the echo still has the lines the try wrote; an echo edited since is left alone and the log says so.
- **"Your re-rolls"** at the end of the tab: one line on what logging gives while the log is empty. Otherwise the totals (Transducers spent over N tries; tries that beat the lines before, against Σ chance to improve shown then; the gain kept, summed over echoes as each a share of its own resonator's rotation, against Σ expected gain shown then), what the log says about the rule, and the entries newest first (date, echo, before → after as chips, kept or discarded, the engine's measure beside the expected gain shown then), each with Remove and, for a written one, Undo.
- **The rule from the log** (`cameBack`): over every try, the re-rolled lines that came back as a stat re-rolled in that try, against the number expected if they can (r re-rolled lines, n = 13 − lines kept stats open: each re-rolled stat comes back with chance r ÷ n, r² ÷ n a try), and the chance of seeing none by luck if they can (the product over tries of C(n − r, r) ÷ C(n, r)). One or more seen: "The game lets a re-rolled line come back as the stat it was", the tab's default. None: how likely that is by luck; only under 5 % does it suggest the switch, as a link with `repeat=0` (`viewToQuery`), and never flips it.
- **Two tabs** share the log through the `storage` event; a browser that refuses the write (full, private) shows the entry and says it was not kept.
- **Tests.** `rerollOutcome.test.ts` (against the engine), `rerollLog.test.ts` (the came-back count and its expectation by hand, the totals, the store, Delete and backup), `EchoLabRerollLog.test.ts` (the sheet's choices, never all five, the write on close, skip, Undo, Undo after an edit, the log's totals, rule and suggestion), `cypress/e2e/rerollLog.cy.ts` (v3 UI, fixture: a kept try writes the echo and the ranking reads again, Undo; a discarded one; remove; 412 and 360 px at 130 %).
- **Open.** One kept try re-runs the whole Echo Lab pass and every echo's advice (the page's rule for a changed account; minutes on a large account). The entry stores no team or rotation, so a measure is of the build as it was that day.

## Batch 8: what the coordinator joined and changed after the four lanes (2026-11-28)

David was offered four additions after the Transducer ranking shipped and said "Do all now". One lane built each (`er-teams`, `spare`, `saved-read`, `reroll-log`), each with a fresh second check; the sections above are theirs. This is what the join added, and why.

- **How four lanes shared one tab.** A seam commit went first (6f1fd6bc): `EchoLabTransducers.vue` mounted four stub components, two worker job kinds were routed to stub modules, `LockSetInput.baseIsEcho` and `useEnergyNeeds().needsEpoch` existed before anyone built on them. Each lane filled its own files; nobody edited the tab. `useEchoLab.ts` was split by function between two lanes. The only conflicts when the lanes' commits were picked were this README (every lane appends at the end) and the two tests that pin the list of records a backup carries.
- **`npm run cli -- transducers --spare [n]`** (`transducerCli.ts`): the spare rows from the functions the page calls (`spareCandidates`, the `spareReroll` job, `spareRows`), with the sentence that sets the best spare beside the best equipped echo and the line that counts the spares left out under the Energy Regen switch. It is the second source the page's spare figures are checked against; `transducerCli.test.ts` holds the two equal on the public fixture.
- **A spare may not cost the build Energy Regen the app cannot judge** (`spareTransducers.ts` `spareErKeep`, `SpareRerollResult.erLoss`). The first brief said "with no need known the spare's own Energy Regen lines are kept", and the first row on a real account then replaced a worn echo holding Energy Regen 10.8 with a spare holding none, on a resonator the app knew no need for: the thing the tab's switch exists to prevent. What must be protected is the build's Energy Regen: the worn echo's (main stat and lines) against the spare's main stat plus the line a plan keeps. A spare where no plan avoids the loss is no row and is counted in one line that names the switch (11 of 116 on the 9-16 account).
- **A team that asks no Energy Regen of a member is an answer, not a gap** (`energyCheck.ts` `membersWithoutNeed`, `useEnergyNeeds().noNeed`, `energySubstats.ts` `erFreeOf`, `rerollPick.ts` `rerollOptionsFor(needs, id, free)`, `RerollOptions.erFree`, `RerollAdviceResult.erFree`, `transducerRank.ts` `rerollsFreeEr`). As built, marking the team you play someone in left them at "no need known" when that team's loop asks none of them, so their Energy Regen lines stayed kept for good (2 of 16 on the 9-16 account, Phrolova among them). Now a resonator has one of three states: a need (a floor), no need (the check measured a saved or played team with them and nothing there waits on their energy: lines judged on their worth, a row that re-rolls one says why), or unknown (in no measured team: lines kept). The options carry it, so the saved copies are keyed by it; the Re-roll tab, the Transducers tab, the spare section, the calculator's panel and the CLI read it; the assistant's tool still reads no needs and keeps every line. On the 9-16 account nothing moves until a team is marked (only Lucilla, a support in a saved team, becomes "no need"; the snapshot gate reads 0 changes); marking the strongest team that fields Phrolova moves Phrolova's Nightmare: Glacio Predator from fourth (keep Crit Rate 6.9 + Energy Regen 10.8, 29 %, +0.38 %, 19,199 damage per Transducer) to first (keep Crit Rate 6.9 + ATK% 7.9, 61 %, +1.07 %, 54,478), driven in a browser on the joined head.
- **The tab** (`EchoLabTransducers.vue`). The line under the heading says what the ranking reads and links to the spare section and to Your re-rolls (jumps inside the tab: on a phone with a full account the page is 20,000 px tall and those sections are at 18,000 and 20,000). The progress line says "read earlier (saved 2 h ago)" with Read again when the answers came from saved copies (the lane's patch). The best use says when a read spare does better, with "so far" until every spare is read (`spareView.ts` `spareBestOf`, the section's `best` event). A row whose Energy Regen line a known need holds up says the need and what the build has (`transducerView.ts` `neededErNote`): before, the "no need known" note simply went away when a team was marked. Every sentence that said a need comes from a saved team now says a team you play counts.
- **A mark made on the tab counts for that resonator only** (`energyPlay.ts` `only`, `useEnergyNeeds().markPlayed(ids, { only })`; the lane's follow-up, asked for by the coordinator). As first built a played team set every member's need, and "Use the strongest team for all 15" raised Aemeath from 111.3 % (the saved team) to 116.5 % through a team marked for Verina: the ranking's first row became Aemeath's Kronaclaw at 106,391 damage per Transducer, a plan chasing Energy Regen for a team the player never said they play. The block asks "Which team do you play them in?", so its answer is about that resonator; a statement about a whole team is made on the Energy check, which says whose need it raises before the press. After "all" the page's top ten now equals `cli transducers --er-scan` row for row.
- **A spare that is better as it is gets equipped, not re-rolled** (`spareView.ts` `betterAsIs`, `spareEquipFirst`). The candidates are picked on the pass's swap gain (plain damage); the advice counts a known Energy Regen need. Once Cartethyia's team was marked (5.8 points short there), a spare Nightmare: Kelpie whose Energy Regen line closes the gap read +3.10 % as it is and topped the section as a Transducer row at "100 %", with a plan whose expected +2.58 % is less than equipping it untouched. Such spares are listed under "Equip as it is: no Transducer needed" (5 on the 9-16 account after "all") and are no rows.
- **A build under its Energy Regen need says so, and the budget says its steps do not add up** (`transducerView.ts` `shortErNote`, `budgetShortErNotes`). A resonator who turns out short tops the ranking with every echo they wear, each row counting a re-rolled line closing the same gap. The row names the gap and that an echo holding Energy Regen closes it without a Transducer; "I have N Transducers" says that several steps on that resonator add up to less than the sum shown.
- **The saved line is exact** (`EchoLabTransducers.vue`): it counts the answers that came from an earlier visit ("109 of them read earlier") and calls none "earlier" that was read on this visit; and the tab looks again before each ask, so the 113 asks after the one that restores every saved answer no longer each copy the account.
- **The log's sheet is an empty shell until opened** (`EchoLabRerollLogButton.vue`). Every row and the best use carry one, and their closed sheets were 3,045 of the tab's 4,072 elements on the 9-16 account.
- **The calculator's Echo Lab panel** read needs but not the "no need" answer (`EchoLabEngineView.vue`): it would have kept a line the tabs let go. It reads both now.
- **Checked by the coordinator.** The spare section's top eight rows on the 9-16 account as 3,000 plain tries each through the engine with the spare in the slot (`b8/tmp/coord/spare_headline.mts`): chance and gain within sampling error on all eight (the widest: 49.7 % shown, 47.4 % ± 0.9 drawn, its twin row 49.7 % on both). The whole tab driven in a browser on the 9-16 account on the joined head (`b8/tmp/coord/all_pre.js`): measure, "Use the strongest team for all 15", read the spares: the block empties, the top six rows equal `--er-scan`'s, Cartethyia's rows carry the gap, the budget says its three steps do not add up, five spares are listed to equip as they are, and the best use points at the best spare row (104,703 against 77,337).
- **GitHub's E2E on the production push of batches 6 and 7** lost `fightPages.cy.ts` to Cypress's default 4 s while the Rotation presets modal's code loaded on the 2-core runner (run 46123042574); both specs that open that modal give it 30 s now.
- **Open.** `cli transducers` cannot name a played team (`--play`): an export carries the saved teams only, so the terminal and a browser with marks can differ; `--er-scan` reads each unknown resonator's strongest team instead. The log button is not on spare rows (a kept spare is logged after it is equipped). "I have N Transducers" plans equipped echoes only. The spare section's answers are not kept across a reload.

## After Ryan's #749, #635 and #751 (batch 9, lane `post-merge`, 2026-11-30)

Ryan parked Optimize team on his `labs/team-optimizer` branch (#749), asks before deleting a rotation or resetting team buffs / substat weights (#635), and grew his scanner data (#751). The merge (f029ba41) took out his code and plus's files around it; this is what was left on the plus side and what became of it. The sections above that describe Optimize team are history as of this date.

- **What's new** (`whatsNew/entries.ts`, `WhatsNewView.vue`): an entry may have no `link`, for a thing no longer on the site; the page then shows no Open button. "Optimize team keeps its last result" stays as history, with its Where saying it is gone. `whatsNew.test.ts` fails on any entry about Optimize team that links or says where to tap.
- **Retired with it:** `phone.css` § 36 b and c and § 41 c and d (its results table, buttons, per-slot echo cards, Top 5 plan line; § 36 a stays, the stat tiles are his Optimizer Workspace's), the `[data-test-team-optimizer]` scope in `a11y.css`, `perf/chunkReload.ts` `workerFailureMessage` (nothing else called it), and the two `phoneLayout.cy.ts` tests that ran a team through it.
- **Kept:** `resolveTeam.ts`'s rule that reads a build named "<team> optimizer" only through its pin. Accounts still hold the builds Optimize team saved; its test left with `teamOptimizerOnPlus.test.ts`, so `resolveTeam.test.ts` has one of its own. `buildTeam/teamBuffNeeds.ts` `teamBuffStatFloor` is his function as of af622fe2, word for word (only line wrapping differs). Optimize team stored nothing in the browser (its kept result lived in memory), so `STORAGE_RULES` had no row to drop.
- **#635:** no plus control deletes a calculator rotation or resets team buffs or substat weights. Next to his Team Buffs reset, plus's "Use their real buffs" / "Refresh" (`RealTeamBuffsCard.vue`) replaces the panel without asking: it fills rather than clears, and "Why" lists what differs first. Plus flows that write rotations or panels (Sync my teams, Build my team, imports) go through the stores and are asked nothing.
- **#751:** the scanner data's new tables (base HP / ATK / DEF per level, forte Stat Bonus and Inherent Skill nodes, weapon base ATK and secondary stat per level) are a flat export of the app's own character and weapon files. Plus reads those through the calculator already; nothing it computes itself would read better from the export. `vite.config.ts` still fails a production build without the signing key only when `VERCEL_GIT_REPO_OWNER` is `ryanbenson`.

## Ryan's dialogs on AppModal: plus's phone rules re-pointed (batch 9, lane `modals`, 2026-11-30) — `src/sim/phone.css` § 6, § 26, § 27, § 31 b, § 39 c–d, § 40 a, § 42; `cypress/e2e/appModalPhone.cy.ts`

Ryan's #648 put every dialog of his on one component, `AppModal.vue` (teleported to `<body>`; `app-modal`, `app-modal__box`, `app-modal__box--sheet`, `app-modal__body`; a title bar with the ✕, a scrolling body, a footer slot; a full-screen sheet below 640 px unless `:sheet="false"`; `lazy` bodies). Plus styles his dialogs from outside, and every rule that named his old markup (`#modal-echoes-importer…`, `#modal-echo-rating-guide`, `.app-chooser-modal__*`) matched nothing after the merge, silently; the one bare rule (§ 6, `.modal .modal-box.modal-box`) matched every AppModal and turned his full-screen sheet back into a padded card 41 px down.

- **§ 6** skips `.app-modal`: plus's own dialogs and his `ConfirmDialog` (old markup, the asks of #635) stay bottom sheets on a phone; his AppModal sheets fill the screen and his small forms are his centered box.
- **§ 39 c, d and § 40 a** follow the class rename (`app-chooser-modal__box/__body` → `app-modal__box/__body`): the echo browser's filter toolbar keeps 45 dvh, the v3 echo card a column.
- **§ 27** (a sticky ✕ for the old importer) is retired: AppModal's ✕ is in a title bar that never scrolls.
- **§ 42** re-writes the rest against AppModal: a) Import echoes puts plus's phone-screenshot batch first (was § 31 b); b) the rating guide's points table fits 360 px (was § 26); c) his `truncate` title wraps and his `btn-sm` ✕ and Back are 44 px below 640 px; d) plus's Sequence breakpoints block in Rotation presets keeps 40 dvh and scrolls inside it, so the preset cards are on the first screen.
- **Rule for later rules:** select his dialogs by `.app-modal…` classes, a `data-test-*` attribute he passes to the `<dialog>` (AppModal forwards attributes: `data-test-rotations-presets-modal`, `data-test-whats-new-v3-modal`, the ids he kept such as `#modal-manage-builds`), or plus's own content inside them; never by a per-dialog id he no longer sets.
- **Tests:** `appModalPhone.cy.ts` (five checks, each red on the merge's stylesheet), `phoneLayout.cy.ts`'s chooser test on the new classes.

## The seam on Riley's rebuilt engine (batch 9, 2026-11-30)

Riley's c37c7f4 rebuilt his engine (`src/engine/{def,hooks,play,score,state}/`), grew his list to 1,250 teams and added four resonators; the fork's head is 1451031. What the seam (`src/sim/engine/`) follows now, old → new:

- **Modules.** `engine/stats` → `engine/def/stats` (`Stat`, `Cast`, `Rarity`, `Input` …); `engine/gear` → `engine/def/gear` (`Gear`, `Buff`, `Debuff`); `engine/context` was taken apart: the hooks the floor effects call come from his kit-facing barrel `engine/hooks/context` (`currentFrame`, `casting`, `onCast`, `onInflict`, `inflicting` from `hooks/reads`; `addStat` from `hooks/statwrite`; `isHeld`, `applyCurrent`, `applyTeam` from `hooks/stacks`); `menuStats` is in `engine/state/setup`; `teamTag` / `tagTeam` in `page/hash`. Both `rileyNode.ts` and `solver.worker.ts` load these.
- **`solveTeam` no longer throws.** No build → no picks and no rows; a solve that threw → one row on an error score (`RowScore.error`). `solveOne` reads both as a skipped team (`noBuild` / `error`).
- **The fight plays the whole 2 minutes.** `seconds` is 120; `sectionSeconds` / `sectionTotals` list only the rotations that finished (106.4 s on the fixture team), and the one the cut stopped has rows (section = `sectionSeconds.length`) and hits but no section. So: the kill-time extrapolation takes the last loop's floor factor over that loop's own frames (`killTime.ts` `loopsEnd`, also `critLuck/killOdds.ts`); `/rotation`'s extract stops its visits, passes and lanes where the loops end (the cut rotation's hits stay in the damage curve, a kill past the fight extrapolates from 120 s); the cue card's Fight is the plan's length.
- **Cancel tags.** The written tag (`snap.tag`) is gone; his page reads it off the press's cut and the next input (`page/display.ts` `tagOf`, "jump @ 15f"). `rileyRun.ts` `pressTag` does the same; the cue card maps dash / jump / swap onto its dodge / jump / swap cancels. `endsLoop` is gone and nothing read it.
- **Counted hits.** His `runTeam` still drops an Outro landing on the fight's last frame and clears `h.res`, so the run cannot say which: `countedHits` stays. Checked against his own `runTeam` on 25 teams at `mine` and at S6R5: 0 mismatches in 48 runs, and no Outro lands on the 2-minute cut, so nothing is dropped today.
- **Unreleased resonators, by rule.** Every resonator of his list is an app character or blocked (`notInApp` → `blockedKeysOf`): today Anna and Lucielle, 229 of his 1,250 teams, 1,021 left. `engine/unreleased.test.ts` fails the day his list names someone new the app lacks. Their 4.0 sets (Thorns of Ambition, Vow for Tomorrow) never reach Build my team.
- **The enemy profile** is still a no-op unset: `endgame/profile.test.ts` pins three teams to the cent against the fork's bd1874c (no profile patch) and Riley's own c37c7f4. The seam never solves under a profile (`fightCurve` takes fixed picks; only it runs inside `withFloorProfile`): the solver's caches do not key on the profile. No floor effect gives the team Energy Regen (`BuffStat`), so the fork's 1451031 ER-cache fix moves no figure of ours.

## /rankings on Riley's c37c7f4 page code (batch 9, 2026-11-30)

Riley split his page modules (page/hash.ts holds the address, page/solvestore.ts the solves kept between visits, the
table is table + tableview + tableactions, popovers left panels). `controller.ts` `loadModules()` reads each set through
one live view (`joined()`: the first module that exports a name wins, read when asked), so the port's
`mods.model.hashTeam()` and the like reach the module he moved them to; the header's map of his functions holds as it
was. His team.html no longer has a topbar: the app keeps `#topbar` (Back, the member strip, Import), framed and hidden
over the table by `skittle-theme.css`.

**Released content only.** His list fields resonators the game has not released (Anna, Lucielle in c37c7f4).
`unreleased.ts` makes every team with a member `notInApp()` names non-enumerable in his `TEAMS` right after his modules
load: every listing of his (rows, search, banners) skips it, a lookup by key (his `fieldablePrimaries`, a team code's
address) still works, and the controller refuses those keys a team page. Banner tabs whose resonator fields no listed
team go too. `scripts/skittle-sync.mjs` copies no art named after them (`UNRELEASED`); drop a line there once the app
has the character. Spec: `cypress/e2e/rankingsUnreleased.cy.ts`.

**"Unreleased resonators", the opt-in (2026-12-02, David's ask).** A switch in the account bar (inline on a desktop, in
the ⋯ menu on a phone; `localStorage` `wt.rankings.unreleased`, off by default, offered only while his list fields
somebody `notInApp()`). On, and only while /rankings is on screen (`onScreen`, `unreleasedLive()`):

- `listTeams` makes the hidden keys enumerable again, in place and in his order; `unmountRankings` hides them and
  `mountRankings` lists them, because his Tier list and Roster value pages read the same `TEAMS` and account and keep
  the released-only rule. A table a pass drew over while the page was away is drawn again on the return (`awayPass`).
- At My account the unreleased resonators are registered as owned at `UNRELEASED_ENTRY` (S0, no weapon of their own:
  what `mine` runs a resonator the account lacks at, so the figures and the account key, which every kept solve
  carries, are the same). `registerAccount` (unreleased.ts) then makes the fork's "teams I can field" list
  (`fieldablePrimaries()`, kept per account key) answer afresh, and adds the list without the guests back into the
  list with them: a guest's team stands beside the team the account fields without them, never in its place.
  Counting them as plainly owned took released teams away (one team stands per support group: an account without
  Mornye lost Shorekeeper / Lynae / Aemeath to Lucielle's team). `unreleased.engine.test.ts` runs every such pair on
  his engine. App-side on purpose: a fork commit moves the engine pin, which marks every saved team as behind
  (syncNotice) and restamps the kit and preset data, for a rule about listing.
- A team of theirs opens with Import, Build team and the rotation link hidden and one line in their place
  (`.wt-import--locked`, `[data-test-rankings-import-unreleased]`): the app has no character to import. Cards and the
  member strip tag them "unreleased" (`phoneCards.ts` `unreleasedStatus`).
- Off again, `dropUnreleasedAsks()` (run with his `settleLevels`) takes away what would still ask for them: pinned rows
  of their teams (his pins are listed whatever the filters say, built off the key) and compares opened for them
  (`cq=Anna`, a scoped compare). The same on a link that carries them into a browser with the switch off.
- A link to a team of theirs with the switch off is refused as before, and the line names the switch; turning it on
  opens the team the link asked for. Turned off on such a team's page, the table comes back.
- Known gap: a Tier list solve left mid-way for /rankings with the switch on can draw their teams into the Tier list's
  detached page; the Tier list redraws released-only as it comes back on screen.

Spec: `cypress/e2e/rankingsUnreleasedSwitch.cy.ts` (the pin and compare case is red with `dropUnreleasedAsks` off).

`skittle-sync.mjs` also copies his pre-shrunk portraits (`images/resonators/80`, `/160`) and his banners
(`images/banners`, a team page's backdrop art); not his peebs (only his peeb switch shows them, which the app does not
host). The backdrop itself does not show in the app yet: his code puts it on `body`, outside `.skittle-root`.

## Tier list and Roster value on Riley's c37c7f4 page code (batch 9, 2026-11-30, lane `riley-pages`)

Both pages load on his rewritten modules the way `/rankings` does (its section above): `controller.ts` reads his
`page/model` through the same joined view (`joined(model, hash, solvestore)`, exported from `rankings/controller.ts`), so
`applyHash` / `tagTeam` (now in page/hash) and `storeSolved` / `solveFits` (page/solvestore, which the pool needs for
every worker answer) are found where he moved them.

**Released content only, whichever page opens first.** His roster holds Anna and Lucielle (unreleased; no character in
the app). `loadShared()` runs `rankings/unreleased.ts` `dropUnreleasedTeams` on his `TEAMS` right after his model loads
and before tierlist.ts / value.ts are imported, the rule /rankings applies: their teams are non-enumerable, so neither
page lists them (1,021 teams at S6R5, 945 at S0R1) and neither name gets a card, a tick, a board face or a picture.
Spec: `cypress/e2e/rileyPagesUnreleased.cy.ts` (each page opened first, at S0R1, S6R5, an mdps cost, Matrix on, My
account; red with the line taken out).

**His new tier list.** A row per tier, each block a cell of cards (portrait, a cost tag such as "S6R5" or "S2R1", Team
Avg DPR, a ▲ under Matrix Buffs); the lines between tiers are cut anew per Team Cost so each tier holds about as many
main DPS as sub DPS; an empty tier is left out once ranked; no DPR/DPS heading any more. The board (`tierBoard.ts`
`parseTierTable`) reads the cards, draws the tiers his table draws and no others, and shows each cost tag (the face,
the sheet, the saved picture). The root carries his new `tierpage` body class. On a phone the table shows the tier name
(at the top of its band) beside one block's cards.

The page's address keeps its query when his code rewrites the hash (`syncRouter`): `?view=table#tc=s0r1` came back on
the board, because his `syncHash` drops his default `tc=s0r1` and the router's copy of a hash-only location has no query.

## Stock data on Riley's c37c7f4: the second check (batch 9, lane `check-data`, 2026-11-30)

- **A cut press is a final-damage factor.** A press Riley's run cuts before all its hits land ("× 0.30 (cut at its cancel
  frame)") carries an action-level `TotalDamageEndgame` (`castMapper.ts` `CUT_MODIFIER`, `map_rotations.CUT_MODIFIER`),
  not a `talentModifierMultiply`: the calculator adds the latter to the kit's own multiplier buffs on the row, and
  Galbrena's Seraphic Execution (Hellfire Absolution + S6, +145 %) cut to 0.40 dealt 0.76 of the whole press. The
  action's buff editor shows it as "Total DMG (Endgame buff)"; a player's own Endgame Total DMG buff adds to it.
  `src/sim/presets/cutPress.test.ts` replays every cut press of Galbrena's loops on a synthetic S6 build.
- **Riley's DPS in a preset's words** is "team DPS over a 2 minute fight (… not this loop alone)": since c37c7f4 his
  figure counts the opener and the rotation cut at 2:00, 7–11 % below the loop's own pace.
- **Exact motion values allow rounding**: 0.06 points, or 0.02 % of a large value, in both mappers (Phoebe's Outro,
  528.48 against the app's 528.41 %, had fallen to a kit-ratio match on her Plunging Attack).
- **Briefs**: a ladder rung his engine cannot play is named under the ladder and on the Builds card (`ladder.failed`,
  Taoqi on Lustrous Razor); an Energy Regen need under the base 100 % says no Energy Regen is needed past the base; the
  On your account card reads the Team Cost nearest to a main DPS's sequence through a team they lead.

## plus's features on Riley's rewritten /rankings (batch 9, lane `rankings-plus`, 2026-11-30)

What his c37c7f4 page changed under plus, and where plus meets it now (`src/sim/rankings/controller.ts` unless named):

- **A resonator filter is a build.** A bare `r=Cartethyia` is one build in his model (the standard weapon at the cost's rank); his search adds `costTag()` ("Cartethyia R1"). `bareNamesToBuilds()` turns a bare name from a plus chip, link, saved view or older hash into that tag before `settleLevels()`; `filterChips.ts` reads any build tag as its resonator; `savedViews.ts` matches a bare saved name to its settled build. A tier picked in the account bar runs his `carryTags()`, as his own Team Cost select does.
- **Two builds where the grant goes to one main DPS** (2026-12-05, `costTags.ts`; David's phone: Main DPS Sigrika at S6R5 DPS · S2R1 supports, "0 teams"). Under `s2r1mdps`, `s3r1mdps`, `s6r1mdps`, `s6r1mdps_s2r1`, `s6r5mdps` and `s6r5mdps_s2r1` a resonator has the build holding the grant (a team they lead) and the build without it (every other team). His `costTag()` and his `settleLevels()` name the second alone, and his `teamWanted()` drops a team whose member reaches no level an include of theirs names, though his `tagHolds()` reads either build as the other on a row: a pure leader listed no team, one who also supports only the teams they do not lead (probed against his engine: 30 main DPS at each of those costs, every 5★ one, listed none of the teams they lead). The Without chip had the mirror of it: it hid the supported teams and left the led ones. What the page does now:
  - `costRolesOf()` walks every team for a name's cost builds by role (his `carryTags()` rule), at every cost: a resonator with two loadouts has a build per loadout (Electro Rover leads on "Electro Rover S6R1" and supports on "Electro Rover S6", so a chip on her listed no team she leads at any tier; found by the second check).
  - `bareNamesToBuilds()` writes all of them for a bare name, include or Without; a bare name that is itself a build ("Phrolova" under `s0r1mdps`) stays in place.
  - `bothCostBuilds()`, after his settle and only at a grant-to-one cost, adds the missing build where a resonator's includes are all cost builds (his banner click, a typed tag, an address written before: `r=SigrikaS2R1` reads as `r=SigrikaS6R5`). A build of theirs that is hidden is not added, so one build shown and the other hidden (his row menu) stays that. An include that is no cost build and a resonator whose Sequences are compared stay as set.
  - a tier picked in the bar carries each cost build to the new tier's in the same role (`costBuiltOf()` before his `applyHash()`, `carryCostBuilds()` after), an include as an include and a Without as a Without.
  - `filterChips.ts` `withResonatorFilter` leaves every other entry in its list as written (one chip, two entries: `r=PhrolovaS2R1,PhrolovaS6R5`; before, a name in both lists lost its `x=` entry on any chip write), and `savedViews.ts` reads the lists resonator by resonator, in any order.
  - Known and left: a view saved at one of those tiers before the fix holds the one build the page wrote then, so it opens with the right teams but the selector no longer shows its name (save it again). Under `s0r1mdps` his row menu's "Hide Phrolova" on a supported row writes the bare name, which now reads as the Without chip does: all her teams.
  - Tests: `costTags.engine.test.ts` (every leader at every cost against his engine: the teams of S6R5 all, stable under a second settle as an include and as a Without, the tier carry role for role, no "Show" row added), `rankingsMainDpsTiers.cy.ts` (his phone's screen, a change of tier, each team once, the Without chip, Electro Rover); the spec's first three fail on the release before. The second check (a fresh agent, 2026-12-05) found the lost Without on a tier change, the chip write that dropped a hidden build, the address written twice under `s0r1mdps`, and Electro Rover; its sweep of 9,130 filter states found none that keeps moving. His own page has the same gap (a banner click at an mdps cost); not reported, solo phase.
- **His solve store** (`page/solvestore.ts`, `wuwa.solves.v1`) probes `/__solvestamp`; `patchFetch` answers it (and the older `/__livereload`) with a 404, or no solve is ever saved. `pruneOtherAccounts()` drops My account solves under another account's key after his `loadSolves()` and on an account change. The account is registered before `boot()`, so a reload under My account solves nothing it already has.
- **His `#loading`** lives in the table's search row; `parkOverlay()` puts it back in the root before a team page rewrites `#app`.
- **No banners**: `BANNER_ART` is emptied, skittle-sync copies no `images/banners`, and the `wuwa.backdrops` list is removed after a team page draws (his backdrop sits on `body`, outside the scoped styles).
- **His figures**: DPS is a 2 minute fight's damage over its 120 seconds (`fightTotal`), DPR the average of the rotations that fight completes, the loop figure the first rotation after the opener; `compareColumn.ts` and every plus help text say so. His headings are "Team Avg DPR" (plus shows "Avg damage / rotation") and "Team DPS".
- **The unreleased rule** (`unreleased.ts`) walks every own key of his team list, so it records the same teams after the Tier list or Roster value page hid them first.

## Stock data on Riley's 4745416 (batch 10, lane `regen`, 2026-12-01)

- **Regenerated, no exporter change.** His press timings (`.commit(n)` / `.hit(n)` / `.instaSwap()`), the reworked Tune
  Break and the real-timer frames in his report reach nothing the exporters read (`cutAt`, `nextInput`, `cutFrame`,
  `commitFrame`, `sectionSeconds`). Stock presets: 232 loops on 56 characters (224 before the Tune responses were pressed), 191 teams; mapper fixture 65 loops of 22
  resonators; 0 unmatched casts on all three states; breakpoints 56 resonators, briefs 56 kits.
- **A Tune Break and a Tune response** both come out as cast `TuneBreak`. The break itself ("Tune Break (Auto Generated)") is
  the enemy's row and is skipped by its name; a member's response is pressed on the app's own row, in both mappers
  (`castMapper.ts` `isBreakItself`, `map_rotations.py`). Until this batch both skipped every cast `TuneBreak`, so no
  stock loop or team pressed a response: 75 of the 191 stock teams gained presses and the stock loops went 224 → 232.
  The count pressed is the last complete rotation's, which is not always the fight's average (it varies between loops on 78
  of 267 teams; worst about 3 points of team damage either way).
- **A stock loop's rotation time** is his last finished rotation (`sectionSeconds.at(-1)`). His own page's DPS column
  now shows the first four rotations' average, so the two can differ by a few tenths of a second.
- **"New order"**: Mornye's S3 rotation is the first in his kits that presses the same casts in another order (the
  Liberation later); the brief shows it with the "new order" chip, which `kits.ts` already had.
- **Aero Rover is in no stock team** (the one there was, Cartethyia · Ciaccona + Aero Rover, gave way to his new Cartethyia +
  Lynae line); `roverForms.test.ts` expects stock loops and no team for Aero. An account with Cartethyia alone now
  fields none of Cartethyia's top teams, so `/kit/cartethyia` names Riley's best team at the Team Cost nearest to the account's sequence
  and who is missing, and opens that card.

## Riley's floating things in the top layer (batch 10, lane `page`, 2026-12-01)

His 97e3b9d moved everything that floats over his pages into the browser's top layer (`page/layer.ts`: `lift()`
appends the element to `<body>`, makes it `popover="manual"` and shows it, re-showing what ranks above it in `ORDER`).
Seen in a browser on the three hosted pages, at 1440 px and on a 412 px phone at 130 % text, light and dark:

- **His look is kept** by `scripts/skittle-sync.mjs`, whose scoping lives in `scripts/skittle-scope.mjs`
  (`scripts/skittle-scope.test.mjs`): his `[popover]` reset is written for exactly the kinds `ORDER` names, inside
  `:where()`; `.copymenu` and `#loading` are global and hosts of his other rules. `cypress/e2e/rankingsFloating.cy.ts`
  holds the place (his inline left/top) and the look (fixed, no 3 px popover border) of the Total DPR panel, the
  right-click menu and a resonator's panel, desktop classic and v3 at 412 px.
- **DaisyUI's `.stat`** (a stats card, in the app's sheet through Ryan's calculator) caught his panels' `<tr class="stat">`
  rows: a resonator's panel on the team page came out 2,500 px wide. `skittle-theme.css` gives the rows their table-row
  back, next to the `.stack` fix of the same kind.
- **On a phone** a panel is a fixed box: one wider than the screen could not be scrolled to. `phone.css` § 44 holds
  `body > .pop:popover-open` to the screen and scrolls it inside.
- **Leaving a page** (`unmountRankings` → `dropFloating()`): a hovered panel, the copy menu and the chart's bar label
  stayed open over the next page. Removed as his code removes them; the bar label, made once and kept, is hidden his
  way (`hidden`). The port's old `mods.panels.clearPops()` was undefined (his `clearPops` is in dom.ts).
- **The error box.** His `showError()` lifts `#loading` onto `<body>` and keeps it up (the page usable behind). Leaving
  /rankings (`setOverlayAside`) or the Tier list / Roster value (`rileyPages/controller.ts`, same name) takes it out of
  the layer into the page; the next mount lifts it again with his `lift()`. Before, it stood over the Calculator.
- **His tab keys** (`page/tabs.ts`) are a window `keydown` listener that cancels ArrowLeft/Right on any `[role="tab"]`,
  and stay for the session once his team page has loaded: DaisyUI's radio tabs (Ryan's Echo presets, Forte details)
  stopped switching on the arrows. `rankings/radioTabs.ts` registers a window listener before his module that stops his
  for an arrow on an app radio tab; his own tabs and button tabs are his.
- **Loop seconds**: his DPR subscript is the first four rotations' average, cut to 0.1 s (`tableview.ts loopTime`,
  4745416); the phone cards read the same through `phoneCards.ts loopSeconds()`.
- **Tier colours**: the Board's `TIER_COLORS` follow his `TIERS` through his `:root` (T3 is his new `--mint`, #3ddc7a);
  `tierBoard.test.ts` reads his two files.
- Not changed: a panel lifted after a toast sits above it until the next dialog change (ToastLayer re-raises on dialogs
  only); `--sbw` keeps the first page's `<main>` (nothing hosted reads it).

## Riley's f63d70a: a run can stop, a solve and its run can differ (batch 12, 2026-12-02)

His one commit of 2 December changed rules under plus, not files. What plus does about each:

- **A press cast where its own condition reads false throws** (`checkPress`; it read red and warned before). No team of his
  1,297 throws at any account tried (David's, everyone at S0, everyone at S6 R5, the synthetic one, a profile), so this
  guards his next kit edit. One team that cannot run costs one team and the page names it: the seam words it
  ("wuwa_calc could not run this team at this account's state (A · B · C): …") for traced runs, fight curves, solves
  (also a solve his `solveTeam` kept as an errored row), Sync my teams and the Rankings import (the other saved teams still
  sync), the Energy check ("not measured", with the reason), the Tower check (no retry, no "phone memory"), and a phone
  card at My account reads "Could not run".
- **His shipped solve and a run of the same picks differ** on f63d70a (69 of 1,277 teams at s6r5 by more than 0.1 %, up to
  about 6 %; the same on his unpatched build; none on 4745416). Team rankings shows his table's figure, as his site does.
  A team's page fights the run. A brief reads the run for every DPS (`export_kits.mjs`, the solve's kept as `solveTotal`),
  and /kit no longer calls the ranking's figure "the figure on this page".
- **Animated backdrops** (`page/backdropanim.ts`, 150 MB under `images/animated`): not hosted. `noBackdropArt()` empties
  `ANIMATED_ART` and `BANNER_ART` on whichever of /rankings, /tier-list, /roster-value loads first;
  `rankingsNoArt.cy.ts` fails on any request for animated, banner or peeb art or Spine's script.
- **A written SWAP is a row** with its waits ahead of it: it carries no hits, so no exporter or mapper presses it; loop
  seconds moved by tenths. **`.hit(n)` / `.commit(n)` count 0 as the last**: nothing in `src/sim` reads the number.
  **Tune Concord reads RES**: only unreleased kits deal Concord.
- **Two builds of one resonator** (Chisa fast, Zani swap, Spectro Rover fast): a second loop of the same character. The
  breakpoints table keeps two builds with the same gear apart when their loops differ (`export_breakpoints.mjs`). Loop
  names still tell builds apart by teammates only (a decision left to David).
- Not changed: his `body.teampage main` padding (the app's root never carries `teampage`; the log ends above the bottom
  bar); on a phone his pinned log tabs never pin (the app scrolls another element than his listener's), as before.

## Matrix plan — which teams to field in the Endstate Matrix, `/matrix`, `src/sim/matrix/` (batch 13, 2026-12-02)

David: "Do we have an endstate matrix team planner? If not can you build that". There was none on the site (the
first one was pulled out in September, § Endstate Matrix planner; Roster value packs an account under Vigor but shows
what each resonator is worth, never the teams). This one answers one question: **which teams does this account field
so the Matrix takes the most damage**, and what a choice of the player's costs.

**How it is worked out.** Two steps, both Riley's:

1. *The check* (`matrixRun.ts`, slow, kept): every team key of his list whose three members the account owns
   (`fieldableKeys`: 354 of 1,297 on David's account) is solved once through the Riley run seam at the account's own
   state (`mine`: its sequences, weapons, and its echoes as the "My build" spread) **with every Matrix Buff on**
   (`solveMine(keys, { matrix: true })`). One trio keeps its best loadout variant by Team Avg DPR (`matrixTeamsOf`:
   299 trios). About 20 s headless and 24 s in the browser on that account, in the app's one solver worker (no pool,
   no new worker entry); 36 teams and 3 s on the 7-resonator test account. The Tower check asks for the same keys
   without the buffs, so the cost is the one `/endgame` already has.
2. *The plan* (`matrixPlan.ts`, 20 to 35 ms, never kept): his `accountGains` (`vendor/wuwa_calc/src/solve/packing.ts`,
   exact: branch and bound over an LP relaxation) picks the set of teams with the largest summed DPR in which nobody
   is fielded past their Vigor. Every choice on the page re-plans at once.

So the old planner's cost (two passes over every composition in a worker pool) is gone: the candidates are his
teams, and the packing is his function.

**The rules it follows.** The game's (community wiki, word for word in the page's footer): a team is 3 Resonators;
each challenge a Resonator takes part in spends 1 Vigor and a Resonator with 0 Vigor cannot be deployed; Stability
Accords takes at most 3 teams, Singularity Expansion any number, and Vigor is counted separately for the two. Riley's
model for the rest: 2 Vigor for his `TWO_VIGOR` (Shorekeeper, Mornye, Suisui, Lily, Verina, Buling, Baizhi, Lucielle),
1 for everyone else, the Rover's forms one resonator (`vigorPool`). The phase's Emergency Agent (+1 Vigor) is a
picker: no source names it reliably ahead of the phase, and the game shows it on the Matrix screen.

*One reading of the rules is the plan's own, and the footer states it*: each team's run is taken as one challenge, so
a Resonator with 2 Vigor may stand in two teams, also among Stability Accords' three. The wiki's wording allows it
(Vigor is spent per challenge a Resonator takes part in, and a Power Circuit is chosen before each one); nobody has
tried it in game for this page. A team with two members of one Vigor pool (two Rover forms, which the Emergency
Agent's extra Vigor would otherwise let through) is no team: `matrixTeamsOf` drops it.

| Piece | Role |
|---|---|
| `matrixScore.ts` | his Neutral Matrix Score, ported from `page/value.ts` (that module draws on import): `MATRIX_ROUNDS`, 4 rotations × the default Power Circuit's 1.2, `matrixScore`, plus `matrixReach` (the round and boss the damage stops on) and `roundEnds`. `matrixScore.test.ts` reads the constants back out of his source |
| `matrixPlan.ts` | pure: `matrixTeamsOf(solves)`, `vigorOf`, `planMatrix(teams, roster, pack, options)` → teams, total, score, reach, Vigor used, the bench with a reason per row, `worth` and `worthPending` (below), `excludedCost` (signed), `droppedPins` with `droppedWhy`; `worthOf` (the whole "What each resonator adds" list, re-planning for the members of pinned teams); `costOfChoices`; `brutePack` (an exact search for tests) |
| `matrixRun.ts` | the check over a `MatrixRunner` (the browser client fits it as is): `fieldableKeys`, `rosterOf`, `runMatrixCheck`, `matrixKey` (engine commit, account key, builds key, content version), `isMatrixCheck` |
| `matrixPacker.ts` | `packerOf(module)` wraps his `accountGains`: the one place that reads his function's shape |
| `loadPacker.ts` | the browser's loader: his module through `@skittle`, lazily, on the page's own chunk (a file of its own: vitest has no such alias, so a test of the page's state mocks it) |
| `useMatrix.ts` | the page's state: adopt a saved check or run one, cancel, the plan and the best plan as computeds, the choices |
| `MatrixView.vue`, `MatrixTeamCard.vue` | the page |
| `matrixCli.ts` | `npm run cli -- matrix` (the same plan from an export; `headlessRunner`, `nodePacker`) |

**The player's say.** Mode (the team limit is one more pool every team draws on), Emergency Agent, **Pin** (a team is
fielded whatever else changes; pins are honoured in the order made while they are allowed and there is Vigor for
them, and one that cannot be is named with its own reason, `droppedWhy`: no longer a team, ruled out too, a member
left out, the team limit full with earlier pins, or an earlier pin holding a member's Vigor), **Rule out** (a team is
never fielded), **Leave out** (a resonator is in no team; the chip says what the plan changes by with them back).
With any of the three set the page also plans without them and says "Your choices cost N DPR". Pins and bans are by trio (`teamIdOf`: the app keys sorted), never by his team key,
which moves with his updates. Leaving out is per form: a Rover with echoes stays when another element without any
goes.

**What the numbers are, and are not.**
- *Avg DPR* is his Team Avg DPR (`teamDprOf` = his `dprOf`: the fight's rotations averaged, floored), the figure his
  table ranks by and his Value page packs. *Account DPR* is the fielded teams' sum, his name for it.
- *Neutral Matrix Score* is his model and the page says so wherever it shows it: every team's DPR × 4 rotations × 1.2
  into his boss HP in order, no elements, resistances or phase effects, perfect execution. On David's account it
  reads 263,077; nobody scores that in game. It is there to compare plans.
- A member's share on a card is their part of the fight's DPS (the seam's `share`), a point or so off his per-rotation
  figure, and the shares stop short of 100 % where the team's Tune Break deals damage.
- **Own echoes.** Roster value solves on ChemX32 substats; this page on the account's own, so the two totals differ
  (the footer says so). A resonator with nothing in the imported echoes runs his standard build and is marked "no
  echoes yet" (`MatrixMember.ownEchoes`), with one button to leave all of those out.
- **Shared gear**: the game lets no two Resonators use the same weapon or echo, and blocks a start with gear "already
  used by a Resonator with a challenge record". Everyone with echoes is read on what they wear, so those members
  clash with nobody. Two kinds are not: a member marked "no echoes yet" (his standard build) and one marked "≈" (a
  stand-in for a weapon his list does not carry) run gear the account still has to find. The footer says so.

**Two figures that need a second plan** (the second check's finding, 2026-12-02). His `accountGains` returns, with
the packing, what each resonator is worth to it. That is exact for the freely chosen teams and wrong beside a pin:
the pins are held fixed while it is worked out, so a pinned team's members got no figure at all, and a left-out
resonator who is in a pinned team was promised a gain the returning pin then took away (pin a+b+c at 10, leave c
out, the plan fields a+b+d at 100 and the chip read "+50 if back"; back, the pin returns and the total is 10).
- `excludedCost[k]` is signed and, for a resonator in any pin, comes from a plan with them back (`bare: true` plans
  ask for a total only and replan nothing themselves). The chip reads "+N" or "−N DPR if back".
- `worth` keeps his figure for members of freely chosen teams who sit in no kept pin; `worthPending` names the
  members of kept pins, and `worthOf` fills them in with one plan each (20 to 35 ms). The page asks for that list
  only while the fold is open (`useMatrix().worth`, a computed nobody reads until then), marks those rows "pinned
  team", and a negative row means the plan would do better without the pin.
A property test holds both to their definition on 150 random rosters: `worthOf[k]` = total − the plan without k, and
`excludedCost[k]` = the plan with k back − total.

**Kept.** The check: saved results, cache `matrixPlan` (schema 1), keyed `matrixKey`, read back while the account,
its builds and the app build are the same (a new deploy solves again, as every saved result does), and this page
load's memory. The choices: `wtplus:matrix:prefs` (goes with Delete your data, in no backup). A cancelled check keeps
nothing.

**When a run does not finish** (`useMatrix.test.ts`). The solve is one batch in the worker, so a worker that fails
(out of memory on a phone) fails the whole check: the error shows with Try again, nothing is kept, in the saved
results or this tab. A team wuwa_calc refuses at the account's state is the same on every try: it is counted and
named under the plan, and the check is kept (as `/endgame` keeps a "stopped" team and drops a "failed" one). Cancel
leaves the page as it was and drops the answer that arrives late. An account that changes while the page is open is
solved afresh; the plan of before stays on screen meanwhile, and says "Made before your account last changed" if that
run is cancelled. The packing failing to load (a chunk the network dropped) is its own error, which a new solve does
not clear: Try again loads it, and solves only where the check is missing too. A browser that keeps nothing
(IndexedDB refused) plans all the same and solves on every new tab.

**The seam** (`src/sim/engine/`, additive): `RunOptions.matrix`, `mineFilters(E, subs, matrix)`, `MineSolve.best.dpr`
(optional: a stored solve of before has none), `teamDprOf`, `RileyTeamInfo.members[].matrix` / `.vigor`, and
`memoKey({ matrix })`. In the client a team none of whose kits carries a Matrix Buff is asked and remembered under
the plain key, so the Tower check's solves and this page's are one.

**Links.** A card opens the row's own rotation (`/rotation#team=<row key>&chars=…`: the picks carry the Matrix flag)
and its page on Riley's table (`/rankings#mx=true&tc=mine&sb=m&t=<row key>`). Not a filter by three names: a name in
his `r=` filter is one build of that resonator, and "Xuanling · Suisui + Chisa" listed 0 teams that way.

**Menu.** Under Rankings, beside Roster value: Teams holds its four pages already (`plusPages.test.ts`, at most four a
section, so the menu fits beside the rail and on a phone).

**Not in it** (said in the footer): the phase's bosses, their elements and resistances, the Power Circuits (the
score assumes the default one), trial resonators, which team meets which boss, a team's order. A dated phase file
could add the bosses later, as `/endgame` has seasons. The Ask panel has no Matrix tool either (`/endgame` has
`toaCheckTool` in `src/sim/ai/tools/endgame.ts`, which reuses its stored check): "which teams do I field in the
Matrix?" asked there cannot use this page yet.

**Checked against his own page** (2026-12-02, David's account, engine 641cbb7): solved on his standard spread
instead of the account's echoes, the plan's score is 242,800, and Roster value at My account reads "Account Neutral
Matrix Score: 242,800": the fieldable teams, the buffs, the DPR, the Vigor pools and the packing are his to the
point. On the account's own echoes the same plan reads 54,290,184 DPR and 263,077.

**Tests.** `matrixScore.test.ts` (12: his constants and loop read out of his source), `matrixPlan.test.ts` (30: the
rules on hand-made teams, then his packing against `brutePack` on 600 random rosters with two-Vigor resonators, a
Rover pair, pins, bans, a limit and an Emergency Agent; a pin's reason, someone in a pinned team, the two-Rover
guard, the bench's reasons, and the property test above), `matrixRun.test.ts` (9, a table-driven runner),
`matrixSeam.test.ts` (9, the real engine: the flags are exactly his two sets, the buff changes a Matrix kit's team
and no other, `dpr` against the traced run, the client's shared memo, the whole pass), `useMatrix.test.ts` (15: the
page's state mounted on a fake runner and his packing: what each kind of unfinished run leaves, the choices, the
stored choices read back). `cypress/e2e/matrixPlan.cy.ts` (8: the plan's sums and Vigor in the real worker, each
control, a pinned team's members in the worth list and a pin's reason, the saved plan after a reload, no account, the
menu and What's new, every text on the page at AA in dark,
light, nord and pastel with choices made and the folds open, 360 px and 412 px at 130 % text with every control a
40 px target: `phone.css` § 46). The contrast test is there because twice-dimmed text was this page's miss: a dimmed
stamp inside the dimmed footer read 3 : 1 and a dimmed row took the Recompute button's label to 3.7 : 1. A dim goes
on the text it is for, never on a row that holds a control, and a ruled-out team is grey portraits and a struck
name, not a dimmed row. A second miss of the same kind came with the per-pin chips: a chip has its own ground, and
inside the warning box it took the box's dark text onto it (1.05 : 1 in dark themes) until `.mx-chip` named its own
colour; the test now holds a pin that is not fielded and one that is. Measured on David's account too, with both: 417
texts, none under AA in any of the nine themes (wait out DaisyUI's 200 ms colour transition before measuring: nord's
primary buttons read 4.42 : 1 half-way).

## Batch 14: three additions after a look at wuwalab.com (2026-12-03)

David: "Look into https://wuwalab.com/ check for any features etc that we can add. Add them and then push it all."
wuwalab is a frame-timed rotation simulator with a leaderboard. Most of what its rotation page shows, plus already
shows from Riley's engine (cue cards, the fight timeline, the Energy check, the briefs, the tier board). Three things
it has and plus did not: a list of team buffs per resonator, weapon, echo and sonata; a difficulty word on every
rotation ("Basic" to "Godly") and a "Selection" tab that measures a stretch of the timeline; and a preview when a
link is pasted somewhere. Each is built here on plus's own data, in plus's own words. Left alone: its substat-scaling
board (Echo Lab's Farm next and the Substat Investment switch cover the question on the account's own echoes), its
profiles and its in-browser rotation editor.

### Buff finder — `/buffs`, `src/sim/buffFinder/`

**The name.** "Buff finder", not "Team buffs": the calculator has a section called Team Buffs (the buffs switched on
for the active character), and the command palette opens that section for those two words (`paletteItems.test.ts`).
The bare word "buffs" opens the finder, with the calculator's two buff sections next in the list.

**The question it answers.** "Who or what buffs X?" Until now the answer was spread over the calculator's Team Buffs
panel (one teammate at a time) and each brief's teams. The page is one list of every team buff the app's data holds,
198 of them on this build: 157 from resonator kits, 17 from weapons, 16 from 5-piece Sonata Effects and 8 from main
echoes.

**Where the buffs come from.** Nothing is typed in: `buffIndex.ts` reads the calculator's own definitions
(`src/buffs/index.ts`: `buffsByCharacter`, `allWeaponTeamBuffs`, `allEchoBuffs`), so a kit Ryan adds appears by
itself, and a figure on the page is the figure the calculator uses. Released resonators only (`isRosterCharacter`),
a Rover's two genders once.

| Piece | Role |
|---|---|
| `buffIndex.ts` | pure: `buildBuffIndex` (the flat list), `placeOf` / `effectOf` (one modifier as an effect: its group, element, attack type, least and most), `mergeElements`, `inflictOf` (a buff that is the inflictor's own), `profileOf` / `coverageOf` / `canHold` / `fitOf` (can a resonator hold it, does it reach their damage), `ownedOf` (does the account have it), `matches`, `worthOf` + `sortBuffs` (the order), `conditionsOf` / `effectText` / `rangeNote` / `fitText` (the wording) |
| `kitTraits.ts` | two facts about a kit as tables: its Resonance Modes and what it can do with Unison. They live in the calculator's character modules, which load one by one; `kitTraits.test.ts` recomputes both tables from the modules, so a kit Ryan adds fails that test until its line is here |
| `buffAccount.ts` | `accountHasOf(characters, echoes, twinOf)`: what the account holds, read once for the page and for the CLI (a Rover's other gender shares its record, so a weapon is counted once; `rover` and `empty` say whether there is a Rover and whether there is an account at all). `indexOptions`, `traitsOf`, `sameResonator`, `findKitByAnyName`: how the page and the CLI build the index, read a kit's traits, tell "their own kit" and resolve a name |
| `teamContext/calculatorBase.ts` | what the calculator adds to a buff outside its definition (`CALCULATOR_BASE`), read by the finder and by the team derivation |
| `BuffFinderView.vue`, `buffFinder.css` | the page, on the briefs' `.kit` classes |
| `buffCli.ts` + `cli/index.ts` | `npm run cli -- buffs [--for xuanling] [--group amplify] [--from weapon] [--element Aero] [--mine] [--q text] [--pretty]`: the same index, fit and ownership as the page, as JSON (`rows`, `faint`, `for.mix`) or a table per group |
| `KitBriefView.vue` (one line) | "Team buffs that fit <name>" under a brief's damage mix → `/buffs?for=<slug>` |

**Rules.**
- *Groups.* An effect lands in one of eight groups by its modifier key (`placeOf`): DMG Amplify, All DMG, Element
  DMG, Skill type DMG, Crit, ATK / HP / DEF, Enemy RES and DEF, Other. A key the table does not know is listed under
  Other with the calculator's label, never dropped. A buff is listed once, under the first group (in the page's
  order) one of its effects belongs to; with a resonator chosen, under the group of the effect that reaches them.
- *A Negative Status amplify is that status's damage.* The calculator labels `DMGDeepen:SpectroFrazzle` "Spectro DMG
  Amplify"; the game amplifies Spectro Frazzle only. The index words it "Spectro Frazzle DMG Amplify" and holds it
  against the Frazzle share of a resonator's damage, so Phoebe's +100 % is not offered to every Spectro hitter.
- *Least and most.* A figure is a range when it stacks (one stack to all), grows with the weapon's refinement
  (rank 1 to rank 5), or grows with a stat of whoever brings it ("up to", with the stat and where it starts). Past
  five stacks it is a meter that fills, worded "up to +35 %" with "builds over 70 stacks", not "+0.5 to 35 %".
- *Six element bonuses of one size are one All-Attribute bonus* (`mergeElements`): seven kits list them one by one.
- *Does it fit a resonator* (`coverageOf`): the share of their damage an effect reaches, from their brief's `mix`
  (their own hits by Riley's hit type, at S6 with R5 weapons in their best team; the page says so). An untyped
  amplify, their element's bonus or shred and an All DMG effect reach all of it; a typed one that type's share; a
  stat buff the share that scales on that stat; another element's none; one for named characters only them; an
  Energy Regen or Tune Break Boost effect none (they are found by the Other filter). Under 5 % is folded apart
  ("17 more reach under 5 %"). Their own kit's buffs are left out: the page is about what a teammate adds.
- *What a buff asks of whoever receives it* (`canHold`, the team derivation's own rules from `resolveTeam.ts`, so
  `/buffs` and `/teams` agree). A buff worded for a Unison holder ("while having Unison Boon", "when they gain
  Unison") goes to a kit that can hold it (`unisonNeed`, `kitTraits.ts`). A buff whose key ends in one of its
  provider's Resonance Modes is bound to that mode (`modeOfKey`), and its add-on tier is for a member who inflicts
  that mode's status (`addOnStatusOfKey`, `inflictOf` for the wordings "for Resonators who inflict X" and "after a
  Resonator in the team inflicts X, they gain"): a status is laid by the kits whose mode carries its name. A status
  no mode carries (Negative Statuses, Hack) rules nobody out: the row stays and says its condition. A buff counted
  in the receiver's Unison Boon stacks with nothing beside them is for a Unison Boon holder. Each condition is said
  on the row in the order a player checks it (`conditionsOf`): "Needs S2 · Next resonator only · Tune Strain mode ·
  Only for a member who inflicts Tune Strain - Shifting".
- *The calculator's base.* `src/buffs/teamBuffs.ts` adds a fixed figure to two buffs by their key, outside their
  definition (Pact of Neonlight Leap's 15 % ATK, the 10 % Crit DMG of Suoming's S2). `CALCULATOR_BASE` holds them,
  so the rows read "+15 to 30 % ATK" and "+10 to 34 % Crit DMG"; a test reads teamBuffs.ts and fails when it
  hardcodes a figure the table lacks.
- *With a group chosen, a buff fits only through an effect of that group* (`fitOf(…, group)`): "Element DMG buffs
  that fit Xuanling" does not list Lupa's Pack Hunt for its ATK.
- *A Rover is one resonator* (`sameResonator`): no Rover form is offered another form's buffs, since a team holds
  one Rover. A form the account's data does not hold is still its Rover's to take ("your Rover can take this
  form"); a sequence of that form is not known, and the row says so.
- *A name* (`findKitByAnyName`, for `?for=` and `--for`): a brief's slug, Riley's name, an app key in any case, a
  Rover's other gender, or the name the app shows. The address is rewritten to the slug. A name nobody answers to is
  said ("No brief for “x”") and filters nothing out; the CLI exits with an error.
- *No account, no marks.* With no resonator and no echo in the browser the rows carry no ownership mark, the count
  says nothing of an account and "Only what my account has" is switched off: "Not yours" on 198 rows told a visitor
  nothing.
- *The brief is fetched only when a resonator is picked* (`loadKits`, the same file and the same retry as the brief
  page). If it fails the list is still shown, matched on the element alone, a typed buff's reach said to be not
  known, with Try again. A file from a build the tab no longer matches reloads the page once (`chunkReload.ts`), as
  the brief page does.
- *Does the account have it* (`ownedOf`): a resonator's buff when they are on the account, "Not yet" when the buff
  needs a sequence theirs has not reached; a weapon when somebody holds it (who, and at which rank); a Sonata Effect
  with five pieces in the inventory ("3 of the 5 pieces" otherwise); a main echo with one. Said in words beside a
  mark, never by colour alone.
- *The order* inside a section: what the account has, then `worthOf` (each share weighed by how much of the chosen
  resonator's damage it reaches; with nobody chosen, the buff's biggest share), then names. It is an order, not a
  damage estimate: shares of different kinds are not one multiplier, and the page claims no ranking.
- *The filters live in the address* (`/buffs?for=xuanling&group=amplify&from=weapon&mine=1&q=…`, replaced, not
  pushed). No stored state: no `wtplus:` key.
- A section shows six rows until opened (198 cards in one column are 35,000 px on a phone); the one section a group
  filter leaves is shown whole.

What it does not say: whether a buff is up when the damage lands. That is the rotation's business, and the footer
points at Rotation cue cards, whose timeline shows every buff's uptime in a real loop.

Tests: `buffIndex.test.ts` (52: each rule on hand-made definitions, then the real lists held to rules, never to
a count: every provider is named by the app's own key, no label is a raw modifier key, no buff is six chips of one
bonus, a Rover's kit is listed once, every mode-bound and Unison-bound buff is offered to a kit that can hold it and
to no kit that cannot, `inflictOf` on the game's own sentences). `kitTraits.test.ts` (3), `buffAccount.test.ts`
(8). Cypress `buffFinder.cy.ts` (9: the list and its folds, the filters and the address, a resonator with the three
ownership states, a name written four ways and a name nobody has, who can hold a buff, a browser with no account,
the way in from a brief, a failed brief, a phone at 412 and 360 px with 130 % text, contrast in light, dark and
Gruvbox dark).

### How busy a loop is, and a measured span — `src/sim/rotation/effort.ts`, `span.ts`

**Effort** (`effortOf(model)`, `EffortNote.vue` under the DPS on `/rotation`). Counted over the loops (the opener is
played once; the whole fight where a team has no loop): button presses (a chain counts each stage; a dodge and a
jump are presses; Intro, Outro and waits are none) and swaps (one per stay on field; a fight measured whole starts
with its first member already there). The sum per minute is held against the same count for the 946 released teams
on Riley's list that the engine runs (`EFFORT_PERCENTILES`: S0 on signature weapons, engine 641cbb7, from 57 to 121
inputs a minute; the probe is `~/Projects/wto-wt/b14/tmp/probe/effort_probe.mts`), and the quartile gives the word:
Light, Moderate (from 79), Busy (from 86), Intense (from 95). Swaps hardly tell teams apart (his rotations swap once
per member per loop), so presses carry the level; the note still prints "a swap every N s".

*A cancel is no button of its own.* The note also says how many presses are cut short by a dodge or a jump ("5 of
them dodge or jump cancels"). That is a count among the inputs, not on top of them: his tag on a press ("dash @ 14f")
names the input that cuts it, and that input is the next press on the card. On all 946 teams every press cut by a
dodge is followed by its own Dash chip (8,088 of 8,088), every press cut by a jump by a Jump chip or by an attack the
jump button starts (2,936 and 509). The first build added one more input per cancel and read 844 teams too high
(batch 14's second check); the percentiles above are measured on the corrected count.

*What it is not*: a rating of difficulty. Riley's engine times every press on its earliest frame and knows no timing
windows, so one hard cancel and one easy press count the same. The note says so in its own words, and the word is
"to play", not "difficulty". Regenerate the percentiles when his list changes a lot: the levels are cut from them.
`npm run cli -- trace <team>` prints the same line.

**A span** (`spanOf(model, from, to)`, `SpanStrip.vue` above the timeline's lanes). The damage that landed in the
range on screen, its DPS and who dealt it: the whole fight, the opener, a loop, or the span dragged across the lanes
(a computer only; a phone has no drag). A hit counts where it lands. Two things the tests hold:
- "Whole fight" is his 2 minutes, not the lanes' length. `RotationModel.frames` ends with the last full loop, and the
  rotation the fight's end cuts short still lands hits (1.00M of 10.57M on Iuno · Shorekeeper + Lynae), so the strip
  measures to `fightFramesOf(model)`, its DPS is the header's to the unit, and a line under it says what the lanes
  leave out.
- Spans that tile the fight add up to it: a hit on a boundary belongs to the span that starts there.
- The chart under the lanes ("Damage dealt") measures the lanes on screen by the same rule (`CumulativeStrip.vue`
  calls `spanOf`), so its figure is the strip's for the opener, a loop and a dragged span. It used to count a hit on
  the range's last frame and not one on its first, and the two figures differed on 186 of 312 teams. On "Whole
  fight" the strip runs on to the fight's end where the lanes stop at the last full loop, and its own line says so.
  A phone's damage card says the fight's length, not the lanes'.

Tests: `effort.test.ts` (24). Cypress: two tests in `rotation.cy.ts` (the strip's and the chart's figure are one), and
the note and the strip in `phoneLayout.cy.ts`'s rotation test.

### Link previews — `src/sim/linkPreview/`

A crawler that draws a preview (Discord, a chat app, a search result) runs no script: it reads the one `index.html`
every address is answered with, so every link previewed as the bare site title with no picture.

| Piece | Role |
|---|---|
| `preview.ts` | pure: the Open Graph and Twitter Card tags (`previewTags`), `withSitePreview(html)` (the site's own tags, from index.html's title and description), `withPagePreview(html, page)` (a page's copy), `pageFile`, `planPages` |
| `routes.ts` | the pages with a copy: every page of `PLUS_PAGES` and every brief `kitsInApp` shows (released resonators only) |
| `vitePlugin.ts` | dev and build: the site's tags into index.html. Build only: after the bundle, one copy of `dist/index.html` per page at `dist/<path>/index.html` (76 on this build) |
| `card.html` → `public/og/wuthering-tools-plus.png` | the picture, 1200 × 630, plus's own drawing (the app icon's bars, words; no game art). The command that redraws it is in the file's first comment |

**Rules.**
- *A copy differs from index.html in the block of tags and nowhere else* (between `<!-- wt-preview -->` marks). The
  `<title>` and the description stay the site's on purpose: `useDocumentTitle.ts` reads those two when the app starts
  as "the site-wide ones" and puts them back on a page without its own, so a copy titled "Team buffs" would leave
  that in the calculator's tab for anyone who arrived through `/buffs`.
- *index.html names no address* (no `og:url`, no canonical link): it answers every address without a copy (Ryan's
  pages, deep links), and naming the root there would tell a search engine they are all the home page. A copy names
  its own.
- *Vercel serves a file before a rewrite*, so `/buffs` gets `buffs/index.html` and an address with no copy still
  falls through to `/` (vercel.json's last rewrite). Seen before the push: production serves `/favicon.ico`,
  `/manifest.webmanifest` and `/icons/apple-touch-icon.png` as files although that rewrite's pattern matches them,
  and Vercel's builder ran the plugin on a preview deploy ("link previews: 76 pages"). A preview deploy's pages sit
  behind Vercel's sign-in, so that `/buffs` answers with its own copy was read on production right after the push
  (2026-12-03): `/buffs`, `/buffs/`, `/kit`, `/kit/verina`, `/rotation` and `/matrix` each answer with their own
  title, description, address and canonical link; an address with no copy (`/nobody-here`, `/?screen=party`) answers
  with the site's tags and no address; the picture is served as a PNG. Were a copy not served, the page would load
  as before through the rewrite, with the site's preview.
- The list is loaded through Vite's module runner (the roster comes from the app's data), as the scanner data is.
  An empty list or an index.html without a `</head>` fails the build.
- A copy is never written over a file that is not one of its own.

Tests: `preview.test.ts` (18, on the real index.html and the real list: the picture exists at the size the tags
say, a copy keeps the site's title, no page names a resonator the app holds back, every page is an address the
router answers).

### Wiring

`/buffs` is the 20th Tools+ page (`PLUS_PAGES`, under Echoes and weapons: the only section with room, and a buff is
what a teammate is geared for), with its route in `main.ts`; `plusPages.test.ts` and `plusMenu.cy.ts` count 20. Four
What's new entries (`team-buffs`, `rotation-effort`, `rotation-span`, `link-previews`), and two for the fixes below
(`verina-outro-team`, `team-buff-receivers`).

### A buff worded "all characters … gain" reaches the whole team — `teamContext/resolveTeam.ts` `isHandoff`

Found by the finder's first screenshot: Verina's Outro carried the "Next resonator only" mark. Its text is "Verina
heals the next character by 19% of her ATK per second for 6s. All characters on nearby teams gain 15% All-Type DMG
Deepen for 30s." `isHandoff` reads a buff's own description for the incoming-resonator wording, and "the next
character" (the heal) answered for the amplify, so the team derivation gave her 15 % to the member who follows her
and to nobody else: the third member of a saved team with Verina was 15 % Amplify short.
`ALL_GAIN_RE` (`/\ball (?:characters|resonators)\b[^.]*\bgain/i`) now settles it before the
incoming test. Of the 206 team-buff definitions exactly one changes side (a probe over all of them, before and after:
47 handoffs now), and `resolveTeam.test.ts` holds a team of Augusta, Verina and Sanhua to both members getting it.
A saved team with Verina reads higher after this (its third member gains the 15 %). On David's export nothing
moves: `cli -- snapshot` at 969c0853 and at this head give `"changes": []`, since none of his saved teams has her.

### Two more buffs that went to the wrong member — `resolveTeam.ts` `INCOMING_RE`, `countsUnisonBoon`

Both found while the finder's rows were held against the game's texts, and both moved real numbers on `/teams`.

- **Static Mist is a handoff.** "When Outro Skill is released, increases the switched-in Resonator's ATK by
  10%/…/20%": `INCOMING_RE` knew "incoming Resonator", "next character" and "Resonator switched onto", not
  "switched-in Resonator", so the weapon's ATK went to all three members. Now it goes to whoever follows the
  wielder, and the finder marks it "Next resonator only".
- **A buff counted per stack of Unison Boon counts the receiver's stacks.** Suoming's Sunken Seal rider ("an
  additional 20% for each stack of Unison Boon they have, up to 40%"), her S2 and her S6. The cap by the receiver's
  own stacks existed for Lily's Silvered Dream only (a buff that also asks for a Unison Response); these three went
  out at full stacks to anyone, so Calcharo beside Suoming got 40 % Electro DMG Bonus he cannot have. Now every such
  buff is capped by what its receiver holds, which is nothing for a kit that answers no Unison Response: the rider
  and the S6 are left out with the reason ("counts the Unison Boon stacks its receiver holds; Calcharo holds none"),
  and the S2 stays at zero stacks for the 10 % Crit DMG the calculator gives beside them (`CALCULATOR_BASE`).

A saved team with a Static Mist wielder, or with Suoming and a teammate who holds no Unison Boon, reads lower after
this. On David's export nothing moves: `cli -- snapshot` at 969c0853 and with both fixes in gives `"changes": []` (none of his saved teams has Suoming or a Static Mist wielder ahead of a member who does not follow them).

### The two second checks (2026-12-03)

Two fresh checkers, one per half of the batch, each briefed to find what is wrong
(`~/Projects/wto-wt/b14/check-a/findings.md`, `check-b/findings.md`). What they found and what was done:

| Found | Fix |
|---|---|
| A buff for a Unison holder was offered to anyone (Hsin's Outro to Xuanling) | `canHold`, `kitTraits.ts` |
| Mode-bound buffs had lost their mode, and their add-on tiers were offered to kits that cannot inflict the status | the mode by key, `inflictOf`, `inflictModes` |
| Two figures lacked what the calculator adds outside the definition | `CALCULATOR_BASE` |
| Static Mist's ATK was not a handoff | `INCOMING_RE` |
| A Rover was offered another Rover form's buffs | `sameResonator` |
| A group filter with a resonator listed a buff for another group's effect | `fitOf(…, group)` |
| `?for=` took a slug only; a wrong name was dropped without a word | `findKitByAnyName`, the "No brief for" note |
| Wording: "her damage", a meter that did not name its stat | `fitText`, `METER_STAT_RE` |
| The effort count added every dodge or jump cancel twice (844 of 946 teams) | `effortOf`, percentiles measured again |
| "79,774 DPS(6 % above…)": a space lost to the template compiler | `SpanStrip.vue`, a no-break space before "%" |
| "every team on Riley's list": the basis is 946 of his 1,040 all-released teams | the What's new text, this section |

Found by the coordinator while fixing: the chart's figure and the strip's disagreed (above), and Suoming's Unison
Boon riders (above). Looked at and left: whether Crit Rate reaches Negative Status damage (the probe did not settle
it; the finder still counts a crit buff as reaching all of a resonator's damage). The second check's doubt about
member names on the span strip in Gruvbox dark was real once the theme was set by its own key (`gruvbox`): one name
measured 4.39 : 1 in its lane's hue, so the names there are the text colour.


### After the push: GitHub's run, and two clicks that raced the workspace's second mount

GitHub's Tools+ shard on d300afcd passed 601 of 604 (one skipped by design) and failed two tests, neither on
anything this batch built. `Calculator.vue` mounts the workspace a second time once the active build's id resolves
(`:key="characterBuildKey"`, Ryan's own note in `cypress/support/commands.ts`): about three quarters of a second
after the first paint on two cores, later on a busy runner. Two things follow for a test that presses a button there
right after a visit, and each was one of the two reds:

- **A press chained after an assertion cannot find a replaced button again** (`fightPages.cy.ts`, the empty
  Rotations panel; red on 2026-11-30, 12-02 and 12-03, and once in the local gate). In Cypress `.should()` is a
  command, not a query: `cy.get(x).should(…).click()` holds the click to the one element the assertion saw, and when
  that element is replaced the click spends its whole timeout on the old one. The 30 s given to that click on
  2026-11-30 could not help. Assert first, then press with a fresh `cy.get(x).click()`.
- **A press before the second mount opens its dialog in the instance that is thrown away**
  (`appModalPhone.cy.ts`, Forte Details: the tap landed and no dialog came for 30 s). Press again while nothing has
  opened (`pressUntilOpen` in `fightPages.cy.ts`).

Seen before the fix: with the two cores also kept busy, the old `fightPages.cy.ts` failed and the new one passed.
About a hundred `.should(…).click()` chains remain in 46 specs; they are safe where nothing re-renders between the
assertion and the press, and the first thing to look at when one goes red with "the page updated while this command
was executing".


## A team's page under a finger (2026-12-04) — `skittle-theme.css`, `cypress/support/plusFinger.ts`

David, from his phone: "when I am on the team rankings page and I click on one of the teams and scroll, after a
scroll or 2 on my phone it won't let me scroll anymore."

**Cause.** In Riley's layout `main` is the page's one scroller and carries `overscroll-behavior: contain` (his
`index.css`). The phone layout of 2026-12-01 made the root the scroller downwards and left `<main>` only its
sideways scroll for the wide log (`overflow-x: auto; overflow-y: hidden`), with his `contain` still on it. A box that
contains its overscroll keeps a swipe it cannot use itself, so a finger that came down on `<main>` scrolled nothing.
The page moved while the topbar (Back, Import, the member strip: outside `<main>`) was under the thumb, and stood
still once it had scrolled away and the tables had the screen.

**Fix.** One rule: `.skittle-root.wt-detail main { overscroll-behavior-y: auto }` under 768 px. Sideways it still
contains, so a swipe along the log ends at the log's edge.

**Measured** with real touches (the DevTools protocol's `Input.dispatchTouchEvent`, 412 × 915, 130 % text, David's
account, a 400 px swipe each time):

| | before | after |
|---|---|---|
| finger on the topbar | 185 px a swipe, twice (370 of 4,838), then the finger is on `<main>` | the same |
| finger on `<main>` | 0 px, every swipe | 14 swipes to the page's end (5,464 of 5,464), on each of the four tabs |
| finger moving down | — | back to the top |
| sideways on the log | 291 px a swipe, the page held | the same |

**Why the test of 2026-12-01 passed.** It read "scrolls as one page" off `root.scrollTop = 700`. Setting a scroll
position asks no box whether it takes the swipe or hands it on. `rankingsPhoneDpr.cy.ts` has a test of its own now
that swipes with a finger (`fingerSwipe`, `cypress/support/plusFinger.ts`: touches sent through the protocol, with
the frame's place and scale in Cypress's window taken into account). On the code before the fix it fails with "the
page under a finger on `<main>`: expected 700 to be above 900"; with the fix it passed four runs, two of them on two
cores.

**The rule.** A phone spec that says a page scrolls swipes it with `fingerSwipe`. And the thing to look for when a
layout moves the scroll from one box to another: a scroll container whose overscroll is contained, with nothing to
scroll downwards, inside a box that does scroll. A probe for exactly that (and for a `touch-action` that bars a
vertical pan), counting only boxes a finger can land on, found `<main>` here and nothing else on 31 routes at this
size; Tier list, Roster value and the list's Table face were swiped to their ends as well. The probe and the swipe
script are `~/Projects/wto-wt/b16/tools/` (`touch.mjs`, `sweep.mjs`). In headless Chromium
`Input.synthesizeScrollGesture` moved nothing, on any page: use the touch events.

**Seen and left, Riley's own:** a finger still down after half a second that has moved less than its cell's width
picks the cell and raises the copy buttons, also while the log slides sideways under it (the timer in his
`cellpick.ts` `watchTouch` does not read `scrolled`; seen once, with a slow scripted swipe along an Action cell). And
his page swallows the click that follows a held finger for 0.6 s, which is why the finger test does not share a test
with a Back press.

## S6R5 DPS · S2R1 supports, a Team Cost of the fork's own (2026-12-04) — `vendor/wuwa_calc` `s6r5mdps_s2r1`

David: "add in the teamrankings s6r5 dps and s2r1 supports". Riley's list has the two halves (`s6r5mdps`: S6R5 main
DPS, S0R1 supports; `s6r1mdps_s2r1`: S6R1 main DPS, S2R1 supports), not the pair. His solver reads a cost's grant off
its name (`costGrant`: `s<N>r<N>mdps_s<N>r<N>`), so the fork adds the name and nothing else: `TEAM_COSTS`, the hash
code `tc=s6r5ms2` (`page/hash.ts`), its label and line in the Team Cost box (`page/options.ts`), here `RILEY_TIERS`
(`filterChips.ts`, the bar's menu) and `COST_CODE` (`kits.ts`). Tier list and Roster value read the same box.

**Shipped solves.** `precompute.js only s6r5mdps_s2r1` (a fork patch to his `precompute.ts`) solves that cost alone,
with and without the Matrix, writes `s6r5mdps_s2r1.json` / `_mx.json` beside his files and adds their two signatures
to his `index.json`, his stamp kept; his own files stay byte for byte. 1,297 teams in 15 s. They are generated in the
fork's second commit: **after a Riley sync** drop that commit, take his `index.json`, `npx tsc` and run the command
again in the fork, then `node scripts/skittle-sync.mjs` here. Dropped and not solved again, the page still works: a
signature missing from his index solves in the browser. Kept without solving again (old files and their index
entries carried past an engine change of his), it shows the old figures for every team still in its slot:
`solveFits` checks picks, row shapes and names, not which engine made them.

**Checked:** every one of the 1,278 teams with a row stands at or above its figure at both halves (median +14.6 % over
S6R5 DPS · S0R1, at most +69.2 %); re-solving his `s6r5mdps` the same way gives 1,282 of his 1,297 solves exactly and
all 679 Matrix ones, the other 15 within 0.1 %. That much drift is his solver's own: two runs of the same code differ
on a few teams by the same amount (a second check re-ran this tier: 7 of 1,297 moved, up to 0.11 %), because a team's
solve depends on which teams the same worker solved before it (most likely the Energy Regen state `teamrun.ts` keeps
between teams). Seen and left, his.

**The engine pin moves (641cbb7 → 4090f3a) with no run changed** (the run fixture moved its stamp only), so
`syncNotice.ts` `SAME_RUNS` reads 4090f3a as 641cbb7: no saved team turns "behind", a notice handled at one stays
handled. Caches keyed on the commit (saved results, the engine memo) are filled again once. The kit pages list the
Team Costs their `kits.json` was generated with; the new one appears there at the next `export_kits.mjs` run.


## Adding an echo on a phone (2026-12-04) — `phone.css` § 47 (and § 39 c), `shell/menuTapGuard.ts`, `cypress/e2e/echoAddPhone.cy.ts`

David, from his S26 with two screenshots: "it is weirdly cut off and such. Streamline and improve the UI". Inventory ›
Add echo opens Ryan's edit sheet (`CalculatorEchoEditPanel.vue`, a bottom sheet up to 768 px) and its Find opens his
echo picker (`EchoPickerDialog.vue`, an AppModal; the calculator's Find opens the same picker). An expanded echo tile of
the calculator (`CalculatorEchoTile.vue`) edits with the same fields. CSS in `phone.css` and one plus module; his
`.vue` files are untouched and the desktop is his layout (769 and 1280 px checked).

**The picker showed no echo: a plus rule.** § 39 c (batch 4) holds the box's child that holds an open filter panel to
45 % of the screen, for the Workspace browsers, whose panel is in AppModal's toolbar slot. Five of his dialogs hold the
panel in the scrolling body instead (the echo picker, the classic character, enemy, echo and weapon browsers): there
the cap fell on the whole body, so the picker showed its filters over an empty half screen and its list sat below the
body's end. The rule now leaves `.app-modal__body` alone.

**The picker** (§ 47 a): the filter panel's box is dropped (`display: contents`) so the search bar is sticky against
the body and stays at the top of the list as it scrolls, the search 7 rem at least (his `min-w-40`, 208 px at 130 %,
put Filters on a line of its own); Clear all shows only when there is something to clear; Cost in the primary colour
and the chosen set ringed, the others grey (a remembered filter showed "Filters 2" with nothing on screen to point at:
DaisyUI's `btn-active` does nothing on his set buttons); the sets an even grid of 40 px targets. An echo is a row
(picture, name, "Calamity · Cost 4", its sets) and the row is the tap target: his "Use echo" button lies unseen over
all of it, so it keeps its place in the Tab order, and the row shows the focus ring. 230 echoes: 44,600 px of 194 px
cards before, about 24,700 px of 94 / 114 px rows now (412 px, 130 % text).

**The sheet and the tile** (§ 47 b, c): his menus (`AppRichSelect`) are absolute boxes inside a scroller. In the sheet
one that opened upward was cut at the scroller's top and lay over Rank, Cost and Main stat (Substat 1's showed 5 of
its 14 lines); in the tile they opened upward over the substats above, and the tile's selects ran 12 px (412) / 21 px
(360) past their cards. In both a menu is now a fixed list at the foot of the screen (a fixed box under no transform is
out of the scroller's clip), 44 px a line, long names wrapping, the rest dimmed by the editor's own `::after` (the
tile's over the calculator's header too, z 51 under the select's 52). Rank is four 40 px segments (the pressed one
tinted: his disabled style greyed the rank you have), Find and Odds 36 px (Find primary while no echo is chosen), the
set choice under the name 32 px a set, the others grey once one is chosen, the locked notice inside the sheet; the
sheet may take 90 % of the screen (80 % before).

**A tap on the dim closes the menu and nothing else: `shell/menuTapGuard.ts`.** His select closes on the press (a
pointerdown outside it) and the dim goes with it, but a finger's click comes at the lift, on whatever lies under it by
then: a tap meant to close the menu set Rank to 2★, pressed Find (the picker opened over the sheet), or, in the
calculator, reached the header's character name and opened his command sheet. A press on the dim (its target is the
editor itself, a pseudo-element hit-testing as its element) while a menu is open, up to 768 px, arms the guard, which
eats the one click that follows; the next press, a key, a cancelled touch (the press became a scroll) or 1.5 s disarm
it. The first version kept the dim 0.45 s after closing instead (CSS alone); the second check found it ate a quick next
tap (choose a substat, tap the next one) and let through a press held longer.

**The a11y build step floors a plus opacity** (`src/sim/a11y/vitePlugin.ts`: `opacity: 0.35` in `src/sim` CSS becomes
`max(0.35, var(--wt-muted))`, 0.67 to 0.8 by theme), so a dim that must read as "not chosen" also needs `filter:
grayscale(1)`; the spec checks the filter, not the opacity. Measured in all nine themes (the spec's `contrastOf` from
`a11yThemes.cy.ts`): the primary Find, the active Cost and the pressed Rank 4.65 : 1 at the least (black, the theme's own
primary pair), the rows' muted meta 5.02 at the least; his "230 echoes" line over the list read 3.45 (dark) to 4.25
(black) at his `opacity-60`, and § 47 a floors it like plus muted text (5.02 at the least).

**Checked:** `echoAddPhone.cy.ts`, 412 and 360 px at 130 % text with a real finger (`plusFinger.ts`, which now takes how
long the finger is held). The picker: its body is the screen under its title and the first echo starts on it with the
filters open, the first 12 rows are under 125 / 160 px on average, the search and Filters one line, the unseen "Use
echo" covers its row and is in reach, a swipe scrolls the list with the search still at its top, a tap on a row picks
that echo; a remembered cost and set show. The sheet: Rank and Find a finger's size; a substat's menu inside the screen
with all 14 lines 40 px or more and the first two in reach; a tap and a 0.9 s press on the dim over Find close it
without opening the picker, Rank and the substat unchanged; a swipe scrolls the menu's list, a tap on Crit Rate sets it
and the next tap at once opens Substat 2. The tile (a test per size): selects inside their cards, Rank 40 px, the menu
at the foot of the screen, a tap on a dimmed Rank closes it with Rank unchanged, a tap on the dimmed header opens no
command sheet. With the guard switched off the sheet's test and both tile tests fail (the sheet closes; Rank 5★ → 2★);
the picker's tests fail on the old `phone.css`. `menuTapGuard.test.ts` covers the guard's arming and disarming. The
tile test waits for the character's active build: his echoes screen is keyed on it, and the app creates it about 2 s
after the load, a remount that closed the editor when the score showed first.

## The shared page pieces — `src/sim/ui/`, `src/sim/display/format.ts`, `terms.ts` (batch 21, 2026-12-06)

Twenty-one plus pages each drew their own column, title, intro, switch, button, notice, stat tile and empty state:
five title sizes, nine column widths, eight segmented controls, fourteen corner radii, eight compact-number helpers
with three behaviours, two ways to write a percentage and five names for "damage per rotation" (batch 21 audit,
`wto-wt/b21/audit/consistency.md` and `copy.md`). This is the one copy of each. A page that is touched adopts them
and deletes its own; nothing here changes a figure.

**Styles** (`ui/ui.css`, loaded on every page through `ui/styles.ts`, after `phone.css` and before `a11y.css`):

| Class | What it is |
|---|---|
| `.plus-page`, `--narrow`, `--wide` | the page column, centred: 88rem for a board of cards, 60rem for a page that is read, 112rem for a page whose one table or grid needs the room; the gutter is `--plus-gutter` (1.5rem, 1rem on a phone). Pages that share a switch share a width. No `max-w-*` or `px-*` utility beside it: the shared class wins |
| `.plus-head`, `.plus-h1` | the header's parts (use `PlusPageHeader.vue`). Below 1024 px the v3 header names the page, so `.plus-h1` is kept for a screen reader only; `plus-h1--keep` shows it |
| `.plus-seg`, `.plus-seg__item` | a segmented control's look (use `SegControl.vue`, or links for a switch between pages) |
| `.plus-btn` + `--primary` `--ghost` `--danger` `--icon` | buttons: quiet by default, one primary per view, a destructive one that says so. 44 px on a touch screen |
| `.plus-card`, `.plus-card--plain`, `.plus-section-title`, `.plus-section-sub` | a card and a section's heading |
| `.plus-num`, `.plus-muted`, `.plus-prose`, `.plus-link`, `.plus-stats`, `.plus-notices` | tabular digits, secondary text, a block of explanation held to 75 characters a line, a link in text, the tile grid, a stack of notices |

Tokens: `--plus-page-max`, `--plus-page-narrow`, `--plus-page-wide`, `--plus-gutter`, `--plus-r-control` (0.55rem), `--plus-r-card`
(0.9rem), `--plus-fs-title` / `-section` / `-body` / `-small` / `-micro` (0.72rem is the floor: nothing a reader
needs is set smaller), `--plus-tap` (44px, in px on purpose: a phone that draws text at 130 % would grow a rem).

**Components** (`src/sim/ui/`):

| Component | Use |
|---|---|
| `PlusPageHeader.vue` | `title`, `intro` (or the default slot when it needs a link), slots `icon` `badge` `nav` `actions` `below`. On a phone the intro is two lines and a "More" |
| `PageGroupTabs.vue` | the Account / My roster / Team rankings switch, in the header's `nav` slot: `current="account"` |
| `SegControl.vue` | `v-model`, `label`, `options: { value, label, count?, title?, disabled? }[]`, `block`. A radio group: one Tab stop, arrows move and choose |
| `InfoPop.vue` | an (i) that opens an explanation: `id`, `label`, `align`, slot `trigger` for a word instead of the (i). In the browser's top layer, a bottom sheet on a phone. It replaces a `title=` that was the only place a meaning lived |
| `Notice.vue` | `tone` (info ok warn error neutral), `title`, `summary`, `collapsible` (+ `v-model:open`), `actions-always`, `dismissible`. One line until the reader asks for more. No live-region role of its own |
| `StatTile.vue` | `label`, `value`, `unit`, `sub`, `to`, `tone`, slot `info`. Inside `.plus-stats` |
| `EmptyState.vue` | `title`, `text`, `account` (a new player's three first steps, one wording and one destination: add your echoes → `/inventory`, build your first character → `/`, restore your backup → `/backups#restore-file`), `ways`, `compact`, `level`, slot `actions` |

The four with a small mark (the "More", an (i), a notice's line and its ✕) take a 44 px tap through a `::after`
around the mark, so their own box measures 27 to 36 px: a probe that reads boxes lists them as small, and
`document.elementFromPoint` 21 px off their centre shows the truth.

**Numbers and words:** `display/format.ts` writes every figure (`fmtInt` 8,107,358 · `fmtCompact` 8.11M / 378K /
85.2K · `fmtPct` and `fmtSignedPct` from a fraction, `fmtPctPoints` and `fmtSignedPctPoints` from a value already in
percent: 5.6%, +5.6%, −5.6% with U+2212 and no space · `fmtSeconds` 25.3s · `fmtAgo`, `fmtDate`, `fmtDateTime`), and
"—" for a figure that is missing. `display/terms.ts` holds the wording of the figures and actions every page names
(`DMG_ROT` "damage per rotation", `DPS_LONG`, `OWN_ENGINE`, `RILEY_ENGINE`, `RESTORE_BACKUP` and where it leads,
`SCORE_AGAIN`).

**Saying something to a screen reader:** `a11y/announcer.ts` `announce(text, urgent?)`, through two live regions
that PlusShell puts on the page when the app mounts (a region must exist before its words arrive). A long compute
keeps `display/WorkStatus.vue`. **The calculator from outside:** `calculator/install.ts` `installCalculatorPlus()`
runs once per app mount, the one place a guard or a default for Ryan's calculator is installed.

**CSS for a screen that is not ours** goes in `ui/screens/<screen>.css` (`calculator`, `inventory`, `teams`,
`convene`, `settings`, `info`, `shell`, `dialogs`, `riley`), one file per screen so two pieces of work never join a
file, each selector starting at that screen's own root. `phone.css` keeps what it has. Each file is imported from
`ui/styles.ts`, not `@import`-ed from one stylesheet: the contrast build step rewrites a stylesheet as it loads, and
an `@import`-ed file would skip it.

**`/plus-ui`** (dev server only, `ui/UiGalleryView.vue`) shows every piece on one page, for a theme sweep, a phone
shot or a keyboard walk. It is not in the page registry and not in a production build.

Checked at the seam: 38 unit tests (`ui/ui.test.ts`, `display/format.test.ts`); the gallery's text at AA in all nine
themes (106 text nodes each, 0 under 4.5 : 1); no sideways scroll at 360 and 412 px with 130 % text; the info
button by keyboard in a real browser (Enter opens with the keyboard in the panel, Escape closes and gives it back,
a second one closes the first, scrolling closes it).

## My account after batch 21 (2026-12-06) — `account/AccountView.vue`, `AccountHero.vue`, `buffConflicts/`, `gearMap/`, `materials/`, `levels/`

The page David opens first on his phone had the best team 2,034 px down, under five notices (batch 21 audit, account-01).

- **Order.** The shared header (`PlusPageHeader`: the source chip as its badge, `PageGroupTabs current="account"` as its nav, Score again as its action, one sentence of intro; the method is in the foot line), then the hero, then one `.plus-notices` stack (`data-test-account-notices`): saved-teams sync, buff conflicts, backup status, What's new. The Today strip comes after the stack. The page is on `.plus-page`. An empty account shows `EmptyState account` (echoes → a character → restore a backup) and nothing else: no Today, no What's new.
- **Buff conflicts, compact** (`BuffConflictNotices compact`, /account only): each build is its headline line; the figures, "What each one does", the choice and the Keep only buttons wait in a `<details>` ("Review the figures and fix it", `data-test-buff-conflict-review`). "Hide until it changes" stores the sorted conflict ids (`buffConflicts/hidden.ts`, `wtplus:buffConflicts:hidden`, a preference that Delete keeps): a new pair, or one fixed, changes the signature and the notice is back. While hidden, one line says how many and offers Show. The drawer and /my-rankings keep the full notice.
- **Tiles.** Beside the best team (1024 px and up) the six tiles are stretched to the hero card's height: the label at the top, the figure and its bar in the middle, the line under it at the foot (auto margins on `.kpi__value` / `.kpi__sub`). The team tile is "Teams you can field" ("Fieldable" on a phone) with `teamsSubLine()`: "3 saved · 43 stock" (/my-rankings counts the saved ones as "Saved teams").
- **Hero tint** 12 % (was 26 %: the links and chips read 3.97 : 1 on dark).
- **Gear map marks** are `++ + = − −−` (were E G A B P, which contradicted the build-score grade letters on the same page); a cell with no roll is `?`, not a dash, which would read as Below average.
- **Levels not saved.** When nothing is saved below the top, Cost to max and What each level is worth open on From level 1 and now say so (`levelOneNote()` in `materials/costToMax.ts`), with Open in the calculator.
## Contrast, names and focus, batch 21 — `src/sim/a11y/` (`modalSheet.ts`, `ryanNames.ts`, `a11y.css`; 2026-12-06)

**A modal sheet** (`modalSheet.ts`). `useModalSheet(panel, open, close, opts?)` makes a sheet or panel modal for the
keyboard and screen readers while `open` is true and the panel is mounted: focus moves in (`initialFocus`, else
`[autofocus]` / `[data-autofocus]`, else the first control, else the panel), the rest of the page goes `inert` (the
smallest set of elements under `<body>` holding no part of the panel, so a panel teleported to `<body>` works; an element
already inert is never touched; the announcer's live regions never go inert), Tab wraps, Escape from anywhere closes, and
on close focus goes back to the opener (or `fallbackFocus`) if focus was left nowhere, in the panel or in something now
inert. What opens on top is left alone: a popover inside the panel (an InfoPop) takes its own Escape, and a `<dialog>`
or popover that opens after the sheet, outside it, is lifted out of the inert page, gets focus, and keeps its keys. Open
sheets are a stack: only the top one is live. `openModalSheet(panel, close)` → `{ release() }` is the same without Vue.

**Names for Ryan's unnamed controls** (`ryanNames.ts`, from `markMain`, Ryan's pages only). Attributes only (aria-label,
aria-pressed, alt, tabindex), never where his markup names the control, marked `data-wt-named`, refreshed by one pass at
most every 250 ms after a DOM change or a click; the observer is off on plus pages. Covers the Forte sliders and icon
buttons (the row's skill), Resonance Chain toggles (the node), other toggles and sliders in `.calculations__screens`
(their heading, "stacks"), the inventory's sonata set filters (Ryan's `echoSetLabelMap`) and the picker's element and
weapon filters (from the icon: his element buttons carry the literal class `element`), each with `aria-pressed` from
`btn-active`, Updates' search box, `alt=""` on an image that is not the only name its control could have, and the
calculator's invisible drawer checkbox out of the Tab order. A page of his with no h1 of its own (`/`, `/inventory`,
`/settings`; the guide dialogs' closed h1s do not count) gets a visually hidden one with `pageTitleOf(path)`, removed on
the next route or as soon as his page shows an h1.

**a11y.css, batch 21.** The keywords (`.Highlight`, `.param`) take `--wt-text-wa` everywhere, and in the light themes
Ryan's `opacity-70` / `-90` description boxes are dimmed by text colour so the amber is not dimmed with them (calc-01).
The calculator's screens and command bar get the plus scope's text floors, for text elements only (calc-02; this block
sits **before** calc-01's: equal specificity, and the light themes' `opacity: 1` must win). The rail's inactive items
never go under `--wt-muted` (a11y-08), nor do the section tabs' and the phone bottom bar's (found in the coverage sweep), and
a `.link-primary` on Ryan's pages takes `--wt-text-p` in the light themes only. A dimmed line holding a status-coloured word is dimmed by colour, as one with a
link was (a11y-06). Plus scope: an off toggle's track takes `--wt-edge` (a11y-15), an outlined error button's text
`--wt-text-er` (a11y-07). `riley` pages (`/rankings`, `/tier-list`, `/roster-value`) host their own `<main>`
(`hostsOwnMain`), so the page box drops `role=main` there (a11y-12). Each rule's match counts per route and the
nine-theme sweep are in batch 21's lane report (`reports/a11y.md`).
## The chrome, batch 21 (2026-12-06) — `shell/overlayBack.ts`, `shell/toastAnnouncer.ts`, `shell/routeFocus.ts`, `shell/WelcomeCard.vue`

- **Back closes the chrome's overlays** (`overlayBack.ts`, guards installed in `PlusShell.vue`). The command palette, the
  Tools+ menu (any variant) and Ryan's focus-driven dropdowns in the bar, rail and phone header each take one Back to
  close, through `installSheetBackGuard`; a route change by any other way closes the palette and the menu (not on the
  visit's first page: Ctrl+K pressed while that page's code loads stays open). The menu and the dropdowns are DOM state,
  so the first page of a visit gets no history pad for them: there Back still leaves the site. A `<details
  class="dropdown">` counts only with `open`, never by focus. Spec: `cypress/e2e/shellOverlayBack.cy.ts`.
- **Toasts are read out** (`toastAnnouncer.ts`): each new toast's words go through `a11y/announcer.ts`, an error
  urgently; toasts that arrive together are one line. Ryan's toast files are untouched. Spec: `shellToastAnnounce.cy.ts`.
- **A move to another page focuses its heading and says its name** (`routeFocus.ts`): the first visible `h1` in the
  content box gets `tabindex=-1` and focus without a scroll; the name comes from `pageTitleOf`, else the heading. Left
  alone: the first page, a query or hash change, a stopped move, a page that placed focus itself while loading
  (/rankings' search), focus in the Ask panel or a dialog. Waits up to 2.5 s for a lazy page. Spec: `shellRouteFocus.cy.ts`.
- **The welcome card lists `ACCOUNT_WAYS`** (`ui/EmptyState.vue`): the same three steps, words and places as every
  empty page, each a 44 px row; `data-test-welcome-start` is the first step, `-restore` the backup step.
- The palette's backdrop button is out of the Tab cycle (`tabindex=-1 aria-hidden`); the Tools+ menu's search and What's
  new rows have a keyboard outline apart from the hover tint.
- Not done (batch 21's list): the Ask panel as a real modal on a phone (`useModalSheet`), the page-load progress bar,
  the bottom bar's Tools+ entry, phone toasts, Escape on Ryan's dropdowns, the palette's Recent group, tab titles, the
  welcome card's dock at 768–1023, the 404 page's header.
## The echo inventory, refined (batch 21, 2026-12-06) — `ui/screens/inventory.css`, `inventoryQuality/useInventoryQueryState.ts`, `inventoryQuality/dropBlankNewEcho.ts`

Ryan's `/inventory` from outside, and the calculator's "Browse inventory" dialog where it lists the same cards.

| What | Where | Why |
|---|---|---|
| Substat colours keyed on the site theme (`[data-theme]`), not the phone's OS dark setting: 400 shades (purple and blue 300) on the six dark themes, 700 / 800 on light, pastel and nord | `inventory.css` | Ryan's `text-*-600 dark:text-*-400` follows `prefers-color-scheme` (tailwind has no `darkMode` set): purple read 2.3 to 3.4 : 1 on every dark theme with a light phone |
| Light themes: 5-star name amber 800 (was 1.44 : 1), Delete in `--wt-text-er`, Ryan's CV / rating badges with the readable text colour on their fixed backgrounds, the chip's "great" roll in `--wt-text-p` | `inventory.css`, `inventoryQuality.css` | inventory-03 |
| Phone path first: under 640 px Import echoes takes Scan's colour and comes first, Scan is an outline; Scan / Clear in the batch wait for a picked file; the Discord-bot importer gets a heading and folds on a phone | `inventory.css`, `echoScan/PhoneEchoBatchParser.vue` | inventory-01, -15. AppModal teleports to `<body>`: the dialog rules key on `[data-test-phone-echo-batch]` |
| Search, filters and page in the address bar (`q set cost main sub only cv rv page`); a link naming a set, stat or range the inventory does not have opens the plain inventory | `useInventoryQueryState.ts`, one marked call line in Ryan's `InventoryEchoesBrowser.vue` | inventory-02. The page is set after Ryan's "filters changed → page 1" watcher has run, and once the echoes are in |
| Add echo, then close with nothing chosen: the blank echo is removed. Only an echo this page added (`saveEcho` with a new id, blank), only when the v3 panel (`[data-test-echo-edit-panel]`) leaves, only when every field is still blank (`isBlankEcho`: any unknown field holding anything counts as chosen) | `dropBlankNewEcho.ts`, installed by `InventoryQualityBar.vue` | inventory-07. The classic editor has no such panel: never fires there |
| Sort by crit value, newest, sonata set, cost (no verdicts needed: `VERDICT_SORTS` names the two that do) | `inventoryQuality.ts` `sortByEcho` | inventory-09 |
| The pager drops First / Last where its row has under 30rem (container query), one row in the dialog and at 160 % text | `inventory.css` | responsive-03 |
| Three or more card columns from 1536 px (`minmax(28rem, 1fr)`) | `inventory.css` | responsive-08 |
| 44 px row actions and select box on a phone; at 360 px the four actions wrap under the heart | `inventory.css` | a11y-10 |

Tests: `useInventoryQueryState.test.ts`, `dropBlankNewEcho.test.ts`, `inventoryQuality.test.ts` (`sortByEcho`); Cypress `inventoryQueryState.cy.ts`, `inventoryAddEchoClose.cy.ts`, `inventoryPager.cy.ts`, two tests in `appModalPhone.cy.ts`, one in `inventoryQuality.cy.ts`.
## Batch 21, lane gear: /weapons and /today

- **/weapons** keeps a skeleton per set-up character from the first paint (`pending` in `useWeaponValueData.ts` counts
  them while the state is still `idle` with no result, and while scoring has no total yet), and the two top tiles hold
  the shape of the figure they wait for. Before, the list sat empty for about a second and then pushed the help block off
  a phone screen (layout shift 0.37). The chip says "Scoring" from that first paint, and an account with nothing to
  score shows no "Saved" chip. What still moves: the rows re-sort when scoring finishes (a data change, about 0.05).
- **/weapons** on a phone: a "No team figure — …" note gives its row the height it needs; the "R5" tick label has its
  own `base-100` ground over the bar; the filter counts are not dimmed a second time (AA on all nine themes). The
  Options sheet is modal through `useModalSheet` (focus in, page inert, Escape, focus back to Options).
- **/today**: "Ending soon" also lists an endgame cycle (the Tower of Adversity, Whimpering Wastes) whose rewards reset
  within 3 days, from the Endgame card's own windows (`cyclesEndingSoon` in `durations.ts`); its empty line says "No
  event ends …". On a phone the caps checklist comes right after the clock. The Today strip on /account goes two by two
  below 420 px.
## The endgame pages refined — `/matrix`, `/endgame`, `/energy` (batch 21, lane `endgame`, 2026-12-06)

The three pages adopt the shared page pieces and take the audit's endgame findings (`wto-wt/b21/audit/matrix-endgame.md`):

- **One column, one header.** `/matrix` and `/energy` sit on `.plus-page`, `/endgame` on `.plus-page--wide` (the
  old 1536 px widening rule is gone; the floor grid's four-a-row rules stay). Each opens with `PlusPageHeader`: a
  two-sentence intro, two lines and a "More" on a phone. The Tower is titled "Tower of Adversity", the Hazard Zone clear
  check named in its intro, the season card in the header's actions (the full row on a phone). On a phone the Tower
  keeps its old 0.75rem gutter (`--plus-gutter` set on `.toa.plus-page`): with the shared 1rem the plan's stage note cut
  the kill time beside the stars at 360 px (`critLuck.cy.ts`). The Matrix rules fold under "How this plan is worked
  out" at the foot; "Planned …" stays visible under it.
- **Leaving stops a solve, and the cards say so.** The Matrix and Tower checks still live with the page
  (`useMatrix` / `useToa` abort on unmount); the progress cards now say "Stay on this page until it ends: leaving it
  stops …" instead of promising a background run. A runner that outlives the page (useEnergyNeeds's detached scope) is
  the follow-up (matrix-endgame-01).
- **Matrix cards.** The Matrix Buff pill grows with its names (no line hangs out of it on a phone); the Rotation and
  Team rankings links come from `teamLinks.ts` (`rotationLinkOf`, `rankingsLinkOf`).
- **Energy cards.** One meter scale per card (`meterTop` in `energyFormat.ts`, printed once: "Each bar runs from 100%
  to N% Energy Regen"); "Re-gear <name> for this team" under a short or tight member (Build my team, `only=`); the
  team-tools strip in the foot (`TeamPlusLinks links-only`, Energy left out); no internal "team t435" under the name
  (kept in the title's hover); the sheet leaves out its link to `/energy` when opened there.
- **Contrast.** "your team" is a primary badge in a line dimmed by colour, not opacity; the Tower's "Checked …", the
  high-resistance chips, the Energy floor table's headers, a chip's has / needs and the DPS tag are a step darker.
  Nine themes at 1440 px: under AA only the shell's nav rail is left on both pages (dark and nord).

Checked: `matrixPlan`, `toa`, `toaPhoneProgress`, `critLuck`, `energyCheck`, `energyPlayTeams` and the ToA test of
`phoneLayout` green; the unit tests of the four folders and `teamLinks` (259, one local-only skip).
## First paint and first load (batch 21, 2026-12-06) — `src/sim/perf/` (`appShell.ts`, `fonts.ts`, `budget.mjs`, `NearScreen.vue`, `lazyPanel.ts`), `persist/hash.ts`

Until the entry scripts had arrived and run, every address was an empty `<div id="wt-app">`: a phone on a slow
connection looked at a blank white page for 4 to 6 seconds, a dark theme included. What changed:

- **The app shell** (`perf/appShell.ts`, run on index.html by `linkPreview/vitePlugin.ts`'s `transformIndexHtml`). A
  script right after `<meta charset>` reads the saved theme (`localStorage.settings` → `config.theme`, what Ryan's
  ThemeOptions writes) and puts `data-theme` / `data-theme-style` on `<html>` before anything is drawn: the saved
  theme, else the system's dark or light; storage that refuses to be read falls back to the system silently. Inside
  `#wt-app` a skeleton of the v3 chrome (header 3.5rem and bottom bar below 1024 px, rail 4rem from 1024 px, a few
  grey lines) coloured only with DaisyUI's variables: the built stylesheet is a render-blocking `<link>`, so the first
  frame has every theme's tokens. Vue's `mount()` empties the div. The classic UI (`config.useClassicUi`) shows the
  page background only. Under `vite dev` the stylesheet comes with the scripts, so the skeleton is invisible there.
  The sizes are pinned against `NavPhoneHeader` / `NavRail` / `NavBottomBar` / `Nav.vue` by `appShell.test.ts`: a
  change to the real chrome fails it.
- **Figtree from this site only** (`perf/fonts.ts`): the Google Fonts preconnects, preload and stylesheet are taken out
  of index.html; `/fonts/figtree-variable.woff2` (byte for byte Google's latin upright, already declared in
  `style.css`) is preloaded; the italic and the latin-ext faces Google brought are self-hosted in `public/fonts`
  (Google's Figtree v9 files, SIL OFL) and declared with their unicode-range, so they load only when used.
- **The calculator's two plus panels load near the screen** (`perf/NearScreen.vue`, `perf/lazyPanel.ts`):
  `RealTeamBuffsCard.vue` (the name Ryan's components import) is now a wrapper; the panel is `RealTeamBuffsPanel.vue`,
  its own chunk, with the team resolver and build history behind it. `EchoLabEngineHook.vue` waits the same way. A
  panel whose chunk cannot be fetched says "This panel could not load. Reload the page to try again." The real-buffs
  panel only reads until a tap, so mounting it later moves no figure.
- **`persist/hash.ts`**: `stableStringify` and `cyrb53`, moved from `myRankings/rankingCache.ts` byte for byte (it
  re-exports them; `hash.test.ts` pins hashes taken before the move).
- **The first-load budget** (`node src/sim/perf/budget.mjs dist [--max 470] [--json]`): the gzip size of the entry
  and every modulepreload in the built index.html, biggest first; exit 1 above the budget.

Measured on production builds (phone, 4× CPU, 150 ms / 1.6 Mbps, machine heavily loaded, so read the ratios): the
batch's base 588 KB gzip of first-load JS and a white page until the app mounts; after, 552 KB, and the frame in the
saved theme on the first paint. With `HomeView` loaded lazily in `main.ts` (perf-03, a line of Ryan's, not done here)
the first load of every page but the calculator drops to 195 KB. Until that lands the budget fails at 470 KB.
## One team's tools, carried between its pages — `src/sim/teamLinks/`, `/rotation`, `/build-team` (batch 21, 2026-12-06)

**The link set.** `teamLinks.ts` `teamPlusLinks(chars, { savedTeamId?, only?, omit?, rotationTarget?, buffsFor? })`
is the one list of what a team can open, in one order: Cue card and Fight timeline (`/rotation`, the composition at
the account, or the exact row a page names with `rotationTarget`), Energy check (`/energy?team=<id>` when the team is
saved, else the whole check), Build my team (`/build-team?team=<id>` or `?members=A,B,C`; with `only=` the button
reads "Re-gear <name>"), Team buffs (`/buffs?for=<first member>`) and ToA check. `omit` leaves out the page the list
sits on. `rotationLinkOf` / `rankingsLinkOf` are /matrix's two ways onto a row of Riley's table, the logic its card
built inline. An id read from elsewhere is used only while it still names the same three (`savedTeamIdFor`), and a
page that names a team by its members finds its saved team only when exactly one saved team is those three
(`savedTeamOf`).

**The view.** `TeamPlusLinks.vue` has two forms. In Ryan's Teams editor (his one line, unchanged) it is the panel it
was: wuwa_calc's DPS at the account, then the links; the open team's id comes from his sessionStorage key, so Energy
and Build open on that team. With `links-only` it is a strip of `.plus-btn` links under a "Team tools" label, 44 px on
a phone, nothing measured: /rotation shows it under the team (its two tabs left out), Build my team's review under
the result (Build left out). Other lanes mount it the same way.

**/rotation and /build-team** take `.plus-page` and `PlusPageHeader`. /rotation's run keeps the team's names as its
title on every width, "‹ All rotations" before it (a chevron on a phone) and Cue card / Fight timeline as one
`SegControl`. /build-team's intro is one per mode; the One team / Whole account switch stays two links (it changes the
address).

**Words that were wrong.** Build my team's review says when the ticked builds wear today's echoes ("Same echoes.
Xuanling's saved build had Song of Feathered Trace 5pc switched off; switching it on adds 3.0 %") and its Save button
says what it does ("Switch the set bonus on"); new echoes beside a buff switched on say which part is the buff
(`buildTeamView.ts` `teamChangeNote`). Every DPS on the two pages names its engine: the timeline's damage strip
measures "the shown range … in wuwa_calc", Build my team's rotation figure is this app's calculator. An empty account
reads "No saved teams yet" on /rotation and "Import your echoes first" (`EmptyState account`) on /build-team in both
modes. Every figure on /rotation goes through `fmtCompact`. Whole account's team weights read in words with the factor after
them ("Top priority (×1)" … "Lowest (×0.2)").

**Colour.** A member's kit colour as text is mixed 35 % into the theme's text colour on dark themes and 52 % into
black on light ones; a checkpoint badge writes its words in the text colour with its kind on the border and diamond
(`rotation.css`, held by `rotationContrast.test.ts`). The timeline's ruler and damage labels are no longer dimmed
below AA. Checked with `a11y.mjs --contrast` on all nine themes, cue card and timeline, phone and desktop. Play
along's section dots are 28 px buttons around the 12 px dot.

Checked: `teamLinks.test.ts` (11), `rotationContrast.test.ts` (2), `buildTeamView.test.ts` (+2);
`cypress/e2e/teamTools.cy.ts` (the strip on a 412 px phone at 130 % carrying the team to Build my team, the dots'
targets, the range wording, the empty account), with `fightPages`, `rotation`, `buildTeam`, `buildAccount` and
`accountOwnUpgrades` green.
## Echo Lab refinements (batch 21, lane `echolab`, 2026-12-06)

- **A worn echo still being tuned is judged where it sits.** `bestOwner.ts` step 4 asks `echoPotential` for the
  wearer's own slot first (a built character whose slot really points at it, `wearsNow`), the way the Tuner plan's
  `inPlaceSpread` tunes it; only an echo nobody wears (or whose wearer's slot fails the swap rules) is judged in its
  most promising owner's slot. Before, `slotChecks` never offered the slot an echo already sits in, so a worn 4/5
  echo was judged against another owner's echo (Tune said Gamble −1.4 % where the Tuner plan said #1, +0.49 %) or,
  when nobody else could slot it, got no potential at all and sat under "Feed: no built character can slot".
  `echoPotential` accepts the wearer's slot (in place: no swap rule, the Tuner plan's seed `echoId|slot|in-place`).
  In place a new line can only add, so a positive expected gain reads Tune whatever its chance. The Tune card reads
  "Worn by <name> · slot n". `useEchoLab` cache version 5.
- **"Best where it is".** A row with no better owner that someone wears reads "Best where it is" with the wearer,
  not "No slot"; the detail says "Worn by <name> (main echo). No other built character can slot it."
  (`echoLabView.ts` `wearerOf`, `noOwnerText`, `slotSentence`).
- **Transducers on a phone** (below 640 px): the filters and switches fold into "Filters · n on" (`filterCount`, the
  budget is not counted), the "Which team do you play them in?" list folds to one line with its count
  (`EchoLabTransducersNeeds` `folded`), and a row of jump links (Best use · Plan · Ranking · Spare echoes · Your
  re-rolls) replaces the header's long pointer sentence. Both folds start open on a wider screen.
- **The tab strip on a phone** is one row that scrolls sideways; the open tab carries `aria-current="true"` and is
  scrolled into the strip on a change. No `role="tab"` (Riley's page code moves focus along every `[role=tab]` once
  `/rankings` has loaded). The KPI tiles show on the Verdicts tab only on a phone, as Keep / Spare / Feed with the
  other three counts as one line.
- **The page header** is `PlusPageHeader` on a `.plus-page` column; the icon and the Tools+ badge go with the H1
  below 1024 px.
- **Re-gear for this team.** An Energy Regen row in What to invest in next (and in the drawer) has "Re-gear <name> for this team" beside Open Energy check: `buildTeamLinkOf(team, { savedTeamId, only })` from `teamLinks/` (S5), so Build my team opens on that team with that member alone. `OwnRow.alsoLink` carries it.
## Briefs, What's new and sharing on the shared page pieces (batch 21, lane "more", 2026-12-06)

`/whats-new`, `/kit`, `/kit/<name>` and `/share` adopt "The shared page pieces": `PlusPageHeader` (the title once on a
phone, the intro two lines and a More), `.plus-page--narrow` for the three that are read, `.plus-page` for `/share`
(at 60rem its build and team menus cut their own labels: "Default build (ac…"). What's new's two parts are the shared
switch's look on links (`.plus-seg`, a switch between addresses). A brief keeps its portrait header; its H1 is the
resonator's name, which the phone header does not say.

**What's new folds** (`whatsNew.ts` `foldByMonth`, `filterEntries`, `readTag`; `WhatsNewDay.vue` draws one day). The
newest two release days stay open, and so does any day holding an entry new on this visit; every older day folds under
its month (`<details>`, "November 2026 · 61 things"). Nothing is pinned: the days come from `entries.ts`, so a day added
later is simply the newest. A search (every word in the title, the text or where it is) and a kind (`SegControl`, the
tags `entries.ts` uses, with counts) show every match open; both live in the address (`?q=`, `?tag=`, replaced, not
pushed) so Back, a reload and a shared link keep them. A phone page went from 38,229 px to about 3,000. Every entry
stays in the DOM (inside the folds), so the Open links test still reaches all of them.

**A brief's top** (`KitBriefView.vue`, `kits.css`). Whose figures these are is one line that opens (`[data-test-kit-basis]`
is now the `<details>`; the table hint, the standard builds and why engines differ sit inside), so "On your account"
starts on a phone's first screen. The section list is one row that slides sideways inside itself and sticks under the
phone header (`top: var(--nav-h)`); the section on screen is marked `aria-current="location"`, read once a frame while
the page scrolls (the last section whose top is in the upper quarter under the list), and the marked chip is scrolled
into the row. From 1280 px the list is a column on the left of the brief (`height: 0` in the page's grid, so nothing
else moves; the column widens the page by 12rem and the text keeps 60rem). A jump lands a section below the list
(`scroll-margin-top`).

Checked: `whatsNew.test.ts` (fold, filter, tag), `whatsNewFold.cy.ts` (fold, search, kind, address, reload, nothing
found), `kit.cy.ts` (a phone: the account's part on the first screen, one sticky row, the mark follows; a wide screen:
the column beside the text, in sight after a jump), `whatsNew.cy.ts`, `share.cy.ts`, `desktopLayout.cy.ts`, a real
finger swipe down a brief (`tools/touch.mjs`: the document scrolls, nothing traps).
## Ryan's other pages from outside, and Backups (batch 21, lane ryanrest, 2026-12-06) — `ui/screens/convene.css`, `teams.css`, `backup/`, `presets/starredPresets.ts`, `teamsScreen/teamLink.ts`

- **Convene's odds tab at AA** (ryan-rest-02): Ryan's empty-budget warning was `text-warning` on base-200, 1.28 : 1 on nord; the chart placeholder and helper lines dimmed to 0.5–0.7. `convene.css` mixes the warning hue 45 % toward base-content and lifts `.opacity-50/60/70` inside `.page-convene` to `max(0.7, var(--wt-muted))`. Gate: `conveneTracker.cy.ts` "reads the odds tab's warning…" on light, dark, nord, pastel.
- **A backup counts every character** (account-03): `BackupCounts.total` (every character record) beside `characters` (set up = a weapon, what `isEmptyAccount` still reads). `countsText` says "39 characters (24 set up)"; a backup stored before `total` existed says "24 characters set up". The restore confirm and the backup toast read the same text.
- **/backups on the shared pieces**: `.plus-page--narrow`, `PlusPageHeader` (on a phone the header already names the page), `plus-btn` with Delete as `--danger` (was 3.08 : 1 on light), `whenText` en-US ("Today 2:09 AM", the dates through `fmtDate`'s form) and `ageText` = `fmtAgo`. `id="restore-file"` stays: every empty page links to it. `BackupStatus.vue` (lane account's) still draws DaisyUI buttons.
- **Old saved team names** (ryan-rest-03): `migrateStarredPresets` (main.ts, every load) also renames saved teams still under the exact old generated form ("wuwa_calc Aemeath S6R5 DPS · S1R1/S6R1 team · Mornye + Lynae") to the new one ("Aemeath · Mornye + Lynae · S6R5 DPS · S1R1/S6R1 team (wuwa_calc)"). A name with a bracket, or any other name the player typed, is left. Idempotent; a second tab that writes the old name back is renamed on its next load. Both forms are generated names to Sync my teams.
- **An open team is `/teams?team=<id>`** (ryan-rest-01, -05): `teamsScreen/teamLink.ts` `useTeamLink(selectedTeamId)`, one marked call line in Ryan's `TeamRotations.vue` (plus its import). Opening a team pushes the query, so a phone's Back closes it; "Back to Teams" goes back through that entry; a reload or a link opens the team; a `?team=` naming no saved team opens the list and drops the query. Leaving /teams keeps Ryan's sessionStorage memory (Configure Character and back). A team closed while it is still exactly what "+ New Team" made (default "Team N" / "New Team" name, no character, no action, no star) is deleted on close. Gates: `teamLink.test.ts`, `cypress/e2e/teamsLink.cy.ts`.
- **A team's page names its stats at every width** (ryan-rest-07): `teams.css` writes HP / DEF / ATK / Crit Rate / Crit DMG / Energy Regen over each member's number, as phone.css did under 768 px only. Gate: `teamsLink.cy.ts` "a team's page on a desktop".
- **Convene's four views on `SegControl`** (ryan-rest-09): one set of names at every width, "Odds · My pulls · Banners · Advisor", a radio group with the arrow keys; the hook is `[data-test-convene-tabs] [data-test-seg-option=<tab>]` (was `[data-test-convene-tab]`). The "import it under My pulls" hint at /80.
## /my-rankings on the shared page pieces (batch 21, 2026-12-06) — `src/sim/myRankings/`

- **The page** is `.plus-page` (88rem, the same column as /account, so the Account · My roster · Team rankings switch
  does not move between them) with `PlusPageHeader`: `PageGroupTabs current="my-rankings"` in `nav`, the scoring
  explanation (`MyRankingsInfo.vue`, now an `InfoPop` with id `my-rankings-info`) and the toolbar in `actions`, a
  one-sentence intro. The old `.mr-head` / `.mr-pages` copies and phone.css § 24's `.mr-head__title` rules are gone.
  The intro keeps its own line on a wide screen with a short `actions` slot (`.mr-head :deep(.plus-head__sub)`; the
  same fix belongs in ui.css).
- **Phone labels**: the teams tile names saved teams (it counts only yours; /account's counts stock teams too), the
  upgrade gain carries "own damage" under it. The ER chip stays on the badges' line (S6 R5 ER), icon only: with its
  verdict word it is ~115 px on a ~50 px line at 412 px and 130 % text; the words are its accessible name and its sheet.
- **While it scores**: one placeholder row per character still to score (no cap of eight), keyed past the scored
  rows so a landing row takes the first one's place, at a scored row's phone height (9.2rem); the status tile's line
  and the energy line keep their height. CLS at 412 / 130 % / 4× CPU went 0.32 → 0.14; what is left is the ER chips
  arriving after the ranking (each row 14 px taller) and rows re-sorting as they land.
- **Options sheet** (`MyRankingsToolbar.vue`) uses `useModalSheet`: focus in, kept, back to its opener on Escape. On a
  phone "sorted by damage ↓" is a button that opens it (`defineExpose({ openOptions })`): the sorting column headers
  are hidden there.
- **The maxed mark** is `var(--wt-gold)` with the word "Maxed" beside it (#d9a63a read 2.2:1 on white).
- **Build history**: the delete button is 44 × 44 on a phone (`html[data-wt-plus] .bh .bh-ver__delete…`, to beat
  phone.css's 40 px rule and DaisyUI's `btn-xs btn-square`).
- **Empty account**: `MyRankingsEmpty.vue` is a thin wrapper around `<EmptyState account>` (keeps
  `data-test-my-rankings-empty`; the steps are `[data-test-empty-way]`), so /account and /weapons show the same three
  first steps (Add your echoes, Build your first character, Restore your backup → /backups#restore-file).
## The calculator from outside, batch 21 (2026-12-06) — `ui/screens/calculator.css`, `calculator/*.ts`, `cypress/e2e/calculatorPlus.cy.ts`

Ryan's calculator (`/`) got eight refinements from the 2026-12-06 audit, none inside his files except one marked line.
Everything visual is in `ui/screens/calculator.css` (each rule says what was wrong, at which size, the audit id and
its match count); every behaviour is its own module in `calculator/`, installed from `installCalculatorPlus()`.

- **Two characters per row** in the v3 character picker below 640 px (calc-03; was one card per screen). The status
  and Build Score may take a second line in the narrower card. Keyed on `[data-test-character-browse-select]`.
- **First-run defaults** (`calculator/firstRunDefaults.ts`, calc-08 / calc-09): on the press that opens one of the
  calculator's pickers, a phone (< 768 px) writes `filterPanelsOpen[key] = false` for each picker panel the player
  never toggled, and Browse on an echo slot writes `characterFilters[active].echoBrowser = { …empty, sortBy: "impact" }`
  when that character has no saved echo-picker filters. A saved choice always wins. Impact sort scores every echo in
  the list (about 0.7 s for 258 echoes on a desktop; "Estimating damage impact…" shows meanwhile).
- **Asking before deleting a customised rotation action** (`calculator/actionDeleteGuard.ts`, calc-07): a
  capture-phase click guard on `[data-test-rotation-action-remove]`; when the card shows stat-bonus chips, buff chips
  or the sync badge in its warning state ("Customized"), the app's own confirm dialog asks, and on Delete the same
  button is pressed again and let through. A plain action deletes in one press as before. **No Undo toast:**
  `CalculatorRotation` copies its actions into local state once, on mount (keyed by the rotation id), and saves
  that copy on every later edit; a restore through the store would be overwritten by the next edit, and the
  editor's state is not reachable from outside in a production build.
- **One caption over each list of damage-change badges** (calc-04): echo picker, the Weapon tab's recommended list,
  echo presets: "Red and green badges: how the damage at the top of the page changes if you equip it" (a `::before`
  on the list, shown only while a badge is there). **Never put a `:has()` inside a `:has()`**: the selector is
  invalid and the browser drops the whole rule, silently (`ui/screens/calculatorCss.test.ts` guards it).
- **The phone header's target trigger** ("change target and damage type", 13 px tall) presses at about 37 px through
  a transparent `::before`, short of the stats button beside it (calc-06).
- **Optimizer:** the Top 5 rows name the target once, on row 1 (`visibility: hidden` on rows 2-5 keeps the numbers in
  one column); the figures get thousands separators, one line in Ryan's `optimizerTargetDisplay.ts` marked
  `// Wuthering Tools+` (calc-05). A screen reader hears "Optimizer finished: N loadouts checked"
  (`calculator/optimizerAnnounce.ts`, a11y-03: a MutationObserver that starts on a Run press, ends at the results
  view that follows a running view, and gives up after ten minutes).
- "stat bonuses" after each rotation action's counter at every width (calc-10; phone.css § 22 keeps its phone rule,
  which also serves the Teams editor); substat names (phone) and weapon names (every width) take two lines instead of
  being cut mid-word (calc-11, calc-14); Forte Max All and the stat-bonus chips are 40 px tall on a phone (a11y-10).

Tests: `calculator/*.test.ts`, `ui/screens/calculatorCss.test.ts`, `cypress/e2e/calculatorPlus.cy.ts` (the picker's
two columns at 412 and 360, the echo picker's first-run state and a saved choice winning, the trigger's press
area). The calculator mounts its workspace twice after a visit: the spec's `pressUntilOpen` presses again whenever a
picker opened in the thrown-away instance and vanished.
## Riley's pages, refined (batch 21, 2026-12-06) — `rankings/controller.ts`, `skittle-theme.css`, `RankingsCards.vue`, `RankingsAccountBar.vue`, `pages/RankingsView.vue`

The batch 21 audit's rankings rows, on Riley's DOM from the outside (never his files):

- **Theme:** his root takes `color-scheme` from DaisyUI's theme on `<html>` (`inherit`) and ticks in the primary, so a light theme no longer draws unticked boxes as dark squares. The share of the top team (phone chip, desktop Compare column), the rotation log's member names, the donut's figures and his table headings are in the page's ink (`--ink` / `--ink-2`); the heat, the member colour and the slice colour stay as backgrounds and bars. `cypress/e2e/rankingsThemes.cy.ts` sweeps all nine themes by switching `data-theme` in place.
- **Keyboard:** `keyboardPass` (one of the post-render passes) makes the slot, ranking and share headings, each row's view rotation, share and pin buttons and links with names; `onTableKey` turns Enter and Space into his own click. No `role="tab"` (radioTabs.ts). `donutPass` names his donut and points to the member strip for who is who: his slices carry no member names in the DOM.
- **Phone:** Riley's controls get 44 px rows and 24 px boxes under 640 px (his tabs keep his text size: at 130 % four no longer fit a row that does not scroll); the list head keeps the count whole and the unit line says what the % chip is; a phone on its side (`max-height: 520px`) scrolls the page and gives his table one screen.
- **The page group switch** (`PageGroupTabs`) heads the account bar on a desktop and a tablet; a phone keeps its one-row bar.
