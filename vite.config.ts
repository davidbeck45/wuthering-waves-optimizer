import { createHash } from "node:crypto";
import type { ServerResponse } from "node:http";
import { defineConfig, runnerImport, type Plugin } from "vite";
import vue from "@vitejs/plugin-vue";
import path from "path";
import { buildScannerAssetsFile } from "./src/scanner/scannerAssets";
import { SCANNER_ASSETS_FILE_NAME, signScannerData, type ScannerDataSigner } from "./src/scanner/scannerSignature";
import { SIGNING_KEY_ENV, signerFromPrivateKey } from "./scripts/scannerDataKey";
import { handleAlbumRequest, handleImageRequest } from "./api/_lib/googlePhotos";
import { wtPlusContrast } from "./src/sim/a11y/vitePlugin"; // Wuthering Tools+: muted / status text that reads in every theme
import { skittlePageShims } from "./src/sim/rankings/vitePlugin"; // Wuthering Tools+: Riley's page pool and solve store, as the app runs them
import { wtPlusLinkPreviews } from "./src/sim/linkPreview/vitePlugin"; // Wuthering Tools+: a preview for a pasted link, per page
import { wtPlusLazyHome } from "./src/sim/perf/lazyHome"; // Wuthering Tools+ (perf-03): the lazy calculator route's two guards
import { wtPlusNoLiftedTabs } from "./src/sim/perf/liftedTabs"; // Wuthering Tools+ (batch 36): one dead DaisyUI rule that made every class change dear
import { devApiPlugin } from "./scripts/devApiPlugin";
import { writeAgentGameData } from "./scripts/agentGameData";

/**
 * Publishes /scanner-data.json (game data for the Wavescan desktop scanner, ADR 0035) and
 * /scanner-assets.json (its set-icon references and echo pictures, ADR 0041): emitted into
 * every production build and served by the dev server. Generated from the app's own tables
 * at build time, so they are never committed and can't go stale.
 *
 * scanner-data.json is signed with the key in SCANNER_DATA_SIGNING_KEY (ADR 0041). Only
 * Vercel production has it; a production deploy without it fails, so an unsigned file never
 * replaces a signed one. Other builds publish it unsigned, and Wavescan ignores those.
 *
 * scannerData.ts reads per-character and per-weapon tables with import.meta.glob, which this
 * config file can't resolve, so it's loaded through Vite's module runner (runnerImport).
 */
async function loadScannerData() {
  const { module } = await runnerImport<typeof import("./src/scanner/scannerData")>(
    path.resolve(__dirname, "src/scanner/scannerData.ts"),
    { configFile: false, logLevel: "warn", resolve: { alias: { "@": path.resolve(__dirname, "src") } } },
  );
  return module;
}

/** Wuthering Tools+: the pages with a link preview of their own. The list reads the app's roster (released resonators
 *  only), so it is loaded the way the scanner data is. */
async function loadPreviewPages() {
  const { module } = await runnerImport<typeof import("./src/sim/linkPreview/routes")>(
    path.resolve(__dirname, "src/sim/linkPreview/routes.ts"),
    { configFile: false, logLevel: "warn", resolve: { alias: { "@": path.resolve(__dirname, "src") } } },
  );
  return module.previewPages();
}

function scannerDataPlugin(): Plugin {
  const fileName = "scanner-data.json";
  const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
  const render = async (signer: ScannerDataSigner | null) => {
    const { buildScannerDataFile } = await loadScannerData();
    const assets = JSON.stringify(buildScannerAssetsFile(sha256));
    const data = signScannerData(buildScannerDataFile(sha256), {
      publishedAt: new Date().toISOString(),
      assetsHash: (JSON.parse(assets) as { hash: string }).hash,
      signer,
    });
    return { data: JSON.stringify(data), assets };
  };
  const serve = (body: () => Promise<string>) => (_req: unknown, res: ServerResponse) => {
    body().then(
      (text) => {
        res.setHeader("Content-Type", "application/json");
        res.end(text);
      },
      (error: unknown) => {
        res.statusCode = 500;
        res.end(String(error));
      },
    );
  };
  return {
    name: "wutheringtools:scanner-data",
    configureServer(server) {
      server.middlewares.use(`/${fileName}`, serve(async () => (await render(null)).data));
      server.middlewares.use(`/${SCANNER_ASSETS_FILE_NAME}`, serve(async () => (await render(null)).assets));
    },
    async generateBundle() {
      const key = process.env[SIGNING_KEY_ENV];
      // Wuthering Tools+: only Ryan's production holds the key (Wavescan reads his site); ours publishes unsigned.
      if (!key && process.env.VERCEL_ENV === "production" && process.env.VERCEL_GIT_REPO_OWNER === "ryanbenson") {
        this.error(`${SIGNING_KEY_ENV} is not set: production must publish a signed scanner-data.json (ADR 0041)`);
      }
      const { data, assets } = await render(key ? signerFromPrivateKey(key) : null);
      this.emitFile({ type: "asset", fileName, source: data });
      this.emitFile({ type: "asset", fileName: SCANNER_ASSETS_FILE_NAME, source: assets });
    },
  };
}

// Wuthering Tools+: the Vercel functions under api/ (Google Photos album import), served by the dev server
// at the same paths so `vite dev` behaves like production. It sits before Ryan's devApiPlugin(), which serves the functions
// that export GET / POST and would answer these two 405.
const wtPlusApi: Plugin = {
  name: "wt-plus-api",
  configureServer(server) {
    server.middlewares.use("/api/photos-album", (req, res) => void handleAlbumRequest(req, res));
    server.middlewares.use("/api/photos-image", (req, res) => void handleImageRequest(req, res));
  },
};

/**
 * Writes the private build assistant's game data (ADR 0065) for the Vercel function to read:
 * api/_lib/agent/generated/agent-game-data.json, gitignored and never served. Production
 * builds regenerate it before bundling; the dev server writes it once on start.
 */
function agentGameDataPlugin(): Plugin {
  return {
    name: "wutheringtools:agent-game-data",
    apply: (_config, env) => env.command === "serve" || !env.isPreview,
    async buildStart() {
      if (this.meta.watchMode) return;
      const result = await writeAgentGameData();
      this.info(`agent game data: ${result.characters} characters, ${result.bytes} bytes`);
    },
    configureServer(server) {
      writeAgentGameData().catch((error: unknown) =>
        server.config.logger.warn(`agent game data not written: ${String(error)}`),
      );
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [vue(), scannerDataPlugin(), agentGameDataPlugin(), wtPlusApi, devApiPlugin(), wtPlusContrast(path.resolve(__dirname, "src/sim") + path.sep),
    skittlePageShims(path.resolve(__dirname, "vendor/wuwa_calc/src/page"), {
      pool: path.resolve(__dirname, "src/sim/rankings/rileyPool.ts"),
      solvestore: path.resolve(__dirname, "src/sim/rankings/rileySolveStore.ts"),
    }),
    wtPlusLinkPreviews(loadPreviewPages), ...wtPlusLazyHome(), wtPlusNoLiftedTabs()],
  // vue-i18n (#784): Composition API only, no <i18n-t> components or devtools,
  // so its legacy API is left out of the bundle.
  define: {
    __VUE_I18N_FULL_INSTALL__: false,
    __VUE_I18N_LEGACY_API__: false,
    __INTLIFY_PROD_DEVTOOLS__: false,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // Shared scanner logic (ADR 0034); resolved from source here, published to npm.
      "@wutheringtools/scanner-core": path.resolve(__dirname, "packages/scanner-core/src"),
      // Damage/heal/shield formulas (ADR 0036); resolved from source here, published to npm.
      "@wutheringtools/formulas": path.resolve(__dirname, "packages/formulas/src"),
      // Build card (Discord bot image) parser (ADR 0037); resolved from source here, published to npm.
      "@wutheringtools/build-card-scanner": path.resolve(__dirname, "packages/build-card-scanner/src"),
      // Riley31415/wuwa_calc (git submodule): the team-ranking engine + its page modules, bundled
      // straight from his TypeScript. Type-checked by his own tsconfig, not ours - see
      // src/sim/skittle-modules.d.ts.
      "@skittle": path.resolve(__dirname, "vendor/wuwa_calc/src"),
    },
  },
});
