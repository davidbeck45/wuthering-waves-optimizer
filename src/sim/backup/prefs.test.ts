// How the site was set up travels with a backup: only the listed preferences, never the assistant's, and a restore
// fills in what this browser has none of.
import { describe, expect, it, vi } from "vitest";
import { STORAGE_RULES } from "../storage/deleteAccount";
import { backupFile, captureAccount, contentHash, parseBackupText } from "./backupFile";
import { BACKUP_PREF_KEYS, capturePrefs, prefsIn, restorePrefs } from "./prefs";
import { testStores } from "./__fixtures__/testAccount";

const box = (init: Record<string, string> = {}) => {
  const data = new Map(Object.entries(init));
  return { data, getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v) };
};
const VIEWS = "wtplus:rankings:views";
const MATRIX = "wtplus:matrix:prefs";
const old = () => box({ [VIEWS]: "[views]", [MATRIX]: "[pins]", settings: JSON.stringify({ config: { theme: "nord", useClassicUi: false } }), "wtplus:ai:key": "secret", "wtplus:ai:settings": "{}", "wtplus:palette:recent": "[]" });
const exported = () => ({ meta: { version: "10", source: "WutheringTools" }, data: testStores() });

describe("preferences in a backup", () => {
  it("lists only what the storage rules call a preference, and nothing of the assistant's", () => {
    expect(BACKUP_PREF_KEYS).toHaveLength(17); // a key renamed in the rules would drop out without a word
    for (const key of BACKUP_PREF_KEYS) expect(STORAGE_RULES.find((r) => r.key === key)?.backup, key).toBe("preference");
    expect(BACKUP_PREF_KEYS.some((k) => k.startsWith("wtplus:ai"))).toBe(false);
  });

  it("takes the ones that are set, and the theme alone out of the settings record", () => {
    expect(capturePrefs(old())).toEqual({ [VIEWS]: "[views]", [MATRIX]: "[pins]", theme: "nord" });
    expect(capturePrefs(box({ settings: "{broken" }))).toEqual({});
    expect(capturePrefs(null)).toEqual({});
  });

  it("goes through the file and back, and never makes a backup by itself", () => {
    const capture = captureAccount(exported, old());
    const read = parseBackupText(JSON.stringify(backupFile(capture, "manual", 1_763_000_000_000)));
    expect(read.ok && read.capture.prefs).toEqual(capture.prefs);
    expect(contentHash({ ...capture, prefs: {} } as never)).toBe(contentHash(capture));
    expect(read.ok && read.hash).toBe(contentHash(capture));
  });

  it("an older backup without them reads as none, and a file cannot name any other key", () => {
    const { prefs: _none, ...before } = captureAccount(exported, old());
    const read = parseBackupText(JSON.stringify(backupFile(before, "manual", 1)));
    expect(read.ok && "prefs" in read.capture).toBe(false);
    expect(prefsIn({ "wtplus:ai:key": "x", settings: "{}", character: "{}", [VIEWS]: 5, [MATRIX]: "ok" })).toEqual({ [MATRIX]: "ok" });
  });

  it("a restore sets what this browser has none of, and leaves its own choices", () => {
    const setTheme = vi.fn();
    const fresh = box({ settings: JSON.stringify({ config: {} }), [MATRIX]: "[mine]" });
    expect(restorePrefs({ [VIEWS]: "[views]", [MATRIX]: "[pins]", theme: "nord" }, fresh, setTheme).sort()).toEqual(["theme", VIEWS]);
    expect(fresh.data.get(VIEWS)).toBe("[views]");
    expect(fresh.data.get(MATRIX)).toBe("[mine]");
    expect(setTheme).toHaveBeenCalledWith("nord");
    setTheme.mockClear();
    restorePrefs({ theme: "nord" }, box({ settings: JSON.stringify({ config: { theme: "dark" } }) }), setTheme);
    expect(setTheme).not.toHaveBeenCalled();
  });

  it("the theme the site itself gave a new browser counts as none; a chosen one stays", () => {
    const setTheme = vi.fn();
    const on = (theme: string) => box({ settings: JSON.stringify({ config: { theme } }) });
    expect(restorePrefs({ theme: "nord" }, on("light"), setTheme, "light")).toEqual(["theme"]);
    expect(setTheme).toHaveBeenCalledWith("nord");
    expect(restorePrefs({ theme: "nord" }, on("dracula"), setTheme, "light")).toEqual([]);
    expect(restorePrefs({ theme: "light" }, on("light"), setTheme, "light")).toEqual([]); // nothing taken over, nothing said
    expect(setTheme).toHaveBeenCalledTimes(1);
  });
});
