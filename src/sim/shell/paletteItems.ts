// Wuthering Tools+ — the command palette's items and ranking. Pure (no Vue, no stores): CommandPalette.vue
// feeds it the roster, the saved teams and the router's known paths, and runs whatever the chosen item names.
import { normalize } from "../../utils/actionTextMatch";
import { answersTo } from "./plainQuestions";
import { PLUS_PAGES } from "./plusPages";
import type { PaletteContext } from "./paletteCommands";

export type PaletteGroup = "ask" | "recent" | "context" | "page" | "action" | "theme" | "command" | "character" | "team";

export type PaletteRun =
  | { kind: "route"; path: string }
  | { kind: "character"; key: string }
  | { kind: "team"; id: string }
  | { kind: "action"; action: PaletteAction }
  | { kind: "ask"; question: string }
  | { kind: "share"; source: { kind: "build"; charId: string } | { kind: "team"; teamId: string } }
  | { kind: "anatomy"; characterId: string }
  | { kind: "theme"; theme: string };

export type PaletteAction = "toggle-theme" | "toggle-ui" | "ai-settings" | "ai-open" | "ai-new-chat" | "toggle-team-buffs";

export interface PaletteItem {
  key: string;
  group: PaletteGroup;
  title: string;
  subtitle?: string;
  /** extra words matched (not shown) */
  keywords?: string[];
  /** 24×24 stroke path for the row icon */
  icon?: string;
  /** an image (character portrait) instead of an icon */
  image?: string;
  /** a short badge on the right ("S6", "Set up", "Ctrl J") */
  badge?: string;
  /** listed only once something is typed (a command per character / team, or a page's tab or section, would flood the empty list) */
  queryOnly?: boolean;
  /** tie-break between equal scores, lower first (a character's own commands before its teams') */
  order?: number;
  /** taken off the title's score alone: a calculator section's short exact title must not beat the page a bare word
   *  means, and a keyword ("buffs") still counts in full */
  handicap?: number;
  run: PaletteRun;
}

export const GROUP_LABELS: Record<PaletteGroup, string> = {
  ask: "Claude",
  recent: "Recent",
  context: "On this page",
  page: "Pages",
  action: "Actions",
  theme: "Themes",
  command: "Commands",
  character: "Resonators",
  team: "Saved teams",
};

const ICON = {
  calculator: "M6 20V4M12 20V4M18 20V4M4 15h4M10 9h4M16 13h4",
  inventory: "M5 8h14l-1 12H6L5 8zm4 0V6a3 3 0 016 0v2",
  convene: "M12 3l2.5 5.5L20 9l-4 4 1 6-5-3-5 3 1-6-4-4 5.5-.5L12 3z",
  teams: "M8 11a3 3 0 100-6 3 3 0 000 6zm8 0a3 3 0 100-6 3 3 0 000 6zM2 20a6 6 0 0112 0m-2 0a6 6 0 0110 0",
  settings: "M12 15a3 3 0 100-6 3 3 0 000 6zm7.4-3a7.4 7.4 0 00-.1-1.2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 00-2-1.2L14.5 3h-4l-.4 2.6a7.6 7.6 0 00-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 000 2.4l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 002 1.2l.4 2.6h4l.4-2.6a7.6 7.6 0 002-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2z",
  info: "M12 22a10 10 0 100-20 10 10 0 000 20zm0-6v-4m0-4h.01",
  updates: "M18 8a6 6 0 00-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 01-3.4 0",
  theme: "M12 3a9 9 0 109 9 7 7 0 01-9-9z",
  layout: "M4 5h16v14H4zM4 9h16M9 9v10",
  sparkle: "M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3zM19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z",
  key: "M15 7a4 4 0 11-3.9 4.9L4 19v2h3v-2h2v-2h2l1.1-1.1A4 4 0 0115 7z",
  chat: "M4 5h16v11H8l-4 4V5zm8 3v5m-2.5-2.5h5",
  rank: "M4 20h16M6 20V10M12 20V4M18 20v-7",
  team: "M3 6h18M3 12h18M3 18h18",
};

/** Upstream's pages (the plus ones come from PLUS_PAGES). */
export const CORE_PAGES: Array<{ path: string; title: string; description: string; keywords: string[]; icon: string }> = [
  { path: "/", title: "Calculator", description: "Your active resonator's stats, damage and builds", keywords: ["home", "damage calculator", "damage", "build", "stats", "optimizer", "echoes", "weapon"], icon: ICON.calculator },
  { path: "/inventory", title: "Inventory", description: "Every echo you own: filter, edit, import", keywords: ["echoes", "backpack", "fodder", "feed", "import"], icon: ICON.inventory },
  { path: "/convene", title: "Convene", description: "Pull odds and pity planning", keywords: ["convene odds", "gacha", "pull", "odds", "simulator", "wish", "chance"], icon: ICON.convene },
  { path: "/teams", title: "Teams", description: "Saved teams, their rotations and damage", keywords: ["team rotations", "saved teams", "team", "rotation", "party", "presets"], icon: ICON.teams },
  { path: "/settings", title: "Settings", description: "Theme, backup and restore, labs", keywords: ["backup", "restore", "import", "export", "preferences"], icon: ICON.settings },
  { path: "/info", title: "Info", description: "How the calculator works, formulas, credits", keywords: ["help", "formulas", "credits", "about", "cv"], icon: ICON.info },
  { path: "/info/tuning-odds", title: "Tuning planner", description: "The odds of each substat roll when you tune an echo", keywords: ["echo tuning odds", "tune", "tuning", "odds", "substat", "roll", "chance"], icon: ICON.info },
  { path: "/info/cv-echo-rating", title: "CV and echo rating", description: "How crit value and the echo rating are worked out", keywords: ["cv", "crit value", "rating", "score", "echo"], icon: ICON.info },
  { path: "/updates", title: "Updates", description: "What changed in the app", keywords: ["changelog", "news", "release"], icon: ICON.updates },
];

/** A page's tab or section, reachable by a query: found by searching, not listed in an empty palette. */
export const SECTION_PAGES: Array<{ path: string; title: string; description: string; keywords: string[]; icon: string }> = [
  { path: "/convene?tab=pulls", title: "My pulls", description: "Import your Convene history: pity, guarantee, 50/50 record and luck", keywords: ["pity", "history", "import pulls", "tracker", "guarantee", "50/50", "convene"], icon: ICON.convene },
  { path: "/convene?tab=banners", title: "Convene banners", description: "Every released banner with countdowns and how long since each 5★ ran", keywords: ["banner", "rerun", "calendar", "schedule", "featured", "convene"], icon: ICON.convene },
  { path: "/convene?tab=advisor", title: "Pull advisor", description: "Which featured 5★ adds the most damage to your builds per 1,000 Astrite", keywords: ["who to pull", "should i pull", "worth it", "astrite", "advice", "convene", "banner"], icon: ICON.convene },
  { path: "/echo-lab?tab=sets", title: "Set lab", description: "Echo Lab: every Sonata layout on the echoes a resonator wears, own and team damage", keywords: ["best set", "which set", "sonata", "set bonus", "echo set", "compare sets", "echo lab"], icon: ICON.calculator },
  { path: "/echo-lab?tab=benchmark", title: "Build benchmark", description: "Echo Lab: each build beside the same one without substats, with good ones and with perfect ones", keywords: ["is my build good", "good enough", "build score", "perfect build", "benchmark", "echo lab"], icon: ICON.calculator },
  { path: "/echo-lab?tab=farm", title: "Farm next", description: "Echo Lab: which set, cost and main stat to farm first, and the odds of a better echo", keywords: ["farm next", "what to farm", "tacet field", "echo lab"], icon: ICON.calculator },
  { path: "/inventory?tab=presets", title: "Echo presets", description: "Five echoes saved together, to put on a resonator in one press", keywords: ["preset", "saved set", "loadout", "inventory"], icon: ICON.inventory },
  { path: "/settings?section=backup-restore", title: "Backup & restore", description: "Save your resonators, inventory and teams to a file, or load a backup", keywords: ["import export", "export import", "backup", "export", "import", "restore", "json", "transfer", "save"], icon: ICON.settings },
  { path: "/settings?section=wavescan", title: "Import echoes from Wavescan", description: "Load your whole echo inventory from the Wavescan desktop scanner", keywords: ["wavescan", "scanner", "import echoes", "inventory", "echoes"], icon: ICON.settings },
  { path: "/build-team?mode=account", title: "Build my whole account", description: "Gear several teams at once from one echo inventory, no echo worn twice across them", keywords: ["account plan", "whole account", "all teams", "roster optimizer", "optimize account", "echoes", "build"], icon: ICON.teams },
  { path: "/settings?section=preferences", title: "Preferences", description: "Theme, layout and display settings", keywords: ["settings", "theme", "options"], icon: ICON.settings },
  { path: "/settings?section=labs", title: "Beta features and Labs", description: "New parts of the site you can switch on early", keywords: ["experimental", "experiments", "beta", "early", "try", "flags"], icon: ICON.settings },
  // the calculator's sections (`/?screen=`, calculatorScreen.ts; 2026-11-02 core audit L8: "optimizer" opened Character)
  { path: "/?screen=optimizer", title: "Optimizer", description: "Calculator: the best echoes from your inventory for the active resonator's rotation", keywords: ["optimize", "optimiser", "best echoes", "loadout", "calculator"], icon: ICON.calculator },
  { path: "/?screen=rotations", title: "Rotations", description: "Calculator: the active resonator's saved rotations, their damage and DPS", keywords: ["combo", "dps", "actions", "calculator"], icon: ICON.calculator },
  { path: "/?screen=build-card", title: "Build Card", description: "Calculator: a picture of the active resonator's build to share", keywords: ["share", "card", "image", "screenshot", "showcase"], icon: ICON.calculator },
  { path: "/?screen=echoes", title: "Equipped echoes", description: "Calculator: the five echoes on the active resonator, sets and Build Score", keywords: ["echoes", "sets", "main echo", "build score", "calculator"], icon: ICON.calculator },
  { path: "/?screen=weapon", title: "Weapon", description: "Calculator: the active resonator's weapon, level and refinement", keywords: ["refinement", "passive", "calculator"], icon: ICON.calculator },
  { path: "/?screen=party", title: "Team Buffs", description: "Calculator: buffs the active resonator gets from teammates", keywords: ["team buffs", "support", "buffs", "party", "calculator"], icon: ICON.calculator },
  { path: "/?screen=enemy", title: "Enemy", description: "Calculator: enemy level, type, resistance and status effects", keywords: ["level", "resistance", "res", "boss", "calculator"], icon: ICON.calculator },
  { path: "/?screen=custom-buffs", title: "Custom Buffs", description: "Calculator: buffs you add by hand to the active resonator", keywords: ["custom", "manual", "buffs", "calculator"], icon: ICON.calculator },
];

/** The page title for a route path (core or plus), for the assistant's page context. */
export function pageTitleOf(path: string): string | null {
  const base = path.split(/[?#]/)[0] || "/";
  return [...CORE_PAGES, ...PLUS_PAGES].find((p) => p.path === base)?.title ?? null;
}

export interface PaletteSources {
  /** router paths that resolve to a page (a PLUS_PAGES entry without its route is skipped) */
  // eslint-disable-next-line no-unused-vars -- the parameter of a function type
  hasRoute: (path: string) => boolean;
  characters: Array<{ key: string; name: string; rarity?: number | null; element?: string | null; weapon?: string | null; setUp: boolean; sequence?: number | null; portrait?: string }>;
  /** `members` are display names; `memberKeys` the app keys (the team commands need them) */
  teams: Array<{ id: string; name: string; members: string[]; memberKeys?: string[] }>;
  themeStyle: "light" | "dark";
  classicUi: boolean;
  aiKeySet: boolean;
  /** a conversation exists */
  aiChat: boolean;
  /** "Ctrl" or "⌘" */
  mod: string;
  /** where the player is: the "On this page" commands (none without it) */
  context?: PaletteContext;
  /** the team-aware buffs switch (no command without it) */
  autoTeamBuffs?: boolean;
  /** the app's themes in useTheme's own order (`THEME_OPTIONS`) with each one's light / dark look: one "Themes" row
   *  each (paletteCommands.ts `themeItems`; none without it) */
  themes?: ReadonlyArray<{ name: string; style: "light" | "dark" }>;
  /** the theme in use now, marked on its row */
  theme?: string | null;
}

/** The calculator's `/?screen=` rows: "weapon" opened its Weapon section over /weapons, "team" Team Buffs over Team
 *  rankings, "build" Build Card over Build history. The whole name still finds its section first ("optimizer", "team
 *  buffs"), and so do Echo Lab's views ("build" is not the Build benchmark). Convene's tabs and the Settings sections are not behind a bare word of another page, so they keep their score. */
const SCREEN_HANDICAP = 0.12;

export function paletteItems(s: PaletteSources): PaletteItem[] {
  const items: PaletteItem[] = [];
  // a plus page's phone-header name (plusPages.ts `short`) finds it too: "Tower check" is /endgame
  for (const p of [...CORE_PAGES, ...PLUS_PAGES]) {
    if (!s.hasRoute(p.path) || items.some((i) => i.run.kind === "route" && i.run.path === p.path)) continue;
    items.push({ key: `page:${p.path}`, group: "page", title: p.title, subtitle: p.description, keywords: [...p.keywords, ...("short" in p && typeof p.short === "string" ? [p.short] : []), p.path], icon: p.icon, run: { kind: "route", path: p.path } });
  }
  for (const p of SECTION_PAGES) {
    if (!s.hasRoute(p.path)) continue;
    items.push({ key: `page:${p.path}`, group: "page", title: p.title, subtitle: p.description, keywords: p.keywords, icon: p.icon, run: { kind: "route", path: p.path }, ...(/^\/(\?screen=|echo-lab\?tab=)/.test(p.path) ? { handicap: SCREEN_HANDICAP } : {}), queryOnly: true });
  }
  items.push(
    { key: "action:rank", group: "action", title: "Rank my roster", subtitle: "Score every resonator and team you can field on your real builds", keywords: ["my rankings", "dps", "best team", "invest"], icon: ICON.rank, run: { kind: "route", path: "/my-rankings" } },
    { key: "action:ai-open", group: "action", title: "Open the assistant", subtitle: s.aiKeySet ? "Ask Claude about your account" : "Set up Claude with your own API key", keywords: ["claude", "ai", "chat", "ask", "assistant", "help"], icon: ICON.sparkle, badge: `${s.mod} J`, run: { kind: "action", action: "ai-open" } },
    ...(s.aiChat ? [{ key: "action:ai-new", group: "action" as const, title: "New chat with Claude", subtitle: "Clear this conversation and start over", keywords: ["claude", "ai", "reset", "clear"], icon: ICON.chat, run: { kind: "action" as const, action: "ai-new-chat" as const } }] : []),
    { key: "action:ai-settings", group: "action", title: "AI settings", subtitle: "API key, model, effort and budget", keywords: ["claude", "anthropic", "key", "model", "opus", "sonnet", "haiku", "budget"], icon: ICON.key, run: { kind: "action", action: "ai-settings" } },
    { key: "action:theme", group: "action", title: s.themeStyle === "light" ? "Switch to dark theme" : "Switch to light theme", subtitle: "Toggle the app's colour theme", keywords: ["theme", "dark", "light", "mode", "colors"], icon: ICON.theme, run: { kind: "action", action: "toggle-theme" } },
    { key: "action:ui", group: "action", title: s.classicUi ? "Switch to the v3 UI" : "Switch to the classic UI", subtitle: s.classicUi ? "The redesigned workspace (the default)" : "The previous layout, still supported", keywords: ["classic", "v3", "layout", "legacy", "ui"], icon: ICON.layout, run: { kind: "action", action: "toggle-ui" } },
  );
  const chars = [...s.characters].sort((a, b) => Number(b.setUp) - Number(a.setUp) || a.name.localeCompare(b.name));
  for (const c of chars) {
    const meta = [c.rarity ? `${c.rarity}★` : null, c.element, c.weapon].filter(Boolean).join(" · ");
    items.push({
      key: `character:${c.key}`,
      group: "character",
      title: c.name,
      subtitle: meta ? `${meta} · open in the calculator` : "Open in the calculator",
      keywords: [c.key, c.element ?? "", c.weapon ?? ""].filter(Boolean),
      image: c.portrait,
      badge: c.setUp ? (c.sequence != null ? `S${c.sequence}` : "Set up") : undefined,
      run: { kind: "character", key: c.key },
    });
  }
  for (const t of s.teams) {
    // the stored name here; the lazy palette (paletteCommands.ts `paletteWithCommands`) reads a wuwa_calc name as the
    // team's one name (display/teamName.ts), which would pull the name parser into this entry-chunk module
    items.push({ key: `team:${t.id}`, group: "team", title: t.name || "(unnamed team)", subtitle: t.members.join(" · ") || "No members yet", keywords: [...t.members, t.name].filter(Boolean), icon: ICON.team, run: { kind: "team", id: t.id } });
  }
  // the commands (what you can do with a character or a team) are added by paletteCommands.ts `paletteWithCommands`,
  // which only the lazy palette imports: this module is in the entry chunk (PlusShell reads `pageTitleOf`)
  return items;
}

// ── matching ────────────────────────────────────────────────────────────────────────────────

/** 0 (no match) … 1 (exact). Word-prefix and initials beat substrings; a scattered subsequence scores lowest. */
export function fuzzyScore(query: string, text: string): number {
  const q = normalize(query);
  const t = normalize(text);
  if (!q) return 0.01;
  if (!t) return 0;
  if (t === q) return 1;
  if (t.startsWith(q)) return 0.92 - Math.min(0.1, (t.length - q.length) / 200);
  const words = t.split(" ");
  if (words.some((w) => w.startsWith(q))) return 0.82;
  const qWords = q.split(" ").filter(Boolean);
  if (qWords.length > 1 && qWords.every((qw) => words.some((w) => w.startsWith(qw)))) return 0.78;
  const initials = words.map((w) => w[0]).join("");
  if (q.length >= 2 && !q.includes(" ") && initials.startsWith(q)) return 0.7;
  if (t.includes(q)) return 0.6;
  // subsequence: every query character in order; denser = better
  const compactQ = q.replace(/ /g, "");
  let at = -1;
  let first = -1;
  for (const ch of compactQ) {
    at = t.indexOf(ch, at + 1);
    if (at < 0) return 0;
    if (first < 0) first = at;
  }
  const span = at - first + 1;
  return compactQ.length >= 2 ? Math.max(0.05, 0.45 * (compactQ.length / span)) : 0;
}

const GROUP_WEIGHT: Record<PaletteGroup, number> = { recent: 0, context: 0.07, page: 0.06, action: 0.05, theme: 0.045, command: 0.04, character: 0.03, team: 0.02, ask: 0 };
/** groups shown in full past `perGroup`: the theme list is short, and "theme" should list every one */
const GROUP_CAP: Partial<Record<PaletteGroup, number>> = { theme: 16 };
/** Theme rows are nine rows of everyday words ("theme", "dark", "colours"), so they answer only to the start of a word:
 *  two letters of the title ("pa", "gru"), three of a keyword ("dar", "col", "the"). Scored like other rows, their
 *  subtitles and loose letters put all nine under "da" on the way to Danjin, or "ran" (in "appearance") under Rank. */
function themeRowAnswers(q: string, item: PaletteItem): boolean {
  const letters = normalize(q).length;
  const wordStart = (text: string): boolean => fuzzyScore(q, text) >= 0.7;
  return (letters >= 2 && wordStart(item.title)) || (letters >= 3 && (item.keywords ?? []).some(wordStart));
}
const QUESTION = /\?\s*$|^(what|why|how|who|which|should|is|are|can|does|do|when|where|explain|compare)\b/i;
/** what was typed reads as a row's title from this score up: its start, a word's start, or every word's */
const TITLE_READS = 0.78;
/** Two or more words that read as a title are what the row is called, so they lift it past a row that only lists them
 *  as a keyword ("which set": the Echo Lab page, a keyword at 0.91, came before "Which set is best for this character?"
 *  at 0.86). One word stays with the keywords, which say what a bare word means. */
const TITLE_BONUS = 0.1;
/** a name with a letter left out scores from here up ("aemeth" 0.39, "camelya" 0.39, "wepon value" 0.41): its letters in
 *  order and close together. Under it the letters are scattered and the match is chance. */
const TYPO_READS = 0.36;

export const looksLikeQuestion = (text: string): boolean => QUESTION.test(text.trim());

export interface RankOptions {
  /** max items per group when there is a query (characters can be many) */
  perGroup?: number;
  /** offer "Ask Claude: <query>" */
  ask?: boolean;
  /** no key is stored: a page that answers a typed question goes before the Ask row, which could only ask for the key */
  keyless?: boolean;
  /** the pages opened last, newest first (recentPages.ts), and the page shown now: they lead the empty list */
  recent?: readonly string[];
  here?: string;
}

/** how many of the pages opened last the empty list starts with */
const RECENT_SHOWN = 4;

/** The items to show for a query, best first. No query: the pages opened last, then pages, then actions, then set-up characters and teams. */
export function rankPalette(query: string, items: readonly PaletteItem[], options: RankOptions = {}): PaletteItem[] {
  const q = query.trim();
  const perGroup = options.perGroup ?? 6;
  if (!q) {
    const context = items.filter((i) => i.group === "context" && !i.queryOnly);
    const listed = items.filter((i) => i.group === "page" && !i.queryOnly);
    const recent = (options.recent ?? [])
      .filter((path) => path !== options.here)
      .flatMap((path) => listed.filter((i) => i.run.kind === "route" && i.run.path === path))
      .slice(0, RECENT_SHOWN);
    const pages = listed.filter((i) => !recent.includes(i));
    const actions = items.filter((i) => i.group === "action" && !i.queryOnly);
    const chars = items.filter((i) => i.group === "character" && i.badge).slice(0, 8);
    const teams = items.filter((i) => i.group === "team").slice(0, 5);
    return [...context, ...recent.map((i) => ({ ...i, group: "recent" as const })), ...pages, ...actions, ...chars, ...teams];
  }
  const phrase = /\s/.test(q);
  const scored = items
    .map((item) => {
      if (item.group === "theme" && !themeRowAnswers(q, item)) return { item, best: 0, score: 0, title: 0 };
      const title = fuzzyScore(q, item.title);
      const sub = item.subtitle ? fuzzyScore(q, item.subtitle) * 0.6 : 0;
      const kw = Math.max(0, ...(item.keywords ?? []).map((k) => fuzzyScore(q, k) * 0.85));
      const best = Math.max(title, sub, kw);
      const ranked = item.handicap ? Math.max(title - item.handicap, sub, kw) : best + (phrase && title >= TITLE_READS ? TITLE_BONUS : 0);
      return { item, best, title, score: best > 0.04 ? ranked + GROUP_WEIGHT[item.group] + (item.group === "character" && item.badge ? 0.02 : 0) : 0 };
    })
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score || (a.item.order ?? 0) - (b.item.order ?? 0) || a.item.title.localeCompare(b.item.title));
  // a scattered-letters match is noise next to a real one ("aem" → Aemeath, not "Rover AEro (Male)")
  const strong = scored.length ? scored[0].best : 0;
  const kept = strong >= 0.6 ? scored.filter((s) => s.best >= 0.3) : scored;
  // grouped: groups in the order of their best item, items by score inside a group, `perGroup` at most each
  const order: PaletteGroup[] = [];
  const byGroup = new Map<PaletteGroup, PaletteItem[]>();
  for (const { item } of kept) {
    if (!byGroup.has(item.group)) {
      byGroup.set(item.group, []);
      order.push(item.group);
    }
    const list = byGroup.get(item.group)!;
    if (list.length < Math.max(perGroup, GROUP_CAP[item.group] ?? 0)) list.push(item);
  }
  const out: PaletteItem[] = order.flatMap((g) => byGroup.get(g)!);
  if (options.ask !== false) {
    const ask: PaletteItem = { key: "ask", group: "ask", title: `Ask Claude: ${q}`, subtitle: "Answered from your account with this app's calculator", icon: ICON.sparkle, run: { kind: "ask", question: q } };
    // Last whenever something here answers, a question too: "who to pull" and "how to play" name pages that answer them
    // for free, and Enter must not send them to an outside service (batch 31, journeys-10). First only when nothing
    // matches well: a name with a letter left out still names its row.
    if (strong < (looksLikeQuestion(q) ? 0.6 : TYPO_READS)) {
      // a question typed in full names no row, but its words may name a page that answers it (plainQuestions.ts)
      const answers = looksLikeQuestion(q) ? answersTo(q).flatMap((a) => items.filter((i) => i.group === "page" && i.run.kind === "route" && i.run.path === a.path)) : [];
      return [...(options.keyless ? [...answers, ask] : [ask, ...answers]), ...out.filter((i) => !answers.includes(i))];
    }
    out.push(ask);
  }
  return out;
}

// ── sources ─────────────────────────────────────────────────────────────────────────────────

/** The highest enabled sequence node of a stored character (rankRoster.ts `sequenceOf`, kept here so the palette
 *  stays out of the engine's import graph). */
export function storedSequence(data: Record<string, any> | null | undefined): number {
  let best = 0;
  for (const [key, value] of Object.entries((data?.resonanceChains ?? {}) as Record<string, any>)) {
    const m = /^(?:SequenceNode|Sequence|S)([1-6])(?![0-9])/.exec(key);
    if (m && value?.isEnabled) best = Math.max(best, Number(m[1]));
  }
  return best;
}

/** Roster entries + the character store → the palette's character rows (set up = a weapon equipped). */
export function characterRowsOf(
  roster: ReadonlyArray<{ key: string; name: string }>,
  meta: ReadonlyArray<{ key: string; rarity?: number; element?: string; weapon?: string }>,
  stored: Record<string, any> | null | undefined,
  // eslint-disable-next-line no-unused-vars -- the parameter of a function type
  portrait?: (key: string) => string,
): PaletteSources["characters"] {
  const seen = new Set<string>();
  const rows: PaletteSources["characters"] = [];
  for (const r of roster) {
    if (seen.has(r.key)) continue;
    seen.add(r.key);
    const m = meta.find((x) => x.key === r.key);
    const data = stored?.[r.key];
    const setUp = Boolean(data?.weapon);
    rows.push({
      key: r.key,
      name: r.name,
      rarity: m?.rarity ?? null,
      element: m?.element ?? null,
      weapon: m?.weapon ?? null,
      setUp,
      sequence: setUp ? storedSequence(data) : null,
      portrait: portrait?.(r.key),
    });
  }
  return rows;
}
