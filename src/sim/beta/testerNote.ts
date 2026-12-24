// Wuthering Tools+: what somebody who reports a fault is asked for first, as one text to copy (PlusBetaLabs.vue): the
// version, the beta features that are on, the page opened before this one, the screen, the look and the browser.
// Nothing of the account is in it, and it goes nowhere but the clipboard.
import { isLabEnabled } from "../../utils/labs";
import { isClassicUiEnabled } from "../../utils/uiVersion";
import { appBuildId } from "../persist/savedResults";
import { readRecentPages } from "../shell/recentPages";
import { BETA_FEATURES, betaKey } from "./betaFeatures";

export interface TesterFacts {
  version: string;
  on: string[];
  /** every beta feature is off for this visit, by the address */
  paused: boolean;
  /** the address without what follows it: a search or a team code there can name the player's own things */
  page: string | null;
  width: number;
  height: number;
  /** the text size in percent of the browser's own */
  text: number;
  theme: string;
  language: string;
  classic: boolean;
  browser: string;
}

export function testerNote(f: TesterFacts): string {
  return [
    "Wuthering Tools+",
    `Version: ${f.version}`,
    `Beta features on: ${f.on.join(", ") || "none"}${f.paused ? " (all off for this visit: beta=off)" : ""}`,
    `Page before Settings: ${f.page ?? "not known"}`,
    `Screen: ${f.width} × ${f.height}, text at ${f.text}%`,
    `Theme: ${f.theme}. Language: ${f.language}. ${f.classic ? "Classic" : "New"} look`,
    `Browser: ${f.browser}`,
    "",
    "What I did:",
    "What I saw:",
  ].join("\n");
}

export function testerFacts(settings: object, paused: boolean): TesterFacts {
  const root = document.documentElement;
  return {
    version: appBuildId(),
    on: BETA_FEATURES.filter((f) => isLabEnabled(settings, betaKey(f.id))).map((f) => f.title),
    paused,
    page: readRecentPages().find((p) => !p.startsWith("/settings"))?.split(/[?#]/)[0] ?? null,
    width: window.innerWidth,
    height: window.innerHeight,
    text: Math.round((Number.parseFloat(getComputedStyle(root).fontSize) || 16) / 0.16),
    theme: root.getAttribute("data-theme") ?? "not known",
    language: root.lang || "en",
    classic: isClassicUiEnabled(settings),
    browser: navigator.userAgent,
  };
}
