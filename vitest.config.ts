import { defineConfig } from "vitest/config";
import vue from "@vitejs/plugin-vue";
import path from "path";

export default defineConfig({
  plugins: [vue()],
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // Shared scanner logic (ADR 0034); resolved from source here, published to npm.
      "@wutheringtools/scanner-core": path.resolve(__dirname, "packages/scanner-core/src"),
      // Damage/heal/shield formulas (ADR 0036); resolved from source here, published to npm.
      "@wutheringtools/formulas": path.resolve(__dirname, "packages/formulas/src"),
      // Build card (Discord bot image) parser (ADR 0037); resolved from source here, published to npm.
      "@wutheringtools/build-card-scanner": path.resolve(__dirname, "packages/build-card-scanner/src"),
      // Wuthering Tools+: Riley's wuwa_calc page code, as vite.config.ts names it; typed loosely (src/sim/skittle-modules.d.ts),
      // so a test that loads one of his modules does not type-check his source with the app's rules
      "@skittle": path.resolve(__dirname, "vendor/wuwa_calc/src"),
    },
  },
  test: {
    globals: true, // Enable jest-like globals (optional)
    environment: "jsdom", // Use JSDOM for lightweight DOM testing
    // Wuthering Tools+: some of plus's tests load every resonator's file or run a whole engine. Vitest's own 5 s for a test and
    // 10 s for what runs before one were too close on GitHub's machine with its two cores. One that hangs is still ended.
    testTimeout: 20_000,
    hookTimeout: 30_000,
    exclude: [
      '**/node_modules/**',
      '**/dist/**',
      '**/cypress/**',
      '**/.{idea,git,cache,output,temp}/**',
      './src/config/**',
    ],
  },
});
