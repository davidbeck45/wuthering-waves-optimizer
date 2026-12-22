// Wuthering Tools+: the Convene banner calendar from Kuro's news feed — parsing on trimmed REAL notices
// (__fixtures__/kuroNotices.json: 846, 4691, 5431 and 5546 with their full HTML, the rest rebuilt from their own
// lines with the rule bullets dropped; fetched once on 2026-10-12), folding, starts, labels, the released-only
// filter, record linking, and the stale-while-revalidate cache (fetch mocked — no live network).
import { describe, expect, it, vi } from "vitest";
import menu from "./__fixtures__/kuroArticleMenu.json";
import notices from "./__fixtures__/kuroNotices.json";
import seed from "./data/bannerSeed.json";
import { MANUAL_BANNERS, SHIPPED_BANNERS } from "./data/shippedBanners";
import { allCharactersList } from "../../characters/characters";
import { getWeaponsByType } from "../../weapons/weapons";
import {
  BANNER_CACHE_KEY,
  BANNER_FEED_OFFLINE,
  NEWS_BASE,
  articleLines,
  awaitingRelease,
  buildBannerList,
  decodeBannerCache,
  featuredRuns,
  isConveneNotice,
  mergeBannerCaches,
  linkRecordsToBanners,
  liveBanners,
  loadBanners,
  parseConveneArticle,
  releasedVersionOf,
  splitItemList,
  unreleasedArticleIds,
  versionReleases,
  wallClockMs,
  type BannerCache,
  type ConveneBanner,
  type KeyValueStorage,
} from "./banners";
import type { ConveneRecord } from "./gachaImport";

const parsed = notices.map(parseConveneArticle);
const byId = (id: number) => parsed.find((p) => p.id === id)!;
/** 2026-10-13 12:30 CST — 3.7 Phase I is live */
const NOW = Date.UTC(2026, 9, 13, 4, 30);
const banners = buildBannerList(parsed, { now: NOW });
const find = (pred: (b: ConveneBanner) => boolean) => banners.find(pred)!;
const withFive = (name: string, label?: string) => find((b) => b.fiveStars.some((f) => f.name === name) && (!label || b.label === label));

function memoryStorage(initial: Record<string, string> = {}): KeyValueStorage & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

describe("parseConveneArticle", () => {
  it("reads the 2024 format: bracketed names, slashed dates", () => {
    expect(byId(846).banners).toEqual([
      {
        title: "When Thunder Pours",
        category: "featured",
        type: "resonator",
        selectable: false,
        fiveStars: ["Yinlin"],
        fourStars: ["Taoqi", "Aalto", "Yuanwu"],
        start: "2024-06-06 10:00",
        end: "2024-06-26 11:59",
        version: null,
      },
    ]);
  });

  it("reads every duration wording", () => {
    expect(byId(973).banners[0]).toMatchObject({ start: null, end: "2024-07-22 09:59", version: "1.1" }); // "From the 1.1 update - …"
    expect(byId(1065).banners[0]).toMatchObject({ start: "2024-07-22 10:00", end: "2024-08-14 11:59" }); // "From … - …"
    expect(byId(1170).banners[0]).toMatchObject({ start: null, version: "1.2" }); // "1.2 update - …"
    expect(byId(1280).banners[0]).toMatchObject({ type: "weapon", fiveStars: ["Verity's Handle"], start: "2024-09-07 10:00" }); // "10:00- 2024…"
    expect(byId(3858).banners[0]).toMatchObject({ fiveStars: ["Lynae"], version: "3.0", start: null }); // "Version 3.0 Update"
  });

  it("reads selectable Anniversary / Reverb banners and Collab banners", () => {
    expect(byId(2533).banners[0]).toMatchObject({
      category: "anniversary",
      selectable: true,
      fiveStars: ["Jiyan", "Yinlin", "Zhezhi", "Xiangli Yao", "Phoebe"],
      fourStars: ["Lumi", "Taoqi", "Yuanwu"],
    });
    expect(byId(2535).banners[0]).toMatchObject({ category: "anniversary", type: "weapon", selectable: true });
    expect(byId(5065).banners[0]).toMatchObject({ category: "reverb", selectable: true, fiveStars: ["Jiyan", "Yinlin", "Jinhsi", "Changli", "Zhezhi", "Xiangli Yao"] });
    expect(byId(4836).banners[0]).toMatchObject({ category: "collab", fiveStars: ["Lucy"], version: "3.4" });
  });

  it("splits a per-phase notice into its banners, with or without a header line", () => {
    const p = byId(4691);
    expect(p).toMatchObject({ version: "3.3", phase: "II" });
    expect(p.banners.map((b) => [b.title, b.fiveStars[0], b.type])).toEqual([
      ["False Promise for Tomorrow", "Denia", "resonator"],
      ["Forged Dwarf Star", "Forged Dwarf Star", "weapon"],
      ["Horizon of Dawnbreak", "Chisa", "resonator"],
      ["Kumokiri", "Kumokiri", "weapon"],
      ["Requiem Without End", "Phrolova", "resonator"], // the header sits after an NBSP
      ["Lethean Elegy", "Lethean Elegy", "weapon"],
    ]);
    expect(byId(5546)).toMatchObject({ version: "3.7", phase: "I" });
    expect(byId(5546).banners).toHaveLength(4);
    expect(byId(2527).banners).toEqual([]); // a teaser with no featured line
  });

  it("helpers: lines, lists, notice filter, wall clocks", () => {
    expect(articleLines("<div>a&nbsp;b</div><p>c<br/>d &amp; e</p>")).toEqual(["a b", "c", "d & e"]);
    expect(splitItemList("Buling, Danjin and Chixia")).toEqual(["Buling", "Danjin", "Chixia"]);
    expect(splitItemList("[Taoqi], [Aalto], and [Yuanwu]!")).toEqual(["Taoqi", "Aalto", "Yuanwu"]);
    expect(menu.filter(isConveneNotice).map((m) => m.articleId)).not.toContain(758);
    expect(menu.filter(isConveneNotice).some((m) => m.articleId === 4792)).toBe(false); // "Event Preview | …"
    expect(menu.filter(isConveneNotice).some((m) => m.articleId === 5607)).toBe(false); // not a Convene notice
    expect(wallClockMs("2026-09-10 10:00", 8)).toBe(Date.UTC(2026, 8, 10, 2, 0));
    expect(wallClockMs("2026-09-10 10:00", -5)).toBe(Date.UTC(2026, 8, 10, 15, 0));
  });
});

describe("buildBannerList", () => {
  it("folds a per-phase notice and the single notices posted beside it", () => {
    const denia = banners.filter((b) => b.fiveStars[0]?.name === "Denia" && b.label === "3.3 Phase II");
    expect(denia).toHaveLength(1);
    expect(denia[0]!.sourceIds.sort()).toEqual(["4691:0", "4712:0"]);
    expect(banners.filter((b) => b.label === "3.3 Phase II")).toHaveLength(6);
  });

  it("maps names onto the app's keys", () => {
    expect(withFive("Yangyang: Xuanling").fiveStars[0]!.key).toBe("YangyangXuanling");
    expect(withFive("Luuk Herssen").fiveStars[0]!.key).toBe("LuukHerssen");
    expect(withFive("Moongazer's Sigil", "3.7 Phase I").fiveStars[0]!.key).toBe("MoongazersSigil");
    const fourStars = withFive("Kumokiri", "3.7 Phase I").fourStars.map((f) => f.key);
    expect(fourStars).toEqual(["FusionAccretion", "CommandoOfConviction", "DauntlessEvernight"]);
    expect(withFive("Jiyan", "3.5 Phase I").poolTypes).toEqual([12]);
    expect(withFive("Lucy").poolTypes).toEqual([10]);
    expect(withFive("Jinhsi", "1.1 Phase I").poolTypes).toEqual([1]);
  });

  it("starts a version-update banner with the update, never before the phase it replaces", () => {
    // 3.7's notice went up at 11:15 CST; 3.6 Phase II ran until 11:59
    const chisa = withFive("Chisa", "3.7 Phase I");
    expect(chisa.startApprox).toBe(true);
    expect(chisa.startMs).toBe(Date.UTC(2026, 8, 29, 4, 0));
    expect(chisa.endMs).toBe(Date.UTC(2026, 9, 22, 1, 59, 59, 999));
    // Qingxiao's notice came three hours after 3.6's — the banner still opened with the update
    expect(withFive("Qingxiao").startMs).toBe(withFive("Denia", "3.6 Phase I").startMs);
    // 1.2's notice posted 11:00 CST; 1.1 Phase II ended 11:59
    expect(withFive("Zhezhi", "1.2 Phase I").startMs).toBe(Date.UTC(2024, 7, 14, 4, 0));
  });

  it("starts a version-update banner when its version's patch notes go up, and holds it until then", () => {
    // Kuro's real menu titles (2026-10-26): every wording of a release entry, and the pre-release ones that aren't
    const releases = versionReleases([
      { articleTitle: "Version 1.1: Thaw of Eons Patch Notes", startTime: "2024-06-28 12:00:00" },
      { articleTitle: "Patch Notes for Version 3.6: Lamplight in Mirage, Sword's Resolve in Heart", startTime: "2026-08-20 10:00:00" },
      { articleTitle: "Version 3.5 Blade of Past Resounds, Lingering Dream Hymns Content Overview", startTime: "2026-07-10 10:00:00" },
      { articleTitle: "Wuthering Waves Update Content | Version 3.7 \"Prism's Illusion, Heart's Illumination\" Planned for Release on September 30th (UTC+8)", startTime: "2026-09-28 18:00:00" },
      { articleTitle: "[Version 3.7 Featured Resonator/Weapon Convene: Phase Ⅰ]", startTime: "2026-09-29 11:15:00" },
    ]);
    expect(releases).toEqual({ "1.1": "2024-06-28 12:00:00", "3.5": "2026-07-10 10:00:00", "3.6": "2026-08-20 10:00:00" });
    expect(releasedVersionOf("Patch Notes for Wuthering Waves Version 3.7: Prism's Illusion, Heart's Illumination")).toBe("3.7");

    // 3.6 went live with its patch notes (10:00 CST on Aug 20), not with the notice posted the day before
    const list = buildBannerList(parsed, { now: NOW, releases });
    const denia = list.find((b) => b.fiveStars[0]?.name === "Denia" && b.label === "3.6 Phase I")!;
    expect(denia.startMs).toBe(Date.UTC(2026, 7, 20, 2, 0));
    // 3.7's notice (Sep 29, 11:15 CST) is newer than every release: not started on Sep 29 evening…
    const sep29 = Date.UTC(2026, 8, 29, 12, 0);
    expect(buildBannerList(parsed, { now: sep29, releases }).some((b) => b.label === "3.7 Phase I")).toBe(false);
    expect(liveBanners(buildBannerList(parsed, { now: sep29, releases }), sep29)).toEqual([]);
    expect(unreleasedArticleIds(parsed, sep29, releases)).toEqual(new Set([5546]));
    expect(awaitingRelease(parsed, releases, sep29)).toBe(true);
    // …starts with 3.7's patch notes once the menu has them (10:00 CST on Sep 30, servers open at 11:00)…
    const with37 = { ...releases, "3.7": "2026-09-30 10:00:00" };
    const chisa = buildBannerList(parsed, { now: NOW, releases: with37 }).find((b) => b.fiveStars[0]?.name === "Chisa" && b.label === "3.7 Phase I")!;
    expect(chisa.startMs).toBe(Date.UTC(2026, 8, 30, 2, 0));
    expect(chisa.startApprox).toBe(true);
    expect(awaitingRelease(parsed, with37, sep29)).toBe(false);
    // …and a renamed release title can't hide it for good: two days after the notice the old estimate stands in
    const later = Date.UTC(2026, 9, 2, 4, 0);
    expect(buildBannerList(parsed, { now: later, releases }).find((b) => b.label === "3.7 Phase I")!.startMs).toBe(Date.UTC(2026, 8, 29, 4, 0));
    // explicit starts and every label are untouched
    expect(list.map((b) => b.label)).toEqual(buildBannerList(parsed, { now: NOW }).map((b) => b.label));
    expect(list.find((b) => b.fiveStars[0]?.name === "Hiyuki")!.startMs).toBe(withFive("Hiyuki").startMs);
  });

  it("labels versions and phases: stated, inherited from a twin, or inferred", () => {
    expect(withFive("Hiyuki", "3.6 Phase II")).toBeTruthy();
    expect(withFive("Changli", "1.1 Phase II")).toBeTruthy(); // inferred: 1.1's second start
    expect(find((b) => b.articleId === 1280).label).toBe("1.2 Phase II"); // inferred the same way
    expect(find((b) => b.articleId === 2533).label).toBe("2.3 Phase I"); // stated in the title
    expect(find((b) => b.articleId === 846).label).toBeNull(); // 1.0 never had a version-update notice in the feed
  });

  it("lists released banners only, newest first, on the player's server clock", () => {
    const before = buildBannerList(parsed, { now: Date.UTC(2026, 8, 29, 3, 0) }); // 11:00 CST on release day
    expect(before.some((b) => b.label === "3.7 Phase I")).toBe(false);
    expect(banners[0]!.label).toBe("3.7 Phase I");
    for (let i = 1; i < banners.length; i++) expect(banners[i - 1]!.startMs).toBeGreaterThanOrEqual(banners[i]!.startMs);
    const america = buildBannerList(parsed, { now: NOW, serverOffsetHours: -5 });
    const hiyuki = america.find((b) => b.fiveStars[0]?.name === "Hiyuki")!;
    expect(hiyuki.startMs).toBe(Date.UTC(2026, 8, 10, 15, 0));
    expect(liveBanners(banners, NOW).map((b) => b.fiveStars[0]!.name).sort()).toEqual(["Chisa", "Iuno", "Kumokiri", "Moongazer's Sigil"]);
    expect(unreleasedArticleIds(parsed, Date.UTC(2026, 8, 29, 3, 0))).toEqual(new Set([5546]));
  });

  it("collects every run of a featured 5★", () => {
    const chisa = featuredRuns(banners).get("Chisa")!;
    expect(chisa.map((r) => r.label)).toEqual(["3.3 Phase II", "3.7 Phase I"]);
  });
});

describe("linkRecordsToBanners", () => {
  const rec = (time: string, name: string, qualityLevel: number): ConveneRecord => ({ time, name, qualityLevel, resourceId: 0 });

  it("pins a pull to its banner when the time or the featured 5★ settles it", () => {
    const links = linkRecordsToBanners(
      1,
      [
        rec("2026-09-15 20:00:00", "Hiyuki", 5), // two Featured Resonator banners live: the 5★ decides
        rec("2026-09-15 20:00:00", "Sword of Night", 3), // either of them
        rec("2026-09-15 20:00:00", "Verina", 5), // a lost 50/50 names no banner
        rec("2026-07-01 12:00:00", "Lucilla", 5), // no Featured Resonator banner of the fixture runs then
      ],
      banners,
    );
    const hiyuki = withFive("Hiyuki").id;
    const mornye = withFive("Mornye", "3.6 Phase II").id;
    expect(links[0]).toEqual({ bannerId: hiyuki, candidates: [hiyuki, mornye], approximate: false });
    expect(links[1]).toEqual({ bannerId: null, candidates: [hiyuki, mornye], approximate: false });
    expect(links[2]!.bannerId).toBeNull();
    expect(links[3]).toEqual({ bannerId: null, candidates: [], approximate: false });
  });

  it("a single live banner takes every pull; the tolerance bridges a version-update gap", () => {
    const lucy = withFive("Lucy").id;
    expect(linkRecordsToBanners(10, [rec("2026-06-20 09:00:00", "Lumi", 4)], banners)[0]).toEqual({ bannerId: lucy, candidates: [lucy], approximate: false });
    // 11:30 CST on 3.7 release day: our start (12:00, the end of 3.6) is half an hour later, and 3.6's weapon
    // banners still read as live — the featured 5★ claims its own banner anyway
    const kumokiri = withFive("Kumokiri", "3.7 Phase I").id;
    const [early, filler] = linkRecordsToBanners(2, [rec("2026-09-29 11:30:00", "Kumokiri", 5), rec("2026-09-29 11:30:00", "Cadenza", 4)], banners);
    expect(early).toEqual({ bannerId: kumokiri, candidates: [kumokiri], approximate: true });
    expect(filler!.candidates).toEqual([withFive("Frostburn").id, withFive("Starfield Calibrator", "3.6 Phase II").id]);
    // a gap with no banner at all: the nearest within 12 h, flagged
    const gap = linkRecordsToBanners(10, [rec("2026-07-09 20:00:00", "Lumi", 4)], banners)[0]!;
    expect(gap).toEqual({ bannerId: lucy, candidates: [lucy], approximate: true });
  });
});

describe("the shipped seed", () => {
  it("decodes, holds only released banners, and every featured 5★ resolves to an app key", () => {
    const cache = decodeBannerCache(JSON.stringify(seed))!;
    expect(cache).not.toBeNull();
    expect(cache.fetchedAt).toBe(0);
    expect(Object.keys(cache.releases ?? {}).length).toBeGreaterThanOrEqual(22); // 1.1 … 3.8
    expect(cache.releases!["3.7"]).toBe("2026-09-30 10:00:00");
    expect(cache.releases!["3.8"]).toBe("2026-11-12 10:00:00"); // "Patch Notes for Version 3.8: Lilies in a Dying Dream"
    const all = buildBannerList(Object.values(cache.articles), { now: Number.POSITIVE_INFINITY, releases: cache.releases });
    const released = buildBannerList(Object.values(cache.articles), { now: Date.now(), releases: cache.releases });
    expect(all.length).toBeGreaterThan(150);
    expect(released).toHaveLength(all.length);
    const unresolved = all.flatMap((b) => [...b.fiveStars, ...b.fourStars]).filter((f) => !f.key);
    expect(unresolved).toEqual([]);
  });

  it("holds version 3.8's first phase as Kuro's notice 5754 states it: four banners, from the update to 2026-12-03 09:59 server time", () => {
    const cache = decodeBannerCache(JSON.stringify(seed))!;
    const at = Date.UTC(2026, 10, 17, 3, 0); // 2026-11-16 21:00 US Central
    const listAt = (now: number, serverOffsetHours: number) => buildBannerList(Object.values(cache.articles), { now, releases: cache.releases, serverOffsetHours });
    // the end is 09:59 on each server's own clock; the start is one moment everywhere (the patch notes, 10:00 CST)
    const ends: Array<[number, number]> = [
      [8, Date.UTC(2026, 11, 3, 1, 59, 59, 999)],
      [-5, Date.UTC(2026, 11, 3, 14, 59, 59, 999)],
      [1, Date.UTC(2026, 11, 3, 8, 59, 59, 999)],
    ];
    for (const [offset, endMs] of ends) {
      const live = liveBanners(listAt(at, offset), at);
      expect(live.map((b) => [b.label, b.type, b.title, b.fiveStars.map((f) => f.key), b.fourStars.map((f) => f.key)])).toEqual([
        ["3.8 Phase I", "resonator", "When the Runes Glitter", ["Sigrika"], ["Youhu", "Aalto", "Yangyang"]],
        ["3.8 Phase I", "resonator", "Wanderer Knows No Far and Near", ["Qiuyuan"], ["Youhu", "Aalto", "Yangyang"]],
        ["3.8 Phase I", "weapon", "Solsworn Ciphers", ["SolswornCiphers"], ["Cadenza", "CelestialSpiral", "CometFlare"]],
        ["3.8 Phase I", "weapon", "Emerald Sentence", ["EmeraldSentence"], ["Cadenza", "CelestialSpiral", "CometFlare"]],
      ]);
      for (const b of live) expect([b.articleId, b.startApprox, b.startMs, b.endMs, b.poolTypes]).toEqual([5754, true, Date.UTC(2026, 10, 12, 2, 0), endMs, b.type === "weapon" ? [2] : [1]]);
    }
    // released only: a minute before the patch notes nothing of 3.8 is listed, and 3.7's second phase is over
    const before = listAt(Date.UTC(2026, 10, 12, 1, 59), 8);
    expect(before.some((b) => b.version === "3.8")).toBe(false);
    expect(liveBanners(before, Date.UTC(2026, 10, 12, 1, 59))).toEqual([]);
    expect(before[0]).toMatchObject({ label: "3.7 Phase II", endMs: Date.UTC(2026, 10, 11, 3, 59, 59, 999) });
  });

  it("has holes where Kuro's news has none of a banner's notices, so a single run in it is no first run", () => {
    // Version 3.2's patch notes introduce Sigrika through "[When the Runes Glitter]" (2026-03-19), but the feed has no
    // Convene notice for 3.2's first phase: their only banner in it is 3.8's rerun under the same title. The own banners
    // of Jingran (3.6), Hsin and Suoming (3.7) and Lily (3.8), each named by its version's patch notes, are not in the
    // feed at all. The Banners tab therefore never says "First run" off this list.
    const cache = decodeBannerCache(JSON.stringify(seed))!;
    const all = buildBannerList(Object.values(cache.articles), { now: Number.POSITIVE_INFINITY, releases: cache.releases });
    const runs = featuredRuns(all);
    // (each check is about the feed up to this seed, so a later rerun of any of them leaves it standing)
    expect(runs.get("Sigrika")![0]!.label).toBe("3.8 Phase I");
    expect(runs.get("SolswornCiphers")![0]!.label).toBe("3.8 Phase I");
    expect(all.filter((b) => b.label === "3.2 Phase I")).toEqual([]);
    expect(all.filter((b) => b.label === "3.2 Phase II").length).toBeGreaterThan(0);
    expect(runs.get("Qiuyuan")!.filter((r) => r.startMs <= Date.UTC(2026, 10, 12, 2, 0)).map((r) => r.label)).toEqual(["2.7 Phase II", "3.8 Phase I"]);
    // resonators the app has whose banners up to 3.8's first phase have no notice: absent from the feed, not "never featured"
    const seededUpTo = Date.UTC(2026, 10, 17);
    for (const key of ["Jingran", "Hsin", "Suoming"]) expect((runs.get(key) ?? []).filter((r) => r.startMs < seededUpTo), key).toEqual([]);
  });
});

describe("hand-entered banners (data/bannerManual.json): the ones Kuro announced in an image post only", () => {
  /** 2026-11-16 21:00 US Central, five days into 3.8 */
  const AT = Date.UTC(2026, 10, 17, 3, 0);
  const shipped = (now: number, extra: Parameters<typeof buildBannerList>[0] = []) =>
    buildBannerList([...Object.values(SHIPPED_BANNERS.articles), ...extra], { now, releases: SHIPPED_BANNERS.releases });
  /** the app's own lists, read directly: a name the app does not carry has no key */
  const appKey = (list: ReadonlyArray<{ key: string; name: string }>, name: string): string | null => list.find((x) => x.name === name)?.key ?? null;
  const pistols = Object.values(getWeaponsByType("Pistols") as Record<string, { key: string; name: string }[]>).flat();

  it("adds Lily's banner and Lullaby's to 3.8's first phase, with the phase's own dates and 4-stars (Kuro's post 5736)", () => {
    const live = liveBanners(shipped(AT), AT);
    expect(live.map((b) => [b.type, b.fiveStars.map((f) => f.name).join(), b.articleId])).toEqual([
      ["resonator", "Lily", 5736],
      ["resonator", "Sigrika", 5754],
      ["resonator", "Qiuyuan", 5754],
      ["weapon", "Lullaby", 5736],
      ["weapon", "Solsworn Ciphers", 5754],
      ["weapon", "Emerald Sentence", 5754],
    ]);
    const [lily, sigrika, , lullaby, solsworn] = live;
    expect([lily!.label, lily!.title, lily!.category, lily!.poolTypes, lily!.selectable]).toEqual(["3.8 Phase I", "Bloom of Yesterday's Dreamsoil", "featured", [1], false]);
    expect([lullaby!.label, lullaby!.title, lullaby!.category, lullaby!.poolTypes]).toEqual(["3.8 Phase I", "Lullaby", "featured", [2]]);
    // the image's Duration line is the phase notice's: "Version 3.8 Update - 2026-12-03 09:59 (server time)"
    expect([lily!.startApprox, lily!.startMs, lily!.endMs]).toEqual([true, sigrika!.startMs, sigrika!.endMs]);
    expect([lullaby!.startApprox, lullaby!.startMs, lullaby!.endMs]).toEqual([true, solsworn!.startMs, solsworn!.endMs]);
    expect(lily!.fourStars).toEqual(sigrika!.fourStars);
    expect(lullaby!.fourStars).toEqual(solsworn!.fourStars);
    // released only: not listed a minute before 3.8's patch notes
    expect(shipped(Date.UTC(2026, 10, 12, 1, 59)).some((b) => b.articleId === 5736)).toBe(false);
  });

  it("gives Lily and Lullaby the key the app's own lists have for them, and none while the app does not carry them", () => {
    // Lily and Lullaby reach the app with its own 3.8 sync: before it both names stay without a key (the cards and the
    // advisor say the calculator does not have the item yet), after it they resolve. Either way the banner is listed.
    const live = liveBanners(shipped(AT), AT);
    const lily = live.find((b) => b.title === "Bloom of Yesterday's Dreamsoil")!;
    const lullaby = live.find((b) => b.title === "Lullaby")!;
    expect(lily.fiveStars).toEqual([{ name: "Lily", key: appKey(allCharactersList, "Lily") }]);
    expect(lullaby.fiveStars).toEqual([{ name: "Lullaby", key: appKey(pistols, "Lullaby") }]);
    // the 4-stars are old items: all in the app
    expect([...lily.fourStars, ...lullaby.fourStars].filter((f) => !f.key)).toEqual([]);
    // a hand-entered name the app does not know is the only kind allowed to stay without a key
    const unresolved = shipped(Number.POSITIVE_INFINITY).flatMap((b) => [...b.fiveStars, ...b.fourStars].map((f) => ({ f, b }))).filter((x) => !x.f.key);
    for (const { f, b } of unresolved) {
      expect(MANUAL_BANNERS.articles[String(b.articleId)], `${f.name} (notice ${b.articleId})`).toBeDefined();
      expect(appKey(b.type === "weapon" ? pistols : allCharactersList, f.name), f.name).toBeNull();
    }
  });

  it("4.0's first phase: Anna, Aemeath and Mornye from Kuro's text, the collab's rerun from the image post 5878", () => {
    const now = Date.UTC(2026, 11, 22, 12);
    const live = liveBanners(shipped(now), now);
    expect(live.map((b) => [b.type, b.category, b.fiveStars.map((f) => f.key ?? `no key: ${f.name}`).join(), b.articleId, new Date(b.endMs).toISOString().slice(0, 10)]).sort()).toEqual([
      ["resonator", "collab", "Lucy", 5878, "2027-02-01"],
      ["resonator", "collab", "Rebecca", 5878, "2027-02-01"],
      ["resonator", "featured", "Aemeath", 6027, "2027-01-14"],
      ["resonator", "featured", "Anna", 6027, "2027-01-14"],
      ["resonator", "featured", "Mornye", 6027, "2027-01-14"],
      ["weapon", "collab", "SkullThrasher", 5878, "2027-02-01"],
      ["weapon", "collab", "SpectralTrigger", 5878, "2027-02-01"],
      ["weapon", "featured", "EverbrightPolestar", 6027, "2027-01-14"],
      ["weapon", "featured", "NightmaresDesire", 6027, "2027-01-14"],
      ["weapon", "featured", "StarfieldCalibrator", 6027, "2027-01-14"],
    ]);
    // the phase's own banners first: the first resonator names the phase and its time left on /convene
    expect(live.filter((b) => b.type === "resonator").map((b) => b.fiveStars[0]!.key)).toEqual(["Anna", "Aemeath", "Mornye", "Lucy", "Rebecca"]);
    expect(live.flatMap((b) => b.fourStars).filter((f) => !f.key)).toEqual([]);
    // released only: nothing of it a minute before the patch notes went up
    const before = Date.UTC(2026, 11, 22, 1, 59);
    expect(shipped(before).some((b) => b.articleId === 5878 || b.articleId === 6027)).toBe(false);
    // the collab's first run is a run of its own, not this one's start
    expect(shipped(now).filter((b) => b.fiveStars[0]!.name === "Lucy").map((b) => b.articleId).sort()).toEqual([4836, 5878]);
  });

  it("an empty reading of the image post, in the seed or in a browser's own cache, leaves its banners alone", () => {
    const empty: BannerCache = { v: 1, fetchedAt: 5, articles: { "5878": { ...MANUAL_BANNERS.articles["5878"]!, banners: [] } } };
    expect(mergeBannerCaches(SHIPPED_BANNERS, empty).articles["5878"]!.banners).toHaveLength(4);
    expect(mergeBannerCaches(empty, SHIPPED_BANNERS).articles["5878"]!.banners).toHaveLength(4);
    // a reading that has banners still replaces an older one
    const newer: BannerCache = { ...empty, articles: { "5878": { ...MANUAL_BANNERS.articles["5878"]!, banners: MANUAL_BANNERS.articles["5878"]!.banners.slice(0, 1) } } };
    expect(mergeBannerCaches(SHIPPED_BANNERS, newer).articles["5878"]!.banners).toHaveLength(1);
  });

  it("keeps a hand-entered record apart from the generated seed, and folds it into Kuro's text notice of the same banner", () => {
    const generated = decodeBannerCache(JSON.stringify(seed))!;
    for (const [id, a] of Object.entries(MANUAL_BANNERS.articles)) {
      expect(a.id).toBe(Number(id));
      // the generator read no banner in it: the post is no Convene notice, or it is one made of images (5878), which
      // a refresh fetches and reads as empty. Neither takes the hand-entered banners away
      expect(generated.articles[id]?.banners ?? [], `no generated banner in ${id}`).toEqual([]);
      if (!generated.articles[id]) expect(isConveneNotice({ articleId: a.id, articleTitle: a.title })).toBe(false);
      expect(SHIPPED_BANNERS.articles[id]).toEqual(a);
      expect(a.published).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
      expect(a.banners.length).toBeGreaterThan(0);
      for (const b of a.banners) expect([b.fiveStars.length, b.fourStars.length, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/.test(b.end)]).toEqual([1, 3, true]);
    }
    expect(decodeBannerCache(JSON.stringify(MANUAL_BANNERS))).not.toBeNull();
    // everything hand-entered has started (released content only)
    expect(buildBannerList(Object.values(MANUAL_BANNERS.articles), { now: AT, releases: SHIPPED_BANNERS.releases })).toHaveLength(2);
    // should Kuro post the banner as text after all, there is still one card for it
    const lilyRaw = MANUAL_BANNERS.articles["5736"]!.banners[0]!;
    const text = { id: 5990, title: "[Bloom of Yesterday's Dreamsoil] Featured Resonator Convene", published: "2026-11-11 11:05:00", version: null, phase: null, banners: [{ ...lilyRaw }] };
    const cards = shipped(AT, [text]).filter((b) => b.fiveStars[0]!.name === "Lily");
    expect(cards).toHaveLength(1);
    expect(cards[0]!.sourceIds).toEqual(["5736:0", "5990:0"]);
    // and the seed a first visit is handed is the two together, with the seed's release times
    expect(Object.keys(SHIPPED_BANNERS.articles).sort()).toEqual([...new Set([...Object.keys(generated.articles), ...Object.keys(MANUAL_BANNERS.articles)])].sort());
    expect(SHIPPED_BANNERS.releases).toEqual(generated.releases);
    expect(SHIPPED_BANNERS.fetchedAt).toBe(0);
  });
});

describe("loadBanners (stale-while-revalidate)", () => {
  const cacheOf = (ids: number[], fetchedAt: number): BannerCache => ({
    v: 1,
    fetchedAt,
    articles: Object.fromEntries(parsed.filter((p) => ids.includes(p.id)).map((p) => [String(p.id), p])),
  });
  const json = (body: unknown, status = 200) => ({ ok: status < 400, status, json: async () => body }) as unknown as Response;
  function feedServer(ids: number[]) {
    return vi.fn(async (url: string) => {
      if (url === `${NEWS_BASE}/ArticleMenu.json`) return json(menu.filter((m) => ids.includes(m.articleId) || !isConveneNotice(m)));
      const id = Number(/article\/(\d+)\.json$/.exec(url)?.[1]);
      const n = notices.find((x) => x.articleId === id);
      return n ? json(n) : json({}, 404);
    });
  }

  it("a fresh cache is served as is", () => {
    const storage = memoryStorage({ [BANNER_CACHE_KEY]: JSON.stringify(cacheOf([5431], NOW - 3600_000)) });
    const fetchImpl = vi.fn();
    const { feed, refreshed } = loadBanners({ storage, fetchImpl: fetchImpl as never, now: NOW });
    expect(refreshed).toBeNull();
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(feed).toMatchObject({ source: "cache", stale: false, error: null });
    expect(feed.banners).toHaveLength(4);
  });

  it("a stale cache is served at once and revalidated: only new notices are fetched, the cache is rewritten", async () => {
    const storage = memoryStorage({ [BANNER_CACHE_KEY]: JSON.stringify(cacheOf([5431], NOW - 2 * 86_400_000)) });
    const fetchImpl = feedServer([5431, 5546]);
    const { feed, refreshed } = loadBanners({ storage, fetchImpl: fetchImpl as never, now: NOW });
    expect(feed).toMatchObject({ source: "cache", stale: true });
    const fresh = await refreshed!;
    expect(fresh).toMatchObject({ source: "network", stale: false, error: null });
    expect(fresh.banners[0]!.label).toBe("3.7 Phase I");
    const urls = fetchImpl.mock.calls.map((c) => c[0]);
    expect(urls).toEqual([`${NEWS_BASE}/ArticleMenu.json`, `${NEWS_BASE}/article/5546.json`]);
    const saved = decodeBannerCache(storage.data.get(BANNER_CACHE_KEY)!)!;
    expect(saved.fetchedAt).toBe(NOW);
    expect(Object.keys(saved.articles).sort()).toEqual(["5431", "5546"]);
  });

  it("offline: the cached (or seeded) list with a message; nothing at all → an empty list that says so", async () => {
    const offline = vi.fn(async () => Promise.reject(new TypeError("Failed to fetch")));
    const storage = memoryStorage({ [BANNER_CACHE_KEY]: JSON.stringify(cacheOf([5431], Date.UTC(2026, 9, 1))) });
    const cached = await loadBanners({ storage, fetchImpl: offline as never, now: NOW }).refreshed!;
    expect(cached.banners).toHaveLength(4);
    expect(cached.error).toBe(`${BANNER_FEED_OFFLINE} Showing the banners saved on 2026-10-01.`);
    expect(storage.data.get(BANNER_CACHE_KEY)).toContain('"fetchedAt":' + Date.UTC(2026, 9, 1));

    const seeded = await loadBanners({ storage: memoryStorage(), seed: cacheOf([5431], 0), fetchImpl: offline as never, now: NOW }).refreshed!;
    expect(seeded).toMatchObject({ source: "seed", stale: true });
    expect(seeded.error).toContain("saved with the app");

    const none = loadBanners({ storage: memoryStorage(), fetchImpl: offline as never, now: NOW });
    expect(none.feed).toMatchObject({ banners: [], source: "none" });
    const empty = await none.refreshed!;
    expect(empty.banners).toEqual([]);
    expect(empty.error).toBe(`${BANNER_FEED_OFFLINE} No banners saved yet. Try again when you're online.`);
  });

  it("with the seed, a first visit fetches only the menu and what the seed lacks, and stores only that", async () => {
    const fetchImpl = feedServer([5431, 5546]);
    const storage = memoryStorage();
    const { feed, refreshed } = loadBanners({ storage, seed: cacheOf([5431], 0), fetchImpl: fetchImpl as never, now: NOW });
    expect(feed.source).toBe("seed");
    await refreshed;
    expect(fetchImpl.mock.calls.map((c) => c[0])).toEqual([`${NEWS_BASE}/ArticleMenu.json`, `${NEWS_BASE}/article/5546.json`]);
    expect(Object.keys(decodeBannerCache(storage.data.get(BANNER_CACHE_KEY)!)!.articles)).toEqual(["5546"]);
    // the next visit: seed ∪ cache, fresh, no requests
    const again = loadBanners({ storage, seed: cacheOf([5431], 0), fetchImpl: fetchImpl as never, now: NOW + 3600_000 });
    expect(again.refreshed).toBeNull();
    expect(again.feed.banners).toHaveLength(8);
  });

  it("reads release times from the menu, keeps them, and re-reads hourly while a version-update banner waits", async () => {
    const patch = { articleId: 5357, articleTitle: "Patch Notes for Version 3.6: Lamplight in Mirage, Sword's Resolve in Heart", articleType: 58, startTime: "2026-08-20 10:00:00" };
    const server = vi.fn(async (url: string) => {
      if (url === `${NEWS_BASE}/ArticleMenu.json`) return json([...menu.filter((m) => [5431, 5546].includes(m.articleId) || !isConveneNotice(m)), patch]);
      const id = Number(/article\/(\d+)\.json$/.exec(url)?.[1]);
      const n = notices.find((x) => x.articleId === id);
      return n ? json(n) : json({}, 404);
    });
    const storage = memoryStorage();
    // Sep 29, 20:00 CST: 3.7's notice is out, its patch notes aren't
    const sep29 = Date.UTC(2026, 8, 29, 12, 0);
    const fresh = await loadBanners({ storage, seed: cacheOf([5431], 0), fetchImpl: server as never, now: sep29 }).refreshed!;
    expect(decodeBannerCache(storage.data.get(BANNER_CACHE_KEY)!)!.releases).toEqual({ "3.6": "2026-08-20 10:00:00" });
    expect(fresh.banners.some((b) => b.label === "3.7 Phase I")).toBe(false);
    // half an hour later: fresh; two hours later: stale again (the release is due), though the day isn't up
    expect(loadBanners({ storage, seed: cacheOf([5431], 0), fetchImpl: server as never, now: sep29 + 1800_000 }).refreshed).toBeNull();
    expect(loadBanners({ storage, seed: cacheOf([5431], 0), fetchImpl: server as never, now: sep29 + 2 * 3600_000 }).feed.stale).toBe(true);
  });

  it("a notice that fails to load is skipped and retried next time; a broken menu keeps the cache", async () => {
    const flaky = vi.fn(async (url: string) => (url.endsWith("ArticleMenu.json") ? json(menu) : json({}, 500)));
    const storage = memoryStorage();
    const res = await loadBanners({ storage, seed: cacheOf([5431], 0), fetchImpl: flaky as never, now: NOW }).refreshed!;
    expect(res.source).toBe("network");
    expect(res.banners).toHaveLength(4); // only the seeded notice
    const badMenu = vi.fn(async () => json({ not: "a list" }));
    const kept = await loadBanners({ storage: memoryStorage(), seed: cacheOf([5431], 0), fetchImpl: badMenu as never, now: NOW }).refreshed!;
    expect(kept.error).toContain(BANNER_FEED_OFFLINE);
    expect(kept.banners).toHaveLength(4);
  });
});
