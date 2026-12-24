// @ts-nocheck
import { createApp, defineAsyncComponent } from "vue";
import "./style.css";
import "./sim/phone.css"; // Wuthering Tools+: phone-only overrides for upstream's components
import "./sim/ui/styles"; // Wuthering Tools+: the shared page pieces (the plus page column, header, buttons) and one stylesheet per screen that is not ours
import "./sim/a11y/a11y.css"; // Wuthering Tools+: contrast tokens per theme, closed dialogs out of the Tab order, focus rings
import App from "./App.vue";
import { createWebHistory, createRouter } from "vue-router";
import FloatingVue from "floating-vue";
import "floating-vue/dist/style.css";
import { createPinia } from "pinia";
import { createPersistedState } from "pinia-plugin-persistedstate";
import { runMigrations } from "./migrations";
import { injectAnalytics } from "./utils/analytics";
import { i18n } from "./i18n/ui";
import { startSignIn } from "./sim/signIn/startSignIn"; // Wuthering Tools+: Ryan's sign-in is off here (no server settings): no request per page load
import { installChunkReload, watchMissingFiles, watchPendingRoute, watchWorkers } from "./sim/perf/chunkReload"; // Wuthering Tools+: a stale tab reloads once after a deploy
import { persistStorage } from "./sim/storage/persistGuard"; // Wuthering Tools+
import { migrateStarredPresets } from "./sim/presets/starredPresets"; // Wuthering Tools+: stars on stock teams follow the 2026-11-04 rename
import { startsAtTop } from "./sim/teamsScreen/teamScroll"; // Wuthering Tools+
import { installMenuTapGuard } from "./sim/shell/menuTapGuard"; // Wuthering Tools+: a tap that closes an echo editor's menu on a phone does nothing else

import "./sim/perf/calculatorGlobals.css"; const HomeView = () => import("./pages/HomeView.vue"); // Wuthering Tools+ (perf-03): the calculator loads with its own route, so the other pages stop downloading it first
// Wuthering Tools+: every page loads on first visit (src/sim/README.md, "Bundle diet"); on `/` the calculator's chunks
// are preloaded beside the entry, and the dev server loads it before `load` (src/sim/perf/lazyHome.ts).
const UpdatesView = () => import("./pages/UpdatesView.vue");
const InfoView = () => import("./pages/InfoView.vue");
const InfoOverview = () => import("./components/info/InfoOverview.vue");
const InfoGuides = () => import("./components/info/InfoGuides.vue");
const InfoGuideArticle = () => import("./components/info/InfoGuideArticle.vue");
const InfoCvRv = () => import("./components/info/InfoCvRv.vue");
const InfoTuningOdds = () => import("./components/info/InfoTuningOdds.vue");
const InfoFormulas = () => import("./components/info/InfoFormulas.vue");
const InfoCredits = () => import("./components/info/InfoCredits.vue");
const PrivacyView = () => import("./pages/PrivacyView.vue");
const SettingsView = () => import("./pages/SettingsView.vue");
const LegalView = () => import("./pages/LegalView.vue");
const InventoryView = () => import("./pages/InventoryView.vue");
const ConveneView = () => import("./pages/ConveneView.vue");
const TeamRotationsView = () => import("./pages/TeamRotationsView.vue");
const ScannersView = () => import("./pages/ScannersView.vue");
const LoginView = () => import("./pages/LoginView.vue");

const routes = [
  { path: "/", component: HomeView, name: "HomeView" },
  // { path: "/calculator", component: HomeView, name: 'HomeView' },
  // The optimizer lives in the calculator; old links to its placeholder page land there.
  { path: "/optimizer", redirect: "/" },
  { path: "/updates", component: UpdatesView, name: "UpdatesView" },
  // Children only render when the liveResultBar "UI Overhaul 3.0" flag is
  // on - InfoView.vue renders the full legacy article on every one of
  // these paths when the flag is off (see docs/adr/0024). This is the
  // first nested route in this router.
  {
    path: "/info",
    component: InfoView,
    name: "InfoView",
    children: [
      { path: "", component: InfoOverview, name: "InfoOverview" },
      { path: "guides", component: InfoGuides, name: "InfoGuides" },
      { path: "guides/:slug", component: InfoGuideArticle, name: "InfoGuideArticle" },
      { path: "cv-echo-rating", component: InfoCvRv, name: "InfoCvRv" },
      { path: "tuning-odds", component: InfoTuningOdds, name: "InfoTuningOdds" },
      { path: "formulas", component: InfoFormulas, name: "InfoFormulas" },
      { path: "credits", component: InfoCredits, name: "InfoCredits" },
    ],
  },
  { path: "/privacy", component: PrivacyView, name: "PrivacyView" },
  { path: "/settings", component: SettingsView, name: "SettingsView" },
  { path: "/legal", component: LegalView, name: "LegalView" },
  { path: "/inventory", component: InventoryView, name: "InventoryView" },
  { path: "/convene", component: ConveneView, name: "ConveneView" },
  { path: "/teams", component: TeamRotationsView, name: "TeamRotationsView" },
  // Wuthering Tools+: Riley31415/wuwa_calc's team comparison table + run detail pages, lazy so the
  // engine only loads when the page is opened (src/sim/rankings/).
  { path: "/rankings", component: () => import("./pages/RankingsView.vue"), name: "RankingsView" },
  { path: "/my-rankings", component: () => import("./sim/myRankings/MyRankingsView.vue"), name: "MyRankingsView" },
  // Wuthering Tools+: "My account", the account dashboard (src/sim/account/AccountView.vue)
  { path: "/account", component: () => import("./sim/account/AccountView.vue"), name: "AccountView" },
  // Wuthering Tools+: Echo Lab — engine-backed keep / tune / re-roll / feed decisions (src/sim/echoLab/)
  { path: "/echo-lab", component: () => import("./sim/echoLab/EchoLabView.vue"), name: "EchoLabView" },
  // Wuthering Tools+: the in-game Echo Management plan built from the roster (src/sim/echoPlan/).
  { path: "/echo-plan", component: () => import("./sim/echoPlan/EchoPlanView.vue"), name: "EchoPlanView" },
  // Wuthering Tools+: share cards with the build inside the PNG, compact links, the import drop target (src/sim/share/).
  { path: "/share", component: () => import("./sim/share/ShareView.vue"), name: "ShareView" },
  // Wuthering Tools+: the ToA clear check (src/sim/endgame/)
  { path: "/endgame", component: () => import("./sim/endgame/ToaView.vue"), name: "ToaView" },
  // Wuthering Tools+: the Endstate Matrix plan (src/sim/matrix/)
  { path: "/matrix", component: () => import("./sim/matrix/MatrixView.vue"), name: "MatrixView" },
  // Wuthering Tools+: the Whimpering Wastes season from the game's data (src/sim/wastes/)
  { path: "/wastes", component: () => import("./sim/wastes/WastesView.vue"), name: "WastesView" },
  // Wuthering Tools+: the Team buffs finder (src/sim/buffFinder/)
  { path: "/buffs", component: () => import("./sim/buffFinder/BuffFinderView.vue"), name: "BuffFinderView" },
  // Wuthering Tools+: a wuwa_calc rotation as a cue card + fight timeline, at the player's account (src/sim/rotation/)
  { path: "/rotation", component: () => import("./sim/rotation/RotationView.vue"), name: "RotationView" },
  // Wuthering Tools+: the energy check — ER need per team member from wuwa_calc's energy model (src/sim/energy/)
  { path: "/energy", component: () => import("./sim/energy/EnergyView.vue"), name: "EnergyView" },
  // Wuthering Tools+: Today — resets, Waveplates, events ending soon from Kuro's notices (src/sim/today/)
  { path: "/today", component: () => import("./sim/today/TodayView.vue"), name: "TodayView" },
  // Wuthering Tools+: Weapon value — signatures, refinements and selector picks on your roster (src/sim/weaponValue/)
  { path: "/weapons", component: () => import("./sim/weaponValue/WeaponValueView.vue"), name: "WeaponValueView" },
  // Wuthering Tools+: "Build my team" — re-gear a team from the echo inventory (src/sim/buildTeam/)
  { path: "/build-team", component: () => import("./sim/buildTeam/BuildTeamView.vue"), name: "BuildTeamView" },
  // Wuthering Tools+: build history — versions of each character's build, compare and restore (src/sim/buildHistory/)
  { path: "/build-history", component: () => import("./sim/buildHistory/BuildHistoryView.vue"), name: "BuildHistoryView" },
  // Wuthering Tools+: automatic backups of the whole account, kept in this browser, with restore and a share-sheet copy (src/sim/backup/)
  { path: "/backups", component: () => import("./sim/backup/BackupsView.vue"), name: "BackupsView" },
  // Wuthering Tools+: resonator briefs from wuwa_calc's kits and solves, read against the account (src/sim/kits/)
  { path: "/kit", component: () => import("./sim/kits/KitListView.vue"), name: "KitListView" },
  { path: "/kit/:name", component: () => import("./sim/kits/KitBriefView.vue"), name: "KitBriefView" },
  // Wuthering Tools+: What's new on Tools+ — the plus features by date, and what moved in your numbers (src/sim/whatsNew/)
  { path: "/whats-new", component: () => import("./sim/whatsNew/WhatsNewView.vue"), name: "WhatsNewView" },
  // Wuthering Tools+: Riley31415's Tier List and Value pages inside the app, read against the account (src/sim/rileyPages/)
  { path: "/tier-list", component: () => import("./sim/rileyPages/TierListView.vue"), name: "TierListView" },
  { path: "/roster-value", component: () => import("./sim/rileyPages/RosterValueView.vue"), name: "RosterValueView" },
  { path: "/scanners", component: ScannersView, name: "ScannersView" },
  // Private sign-in (ADR 0064): unlisted, nothing in the app links here.
  { path: "/login", component: LoginView, name: "LoginView" },
  // Wuthering Tools+: every shared page piece on one page, on the dev server only (src/sim/ui/UiGalleryView.vue)
  ...(import.meta.env.DEV ? [{ path: "/plus-ui", component: () => import("./sim/ui/UiGalleryView.vue"), name: "UiGalleryView" }] : []),
  // Wuthering Tools+: any other address gets a "page not found" page with the nav, not a blank screen (src/sim/shell/)
  { path: "/:pathMatch(.*)*", component: () => import("./sim/shell/NotFoundView.vue"), name: "NotFoundView" },
];

const router = createRouter({
  history: createWebHistory("/"),
  routes,
  // Back/forward returns to where you were; a new page starts at the top.
  // Query-only changes (e.g. /settings?section=wavescan) keep the position.
  scrollBehavior(to, from, savedPosition) {
    if (savedPosition) return savedPosition;
    if (startsAtTop(to, from)) return { top: 0 }; // Wuthering Tools+: a page that opens on a team starts at its top
    // Guide links land on a section (/scanners#wavescan); its CSS scroll-margin clears the nav.
    if (to.hash) return { el: to.hash };
    if (to.path !== from.path) return { top: 0 };
    return false;
  },
});

injectAnalytics();
watchMissingFiles(); // Wuthering Tools+
watchWorkers(); // Wuthering Tools+
installChunkReload(window, Date.now, watchPendingRoute(router));
installMenuTapGuard(); // Wuthering Tools+ (phone.css § 47 b)

// Who's logged in (ADR 0064); one request, doesn't block the first render.
startSignIn(); // Wuthering Tools+: useAuth().load() with VITE_SIGN_IN=1; without it nothing is asked

console.time("runMigrations");
// Upgrade persisted localStorage before Pinia hydrates stores from it
runMigrations();
console.timeEnd("runMigrations");
migrateStarredPresets(); // Wuthering Tools+

const pinia = createPinia();
pinia.use(
  createPersistedState({
    auto: true,
    storage: persistStorage, // Wuthering Tools+: the same writes, and it remembers what the browser refused
  }),
);

const app = createApp(App).use(pinia).use(router).use(FloatingVue).use(i18n);
// Wuthering Tools+: the share strip over the calculator's build card (one tag in Calculator.vue), loaded on first use
app.component("WtPlusShareStrip", defineAsyncComponent(() => import("./sim/share/ShareBuildStrip.vue")));

import { useCharacterStore } from "./stores/character";
const characterStore = useCharacterStore();
import { useInventoryStore } from "./stores/inventory";
const inventoryStore = useInventoryStore();

// Count sessions still on the classic UI (ADR 0038). Needs Pinia, so after .use(pinia).
import { reportClassicUiSession } from "./composables/useClassicUi";
reportClassicUiSession();

// prevent bfcache
window.addEventListener("unload", () => {
  console.log("unloading app");
});

app.mount("#wt-app");
